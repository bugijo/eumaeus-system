import { prisma } from '../lib/prisma';
import { ServiceCategory, ServiceType } from '../models/service.model';
import { getCurrentClinicId } from '../tenantContext';

type CatalogInput = {
  name: string;
  description?: string;
  duration: number;
  price: number;
  category: string;
  active?: boolean;
  priceVariable?: boolean;
};

const toServiceType = (service: {
  id: number;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: unknown;
  category: string;
  active: boolean;
  priceVariable?: boolean;
}): ServiceType => ({
  id: service.id,
  name: service.name,
  description: service.description ?? undefined,
  duration: service.durationMinutes,
  price: Number(service.price),
  category: service.category,
  active: service.active,
  priceVariable: service.priceVariable ?? false,
});

export class ServiceService {
  static async getAllServices(): Promise<ServiceType[]> {
    const services = await prisma.catalogService.findMany({ where: { active: true }, orderBy: [{ category: 'asc' }, { name: 'asc' }] });
    return services.map(toServiceType);
  }

  static async getServicesByCategory(): Promise<ServiceCategory[]> {
    const services = await this.getAllServices();
    return [...new Set(services.map(service => service.category))].map(name => ({ name, services: services.filter(service => service.category === name) }));
  }

  static async getServiceById(id: number): Promise<ServiceType | null> {
    const service = await prisma.catalogService.findFirst({ where: { id, active: true } });
    return service ? toServiceType(service) : null;
  }

  static async getServiceByName(name: string): Promise<ServiceType | null> {
    const service = await prisma.catalogService.findFirst({ where: { name: name.trim(), active: true } });
    return service ? toServiceType(service) : null;
  }

  static async getServicesByCategoryName(category: string): Promise<ServiceType[]> {
    const services = await prisma.catalogService.findMany({ where: { category, active: true }, orderBy: { name: 'asc' } });
    return services.map(toServiceType);
  }

  static async searchServices(query: string): Promise<ServiceType[]> {
    const services = await prisma.catalogService.findMany({
      where: { active: true, OR: [
        { name: { contains: query, mode: 'insensitive' } },
        { description: { contains: query, mode: 'insensitive' } },
        { category: { contains: query, mode: 'insensitive' } },
      ] },
      orderBy: { name: 'asc' },
    });
    return services.map(toServiceType);
  }

  static async createService(data: CatalogInput): Promise<ServiceType> {
    if (!Number.isInteger(data.duration) || data.duration <= 0 || !Number.isFinite(data.price) || data.price < 0) {
      throw new Error('Preço e duração do serviço são inválidos');
    }
    const name = data.name.trim();
    if (!name) throw new Error('Informe o nome do serviço');
    const existing = await prisma.catalogService.findFirst({ where: { name } });
    if (existing?.active) throw new Error('Já existe um serviço com esse nome');
    const values = { name, description: data.description?.trim() || null, durationMinutes: data.duration, price: data.price, category: data.category.trim(), active: data.active ?? true, priceVariable: data.priceVariable ?? false };
    // Um serviço removido continua no banco (histórico); recriar com o mesmo nome o reativa.
    const service = existing
      ? await prisma.catalogService.update({ where: { id: existing.id }, data: values })
      : await prisma.catalogService.create({
        data: { clinicId: getCurrentClinicId() ?? (() => { throw new Error('Contexto da clínica ausente'); })(), ...values },
      });
    return toServiceType(service);
  }

  static async updateService(id: number, data: Partial<CatalogInput>): Promise<ServiceType | null> {
    const current = await prisma.catalogService.findFirst({ where: { id } });
    if (!current) return null;
    if (data.duration !== undefined && (!Number.isInteger(data.duration) || data.duration <= 0)) {
      throw new Error('Duração do serviço é inválida');
    }
    if (data.price !== undefined && (!Number.isFinite(data.price) || data.price < 0)) {
      throw new Error('Preço do serviço é inválido');
    }
    if (data.name !== undefined) {
      const name = data.name.trim();
      if (!name) throw new Error('Informe o nome do serviço');
      const clash = await prisma.catalogService.findFirst({ where: { name, NOT: { id } } });
      if (clash?.active) throw new Error('Já existe um serviço com esse nome');
      // O nome é único por clínica: libera o nome de um serviço removido antes de reaproveitá-lo.
      if (clash) await prisma.catalogService.update({ where: { id: clash.id }, data: { name: `${clash.name} (removido ${clash.id})` } });
    }
    const service = await prisma.catalogService.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
        ...(data.duration !== undefined ? { durationMinutes: data.duration } : {}),
        ...(data.price !== undefined ? { price: data.price } : {}),
        ...(data.category !== undefined ? { category: data.category.trim() } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
        ...(data.priceVariable !== undefined ? { priceVariable: data.priceVariable } : {}),
      },
    });
    return toServiceType(service);
  }

  /** Remove do catálogo sem apagar: agendamentos, pacotes e notas antigas continuam apontando para ele. */
  static async deactivateService(id: number): Promise<boolean> {
    const current = await prisma.catalogService.findFirst({ where: { id, active: true } });
    if (!current) return false;
    await prisma.catalogService.update({ where: { id }, data: { active: false } });
    return true;
  }
}
