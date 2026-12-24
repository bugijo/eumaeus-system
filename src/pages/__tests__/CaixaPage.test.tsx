import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CaixaPage from '../CaixaPage';
import { useProducts } from '../../api/productApi';
import { useResultCenters } from '../../api/financialApi';
import { saleApi, useCancelSale, useChargeableServices, useCreateSale, useSales } from '../../api/saleApi';

vi.mock('@/api/userApi', async (importOriginal) => ({ ...(await importOriginal<any>()), useMyAccess: () => ({ data: undefined }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/barcode/CameraBarcodeScanner', () => ({ default: () => null }));
vi.mock('../../api/productApi', () => ({ useProducts: vi.fn() }));
vi.mock('../../api/financialApi', () => ({ useResultCenters: vi.fn() }));
const cashState: { data: any } = { data: null };
const OPEN_SESSION = { id: 1, status: 'OPEN', openedAt: new Date().toISOString(), openedBy: 'Ana', closedAt: null, closedBy: null, countedCash: null, difference: null, closingNote: null, movements: [],
  summary: { salesCount: 0, cancelledCount: 0, salesTotal: '0.00', byMethod: {}, suprimentos: '0.00', sangrias: '0.00', opening: '100.00', expectedCash: '100.00' } };
vi.mock('@/api/cashApi', () => ({
  useCurrentCash: () => ({ data: cashState.data, isLoading: false, isError: false }),
  useCashHistory: () => ({ data: [] }),
  useOpenCash: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCashMovement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCloseCash: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('../../api/saleApi', () => ({
  saleApi: { byBarcode: vi.fn() },
  useSales: vi.fn(),
  useChargeableServices: vi.fn(),
  useCreateSale: vi.fn(),
  useCancelSale: vi.fn(),
}));

const racao = { id: 1, name: 'Ração Premium 1kg', supplier: '', quantity: 10, costPrice: 30, salePrice: 49.9, barcode: '7891000100103', expirationDate: '' };
const petisco = { id: 2, name: 'Petisco Bifinho', supplier: '', quantity: 1, costPrice: 5, salePrice: 9.5, barcode: '7891000200200', expirationDate: '' };

const banhoThor = { serviceId: 21, name: 'Banho G', price: 150, basePrice: 90, appointmentId: 8, appointmentDate: '2026-12-24T13:00:00.000Z', appointmentStatus: 'COMPLETED', petName: 'Thor', tutorId: 2, tutorName: 'Ana Tutora' };

describe('Caixa (PDV)', () => {
  const mutateAsync = vi.fn();

  beforeEach(() => {
    vi.mocked(useProducts).mockReturnValue({ data: [racao, petisco], isLoading: false } as any);
    cashState.data = OPEN_SESSION;
    vi.mocked(useResultCenters).mockReturnValue({ data: [] } as any);
    vi.mocked(useSales).mockReturnValue({ data: [] } as any);
    vi.mocked(useChargeableServices).mockReturnValue({ data: [banhoThor], isLoading: false } as any);
    vi.mocked(useCancelSale).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as any);
    mutateAsync.mockResolvedValue({ id: 9, number: 1, createdAt: new Date().toISOString(), status: 'COMPLETED', subtotal: '99.80', discount: '0', total: '99.80', change: '0.20', items: [], payments: [] });
    vi.mocked(useCreateSale).mockReturnValue({ mutateAsync, isPending: false } as any);
  });

  it('adiciona ao carrinho ao bipar o código (leitor USB = digitar + Enter) e soma o total', async () => {
    const user = userEvent.setup();
    render(<CaixaPage />);
    const scan = screen.getByLabelText('Código de barras ou nome do produto');
    await user.type(scan, '7891000100103{enter}');
    await user.type(scan, '7891000100103{enter}');
    expect(screen.getByText('Ração Premium 1kg')).toBeInTheDocument();
    expect(screen.getByText('Carrinho (2 itens)')).toBeInTheDocument();
    expect(screen.getAllByText(/99,80/).length).toBeGreaterThan(0);
    expect(saleApi.byBarcode).not.toHaveBeenCalled();
  });

  it('não deixa passar do estoque disponível', async () => {
    const user = userEvent.setup();
    render(<CaixaPage />);
    const scan = screen.getByLabelText('Código de barras ou nome do produto');
    await user.type(scan, '7891000200200{enter}');
    await user.type(scan, '7891000200200{enter}');
    expect(screen.getByText('Carrinho (1 itens)')).toBeInTheDocument();
  });

  it('finaliza com dinheiro e envia itens, pagamento e chave de idempotência', async () => {
    const user = userEvent.setup();
    render(<CaixaPage />);
    await user.type(screen.getByLabelText('Código de barras ou nome do produto'), '7891000100103{enter}');
    await user.click(screen.getByRole('button', { name: /Dinheiro/ }));
    const cash = screen.getByLabelText('Valor em Dinheiro');
    await user.clear(cash);
    await user.type(cash, '50');
    expect(screen.getByText('Troco')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Finalizar venda/ }));
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ productId: 1, quantity: 1, unitPrice: 49.9 }],
      payments: [{ method: 'DINHEIRO', amount: 50 }],
      idempotencyKey: expect.any(String),
    }));
  });
  it('cobra um atendimento junto com produto: envia serviceId sem preço e soma o valor do agendamento', async () => {
    const user = userEvent.setup();
    render(<CaixaPage />);
    expect(screen.getByText('Banho G — Thor')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cobrar' }));
    await user.type(screen.getByLabelText('Código de barras ou nome do produto'), '7891000100103{enter}');
    expect(screen.getByText('Carrinho (2 itens)')).toBeInTheDocument();
    expect(screen.getByText('Nenhum atendimento pendente de cobrança.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /PIX/ }));
    await user.click(screen.getByRole('button', { name: /Finalizar venda/ }));
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ productId: 1, quantity: 1, unitPrice: 49.9 }, { serviceId: 21, quantity: 1 }],
      payments: [{ method: 'PIX', amount: 199.9 }],
    }));
  });

  it('sem caixa aberto, pede a abertura e esconde a venda', () => {
    cashState.data = null;
    render(<CaixaPage />);
    expect(screen.getByLabelText('Troco inicial (R$)')).toBeInTheDocument();
    expect(screen.queryByLabelText('Código de barras ou nome do produto')).not.toBeInTheDocument();
  });

  it('com caixa aberto, mostra quem abriu e o dinheiro esperado', () => {
    render(<CaixaPage />);
    expect(screen.getByText(/por Ana/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fechar caixa/ })).toBeInTheDocument();
  });
});
