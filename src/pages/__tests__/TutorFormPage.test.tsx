import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const create = vi.fn();
const update = vi.fn();
const findById = vi.fn();

vi.mock('@/services/tutorService', () => ({
  TutorService: {
    create: (...args: unknown[]) => create(...args),
    update: (...args: unknown[]) => update(...args),
    findById: (...args: unknown[]) => findById(...args),
  },
}));
vi.mock('../../services/tutorService', () => ({
  TutorService: {
    create: (...args: unknown[]) => create(...args),
    update: (...args: unknown[]) => update(...args),
    findById: (...args: unknown[]) => findById(...args),
  },
}));

import TutorFormPage from '../TutorFormPage';

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/tutores/novo" element={<TutorFormPage />} />
          <Route path="/tutores/editar/:id" element={<TutorFormPage />} />
          <Route path="/tutores" element={<p>Lista de tutores</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe('TutorFormPage', () => {
  beforeEach(() => {
    create.mockReset().mockResolvedValue({ id: 1 });
    update.mockReset().mockResolvedValue({ id: 7 });
    findById.mockReset();
  });

  it('cadastra tutor sem e-mail, com CPF só em dígitos', async () => {
    renderAt('/tutores/novo');
    fireEvent.change(screen.getByLabelText(/Nome Completo/), { target: { value: 'Maria Teste' } });
    fireEvent.click(screen.getByLabelText(/Tutor não tem e-mail/));
    fireEvent.change(screen.getByLabelText(/Telefone/), { target: { value: '(16) 99999-0000' } });
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Tutor/ }));

    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).toMatchObject({ name: 'Maria Teste', email: '', noEmail: true, cpf: '52998224725', phone: '16999990000' });
  });

  it('recusa CPF com dígito verificador errado', async () => {
    renderAt('/tutores/novo');
    fireEvent.change(screen.getByLabelText(/Nome Completo/), { target: { value: 'Maria Teste' } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'maria@exemplo.com' } });
    fireEvent.change(screen.getByLabelText(/Telefone/), { target: { value: '(16) 99999-0000' } });
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '529.982.247-24' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Tutor/ }));

    expect(await screen.findByText('CPF inválido')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it('exige e-mail quando a caixa não está marcada', async () => {
    renderAt('/tutores/novo');
    fireEvent.change(screen.getByLabelText(/Nome Completo/), { target: { value: 'Maria Teste' } });
    fireEvent.change(screen.getByLabelText(/Telefone/), { target: { value: '(16) 99999-0000' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Tutor/ }));

    expect(await screen.findByText('Email inválido')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it('edita tutor que já está sem e-mail', async () => {
    findById.mockResolvedValue({
      id: 7, name: 'João Teste', email: 'tutor-abc@sem-email.invalid', phone: '16999990000', cpf: '52998224725', address: '',
    });
    renderAt('/tutores/editar/7');

    const box = (await screen.findByLabelText(/Tutor não tem e-mail/)) as HTMLInputElement;
    await waitFor(() => expect(box.checked).toBe(true));
    expect((screen.getByLabelText('CPF') as HTMLInputElement).value).toBe('529.982.247-25');
    fireEvent.click(screen.getByRole('button', { name: /Atualizar Tutor/ }));

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0]).toEqual([7, expect.objectContaining({ email: '', noEmail: true, cpf: '52998224725' })]);
  });
});
