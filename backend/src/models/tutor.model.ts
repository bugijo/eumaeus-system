export interface Tutor {
  id: number;
  name: string;
  email: string;
  phone: string;
  cpf?: string | null;
  address: string | null;
  /** false quando o e-mail é o de substituição (tutor sem e-mail). */
  hasEmail?: boolean;
}