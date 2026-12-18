import { randomBytes } from 'crypto';

/**
 * Tutor sem e-mail: o banco exige e-mail único, então o sistema gera um endereço de
 * substituição num domínio reservado (.invalid, RFC 2606), que nunca recebe mensagens.
 * Quando o tutor informar um e-mail real (por exemplo, para o portal), basta editar o cadastro.
 */
export const PLACEHOLDER_EMAIL_DOMAIN = 'sem-email.invalid';

export const isPlaceholderEmail = (email: string | null | undefined): boolean =>
  typeof email === 'string' && email.trim().toLowerCase().endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`);

export const generatePlaceholderEmail = (): string =>
  `tutor-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}@${PLACEHOLDER_EMAIL_DOMAIN}`;

/** E-mail que pode receber mensagens: vazio para o endereço de substituição. */
export const deliverableEmail = (email: string | null | undefined): string =>
  email && !isPlaceholderEmail(email) ? email : '';

export const normalizeCpf = (value: unknown): string => String(value ?? '').replace(/\D/g, '');

/** CPF com 11 dígitos e dígitos verificadores corretos. Sequências repetidas são recusadas. */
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
