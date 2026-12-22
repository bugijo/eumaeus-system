import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createHttpApp } from '../src/http.js';

const PUBLIC = 'http://localhost:9999';
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const KEY = 'a'.repeat(64);

/** Backend falso: login, refresh, logout e duas rotas. */
const fakeBackend = () => {
  const state = { refreshValid: new Set<string>(), logins: 0, lastXff: '' as string | null, logouts: 0 };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    const body = init.body ? JSON.parse(String(init.body)) : {};
    const headers = (init.headers || {}) as Record<string, string>;
    if (path === '/api/auth/login') {
      state.lastXff = headers['X-Forwarded-For'] ?? null;
      if (body.password !== 'certa') return json(401, { error: 'E-mail ou senha inválidos' });
      state.logins += 1;
      const refreshToken = `r${state.logins}`;
      state.refreshValid.add(refreshToken);
      return json(200, { accessToken: 'acc', refreshToken, user: { name: 'Dona', role: 'OWNER', type: 'user' } });
    }
    if (path === '/api/auth/refresh') {
      return state.refreshValid.has(body.refreshToken) ? json(200, { accessToken: 'acc' }) : json(401, { error: 'inválido' });
    }
    if (path === '/api/auth/logout') { state.logouts += 1; state.refreshValid.delete(body.refreshToken); return new Response(null, { status: 204 }); }
    if (path === '/api/users/me/access') return json(200, { role: 'OWNER', modules: ['clinica'] });
    return json(404, { error: 'não achei' });
  }) as typeof fetch;
  return { state, fetchImpl };
};

const pkce = () => {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
};

const setup = () => {
  const backend = fakeBackend();
  const { app, provider } = createHttpApp({
    publicUrl: PUBLIC, apiUrl: 'http://api:3333', dataDir: mkdtempSync(join(tmpdir(), 'mcp-oauth-')), encryptionKey: KEY, fetchImpl: backend.fetchImpl,
  });
  return { app, provider, backend };
};

const register = async (app: any) => {
  const res = await request(app).post('/register').send({ client_name: 'Claude', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] });
  expect(res.status).toBe(201);
  return res.body.client_id as string;
};

const authorize = async (app: any, clientId: string, challenge: string, extra: Record<string, string> = {}) =>
  request(app).get('/authorize').query({ response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz', resource: `${PUBLIC}/mcp`, ...extra });

const pendingFrom = (html: string) => /name="pending" value="([^"]+)"/.exec(html)![1];

const fullLogin = async (app: any) => {
  const clientId = await register(app);
  const { verifier, challenge } = pkce();
  const page = await authorize(app, clientId, challenge);
  const login = await request(app).post('/mcp/login').type('form').send({ pending: pendingFrom(page.text), email: 'dona@x.com', password: 'certa' });
  expect(login.status).toBe(302);
  const code = new URL(login.headers.location).searchParams.get('code')!;
  const token = await request(app).post('/token').type('form').send({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier, redirect_uri: REDIRECT, resource: `${PUBLIC}/mcp` });
  return { clientId, verifier, code, login, token };
};

const rpc = (app: any, token: string | null, body: unknown) => {
  const req = request(app).post('/mcp').set('Accept', 'application/json, text/event-stream').set('Content-Type', 'application/json');
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req.send(JSON.stringify(body));
};

describe('MCP remoto (OAuth)', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => { ctx = setup(); });

  it('publica os metadados e pede token em /mcp', async () => {
    const meta = await request(ctx.app).get('/.well-known/oauth-authorization-server');
    expect(meta.body.authorization_endpoint).toBe(`${PUBLIC}/authorize`);
    expect(meta.body.code_challenge_methods_supported).toContain('S256');
    const prm = await request(ctx.app).get('/.well-known/oauth-protected-resource/mcp');
    expect(prm.body.resource).toBe(`${PUBLIC}/mcp`);
    const res = await rpc(ctx.app, null, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toContain('resource_metadata');
  });

  it('fluxo completo: login, token, lista e chama ferramenta', async () => {
    const { login, token } = await fullLogin(ctx.app);
    expect(new URL(login.headers.location).searchParams.get('state')).toBe('xyz');
    expect(token.status).toBe(200);
    expect(token.body.refresh_token).toBeTruthy();
    const list = await rpc(ctx.app, token.body.access_token, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(list.status).toBe(200);
    expect(list.body.result.tools.length).toBeGreaterThan(15);
    const call = await rpc(ctx.app, token.body.access_token, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'eumaeus_quem_sou', arguments: {} } });
    expect(call.body.result.content[0].text).toContain('OWNER');
  });

  it('senha errada não emite código e o IP real vai para a API', async () => {
    const clientId = await register(ctx.app);
    const page = await authorize(ctx.app, clientId, pkce().challenge);
    const res = await request(ctx.app).post('/mcp/login').set('X-Forwarded-For', '203.0.113.9').type('form').send({ pending: pendingFrom(page.text), email: 'dona@x.com', password: 'errada' });
    expect(res.status).toBe(401);
    expect(res.text).toContain('inválidos');
    expect(res.headers.location).toBeUndefined();
    expect(ctx.backend.state.lastXff).toBe('203.0.113.9');
  });

  it('registro aceita campos opcionais vazios ou nulos (Muse) e ainda recusa URL inválida', async () => {
    const ok = await request(ctx.app).post('/register').send({
      client_name: 'Muse', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none',
      client_uri: '', logo_uri: null, tos_uri: '', jwks_uri: null, policy_uri: null, scope: 'eumaeus',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.client_id).toBeTruthy();
    const bad = await request(ctx.app).post('/register').send({ client_name: 'X', redirect_uris: ['javascript:alert(1)'] });
    expect(bad.status).toBe(400);
  });

  it('descoberta OpenID e caminhos com /mcp devolvem os metadados OAuth', async () => {
    for (const path of ['/.well-known/openid-configuration', '/.well-known/oauth-authorization-server/mcp', '/mcp/.well-known/openid-configuration']) {
      const res = await request(ctx.app).get(path);
      expect(res.status).toBe(200);
      expect(res.body.registration_endpoint).toBe(`${PUBLIC}/register`);
      expect(res.body.authorization_endpoint).toBe(`${PUBLIC}/authorize`);
    }
  });

  it('redirect_uri não registrado é recusado', async () => {
    const clientId = await register(ctx.app);
    const res = await authorize(ctx.app, clientId, pkce().challenge, { redirect_uri: 'https://evil.example/cb' });
    expect(res.status).toBe(400);
    expect(res.text).not.toContain('name="pending"');
  });

  it('resource diferente é recusado', async () => {
    const clientId = await register(ctx.app);
    const res = await authorize(ctx.app, clientId, pkce().challenge, { resource: 'https://outro.example/mcp' });
    expect(res.text).not.toContain('name="pending"');
  });

  it('código é de uso único e exige o code_verifier certo', async () => {
    const clientId = await register(ctx.app);
    const { verifier, challenge } = pkce();
    const page = await authorize(ctx.app, clientId, challenge);
    const login = await request(ctx.app).post('/mcp/login').type('form').send({ pending: pendingFrom(page.text), email: 'dona@x.com', password: 'certa' });
    const code = new URL(login.headers.location).searchParams.get('code')!;
    const bad = await request(ctx.app).post('/token').type('form').send({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: pkce().verifier, redirect_uri: REDIRECT });
    expect(bad.status).toBe(400);
    const ok = await request(ctx.app).post('/token').type('form').send({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier, redirect_uri: REDIRECT });
    expect(ok.status).toBe(200);
    const again = await request(ctx.app).post('/token').type('form').send({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: verifier, redirect_uri: REDIRECT });
    expect(again.status).toBe(400);
  });

  it('refresh token gira: o antigo deixa de valer', async () => {
    const { clientId, token } = await fullLogin(ctx.app);
    const first = await request(ctx.app).post('/token').type('form').send({ grant_type: 'refresh_token', client_id: clientId, refresh_token: token.body.refresh_token });
    expect(first.status).toBe(200);
    const reuse = await request(ctx.app).post('/token').type('form').send({ grant_type: 'refresh_token', client_id: clientId, refresh_token: token.body.refresh_token });
    expect(reuse.status).toBe(400);
  });

  it('sessão do Eumaeus encerrada derruba a conexão', async () => {
    const { token } = await fullLogin(ctx.app);
    ctx.backend.state.refreshValid.clear(); // senha trocada / usuário desativado
    const call = await rpc(ctx.app, token.body.access_token, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'eumaeus_quem_sou', arguments: {} } });
    expect(call.body.result.isError).toBe(true);
    expect(call.body.result.content[0].text).toContain('conecte de novo');
    const after = await rpc(ctx.app, token.body.access_token, { jsonrpc: '2.0', id: 3, method: 'tools/list' });
    expect(after.status).toBe(401);
  });

  it('revogar o refresh token encerra a sessão no Eumaeus', async () => {
    const { clientId, token } = await fullLogin(ctx.app);
    const res = await request(ctx.app).post('/revoke').type('form').send({ client_id: clientId, token: token.body.refresh_token });
    expect(res.status).toBe(200);
    expect(ctx.backend.state.logouts).toBe(1);
    const after = await rpc(ctx.app, token.body.access_token, { jsonrpc: '2.0', id: 3, method: 'tools/list' });
    expect(after.status).toBe(401);
  });

  it('o arquivo guardado não tem tokens em texto puro', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mcp-oauth-'));
    const backend = fakeBackend();
    const { app } = createHttpApp({ publicUrl: PUBLIC, apiUrl: 'http://api:3333', dataDir: dir, encryptionKey: KEY, fetchImpl: backend.fetchImpl });
    const { token } = await fullLogin(app);
    const { readFileSync } = await import('node:fs');
    const raw = readFileSync(join(dir, 'oauth.json'), 'utf8');
    expect(raw).not.toContain(token.body.refresh_token);
    expect(raw).not.toContain(token.body.access_token);
    expect(raw).not.toContain('"r1"');
  });
});
