import { Appointment } from '../models/appointment.model';
import { prisma } from '../lib/prisma';
import {
  InvalidAppointmentStatusError,
  normalizeAppointmentStatus,
  requireAppointmentStatus,
} from '../utils/appointmentStatus';
import { ServiceService } from './service.service';
import { CommunicationService } from './communication.service';

/** Regra de negócio recusada (vira 400 com a mensagem para a tela). */
export class AppointmentRuleError extends Error {
  constructor(message: string) { super(message); this.name = 'AppointmentRuleError'; }
}

const parsePrice = (value: unknown): number | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  const price = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  if (!Number.isFinite(price) || price < 0) throw new AppointmentRuleError('Valor do serviço inválido');
  return Math.round(price * 100) / 100;
};

type PricedService = { price: unknown; basePrice?: unknown | null; saleItems?: unknown[] };
/** Valor cobrado, mínimo do catálogo e se o preço é variável, a partir do 1º serviço do agendamento. */
const priceSummary = (services?: PricedService[], invoice?: { id: number } | null) => {
  const first = services?.[0];
  return {
    servicePrice: first ? Number(first.price) : null,
    serviceBasePrice: first?.basePrice != null ? Number(first.basePrice) : null,
    servicePriceVariable: first?.basePrice != null,
    hasInvoice: !!invoice,
    // Cobrado no caixa (venda não cancelada): o valor também fica travado.
    serviceCharged: !!first?.saleItems?.length,
  };
};
const ACTIVE_SALE_ITEMS = { where: { sale: { status: { not: 'CANCELLED' } } }, select: { id: true } };

export class AppointmentService {
  static async getAllAppointments(): Promise<Appointment[]> {
    try {
      const appointments = await prisma.appointment.findMany({
        include: {
          pet: {
            select: {
              id: true,
              name: true
            }
          },
          tutor: {
            select: {
              id: true,
              name: true
            }
          },
          services: {
            select: {
              id: true,
              name: true,
              price: true,
              basePrice: true,
              catalogServiceId: true,
              saleItems: ACTIVE_SALE_ITEMS
            }
          },
          invoice: { select: { id: true } }
        },
        orderBy: {
          appointmentDate: 'asc'
        }
      });

      // Converter para o formato esperado pelo frontend
      return appointments.map(appointment => ({
        id: appointment.id,
        petId: appointment.petId,
        tutorId: appointment.tutorId,
        appointmentDate: appointment.appointmentDate,
        date: appointment.appointmentDate,
        time: appointment.appointmentDate.toTimeString().slice(0, 5),
        status: this.mapStatusForResponse(appointment.status),
        serviceType: appointment.services?.[0]?.name ?? null,
        services: appointment.services?.map(service => ({ id: service.id, name: service.name, price: Number(service.price), catalogServiceId: service.catalogServiceId })),
        ...priceSummary(appointment.services, appointment.invoice),
        createdAt: appointment.createdAt,
        updatedAt: appointment.updatedAt
      }));
    } catch (error) {
      console.error('Erro ao buscar agendamentos:', error);
      throw error;
    }
  }

  static async createAppointment(newAppointmentData: any): Promise<Appointment> {
    try {
      console.log('Recebido para criação de agendamento:', newAppointmentData);
      
      // Converter data e hora para DateTime
      const appointmentDateTime = new Date(`${newAppointmentData.date}T${newAppointmentData.time}:00`);

      const [pet, tutor] = await Promise.all([
        prisma.pet.findFirst({ where: { id: newAppointmentData.petId, deletedAt: null } }),
        prisma.tutor.findFirst({ where: { id: newAppointmentData.tutorId, deletedAt: null } }),
      ]);
      if (!pet || !tutor || pet.tutorId !== tutor.id) {
        throw new Error('Pet e tutor devem pertencer à mesma clínica e relação');
      }
      
      let createdServiceType: string | null = null;
      let createdPrice: number | null = null;
      let createdBasePrice: number | null = null;
      const createdAppointment = await prisma.$transaction(async (tx: any) => {
        const created = await tx.appointment.create({
          data: { petId: newAppointmentData.petId, tutorId: newAppointmentData.tutorId, appointmentDate: appointmentDateTime, date: appointmentDateTime, time: newAppointmentData.time, status: 'SCHEDULED', notes: newAppointmentData.notes || null },
          include: { pet: { select: { id: true, name: true } }, tutor: { select: { id: true, name: true } }, services: { select: { name: true, price: true } } },
        });
        if (newAppointmentData.serviceType) {
          const catalogService = await ServiceService.getServiceByName(newAppointmentData.serviceType);
          if (!catalogService) throw new Error('Serviço não encontrado no catálogo da clínica');
          createdServiceType = catalogService.name;
          // Preço fixo: sempre o do catálogo. Preço "a partir de": o valor informado (padrão: o mínimo).
          const requestedPrice = catalogService.priceVariable ? parsePrice(newAppointmentData.servicePrice) : undefined;
          createdPrice = requestedPrice ?? catalogService.price;
          createdBasePrice = catalogService.priceVariable ? catalogService.price : null;
          await tx.service.create({ data: { name: catalogService.name, price: createdPrice, basePrice: createdBasePrice, durationMinutes: catalogService.duration, category: catalogService.category, catalogServiceId: catalogService.id, appointmentId: created.id } });
        }
        await CommunicationService.enqueue(tx, { tutorId: created.tutorId, appointmentId: created.id, eventType: 'APPOINTMENT_CREATED', category: 'BASIC', payload: { appointmentId: created.id, appointmentDate: created.appointmentDate.toISOString() }, dedupeKey: `appointment:${created.id}:created` });
        return created;
      });
      
      console.log('Agendamento criado no banco:', createdAppointment);
      
      // Retornar no formato esperado
      return {
        id: createdAppointment.id,
        petId: createdAppointment.petId,
        tutorId: createdAppointment.tutorId,
        appointmentDate: createdAppointment.appointmentDate,
        date: createdAppointment.appointmentDate,
        time: createdAppointment.appointmentDate.toTimeString().slice(0, 5),
        status: this.mapStatusForResponse(createdAppointment.status),
        serviceType: createdServiceType ?? createdAppointment.services?.[0]?.name ?? null,
        ...(createdPrice !== null ? priceSummary([{ price: createdPrice, basePrice: createdBasePrice }], null) : {}),
        createdAt: createdAppointment.createdAt,
        updatedAt: createdAppointment.updatedAt
      };
    } catch (error) {
      console.error('Erro ao criar agendamento:', error);
      throw error;
    }
  }

  private static mapStatusForResponse(status: string): string {
    return normalizeAppointmentStatus(status) ?? status;
  }

  static async getAppointmentById(id: number): Promise<Appointment | null> {
    try {
      const appointment = await prisma.appointment.findUnique({
        where: { id },
        include: {
          pet: {
            select: {
              id: true,
              name: true
            }
          },
          tutor: {
            select: {
              id: true,
              name: true
            }
          },
          services: {
            select: {
              name: true,
              price: true,
              basePrice: true,
              saleItems: ACTIVE_SALE_ITEMS
            }
          },
          invoice: { select: { id: true } }
        }
      });

      if (!appointment) return null;

      return {
        id: appointment.id,
        petId: appointment.petId,
        tutorId: appointment.tutorId,
        appointmentDate: appointment.appointmentDate,
        date: appointment.appointmentDate,
        time: appointment.appointmentDate.toTimeString().slice(0, 5),
        status: this.mapStatusForResponse(appointment.status),
        serviceType: appointment.services?.[0]?.name ?? null,
        ...priceSummary(appointment.services, appointment.invoice),
        createdAt: appointment.createdAt,
        updatedAt: appointment.updatedAt
      };
    } catch (error) {
      console.error('Erro ao buscar agendamento por ID:', error);
      throw error;
    }
  }

  static async updateAppointment(id: number, updateData: Partial<Omit<Appointment, 'id'>>): Promise<Appointment | null> {
    try {
      const updatePayload: any = {};
      
      if (updateData.date && updateData.time) {
        updatePayload.appointmentDate = new Date(`${updateData.date}T${updateData.time}:00`);
      }
      
      if (updateData.status) {
        updatePayload.status = requireAppointmentStatus(updateData.status);
      }

      const newPrice = parsePrice((updateData as any).servicePrice);

      const updatedAppointment = await prisma.$transaction(async (tx: any) => {
        if (newPrice !== undefined) {
          const current = await tx.appointment.findFirst({ where: { id }, select: { invoice: { select: { id: true } }, services: { select: { id: true, price: true, basePrice: true, saleItems: ACTIVE_SALE_ITEMS }, orderBy: { id: 'asc' }, take: 1 } } });
          if (!current) return null;
          const service = current.services?.[0];
          if (service && Number(service.price) !== newPrice) {
            if (current.invoice) throw new AppointmentRuleError('A fatura deste agendamento já foi gerada; o valor não pode mais mudar');
            if (service.saleItems?.length) throw new AppointmentRuleError('Este atendimento já foi cobrado no caixa; o valor não pode mais mudar');
            if (service.basePrice == null) throw new AppointmentRuleError('Este serviço tem preço fixo no catálogo');
            await tx.service.update({ where: { id: service.id }, data: { price: newPrice } });
          }
        }
        // Reenviar a data igual (ex.: só ajustando o valor) não é remarcação: não mexe nos lembretes.
        const before = await tx.appointment.findFirst({ where: { id }, select: { appointmentDate: true, status: true } });
        if (before && updatePayload.appointmentDate && before.appointmentDate?.getTime?.() === updatePayload.appointmentDate.getTime()) delete updatePayload.appointmentDate;
        if (before && updatePayload.status && before.status === updatePayload.status) delete updatePayload.status;
        const scheduleChanged = Object.keys(updatePayload).length > 0;
        const updated = await tx.appointment.update({ where: { id }, data: updatePayload, include: { pet: { select: { id: true, name: true } }, tutor: { select: { id: true, name: true } }, services: { select: { name: true, price: true, basePrice: true, saleItems: ACTIVE_SALE_ITEMS }, orderBy: { id: 'asc' } }, invoice: { select: { id: true } } } });
        if (scheduleChanged) await CommunicationService.cancelForAppointmentTx(tx, id);
        if (updatePayload.appointmentDate) {
          await CommunicationService.enqueue(tx, { tutorId: updated.tutorId, appointmentId: id, eventType: 'APPOINTMENT_RESCHEDULED', category: 'BASIC', payload: { appointmentId: id, appointmentDate: updated.appointmentDate.toISOString() }, dedupeKey: `appointment:${id}:rescheduled:${updated.appointmentDate.toISOString()}` });
        }
        return updated;
      });
      if (!updatedAppointment) return null;

      return {
        id: updatedAppointment.id,
        petId: updatedAppointment.petId,
        tutorId: updatedAppointment.tutorId,
        appointmentDate: updatedAppointment.appointmentDate,
        date: updatedAppointment.appointmentDate,
        time: updatedAppointment.appointmentDate.toTimeString().slice(0, 5),
        status: this.mapStatusForResponse(updatedAppointment.status),
        serviceType: updatedAppointment.services?.[0]?.name ?? null,
        ...priceSummary(updatedAppointment.services, updatedAppointment.invoice),
        createdAt: updatedAppointment.createdAt,
        updatedAt: updatedAppointment.updatedAt
      };
    } catch (error: any) {
      if (!(error instanceof InvalidAppointmentStatusError)) {
        console.error('Erro ao atualizar agendamento:', error);
      }
      if (error?.code === 'P2025') {
        return null; // Registro não encontrado
      }
      throw error;
    }
  }

  static async deleteAppointment(id: number): Promise<boolean> {
    try {
      console.log(`Deletando agendamento ${id}`);
      
      // Primeiro deletar os serviços associados
      await prisma.service.deleteMany({
        where: { appointmentId: id }
      });
      
      // Depois deletar o agendamento
      await prisma.appointment.delete({
        where: { id }
      });
      
      return true;
    } catch (error: any) {
      console.error('Erro ao deletar agendamento:', error);
      if (error?.code === 'P2025') {
        return false; // Registro não encontrado
      }
      throw error;
    }
  }

  static async updateAppointmentStatus(id: number, status: string): Promise<Appointment | null> {
    try {
      const prismaStatus = requireAppointmentStatus(status);
      
      const updatedAppointment = await prisma.$transaction(async (tx: any) => {
        const updated = await tx.appointment.update({ where: { id }, data: { status: prismaStatus }, include: { pet: { select: { id: true, name: true } }, tutor: { select: { id: true, name: true } }, services: { select: { name: true, price: true } } } });
        await CommunicationService.cancelForAppointmentTx(tx, id);
        const eventByStatus: Record<string, { eventType: string; category: string }> = {
          ARRIVED: { eventType: 'APPOINTMENT_ARRIVED', category: 'TRACKING' },
          IN_PROGRESS: { eventType: 'APPOINTMENT_STARTED', category: 'TRACKING' },
          READY: { eventType: 'PET_READY', category: 'READY' },
          COMPLETED: { eventType: 'APPOINTMENT_COMPLETED', category: 'BASIC' },
        };
        const event = eventByStatus[prismaStatus];
        if (event) await CommunicationService.enqueue(tx, { tutorId: updated.tutorId, appointmentId: id, eventType: event.eventType, category: event.category, payload: { appointmentId: id, status: prismaStatus }, dedupeKey: `appointment:${id}:status:${prismaStatus}:${updated.updatedAt.toISOString()}` });
        return updated;
      });

      return {
        id: updatedAppointment.id,
        petId: updatedAppointment.petId,
        tutorId: updatedAppointment.tutorId,
        appointmentDate: updatedAppointment.appointmentDate,
        date: updatedAppointment.appointmentDate,
        time: updatedAppointment.appointmentDate.toTimeString().slice(0, 5),
        status: this.mapStatusForResponse(updatedAppointment.status),
        serviceType: updatedAppointment.services?.[0]?.name ?? null,
        createdAt: updatedAppointment.createdAt,
        updatedAt: updatedAppointment.updatedAt
      };
    } catch (error: any) {
      if (!(error instanceof InvalidAppointmentStatusError)) {
        console.error('Erro ao atualizar status do agendamento:', error);
      }
      if (error?.code === 'P2025') {
        return null; // Registro não encontrado
      }
      throw error;
    }
  }
}
