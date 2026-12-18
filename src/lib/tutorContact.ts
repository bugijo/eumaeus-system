// Espelha backend/src/lib/tutorContact.ts: CPF e e-mail de substituição do tutor.
export const PLACEHOLDER_EMAIL_DOMAIN = 'sem-email.invalid';

export const isPlaceholderEmail = (email: string | null | undefined): boolean =>
  typeof email === 'string' && email.trim().toLowerCase().endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`);

/** Texto para exibir: "Sem e-mail" no lugar do endereço de substituição. */
export const displayEmail = (email: string | null | undefined): string =>
  !email ? '' : isPlaceholderEmail(email) ? 'Sem e-mail' : email;

export const normalizeCpf = (value: unknown): string => String(value ?? '').replace(/\D/g, '');

export const isValidCpf = (value: unknown): boolean => {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(cpf[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
};

export const formatCpf = (value: unknown): string => {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11) return cpf;
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
};
