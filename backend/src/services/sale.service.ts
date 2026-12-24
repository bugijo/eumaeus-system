import { withSerializableRetry } from '../lib/serializableRetry';
import { lockClinicCash } from './cash.service';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { getCurrentClinicId, getCurrentUserId } from '../tenantContext';

export const SALE_PAYMENT_METHODS = ['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO', 'OUTRO'] as const;
export type SalePaymentMethod = (typeof SALE_PAYMENT_METHODS)[number];

/** Produto (productId) ou serviço de um agendamento (serviceId, sem estoque e com o preço do agendamento). */
export interface SaleItemInput { productId?: number; serviceId?: number; quantity: number; unitPrice?: number }
export interface SalePaymentInput { method: string; amount: number }
export interface CreateSaleInput {
  items: SaleItemInput[];
  payments: SalePaymentInput[];
  discount?: number;
  resultCenterId?: number;
  tutorId?: number;
  idempotencyKey: string;
}

const toCents = (value: number) => Math.round(Number(value) * 100);
const fromCents = (cents: number) => (cents / 100).toFixed(2);

/** Cálculo puro (em centavos) usado pela venda e pelos testes. */
export function computeSaleTotals(
  lines: Array<{ quantity: number; unitPrice: number }>,
  discount: number,
  payments: SalePaymentInput[],
) {
  if (!lines.length) throw new Error('Adicione ao menos um item à venda');
  const lineTotals = lines.map((line) => {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) throw new Error('Quantidade deve ser um número inteiro positivo');
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) throw new Error('Preço unitário inválido');
    return line.quantity * toCents(line.unitPrice);
  });
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  const discountCents = toCents(discount || 0);
  if (discountCents < 0 || discountCents > subtotal) throw new Error('Desconto deve estar entre zero e o subtotal');
  const total = subtotal - discountCents;
  if (!payments.length && total > 0) throw new Error('Informe a forma de pagamento');
  let paid = 0;
  let cash = 0;
  for (const payment of payments) {
    const method = String(payment.method || '').toUpperCase();
    if (!SALE_PAYMENT_METHODS.includes(method as SalePaymentMethod)) throw new Error(`Forma de pagamento inválida: ${payment.method}`);
    const cents = toCents(payment.amount);
    if (!Number.isFinite(cents) || cents <= 0) throw new Error('Valor de pagamento deve ser positivo');
    paid += cents;
    if (method === 'DINHEIRO') cash += cents;
  }
  if (paid < total) throw new Error(`Pagamento insuficiente: faltam R$ ${fromCents(total - paid)}`);
  const change = paid - total;
  if (change > cash) throw new Error('Troco só é permitido para pagamento em dinheiro');
  return { lineTotals, subtotal, discount: discountCents, total, paid, change };
}

const ACTIVE_SALE = { sale: { status: { not: 'CANCELLED' } } };

/** Filtro dos serviços de agendamento que ainda podem ser cobrados no caixa. */
export const chargeableServiceWhere = {
  appointment: { status: { not: 'CANCELLED' }, invoice: null },
  saleItems: { none: ACTIVE_SALE },
  packageSessions: { none: { reversedAt: null } },
};

export class SaleService {
  /** Atendimentos com serviço ainda não cobrado (sem fatura, sem venda ativa, sem pacote), do mais recente ao mais antigo. */
  static async listChargeableServices(params: { days?: number } = {}) {
    const days = Math.min(Math.max(Number(params.days) || 7, 1), 60);
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (days - 1));
    const to = new Date();
    to.setHours(23, 59, 59, 999);
    const services = await (prisma.service as any).findMany({
      where: { ...chargeableServiceWhere, appointment: { ...chargeableServiceWhere.appointment, appointmentDate: { gte: from, lte: to } } },
      include: { appointment: { select: { id: true, appointmentDate: true, status: true, tutorId: true, pet: { select: { id: true, name: true } }, tutor: { select: { id: true, name: true } } } } },
      orderBy: { id: 'desc' },
      take: 200,
    });
    return services.map((service: any) => ({
      serviceId: service.id,
      name: service.name,
      price: Number(service.price),
      basePrice: service.basePrice != null ? Number(service.basePrice) : null,
      appointmentId: service.appointment?.id,
      appointmentDate: service.appointment?.appointmentDate,
      appointmentStatus: service.appointment?.status,
      petName: service.appointment?.pet?.name ?? null,
      tutorId: service.appointment?.tutorId ?? null,
      tutorName: service.appointment?.tutor?.name ?? null,
    })).sort((a: any, b: any) => new Date(b.appointmentDate).getTime() - new Date(a.appointmentDate).getTime());
  }

  /** Confere, dentro da fila do caixa, se cada serviço pode ser cobrado; o preço é sempre o do agendamento. */
  static async loadChargeableServices(tx: any, serviceIds: number[]) {
    if (!serviceIds.length) return [];
    const services = await tx.service.findMany({
      where: { id: { in: serviceIds } },
      include: {
        appointment: { select: { id: true, status: true, tutorId: true, pet: { select: { name: true } }, invoice: { select: { id: true } } } },
        packageSessions: { where: { reversedAt: null }, select: { id: true } },
        saleItems: { where: ACTIVE_SALE, select: { id: true } },
      },
    });
    const byId = new Map<number, any>(services.map((service: any) => [service.id, service]));
    return serviceIds.map((id) => {
      const service = byId.get(id);
      if (!service || !service.appointment) throw new Error(`Atendimento ${id} não encontrado`);
      const label = `${service.name}${service.appointment.pet?.name ? ` — ${service.appointment.pet.name}` : ''}`;
      if (service.appointment.status === 'CANCELLED') throw new Error(`"${label}": o agendamento foi cancelado`);
      if (service.appointment.invoice) throw new Error(`"${label}" já tem fatura gerada`);
      if (service.saleItems?.length) throw new Error(`"${label}" já foi cobrado no caixa`);
      if (service.packageSessions?.length) throw new Error(`"${label}" é coberto por pacote; não há o que cobrar`);
      return { service, label, unitPrice: Number(service.price), tutorId: service.appointment.tutorId as number | null };
    });
  }

  static async findProductByBarcode(barcode: string) {
    const code = String(barcode || '').trim();
    if (!code) return null;
    return (prisma.product as any).findFirst({ where: { barcode: code } });
  }

  static async create(input: CreateSaleInput) {
    const clinicId = getCurrentClinicId();
    const userId = getCurrentUserId();
    if (!clinicId || !userId) throw new Error('Autoria autenticada obrigatória');
    const key = String(input.idempotencyKey || '').trim();
    if (!key) throw new Error('Chave de idempotência obrigatória');
    if (!Array.isArray(input.items) || !Array.isArray(input.payments)) throw new Error('Itens e pagamentos são obrigatórios');

    // Serviços de agendamento vão à parte: sem estoque, quantidade 1 e preço do agendamento (valor do cliente ignorado).
    const serviceIds = [...new Set(input.items.filter((item) => item?.serviceId != null).map((item) => Number(item.serviceId)))];
    if (serviceIds.some((id) => !Number.isInteger(id) || id <= 0)) throw new Error('Atendimento inválido');
    // Agrupa itens repetidos (o mesmo produto bipado várias vezes)
    const grouped = new Map<number, SaleItemInput>();
    for (const item of input.items.filter((entry) => entry?.serviceId == null)) {
      const productId = Number(item.productId);
      if (!Number.isInteger(productId)) throw new Error('Produto inválido');
      const current = grouped.get(productId);
      grouped.set(productId, { productId, quantity: (current?.quantity || 0) + Number(item.quantity), unitPrice: item.unitPrice ?? current?.unitPrice });
    }

    return withSerializableRetry(() => prisma.$transaction(async (tx: any) => {
      // Vendas do mesmo estabelecimento entram em fila: evita disputa pelo número da venda e pelo estoque.
      await lockClinicCash(tx, clinicId);
      const duplicate = await tx.sale.findFirst({ where: { idempotencyKey: key }, include: { items: true, payments: true } });
      if (duplicate) return duplicate;
      const cashSession = await tx.cashSession.findFirst({ where: { status: 'OPEN' }, select: { id: true } });
      if (!cashSession) throw new Error('Abra o caixa antes de vender');

      const productIds = [...grouped.keys()];
      // A baixa usa updateMany condicional (quantity >= pedido), reavaliado sob trava de linha: não há venda acima do saldo.
      const products = productIds.length ? await tx.product.findMany({ where: { id: { in: productIds } } }) : [];
      const byId = new Map<number, any>(products.map((product: any) => [product.id, product]));

      const lines = [...grouped.values()].map((item) => {
        const product = byId.get(Number(item.productId));
        if (!product) throw new Error(`Produto ${item.productId} não encontrado`);
        if (product.quantity < item.quantity) throw new Error(`Estoque insuficiente de "${product.name}": disponível ${product.quantity}`);
        const unitPrice = item.unitPrice !== undefined ? Number(item.unitPrice) : Number(product.salePrice ?? product.price);
        return { product, quantity: item.quantity, unitPrice };
      });

      const serviceLines = await SaleService.loadChargeableServices(tx, serviceIds);
      const allLines = [...lines.map((line) => ({ quantity: line.quantity, unitPrice: line.unitPrice })), ...serviceLines.map((line) => ({ quantity: 1, unitPrice: line.unitPrice }))];
      const totals = computeSaleTotals(allLines, Number(input.discount || 0), input.payments);
      // FKs vindas do cliente: o proxy de tenant não confere ids escalares, então cada um é buscado no estabelecimento.
      if (input.resultCenterId !== undefined) {
        if (!Number.isInteger(input.resultCenterId)) throw new Error('Centro de resultado inválido');
        const center = await tx.resultCenter.findFirst({ where: { id: input.resultCenterId }, select: { id: true } });
        if (!center) throw new Error('Centro de resultado não encontrado');
      }
      if (input.tutorId !== undefined) {
        if (!Number.isInteger(input.tutorId)) throw new Error('Tutor inválido');
        const tutor = await tx.tutor.findFirst({ where: { id: input.tutorId, deletedAt: null }, select: { id: true } });
        if (!tutor) throw new Error('Tutor não encontrado');
      }
      const resultCenterId = input.resultCenterId ?? lines[0]?.product.resultCenterId ?? serviceLines[0]?.service.resultCenterId ?? null;
      const tutorId = input.tutorId ?? serviceLines.find((line) => line.tutorId)?.tutorId ?? null;
      const last = await tx.sale.findFirst({ orderBy: { number: 'desc' }, select: { number: true } });

      const sale = await tx.sale.create({
        data: {
          number: (last?.number || 0) + 1,
          subtotal: new Prisma.Decimal(fromCents(totals.subtotal)),
          discount: new Prisma.Decimal(fromCents(totals.discount)),
          total: new Prisma.Decimal(fromCents(totals.total)),
          change: new Prisma.Decimal(fromCents(totals.change)),
          resultCenterId,
          tutorId,
          soldByUserId: userId,
          idempotencyKey: key,
          cashSessionId: cashSession.id,
          items: {
            create: [
              ...lines.map((line, index) => ({
                clinicId,
                productId: line.product.id,
                description: line.product.name,
                barcode: line.product.barcode ?? null,
                quantity: line.quantity,
                unitPrice: new Prisma.Decimal(line.unitPrice.toFixed(2)),
                total: new Prisma.Decimal(fromCents(totals.lineTotals[index])),
              })),
              ...serviceLines.map((line, index) => ({
                clinicId,
                serviceId: line.service.id,
                description: line.label,
                quantity: 1,
                unitPrice: new Prisma.Decimal(line.unitPrice.toFixed(2)),
                total: new Prisma.Decimal(fromCents(totals.lineTotals[lines.length + index])),
              })),
            ],
          },
          payments: {
            create: input.payments.map((payment) => ({ clinicId, method: String(payment.method).toUpperCase(), amount: new Prisma.Decimal(Number(payment.amount).toFixed(2)) })),
          },
        },
        include: { items: true, payments: true },
      });

      for (const line of lines) {
        await SaleService.consumeStock(tx, line.product.id, line.quantity, `Venda PDV #${sale.number}`, `sale:${sale.id}:${line.product.id}`, userId);
      }
      return sale;
      // ReadCommitted de propósito: em Serializable o retrato dos dados seria tirado antes da fila e geraria conflito.
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted }), { retryOnUnique: true });
  }

  /** Baixa o saldo do produto e, se houver lotes, consome pelo vencimento mais próximo (FEFO). */
  static async consumeStock(tx: any, productId: number, quantity: number, reason: string, keyPrefix: string, userId: number) {
    const changed = await tx.product.updateMany({ where: { id: productId, quantity: { gte: quantity } }, data: { quantity: { decrement: quantity } } });
    if (changed.count !== 1) throw new Error('Estoque insuficiente');
    const lots = await tx.productLot.findMany({ where: { productId, quantity: { gt: 0 } }, orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }] });
    let remaining = quantity;
    for (const lot of lots) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, lot.quantity);
      await tx.productLot.update({ where: { id: lot.id }, data: { quantity: { decrement: take } } });
      await tx.stockMovement.create({ data: { productId, lotId: lot.id, type: 'SALE', quantity: take, reason, idempotencyKey: `${keyPrefix}:${lot.id}`, authorizedByUserId: userId } });
      remaining -= take;
    }
  }

  static async cancel(saleId: number, reason: string) {
    const userId = getCurrentUserId();
    if (!userId) throw new Error('Autoria autenticada obrigatória');
    if (!reason?.trim()) throw new Error('Informe o motivo do cancelamento');
    const clinicId = getCurrentClinicId();
    if (!clinicId) throw new Error('Autoria autenticada obrigatória');
    return prisma.$transaction(async (tx: any) => {
      // Na fila do estabelecimento: dois cliques em Cancelar não devolvem o estoque em dobro.
      await lockClinicCash(tx, clinicId);
      const sale = await tx.sale.findFirst({ where: { id: saleId }, include: { items: true, cashSession: { select: { status: true } } } });
      if (!sale) throw new Error('Venda não encontrada');
      if (sale.status === 'CANCELLED') return sale;
      if (sale.cashSession?.status === 'CLOSED') throw new Error('O caixa desta venda já foi fechado. Registre a devolução como despesa no Financeiro.');
      // Venda de pacote: cancelar a venda encerra o contrato, desde que nenhuma sessão tenha sido usada.
      const contract = await tx.packageContract.findFirst({ where: { saleId: sale.id } });
      if (contract) {
        const used = await tx.packageSession.count({ where: { contractId: contract.id, reversedAt: null } });
        if (used > 0) throw new Error('Este pacote já teve sessões usadas; estorne as sessões antes de cancelar a venda.');
        const closed = await tx.packageContract.updateMany({ where: { id: contract.id, status: 'ACTIVE', remainingSessions: contract.totalSessions }, data: { status: 'CANCELLED', remainingSessions: 0 } });
        // Condicional no saldo cheio: um consumo que entre ao mesmo tempo faz o cancelamento falhar.
        if (closed.count !== 1) throw new Error('Pacote em uso ou inativo; confira o contrato antes de cancelar a venda.');
      }
      for (const item of sale.items) {
        if (item.productId) await tx.product.updateMany({ where: { id: item.productId }, data: { quantity: { increment: item.quantity } } });
      }
      const movements = await tx.stockMovement.findMany({ where: { type: 'SALE', idempotencyKey: { startsWith: `sale:${sale.id}:` } } });
      for (const movement of movements) {
        await tx.productLot.update({ where: { id: movement.lotId }, data: { quantity: { increment: movement.quantity } } });
        await tx.stockMovement.create({ data: { productId: movement.productId, lotId: movement.lotId, type: 'RETURN', quantity: movement.quantity, reason: `Cancelamento venda #${sale.number}: ${reason.trim()}`, idempotencyKey: `cancel:${movement.idempotencyKey}`, authorizedByUserId: userId } });
      }
      return tx.sale.update({ where: { id: saleId }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason.trim() }, include: { items: true, payments: true } });
    });
  }

  static list(params: { from?: string; to?: string } = {}) {
    const createdAt: Record<string, Date> = {};
    if (params.from) createdAt.gte = new Date(`${params.from}T00:00:00.000-03:00`);
    if (params.to) createdAt.lte = new Date(`${params.to}T23:59:59.999-03:00`);
    return (prisma.sale as any).findMany({
      where: Object.keys(createdAt).length ? { createdAt } : {},
      include: { items: true, payments: true, resultCenter: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  static getById(id: number) {
    return (prisma.sale as any).findFirst({ where: { id }, include: { items: true, payments: true, resultCenter: true } });
  }
}
