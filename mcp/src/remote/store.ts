import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { OAuthClientInformationFull } from '@modelcontextprotocol/sdk/shared/auth.js';

/** Conexão autorizada: um cliente de IA ligado a uma conta do Eumaeus. */
export interface Grant {
  id: string;
  clientId: string;
  clientName?: string;
  email: string;
  userName?: string;
  role?: string;
  /** Refresh token do Eumaeus, criptografado (Sealer). */
  sealedEumaeusRefresh: string;
  resource?: string;
  createdAt: number;
  lastUsedAt: number;
}

export interface RefreshRecord { grantId: string; clientId: string; expiresAt: number }

interface Data {
  clients: Record<string, OAuthClientInformationFull>;
  grants: Record<string, Grant>;
  /** hash do refresh token OAuth -> registro */
  refreshTokens: Record<string, RefreshRecord>;
}

/**
 * Armazenamento em arquivo JSON (escala de uma clínica). Grava de forma atômica (tmp + rename)
 * com permissão 600. Tokens OAuth só como hash; o refresh do Eumaeus só criptografado.
 */
export class JsonStore {
  private data: Data;
  private readonly file: string;

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = join(dir, 'oauth.json');
    try {
      this.data = JSON.parse(readFileSync(this.file, 'utf8'));
    } catch {
      this.data = { clients: {}, grants: {}, refreshTokens: {} };
    }
    this.data.clients ||= {};
    this.data.grants ||= {};
    this.data.refreshTokens ||= {};
    this.prune();
  }

  private persist(): void {
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  prune(now = Date.now()): void {
    for (const [hash, record] of Object.entries(this.data.refreshTokens)) {
      if (record.expiresAt < now || !this.data.grants[record.grantId]) delete this.data.refreshTokens[hash];
    }
    const used = new Set(Object.values(this.data.refreshTokens).map((r) => r.grantId));
    for (const id of Object.keys(this.data.grants)) if (!used.has(id)) delete this.data.grants[id];
  }

  clientCount(): number { return Object.keys(this.data.clients).length; }
  getClient(id: string) { return this.data.clients[id]; }
  saveClient(client: OAuthClientInformationFull) { this.data.clients[client.client_id] = client; this.persist(); }

  getGrant(id: string): Grant | undefined { return this.data.grants[id]; }
  saveGrant(grant: Grant) { this.data.grants[grant.id] = grant; this.persist(); }
  listGrants(): Grant[] { return Object.values(this.data.grants); }

  deleteGrant(id: string) {
    delete this.data.grants[id];
    for (const [hash, record] of Object.entries(this.data.refreshTokens)) if (record.grantId === id) delete this.data.refreshTokens[hash];
    this.persist();
  }

  getRefresh(hash: string): RefreshRecord | undefined { return this.data.refreshTokens[hash]; }
  saveRefresh(hash: string, record: RefreshRecord) { this.data.refreshTokens[hash] = record; this.persist(); }
  deleteRefresh(hash: string) { delete this.data.refreshTokens[hash]; this.persist(); }
}
