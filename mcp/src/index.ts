#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { EumaeusClient } from './client.js';
import { apiUrl, sessionFile } from './config.js';
import { FileSessionStore } from './session.js';
import { registerTools } from './tools.js';
import { runLogin, runLogout } from './login.js';
import { INSTRUCTIONS } from './instructions.js';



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
