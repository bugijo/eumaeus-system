#!/usr/bin/env node
/**
 * MCP remoto (Streamable HTTP, sem sessão) com OAuth 2.1 para Claude (claude.ai/app), Meta Muse e afins.
 * Variáveis: MCP_PUBLIC_URL (https://eumaeus.com.br), EUMAEUS_API_URL (interno, http://api:3333),
 * MCP_DATA_DIR (/data), MCP_ENCRYPTION_KEY (64 hex), PORT (8080).
 */
import express, { type Request } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl, createOAuthMetadata } from '@modelcontextprotocol/sdk/server/auth/router.js';
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import { registerTools } from './tools.js';
import { INSTRUCTIONS } from './instructions.js';
import { EumaeusOAuthProvider, SCOPE } from './remote/provider.js';
import { JsonStore } from './remote/store.js';
import { Sealer } from './remote/crypto.js';
import { renderMessagePage } from './remote/loginPage.js';

export interface HttpAppOptions {
  publicUrl: string;
  apiUrl: string;
  dataDir: string;
  encryptionKey: string;
  fetchImpl?: typeof fetch;
}

/** Limite simples por IP para o formulário de senha (além do limitador da própria API). */
const createLoginLimiter = (max = 10, windowMs = 15 * 60 * 1000) => {
  const hits = new Map<string, { count: number; reset: number }>();
  return (ip: string): boolean => {
    const now = Date.now();
    const entry = hits.get(ip);
    if (!entry || entry.reset < now) { hits.set(ip, { count: 1, reset: now + windowMs }); return true; }
    entry.count += 1;
    return entry.count <= max;
  };
};

export const createHttpApp = (options: HttpAppOptions) => {
  const publicUrl = new URL(options.publicUrl);
  const mcpUrl = new URL('/mcp', publicUrl);
  const provider = new EumaeusOAuthProvider({
    store: new JsonStore(options.dataDir), sealer: new Sealer(options.encryptionKey),
    apiUrl: options.apiUrl.replace(/\/+$/, ''), resourceUrl: mcpUrl, fetchImpl: options.fetchImpl,
  });
  const allowLogin = createLoginLimiter();

  const app = express();
  app.disable('x-powered-by');
  // Atrás do Caddy (rede interna do Docker): req.ip vira o IP real do visitante.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');

  app.get('/mcp/health', (_req, res) => res.json({ ok: true }));

  app.post('/mcp/login', express.urlencoded({ extended: false, limit: '10kb' }), async (req: Request, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || 'unknown';
    if (!allowLogin(ip)) {
      return res.status(429).type('html').send(renderMessagePage('Muitas tentativas', 'Espere 15 minutos e tente de novo pelo app de IA.'));
    }
    const { pending, email, password } = req.body || {};
    const result = await provider.completeLogin(String(pending || ''), String(email || ''), String(password || ''), ip);
    if ('redirect' in result) return res.redirect(302, result.redirect);
    if (!result.html) {
      return res.status(result.status).type('html').send(renderMessagePage('Pedido expirado', 'Volte ao app de IA e comece a conexão de novo.'));
    }
    return res.status(result.status).type('html').send(result.html);
  });

  // Registra os pedidos do OAuth (sem segredos) para diagnosticar clientes como o Muse.
  app.use(['/register', '/token', '/authorize', '/revoke', '/.well-known'], (req: Request, res, next) => {
    const originalJson = res.json.bind(res);
    let errorInfo: unknown;
    res.json = ((body: any) => {
      if (body && typeof body === 'object' && body.error) {
        errorInfo = { error: body.error, description: String(body.error_description || '').slice(0, 500) };
      }
      return originalJson(body);
    }) as typeof res.json;
    res.on('finish', () => {
      const bodyKeys = req.body && typeof req.body === 'object' ? Object.keys(req.body) : [];
      process.stderr.write(`${new Date().toISOString()} mcp-oauth ${res.statusCode >= 400 ? 'http_error' : 'http'} ${JSON.stringify({
        path: req.originalUrl.split('?')[0], method: req.method, status: res.statusCode, ip: req.ip,
        ua: String(req.headers['user-agent'] || '').slice(0, 120), contentType: req.headers['content-type'], bodyKeys, ...((errorInfo as object) || {}),
      })}\n`);
    });
    next();
  });

  // Clientes como o Muse mandam campos opcionais vazios ou nulos (logo_uri, client_uri...), que o SDK recusa.
  app.post('/register', express.json({ limit: '64kb' }), (req: Request, _res, next) => {
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      for (const [key, value] of Object.entries(req.body)) {
        if (key !== 'redirect_uris' && (value === null || value === '')) delete req.body[key];
      }
    }
    next();
  });

  // Alguns clientes procuram o servidor de autorização pela descoberta OpenID ou pelo caminho com /mcp.
  // Antes caíam no site e recebiam HTML; agora recebem os mesmos metadados OAuth.
  const asMetadata = createOAuthMetadata({ provider, issuerUrl: publicUrl, scopesSupported: [SCOPE] });
  app.get(['/.well-known/openid-configuration', '/.well-known/openid-configuration/mcp', '/.well-known/oauth-authorization-server/mcp', '/mcp/.well-known/openid-configuration', '/mcp/.well-known/oauth-authorization-server'], (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json(asMetadata);
  });

  app.use(mcpAuthRouter({
    provider, issuerUrl: publicUrl, resourceServerUrl: mcpUrl, scopesSupported: [SCOPE], resourceName: 'Eumaeus',
  }));


  const bearer = requireBearerAuth({
    verifier: provider, requiredScopes: [SCOPE], resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(mcpUrl),
  });

  app.post('/mcp', express.json({ limit: '1mb' }), bearer, async (req: Request, res) => {
    const grantId = String(req.auth?.extra?.grantId || '');
    const server = new McpServer({ name: 'eumaeus', version: '0.2.0' }, { instructions: INSTRUCTIONS });
    registerTools(server, provider.clientForGrant(grantId));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Erro interno' }, id: null });
    }
  });

  // Sem sessão: GET (SSE) e DELETE não se aplicam.
  app.all('/mcp', (_req, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Use POST' }, id: null }));

  return { app, provider };
};

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const required = (name: string) => {
    const value = process.env[name];
    if (!value) { process.stderr.write(`Falta a variável ${name}\n`); process.exit(1); }
    return value;
  };
  const { app } = createHttpApp({
    publicUrl: required('MCP_PUBLIC_URL'),
    apiUrl: required('EUMAEUS_API_URL'),
    dataDir: process.env.MCP_DATA_DIR || '/data',
    encryptionKey: required('MCP_ENCRYPTION_KEY'),
  });
  const port = Number(process.env.PORT || 8080);
  app.listen(port, '0.0.0.0', () => process.stderr.write(`eumaeus-mcp remoto na porta ${port} (${process.env.MCP_PUBLIC_URL}/mcp)\n`));
}
