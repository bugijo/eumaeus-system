import { prisma } from '../lib/prisma';
import { runWithClinic } from '../tenantContext';
import { ServiceService } from '../services/service.service';

const row = (over: Record<string, unknown> = {}) => ({ id: 5, clinicId: 1, name: 'Banho P', description: null, durationMinutes: 40, price: 55, category: 'BANHO_TOSA', active: true, ...over });

describe('catálogo de serviços: editar e remover', () => {
  const db = prisma as any;
  beforeEach(() => {
    db.catalogService.findFirst.mockReset();
    db.catalogService.update.mockReset();
    db.catalogService.create.mockReset();
  });

  it('remove sem apagar: só marca como inativo', async () => {
    db.catalogService.findFirst.mockResolvedValue(row());
    db.catalogService.update.mockResolvedValue(row({ active: false }));
    await expect(runWithClinic(1, () => ServiceService.deactivateService(5))).resolves.toBe(true);
    expect(db.catalogService.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { active: false } });
    expect(db.catalogService.delete).not.toHaveBeenCalled();
  });

  it('remover serviço inexistente ou de outra clínica devolve false', async () => {
    db.catalogService.findFirst.mockResolvedValue(null);
    await expect(runWithClinic(1, () => ServiceService.deactivateService(99))).resolves.toBe(false);
    expect(db.catalogService.update).not.toHaveBeenCalled();
  });

  it('edita preço e nome', async () => {
    db.catalogService.findFirst.mockResolvedValueOnce(row()).mockResolvedValueOnce(null);
    db.catalogService.update.mockResolvedValue(row({ name: 'Banho pequeno', price: 60 }));
    const result = await runWithClinic(1, () => ServiceService.updateService(5, { name: ' Banho pequeno ', price: 60 }));
    expect(result).toEqual(expect.objectContaining({ name: 'Banho pequeno', price: 60 }));
    expect(db.catalogService.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 5 }, data: expect.objectContaining({ name: 'Banho pequeno', price: 60 }) }));
  });

  it('recusa renomear para o nome de outro serviço ativo', async () => {
    db.catalogService.findFirst.mockResolvedValueOnce(row()).mockResolvedValueOnce(row({ id: 6, name: 'Banho M' }));
    await expect(runWithClinic(1, () => ServiceService.updateService(5, { name: 'Banho M' }))).rejects.toThrow('Já existe');
    expect(db.catalogService.update).not.toHaveBeenCalled();
  });

  it('recusa preço negativo', async () => {
    db.catalogService.findFirst.mockResolvedValue(row());
    await expect(runWithClinic(1, () => ServiceService.updateService(5, { price: -1 }))).rejects.toThrow('Preço');
  });

  it('criar com o nome de um serviço removido o reativa', async () => {
    db.catalogService.findFirst.mockResolvedValue(row({ active: false }));
    db.catalogService.update.mockResolvedValue(row({ price: 70 }));
    await runWithClinic(1, () => ServiceService.createService({ name: 'Banho P', duration: 40, price: 70, category: 'BANHO_TOSA' }));
    expect(db.catalogService.create).not.toHaveBeenCalled();
    expect(db.catalogService.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 5 }, data: expect.objectContaining({ active: true, price: 70 }) }));
  });

  it('recusa criar com nome de serviço ativo', async () => {
    db.catalogService.findFirst.mockResolvedValue(row());
    await expect(runWithClinic(1, () => ServiceService.createService({ name: 'Banho P', duration: 40, price: 70, category: 'BANHO_TOSA' }))).rejects.toThrow('Já existe');
  });
});
