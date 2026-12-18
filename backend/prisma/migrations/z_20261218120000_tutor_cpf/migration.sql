-- CPF do tutor (opcional, só dígitos). Usado em cobrança e no tomador da nota.
ALTER TABLE "Tutor" ADD COLUMN IF NOT EXISTS "cpf" TEXT;
CREATE INDEX IF NOT EXISTS "Tutor_clinicId_cpf_idx" ON "Tutor"("clinicId", "cpf");
