/** Limite de texto devolvido à IA por chamada, para não estourar o contexto. */
export const MAX_OUTPUT_CHARS = 30_000;

export const toText = (value: unknown, max = MAX_OUTPUT_CHARS): string => {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 1);
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n… (resposta cortada em ${max} caracteres de ${text.length}; use filtros ou paginação)`;
};

/** Normaliza para busca: minúsculas e sem acento. */
export const fold = (value: unknown): string =>
  String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const matches = (term: string | undefined, ...fields: unknown[]): boolean => {
  if (!term) return true;
  const needle = fold(term).trim();
  const digits = needle.replace(/\D/g, '');
  return fields.some((field) => {
    const hay = fold(field);
    if (hay.includes(needle)) return true;
    return digits.length >= 3 && hay.replace(/\D/g, '').includes(digits);
  });
};

/** Lista vinda da API em formatos variados: [..], {data: [..]}, {tutors: [..]}, {items: [..]}. */
export const asList = (value: unknown): any[] => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    for (const key of ['data', 'items', 'tutors', 'pets', 'appointments', 'products', 'results', 'sales']) {
      const inner = (value as any)[key];
      if (Array.isArray(inner)) return inner;
      if (inner && typeof inner === 'object') {
        const nested = asList(inner);
        if (nested.length) return nested;
      }
    }
  }
  return [];
};
