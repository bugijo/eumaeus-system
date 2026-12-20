import { homedir } from 'node:os';
import { join } from 'node:path';

/** Endereço da API. Padrão: produção. Para testes locais: EUMAEUS_API_URL=http://localhost:8088 */
export const apiUrl = (): string => (process.env.EUMAEUS_API_URL || 'https://eumaeus.com.br').replace(/\/+$/, '');

/** Arquivo da sessão (só o refresh token), fora do repositório, com permissão 600. */
export const sessionFile = (): string =>
  process.env.EUMAEUS_MCP_SESSION || join(homedir(), '.config', 'eumaeus-mcp', 'sessao.json');
