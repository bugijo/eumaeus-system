import { ProductService, isLowStock } from '../services/product.service';

describe('estoque baixo', () => {
  afterEach(() => jest.restoreAllMocks());

  it('usa até 10 unidades como limite, igual à tela', () => {
    expect(isLowStock(10, 'Medicamento')).toBe(true);
    expect(isLowStock(11, 'Medicamento')).toBe(false);
    expect(isLowStock(0, null)).toBe(true);
  });

  it('brinquedo nunca é estoque baixo', () => {
    expect(isLowStock(0, 'Brinquedo')).toBe(false);
    expect(isLowStock(3, 'Brinquedo')).toBe(false);
  });

  it('getStockStats não conta brinquedos no estoque baixo', async () => {
    const base = { costPrice: 1, expirationDate: null } as any;
    jest.spyOn(ProductService, 'getAllProducts').mockResolvedValue([
      { ...base, id: 1, quantity: 2, category: 'Brinquedo' },
      { ...base, id: 2, quantity: 10, category: 'Medicamento' },
      { ...base, id: 3, quantity: 50, category: 'Ração' },
    ] as any);

    const stats = await ProductService.getStockStats();

    expect(stats.totalItems).toBe(3);
    expect(stats.lowStockItems).toBe(1);
  });
});
