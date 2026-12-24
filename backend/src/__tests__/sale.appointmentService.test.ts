import { prisma } from '../lib/prisma';
import { runWithClinic, runWithUser } from '../tenantContext';
import { SaleService } from '../services/sale.service';
import { AppointmentService } from '../services/appointment.service';

const db = prisma as any;
const banho = (over: Record<string, unknown> = {}) => ({
  id: 21, name: 'Banho G', price: 150, basePrice: 90, resultCenterId: 9,
  appointment: { id: 8, status: 'COMPLETED', tutorId: 2, pet: { name: 'Thor' }, invoice: null },
  packageSessions: [], saleItems: [], ...over,
});

describe('cobrar no caixa o serviço do agendamento', () => {
  const originals: Record<string, unknown> = {};
  beforeAll(() => { for (const model of ['sale', 'cashSession', 'product']) originals[model] = db[model]; });
  afterAll(() => { for (const [model, value] of Object.entries(originals)) db[model] = value; });
  beforeEach(() => {
    db.sale = { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 1, number: 1, ...data })) };
    db.cashSession = { findFirst: jest.fn().mockResolvedValue({ id: 4 }) };
    db.product = { ...(originals.product as object), findMany: jest.fn().mockResolvedValue([{ id: 2, name: 'Ração', barcode: null, quantity: 10, price: 30, salePrice: 30, resultCenterId: null }]), updateMany: jest.fn().mockResolvedValue({ count: 1 }) };
    db.productLot = { ...(db.productLot || {}), findMany: jest.fn().mockResolvedValue([]) };
    db.service.findMany.mockReset();
  });

  const sell = (items: any[], amount: number, extra: Record<string, unknown> = {}) => runWithClinic(1, () => runWithUser(7, () => SaleService.create({
    items, payments: [{ method: 'PIX', amount }], idempotencyKey: `k-${Math.random()}`, ...extra,
  })));

  it('serviço primeiro e produto depois: total certo, sem baixa de estoque do serviço, centro e tutor do atendimento', async () => {
    db.service.findMany.mockResolvedValue([banho()]);
    await sell([{ serviceId: 21, quantity: 1 }, { productId: 2, quantity: 1 }], 180);
    const data = db.sale.create.mock.calls[0][0].data;
    expect(Number(data.total)).toBe(180);
    expect(data.resultCenterId).toBe(9); // produto sem centro: vale o do serviço
    expect(data.tutorId).toBe(2);
    expect(data.items.create).toEqual(expect.arrayContaining([expect.objectContaining({ serviceId: 21, description: 'Banho G — Thor', quantity: 1 })]));
    expect(db.product.updateMany).toHaveBeenCalledTimes(1);
  });

  it('só o serviço: centro de resultado vem do serviço', async () => {
    db.service.findMany.mockResolvedValue([banho()]);
    await sell([{ serviceId: 21, quantity: 1 }], 150);
    const data = db.sale.create.mock.calls[0][0].data;
    expect(data.resultCenterId).toBe(9);
    expect(db.product.findMany).not.toHaveBeenCalled();
  });

  it('ignora preço e quantidade enviados para o serviço', async () => {
    db.service.findMany.mockResolvedValue([banho()]);
    await expect(sell([{ serviceId: 21, quantity: 3, unitPrice: 1 }], 1)).rejects.toThrow('Pagamento insuficiente');
  });

  it('recusa cobrar de novo o que já está numa venda ativa', async () => {
    db.service.findMany.mockResolvedValue([banho({ saleItems: [{ id: 5 }] })]);
    await expect(sell([{ serviceId: 21, quantity: 1 }], 150)).rejects.toThrow('já foi cobrado');
    expect(db.sale.create).not.toHaveBeenCalled();
  });

  it('recusa com fatura gerada, agendamento cancelado ou coberto por pacote', async () => {
    db.service.findMany.mockResolvedValueOnce([banho({ appointment: { ...banho().appointment, invoice: { id: 3 } } })]);
    await expect(sell([{ serviceId: 21, quantity: 1 }], 150)).rejects.toThrow('fatura');
    db.service.findMany.mockResolvedValueOnce([banho({ appointment: { ...banho().appointment, status: 'CANCELLED' } })]);
    await expect(sell([{ serviceId: 21, quantity: 1 }], 150)).rejects.toThrow('cancelado');
    db.service.findMany.mockResolvedValueOnce([banho({ packageSessions: [{ id: 1 }] })]);
    await expect(sell([{ serviceId: 21, quantity: 1 }], 150)).rejects.toThrow('pacote');
  });

  it('a conferência só considera vendas não canceladas (venda cancelada libera o serviço)', async () => {
    db.service.findMany.mockResolvedValue([banho()]);
    await sell([{ serviceId: 21, quantity: 1 }], 150);
    const include = db.service.findMany.mock.calls[0][0].include;
    expect(include.saleItems.where).toEqual({ sale: { status: { not: 'CANCELLED' } } });
    expect(include.packageSessions.where).toEqual({ reversedAt: null });
  });

  it('atendimento inexistente ou de outra clínica é recusado', async () => {
    db.service.findMany.mockResolvedValue([]);
    await expect(sell([{ serviceId: 99, quantity: 1 }], 150)).rejects.toThrow('não encontrado');
  });
});

describe('valor travado depois de cobrado no caixa', () => {
  it('não deixa mudar o valor de serviço já cobrado', async () => {
    db.appointment.findFirst.mockResolvedValueOnce({ invoice: null, services: [{ id: 21, price: 150, basePrice: 90, saleItems: [{ id: 5 }] }] });
    db.service.update.mockReset();
    await expect(AppointmentService.updateAppointment(8, { servicePrice: 200 } as any)).rejects.toThrow('cobrado no caixa');
    expect(db.service.update).not.toHaveBeenCalled();
  });
});
