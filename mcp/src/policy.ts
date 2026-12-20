import type { HttpMethod } from './client.js';

/**
 * Regras da ferramenta genérica (eumaeus_api). O limite real de acesso é o cargo e as permissões
 * da conta na própria API; isto é uma segunda trava para a IA não fazer algo grave sem querer.
 */

// Nunca pela IA: login/sessão, cadastro de clínica, webhooks e troca da própria senha.
const BLOCKED: RegExp[] = [
  /^\/api\/auth(\/|$)/,
  /^\/api\/signup(\/|$)/,
  /^\/api\/portal(\/|$)/,
  /^\/api\/users\/me\/password$/,
];

// Exigem confirmar: true (ação difícil de desfazer, dinheiro, acesso de pessoas ou nota fiscal).
const SENSITIVE: RegExp[] = [
  /^\/api\/users(\/|$)/,
  /^\/api\/settings(\/|$)/,
  /^\/api\/cash(\/|$)/,
  /^\/api\/sales(\/|$)/,
  /^\/api\/inventory\/changes$/,
  /^\/api\/financial\/(expenses|centers|allocation-rules)(\/|$)/,
  /^\/api\/packages\/\d+\/purchases$/,
  /^\/api\/packages\/contracts\/\d+\/consume$/,
  /^\/api\/invoices(\/|$)/,
  /^\/api\/sales\/\d+\/cancel$/,
  /^\/api\/invoices\/\d+\/(issue-nfe|cancel-nfe|status|discounts)$/,
  /^\/api\/inventory\/(adjustments|losses)$/,
  /^\/api\/financial\/(accounting|payments|invoices)(\/|$)/,
  /^\/api\/packages\/sessions\/\d+\/reverse$/,
  /^\/api\/communication\//,
];

export type PolicyDecision =
  | { allowed: true }
  | { allowed: false; reason: string; needsConfirmation?: boolean };

export const normalizePath = (path: string): string => {
  const clean = path.trim().replace(/\/+$/, '');
  return clean.startsWith('/') ? clean : `/${clean}`;
};

export const checkRequest = (method: HttpMethod, rawPath: string, confirmed: boolean): PolicyDecision => {
  const path = normalizePath(rawPath);
  if (!/^\/api\/[a-z0-9\-/]*$/i.test(path) || path.includes('..')) {
    return { allowed: false, reason: 'Caminho inválido: use um caminho da API começando com /api/ (sem ?, use o campo query).' };
  }
  if (BLOCKED.some((rule) => rule.test(path))) {
    return { allowed: false, reason: `Bloqueado para a IA: ${path}. Faça isso pelo sistema.` };
  }
  if (method === 'GET') return { allowed: true };
  const sensitive = method === 'DELETE' || SENSITIVE.some((rule) => rule.test(path));
  if (sensitive && !confirmed) {
    return {
      allowed: false,
      needsConfirmation: true,
      reason: `${method} ${path} é uma ação sensível (exclusão, dinheiro, acesso ou nota fiscal). Mostre ao usuário o que vai ser feito e só repita com confirmar: true depois que ele aprovar.`,
    };
  }
  return { allowed: true };
};
