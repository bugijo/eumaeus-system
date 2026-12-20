import { describe, expect, it } from 'vitest';
import { checkRequest } from '../src/policy.js';

describe('trava da eumaeus_api', () => {
  it('GET é livre dentro de /api', () => {
    expect(checkRequest('GET', '/api/inventory/movements', false)).toEqual({ allowed: true });
    expect(checkRequest('GET', 'api/products/', false)).toEqual({ allowed: true });
  });

  it('bloqueia login, cadastro de clínica, portal, troca de senha e caminhos fora da API', () => {
    for (const path of ['/api/auth/login', '/api/signup/checkout', '/api/portal/my-pets', '/api/users/me/password', '/webhooks/mercadopago', '/api/../x', '/api/tutors?x=1']) {
      expect(checkRequest('POST', path, true).allowed).toBe(false);
    }
  });

  it('exclusão e ações sensíveis pedem confirmação', () => {
    const cases: [any, string][] = [
      ['DELETE', '/api/tutors/5'], ['POST', '/api/cash/close'], ['POST', '/api/sales/3/cancel'],
      ['POST', '/api/invoices/2/issue-nfe'], ['POST', '/api/users'], ['PATCH', '/api/users/4'],
      ['PUT', '/api/settings/notifications'], ['POST', '/api/inventory/adjustments'],
      ['POST', '/api/sales'], ['POST', '/api/cash/open'], ['POST', '/api/cash/movements'],
      ['POST', '/api/financial/expenses'], ['POST', '/api/packages/4/purchases'],
      ['POST', '/api/invoices/from-appointment/9'], ['POST', '/api/inventory/changes'],
      ['POST', '/api/inventory/losses'], ['POST', '/api/packages/contracts/2/consume'],
    ];
    for (const [method, path] of cases) {
      const blocked = checkRequest(method, path, false);
      expect(blocked).toMatchObject({ allowed: false, needsConfirmation: true });
      expect(checkRequest(method, path, true)).toEqual({ allowed: true });
    }
  });

  it('cadastros comuns passam sem confirmação', () => {
    expect(checkRequest('POST', '/api/inventory/receipts', false)).toEqual({ allowed: true });
    expect(checkRequest('POST', '/api/vaccinations/pets/3', false)).toEqual({ allowed: true });
  });
});
