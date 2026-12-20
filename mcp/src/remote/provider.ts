import type { Response } from 'express';
import type { OAuthServerProvider, AuthorizationParams } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { OAuthRegisteredClientsStore } from '@modelcontextprotocol/sdk/server/auth/clients.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type { OAuthClientInformationFull, OAuthTokenRevocationRequest, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import { InvalidGrantError, InvalidRequestError, InvalidTokenError, ServerError } from '@modelcontextprotocol/sdk/server/auth/errors.js';
import { EumaeusClient, NeedLoginError } from '../client.js';
import type { SessionStore, StoredSession } from '../session.js';
import { MemorySessionStore } from '../session.js';
import { JsonStore, Grant } from './store.js';
import { Sealer, hashToken, randomToken } from './crypto.js';
import { renderLoginPage } from './loginPage.js';

export const SCOPE = 'eumaeus';
const ACCESS_TTL_MS = 60 * 60 * 1000;
const REFRESH_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const PENDING_TTL_MS = 10 * 60 * 1000;
const CODE_TTL_MS = 5 * 60 * 1000;
const MAX_CLIENTS = 500;
const MAX_ATTEMPTS_PER_PENDING = 5;
export const REMOTE_LOGIN_HINT = 'Desconecte e conecte de novo o conector do Eumaeus no app de IA.';

interface Pending { client: OAuthClientInformationFull; params: AuthorizationParams; expiresAt: number; attempts: number }
interface CodeRecord { grantId: string; clientId: string; params: AuthorizationParams; expiresAt: number }
interface AccessRecord { grantId: string; clientId: string; expiresAt: number; resource?: string }

const log = (event: string, data: Record<string, unknown> = {}) =>
  process.stderr.write(`${new Date().toISOString()} mcp-oauth ${event} ${JSON.stringify(data)}\n`);

/** Sessão do Eumaeus de uma conexão, guardada criptografada no grant. */
class GrantSessionStore implements SessionStore {
  constructor(private readonly provider: EumaeusOAuthProvider, private readonly grantId: string) {}
  async load(): Promise<StoredSession | null> {
    const grant = this.provider.store.getGrant(this.grantId);
    if (!grant) return null;
    return { apiUrl: this.provider.apiUrl, email: grant.email, refreshToken: this.provider.sealer.open(grant.sealedEumaeusRefresh), savedAt: '' };
  }
  async save(session: StoredSession): Promise<void> {
    const grant = this.provider.store.getGrant(this.grantId);
    if (grant) this.provider.store.saveGrant({ ...grant, sealedEumaeusRefresh: this.provider.sealer.seal(session.refreshToken) });
  }
  async clear(): Promise<void> {
    // A sessão do Eumaeus acabou (senha trocada, usuário desativado): derruba a conexão inteira.
    log('grant_lost', { grantId: this.grantId });
    this.provider.dropGrant(this.grantId);
  }
}

export interface ProviderOptions {
  store: JsonStore;
  sealer: Sealer;
  /** Endereço interno da API (ex.: http://api:3333). */
  apiUrl: string;
  /** Recurso protegido, ex.: https://eumaeus.com.br/mcp */
  resourceUrl: URL;
  fetchImpl?: typeof fetch;
}

export class EumaeusOAuthProvider implements OAuthServerProvider {
  readonly store: JsonStore;
  readonly sealer: Sealer;
  readonly apiUrl: string;
  private readonly resourceUrl: URL;
  private readonly fetchImpl: typeof fetch;
  private readonly pending = new Map<string, Pending>();
  private readonly codes = new Map<string, CodeRecord>();
  private readonly access = new Map<string, AccessRecord>();
  private readonly clients = new Map<string, EumaeusClient>();

  constructor(options: ProviderOptions) {
    this.store = options.store;
    this.sealer = options.sealer;
    this.apiUrl = options.apiUrl;
    this.resourceUrl = options.resourceUrl;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  get clientsStore(): OAuthRegisteredClientsStore {
    return {
      getClient: (id: string) => this.store.getClient(id),
      registerClient: (client: any) => {
        if (this.store.clientCount() >= MAX_CLIENTS) throw new ServerError('Limite de aplicativos registrados atingido');
        this.store.saveClient(client);
        log('client_registered', { clientId: client.client_id, name: client.client_name, redirectHosts: (client.redirect_uris || []).map((u: string) => { try { return new URL(u).host; } catch { return '?'; } }) });
        return client;
      },
    };
  }

  private sweep(now = Date.now()) {
    for (const [k, v] of this.pending) if (v.expiresAt < now) this.pending.delete(k);
    for (const [k, v] of this.codes) if (v.expiresAt < now) this.codes.delete(k);
    for (const [k, v] of this.access) if (v.expiresAt < now) this.access.delete(k);
  }

  private checkResource(resource?: URL | string) {
    if (!resource) return;
    const normalize = (u: string) => u.replace(/\/+$/, '');
    if (normalize(String(resource)) !== normalize(this.resourceUrl.href)) {
      throw new InvalidRequestError(`Recurso inválido: ${resource}`);
    }
  }

  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response): Promise<void> {
    this.sweep();
    if (!client.redirect_uris.includes(params.redirectUri)) throw new InvalidRequestError('redirect_uri não registrado');
    this.checkResource(params.resource);
    const pendingId = randomToken();
    this.pending.set(pendingId, { client, params, expiresAt: Date.now() + PENDING_TTL_MS, attempts: 0 });
    res.status(200).type('html').setHeader('Cache-Control', 'no-store').send(renderLoginPage({
      pendingId, clientName: client.client_name || 'Um aplicativo de IA', redirectHost: new URL(params.redirectUri).host,
    }));
  }

  /** POST do formulário. Devolve o destino do redirect ou o HTML com erro. */
  async completeLogin(pendingId: string, email: string, password: string, clientIp?: string): Promise<{ redirect: string } | { html: string; status: number }> {
    this.sweep();
    const pending = this.pending.get(pendingId);
    if (!pending) return { status: 400, html: '' };
    const page = (error: string) => renderLoginPage({ pendingId, clientName: pending.client.client_name || 'Um aplicativo de IA', redirectHost: new URL(pending.params.redirectUri).host, email, error });

    pending.attempts += 1;
    if (pending.attempts > MAX_ATTEMPTS_PER_PENDING) {
      this.pending.delete(pendingId);
      return { status: 429, html: '' };
    }

    const session = new MemorySessionStore();
    const eumaeus = new EumaeusClient(this.apiUrl, session, this.fetchImpl, REMOTE_LOGIN_HINT);
    let user: { name?: string; role?: string };
    try {
      user = await eumaeus.login(String(email).trim(), String(password), clientIp);
    } catch (error) {
      log('login_failed', { clientId: pending.client.client_id, ip: clientIp });
      return { status: 401, html: page((error as Error).message || 'Não foi possível entrar.') };
    }

    this.pending.delete(pendingId);
    const grant: Grant = {
      id: randomToken(16), clientId: pending.client.client_id, clientName: pending.client.client_name,
      email: String(email).trim(), userName: user.name, role: user.role,
      sealedEumaeusRefresh: this.sealer.seal(session.session!.refreshToken),
      resource: pending.params.resource?.toString(), createdAt: Date.now(), lastUsedAt: Date.now(),
    };
    this.store.saveGrant(grant);
    const code = randomToken();
    this.codes.set(code, { grantId: grant.id, clientId: grant.clientId, params: pending.params, expiresAt: Date.now() + CODE_TTL_MS });
    log('authorized', { clientId: grant.clientId, name: grant.clientName, email: grant.email, role: grant.role, ip: clientIp });

    const target = new URL(pending.params.redirectUri);
    target.searchParams.set('code', code);
    if (pending.params.state !== undefined) target.searchParams.set('state', pending.params.state);
    return { redirect: target.toString() };
  }

  async challengeForAuthorizationCode(client: OAuthClientInformationFull, code: string): Promise<string> {
    const record = this.codes.get(code);
    if (!record || record.clientId !== client.client_id || record.expiresAt < Date.now()) throw new InvalidGrantError('Código inválido ou expirado');
    return record.params.codeChallenge;
  }

  private issueTokens(grant: Grant): OAuthTokens {
    const accessToken = randomToken();
    const refreshToken = randomToken();
    this.access.set(hashToken(accessToken), { grantId: grant.id, clientId: grant.clientId, expiresAt: Date.now() + ACCESS_TTL_MS, resource: grant.resource });
    this.store.saveRefresh(hashToken(refreshToken), { grantId: grant.id, clientId: grant.clientId, expiresAt: Date.now() + REFRESH_TTL_MS });
    return { access_token: accessToken, token_type: 'bearer', expires_in: ACCESS_TTL_MS / 1000, refresh_token: refreshToken, scope: SCOPE };
  }

  async exchangeAuthorizationCode(client: OAuthClientInformationFull, code: string, _verifier?: string, redirectUri?: string, resource?: URL): Promise<OAuthTokens> {
    const record = this.codes.get(code);
    this.codes.delete(code); // uso único, mesmo se der erro abaixo
    if (!record || record.clientId !== client.client_id || record.expiresAt < Date.now()) throw new InvalidGrantError('Código inválido ou expirado');
    if (redirectUri && redirectUri !== record.params.redirectUri) throw new InvalidGrantError('redirect_uri diferente do usado na autorização');
    this.checkResource(resource);
    const grant = this.store.getGrant(record.grantId);
    if (!grant) throw new InvalidGrantError('Autorização não encontrada');
    return this.issueTokens(grant);
  }

  async exchangeRefreshToken(client: OAuthClientInformationFull, refreshToken: string, _scopes?: string[], resource?: URL): Promise<OAuthTokens> {
    const hash = hashToken(refreshToken);
    const record = this.store.getRefresh(hash);
    if (!record || record.clientId !== client.client_id || record.expiresAt < Date.now()) throw new InvalidGrantError('Refresh token inválido');
    this.checkResource(resource);
    const grant = this.store.getGrant(record.grantId);
    if (!grant) throw new InvalidGrantError('Autorização encerrada');
    this.store.deleteRefresh(hash); // rotação
    this.store.saveGrant({ ...grant, lastUsedAt: Date.now() });
    return this.issueTokens(grant);
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    const record = this.access.get(hashToken(token));
    if (!record || record.expiresAt < Date.now() || !this.store.getGrant(record.grantId)) {
      throw new InvalidTokenError('Token inválido ou expirado');
    }
    return {
      token, clientId: record.clientId, scopes: [SCOPE], expiresAt: Math.floor(record.expiresAt / 1000),
      resource: record.resource ? new URL(record.resource) : undefined, extra: { grantId: record.grantId },
    };
  }

  async revokeToken(client: OAuthClientInformationFull, request: OAuthTokenRevocationRequest): Promise<void> {
    const hash = hashToken(request.token);
    const accessRecord = this.access.get(hash);
    if (accessRecord?.clientId === client.client_id) { this.access.delete(hash); return; }
    const refreshRecord = this.store.getRefresh(hash);
    if (refreshRecord?.clientId === client.client_id) {
      const eumaeus = this.clientForGrant(refreshRecord.grantId);
      await eumaeus.logout().catch(() => undefined); // encerra a sessão do aparelho no Eumaeus e apaga o grant
      this.dropGrant(refreshRecord.grantId);
      log('revoked', { clientId: client.client_id });
    }
  }

  dropGrant(grantId: string) {
    this.store.deleteGrant(grantId);
    this.clients.delete(grantId);
    for (const [k, v] of this.access) if (v.grantId === grantId) this.access.delete(k);
  }

  clientForGrant(grantId: string): EumaeusClient {
    let client = this.clients.get(grantId);
    if (!client) {
      client = new EumaeusClient(this.apiUrl, new GrantSessionStore(this, grantId), this.fetchImpl, REMOTE_LOGIN_HINT);
      this.clients.set(grantId, client);
    }
    return client;
  }
}

export { NeedLoginError };
