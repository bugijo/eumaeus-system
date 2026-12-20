#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { EumaeusClient } from './client.js';
import { apiUrl, sessionFile } from './config.js';
import { FileSessionStore } from './session.js';
import { registerTools } from './tools.js';
import { runLogin, runLogout } from './login.js';

const INSTRUCTIONS = `Acesso ao Eumaeus (gestão de clínica veterinária e pet shop) com a conta da equipe configurada para a IA.
- Antes de cadastrar, procure (tutor, pet, produto) para não duplicar.
- Um tutor pode ter muitos pets; cadastre um por vez.
- Ações sensíveis (excluir, cancelar venda, nota fiscal, fechar caixa, acessos, configurações) pela eumaeus_api exigem confirmar: true, e só depois que o usuário aprovar explicitamente na conversa.
- Não invente dados: se faltar algo (telefone, data, preço), pergunte.
- O acesso é o da conta: se vier 403, o dono precisa liberar o módulo para essa conta.`;

const main = async () => {
  const command = process.argv[2];
  if (command === 'login') return runLogin();
  if (command === 'logout') return runLogout();

  const client = new EumaeusClient(apiUrl(), new FileSessionStore(sessionFile()));
  const server = new McpServer({ name: 'eumaeus', version: '0.1.0' }, { instructions: INSTRUCTIONS });
  registerTools(server, client);
  await server.connect(new StdioServerTransport());
  process.stderr.write(`eumaeus-mcp conectado a ${apiUrl()}\n`);
};

main().catch((error) => {
  process.stderr.write(`eumaeus-mcp: ${(error as Error).message}\n`);
  process.exit(1);
});
