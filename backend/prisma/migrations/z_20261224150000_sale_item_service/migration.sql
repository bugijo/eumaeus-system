-- Cobrança no caixa do serviço de um agendamento.
ALTER TABLE "SaleItem" ADD COLUMN IF NOT EXISTS "serviceId" INTEGER;
CREATE INDEX IF NOT EXISTS "SaleItem_serviceId_idx" ON "SaleItem"("serviceId");
DO $$ BEGIN
  ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_serviceId_fkey"
    FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
