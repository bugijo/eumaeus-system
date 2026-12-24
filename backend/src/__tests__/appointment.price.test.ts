import { prisma } from '../lib/prisma';
import { AppointmentService } from '../services/appointment.service';

const db = prisma as any;
const when = new Date('2026-12-28T10:00:00');
const appt = (over: Record<string, unknown> = {}) => ({ id: 8, petId: 3, tutorId: 2, appointmentDate: when, status: 'SCHEDULED', createdAt: when, updatedAt: when, pet: { id: 3, name: 'Rex' }, tutor: { id: 2, name: 'Ana' }, services: [], invoice: null, ...over });
const catalog = (over: Record<string, unknown> = {}) => ({ id: 4, clinicId: 1, name: 'Banho G', description: null, durationMinutes: 50, price: 90, category: 'BANHO_TOSA', active: true, priceVariable: true, ...over });

describe('preço "a partir de" no agendamento', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.pet.findFirst.mockResolvedValue({ id: 3, tutorId: 2 });
    db.tutor.findFirst.mockResolvedValue({ id: 2 });
    db.appointment.create.mockResolvedValue(appt());
    db.communicationOutbox.findFirst.mockResolvedValue(null);
    db.communicationOutbox.create.mockResolvedValue({ id: 1 });
  });

  const create = (servicePrice?: unknown) => AppointmentService.createAppointment({ petId: 3, tutorId: 2, date: '2026-12-28', time: '10:00', serviceType: 'Banho G', servicePrice });

  it('serviço variável usa o valor informado e guarda o mínimo', async () => {
    db.catalogService.findFirst.mockResolvedValue(catalog());
    const result = await create('150,00');
    expect(db.service.create).toHaveBeenCalledWith({ data: expect.objectContaining({ price: 150, basePrice: 90 }) });
    expect(result).toEqual(expect.objectContaining({ servicePrice: 150, serviceBasePrice: 90, servicePriceVariable: true }));
  });

  it('serviço variável sem valor informado começa pelo mínimo', async () => {
    db.catalogService.findFirst.mockResolvedValue(catalog());
    await create();
    expect(db.service.create).toHaveBeenCalledWith({ data: expect.objectContaining({ price: 90, basePrice: 90 }) });
  });

  it('serviço de preço fixo ignora valor enviado', async () => {
    db.catalogService.findFirst.mockResolvedValue(catalog({ priceVariable: false, price: 55 }));
    await create(10);
    expect(db.service.create).toHaveBeenCalledWith({ data: expect.objectContaining({ price: 55, basePrice: null }) });
  });

  it('recusa valor negativo', async () => {
    db.catalogService.findFirst.mockResolvedValue(catalog());
    await expect(create(-5)).rejects.toThrow('Valor do serviço inválido');
  });

  describe('ajuste depois de agendado', () => {
    const current = (over: Record<string, unknown> = {}) => ({ invoice: null, services: [{ id: 21, price: 90, basePrice: 90 }], ...over });
    beforeEach(() => {
      db.appointment.update.mockResolvedValue(appt({ services: [{ name: 'Banho G', price: 150, basePrice: 90 }] }));
    });

    it('ajusta o valor sem remarcar nem cancelar lembretes quando a data é a mesma', async () => {
      db.appointment.findFirst.mockResolvedValueOnce(current()).mockResolvedValueOnce({ appointmentDate: when, status: 'SCHEDULED' });
      const result = await AppointmentService.updateAppointment(8, { date: '2026-12-28', time: '10:00', servicePrice: 150 } as any);
      expect(db.service.update).toHaveBeenCalledWith({ where: { id: 21 }, data: { price: 150 } });
      expect(db.communicationOutbox.updateMany).not.toHaveBeenCalled();
      expect(db.communicationOutbox.create).not.toHaveBeenCalled();
      expect(result).toEqual(expect.objectContaining({ servicePrice: 150, serviceBasePrice: 90 }));
    });

    it('não muda depois que a fatura foi gerada', async () => {
      db.appointment.findFirst.mockResolvedValueOnce(current({ invoice: { id: 7 } }));
      await expect(AppointmentService.updateAppointment(8, { servicePrice: 150 } as any)).rejects.toThrow('fatura');
      expect(db.service.update).not.toHaveBeenCalled();
    });

    it('não muda serviço de preço fixo', async () => {
      db.appointment.findFirst.mockResolvedValueOnce(current({ services: [{ id: 21, price: 55, basePrice: null }] }));
      await expect(AppointmentService.updateAppointment(8, { servicePrice: 70 } as any)).rejects.toThrow('preço fixo');
    });

    it('remarcação de verdade continua cancelando e reenfileirando lembretes', async () => {
      db.appointment.findFirst.mockResolvedValueOnce({ appointmentDate: when, status: 'SCHEDULED' });
      await AppointmentService.updateAppointment(8, { date: '2026-12-29', time: '10:00' } as any);
      expect(db.communicationOutbox.updateMany).toHaveBeenCalled();
    });
  });
});
