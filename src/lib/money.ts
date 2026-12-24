/** R$ 1.234,50 */
export const formatBRL = (value: number | string | null | undefined) =>
  `R$ ${Number(value ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Preço do catálogo como aparece na tela: "a partir de R$ 90,00" quando varia por animal. */
export const formatServicePrice = (service: { price: number | string; priceVariable?: boolean }) =>
  `${service.priceVariable ? 'a partir de ' : ''}${formatBRL(service.price)}`;
