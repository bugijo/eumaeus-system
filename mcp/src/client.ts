import type { SessionStore } from './session.js';

export const STDIO_LOGIN_HINT = 'Rode no terminal: npm --prefix mcp run login';

export class NeedLoginError extends Error {
  constructor(message = `Sem sessão no Eumaeus. ${STDIO_LOGIN_HINT}`) {
    super(message);
    this.name = 'NeedLoginError';
  }
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly body?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  query?: Query;
  body?: unknown;
}

type FetchLike = typeof fetch;

/**
 * Cliente da API do Eumaeus. Guarda só o refresh token (no SessionStore); o access token
 * (15 min) fica em memória e é renovado sozinho quando a API responde 401.
 */
export class EumaeusClient {
  private accessToken: string | null = null;
  private refreshing: Promise<string> | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly store: SessionStore,
    private readonly fetchImpl: FetchLike = fetch,
    /** O que dizer quando a sessão acabou (stdio: rodar o login; remoto: reconectar o conector). */
    private readonly loginHint: string = STDIO_LOGIN_HINT,
  ) {}

  /** Login com e-mail e senha. clientIp: IP real de quem digitou (modo remoto), para o limitador da API. */
  async login(email: string, password: string, clientIp?: string): Promise<{ name?: string; role?: string }> {
    const response = await this.fetchImpl(`${this.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(clientIp ? { 'X-Forwarded-For': clientIp } : {}) },
      body: JSON.stringify({ email, password }),
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.refreshToken !== 'string') {
      throw new ApiError(response.status, data?.message || data?.error || `Login recusado (HTTP ${response.status})`);
    }
    if (data.user?.type !== 'user') {
      throw new ApiError(403, 'Use uma conta da equipe (não de tutor).');
    }
    this.accessToken = data.accessToken;
    await this.store.save({ apiUrl: this.baseUrl, email, refreshToken: data.refreshToken, savedAt: new Date().toISOString() });
    return { name: data.user?.name, role: data.user?.role };
  }

  async logout(): Promise<void> {
    const session = await this.store.load();
    if (session && !this.accessToken) await this.refresh().catch(() => undefined);
    if (session && this.accessToken) {
      await this.fetchImpl(`${this.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.accessToken}` },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      }).catch(() => undefined);
    }
    this.accessToken = null;
    await this.store.clear();
  }

  private async refresh(): Promise<string> {
    if (!this.refreshing) {
      this.refreshing = (async () => {
        const session = await this.store.load();
        if (!session) throw new NeedLoginError(`Sem sessão no Eumaeus. ${this.loginHint}`);
        if (session.apiUrl !== this.baseUrl) {
          throw new NeedLoginError(`A sessão salva é de ${session.apiUrl}, não de ${this.baseUrl}. ${this.loginHint}`);
        }
        const response = await this.fetchImpl(`${this.baseUrl}/api/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });
        const data: any = await response.json().catch(() => ({}));
        if (!response.ok && response.status !== 401 && response.status !== 403) {
          throw new ApiError(response.status, `Eumaeus indisponível ao renovar a sessão (HTTP ${response.status}). Tente de novo.`);
        }
        if (!response.ok || typeof data.accessToken !== 'string') {
          await this.store.clear();
          throw new NeedLoginError(`A sessão do Eumaeus expirou ou foi encerrada. ${this.loginHint}`);
        }
        this.accessToken = data.accessToken;
        return data.accessToken as string;
      })().finally(() => { this.refreshing = null; });
    }
    return this.refreshing;
  }

  private buildUrl(path: string, query?: Query): string {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  async request<T = unknown>(method: HttpMethod, path: string, options: RequestOptions = {}): Promise<T> {
    const send = async (token: string) => this.fetchImpl(this.buildUrl(path, options.query), {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    let response = await send(this.accessToken ?? await this.refresh());
    if (response.status === 401) {
      response = await send(await this.refresh());
    }

    const text = await response.text();
    let data: unknown = text;
    try { data = text ? JSON.parse(text) : null; } catch { /* resposta não JSON (ex.: PDF) */ }

    if (!response.ok) {
      const message = (data as any)?.message || (data as any)?.error || `HTTP ${response.status}`;
      throw new ApiError(response.status, String(message), data);
    }
    return data as T;
  }
}
