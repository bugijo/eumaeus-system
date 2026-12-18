import { z } from 'zod';
import { isValidCpf, normalizeCpf } from '../lib/tutorContact';

const tutorBaseSchema = z.object({
  name: z.string()
    .min(2, 'Nome deve ter pelo menos 2 caracteres')
    .max(100, 'Nome deve ter no máximo 100 caracteres'),
  // Vazio só é aceito com "Tutor não tem e-mail" marcado (ver superRefine).
  email: z.string()
    .max(255, 'Email deve ter no máximo 255 caracteres'),
  noEmail: z.boolean().optional(),
  phone: z.string()
    .regex(/^\(?\d{2}\)?[\s-]?\d{4,5}[\s-]?\d{4}$/, 'Telefone inválido (ex: (11) 99999-9999)')
    .transform(val => val.replace(/\D/g, '')), // Remove caracteres não numéricos
  cpf: z.string()
    .optional()
    .or(z.literal(''))
    .refine(val => !val || isValidCpf(val), 'CPF inválido')
    .transform(val => normalizeCpf(val)),
  address: z.string()
    .max(500, 'Endereço deve ter no máximo 500 caracteres')
    .optional()
    .or(z.literal(''))
});

export const tutorSchema = tutorBaseSchema.superRefine((data, ctx) => {
  if (data.noEmail) return;
  if (!z.string().email().safeParse(data.email).success) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['email'], message: 'Email inválido' });
  }
});

export const tutorUpdateSchema = tutorBaseSchema.partial();

export type TutorFormData = z.infer<typeof tutorSchema>;
export type TutorUpdateData = z.infer<typeof tutorUpdateSchema>;

// Schema para busca/filtros
export const tutorSearchSchema = z.object({
  search: z.string().optional(),
  page: z.number().min(1).default(1),
  limit: z.number().min(1).max(100).default(10)
});

export type TutorSearchParams = z.infer<typeof tutorSearchSchema>;