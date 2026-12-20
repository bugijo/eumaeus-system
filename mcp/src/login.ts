import { createInterface } from 'node:readline';
import { stdin, stderr } from 'node:process';
import { EumaeusClient } from './client.js';
import { apiUrl, sessionFile } from './config.js';
import { FileSessionStore } from './session.js';

const ask = (question: string, hidden = false): Promise<string> => new Promise((resolve) => {
  const rl = createInterface({ input: stdin, output: stderr, terminal: true });
  if (hidden) {
    // Não ecoa a senha no terminal.
    (rl as any)._writeToOutput = (text: string) => { if (text.includes(question)) stderr.write(text); };
  }
  rl.question(question, (answer) => { rl.close(); if (hidden) stderr.write('\n'); resolve(answer.trim()); });
});

/** Login interativo: a senha é digitada no terminal e não é gravada; só o refresh token fica salvo. */
export const runLogin = async (): Promise<void> => {
  const url = apiUrl();
  const store = new FileSessionStore(sessionFile());
  stderr.write(`Eumaeus MCP: login em ${url}\nUse a conta criada para a IA (Configurações → Equipe e acessos).\n`);
  const email = process.env.EUMAEUS_EMAIL || await ask('E-mail: ');
  const password = await ask('Senha: ', true);
  const client = new EumaeusClient(url, store);
  const user = await client.login(email, password);
  stderr.write(`Conectado como ${user.name ?? email} (${user.role ?? 'cargo?'}). Sessão salva em ${sessionFile()}\n`);
};

export const runLogout = async (): Promise<void> => {
  const store = new FileSessionStore(sessionFile());
  const client = new EumaeusClient(apiUrl(), store);
  await client.request('GET', '/api/users/me/access').catch(() => undefined); // obtém access token para encerrar a sessão na API
  await client.logout();
  stderr.write('Sessão encerrada e arquivo removido.\n');
};
