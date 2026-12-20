-- Uma sessão de login por aparelho (refresh token guardado como hash).
CREATE TABLE IF NOT EXISTS "AuthSession" (
    "id" SERIAL NOT NULL,
    "authProfileId" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AuthSession_tokenHash_key" ON "AuthSession"("tokenHash");
CREATE INDEX IF NOT EXISTS "AuthSession_authProfileId_createdAt_idx" ON "AuthSession"("authProfileId", "createdAt");
DO $$ BEGIN
  ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_authProfileId_fkey"
    FOREIGN KEY ("authProfileId") REFERENCES "AuthProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
