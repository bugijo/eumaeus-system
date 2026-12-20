import { describe, expect, it, vi } from 'vitest';
import { EumaeusClient, NeedLoginError, ApiError } from '../src/client.js';
import { MemorySessionStore } from '../src/session.js';

const BASE = 'http://api.test';
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const session = () => new MemorySessionStore({ apiUrl: BASE, email: 'ia@x.test', refreshToken: 'r1', savedAt: '' });

describe('EumaeusClient', () => {
  it('login guarda só o refresh token e recusa conta de tutor', async () => {
    const store = new MemorySessionStore();
    const fetchMock = vi.fn().mockResolvedValueOnce(json(200, { accessToken: 'a1', refreshToken: 'r1', user: { type: 'user', name: 'IA', role: 'RECEPCAO' } }));
    const client = new EumaeusClient(BASE, store, fetchMock);
    await expect(client.login('ia@x.test', 'segredo')).resolves.toEqual({ name: 'IA', role: 'RECEPCAO' });
    expect(store.session).toMatchObject({ refreshToken: 'r1', email: 'ia@x.test', apiUrl: BASE });
    expect(JSON.stringify(store.session)).not.toContain('segredo');

    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'a', refreshToken: 'r', user: { type: 'tutor' } }));
    await expect(new EumaeusClient(BASE, new MemorySessionStore(), fetchMock).login('t@x', 'p')).rejects.toThrow('conta da equipe');
  });

  it('renova o access token antes da primeira chamada e reaproveita depois', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(200, { accessToken: 'a1' }))
      .mockResolvedValueOnce(json(200, [{ id: 1 }]))
      .mockResolvedValueOnce(json(200, [{ id: 2 }]));
    const client = new EumaeusClient(BASE, session(), fetchMock);
    expect(await client.request('GET', '/api/pets')).toEqual([{ id: 1 }]);
    expect(await client.request('GET', '/api/pets')).toEqual([{ id: 2 }]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/api/auth/refresh`);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer a1');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('em 401 renova uma vez e repete a chamada', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(200, { accessToken: 'a1' }))
      .mockResolvedValueOnce(json(401, { message: 'Token inválido' }))
      .mockResolvedValueOnce(json(200, { accessToken: 'a2' }))
      .mockResolvedValueOnce(json(201, { id: 9 }));
    const client = new EumaeusClient(BASE, session(), fetchMock);
    expect(await client.request('POST', '/api/pets', { body: { name: 'Rex' } })).toEqual({ id: 9 });
    expect(fetchMock.mock.calls[3][1].headers.Authorization).toBe('Bearer a2');
    expect(fetchMock.mock.calls[3][1].body).toBe('{"name":"Rex"}');
  });

  it('pede login quando não há sessão ou o refresh é recusado', async () => {
    await expect(new EumaeusClient(BASE, new MemorySessionStore(), vi.fn()).request('GET', '/api/pets')).rejects.toBeInstanceOf(NeedLoginError);
    const fetchMock = vi.fn().mockResolvedValueOnce(json(401, { message: 'Refresh token não encontrado' }));
    await expect(new EumaeusClient(BASE, session(), fetchMock).request('GET', '/api/pets')).rejects.toBeInstanceOf(NeedLoginError);
  });

  it('não usa sessão salva de outro endereço', async () => {
    const fetchMock = vi.fn();
    await expect(new EumaeusClient('http://outro', session(), fetchMock).request('GET', '/api/pets')).rejects.toThrow('Rode o login');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renovações simultâneas fazem um único refresh', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/auth/refresh')) { calls++; return json(200, { accessToken: 'a1' }); }
      return json(200, { ok: true });
    });
    const client = new EumaeusClient(BASE, session(), fetchMock as any);
    await Promise.all([client.request('GET', '/api/a'), client.request('GET', '/api/b'), client.request('GET', '/api/c')]);
    expect(calls).toBe(1);
  });

  it('erro da API vira ApiError com status e mensagem; query sem valores vazios', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json(200, { accessToken: 'a1' }))
      .mockResolvedValueOnce(json(403, { message: 'Sem acesso a este módulo' }));
    const client = new EumaeusClient(BASE, session(), fetchMock);
    const error = await client.request('GET', '/api/sales', { query: { from: '2026-12-01', to: undefined, x: '' } }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(403);
    expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/api/sales?from=2026-12-01`);
  });
});
