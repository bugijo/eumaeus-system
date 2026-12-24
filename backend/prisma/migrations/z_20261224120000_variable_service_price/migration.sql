-- Serviço com preço "a partir de" e o mínimo guardado em cada agendamento.
ALTER TABLE "CatalogService" ADD COLUMN IF NOT EXISTS "priceVariable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Service" ADD COLUMN IF NOT EXISTS "basePrice" DECIMAL(12,2);
