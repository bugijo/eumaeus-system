// Teste de ponta a ponta contra a API LOCAL (nunca produção).
// Uso: EUMAEUS_API_URL=http://localhost:8088 EUMAEUS_MCP_SESSION=/tmp/x.json TEST_OWNER_EMAIL=... TEST_OWNER_PASSWORD=... node scripts/smoke-local.mjs
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { EumaeusClient } from '../dist/client.js';
import { FileSessionStore } from '../dist/session.js';

const url = process.env.EUMAEUS_API_URL;
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url || '')) throw new Error('Só roda contra a API local');

await new EumaeusClient(url, new FileSessionStore(process.env.EUMAEUS_MCP_SESSION)).login(process.env.TEST_OWNER_EMAIL, process.env.TEST_OWNER_PASSWORD);

const client = new Client({ name: 'smoke', version: '1' });
await client.connect(new StdioClientTransport({
  command: 'node', args: ['dist/index.js'],
  env: { PATH: process.env.PATH, EUMAEUS_API_URL: url, EUMAEUS_MCP_SESSION: process.env.EUMAEUS_MCP_SESSION },
}));

const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content?.[0]?.text ?? '';
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { erro: !!r.isError, data, text };
};
const line = (label, value) => console.log(`${label}: ${typeof value === 'string' ? value : JSON.stringify(value)}`.slice(0, 220));

const tools = await client.listTools();
line('ferramentas', tools.tools.length);
const me = await call('eumaeus_quem_sou'); line('quem_sou', me.erro ? me.text : Object.keys(me.data));
const painel = await call('eumaeus_painel'); line('painel', painel.erro ? painel.text : 'ok');
const estoque = await call('eumaeus_resumo_estoque'); line('resumo_estoque', estoque.data);
const produtos = await call('eumaeus_buscar_produtos', { limite: 3 }); line('produtos', produtos.erro ? produtos.text : { total: produtos.data.total, ex: produtos.data.produtos[0]?.nome });
const servicos = await call('eumaeus_listar_servicos'); line('servicos', servicos.erro ? servicos.text : 'ok');

const stamp = Date.now().toString().slice(-6);
const tutor = await call('eumaeus_cadastrar_tutor', { nome: `Teste MCP ${stamp}`, telefone: '16999990000' });
line('cadastrar_tutor', tutor.erro ? tutor.text : 'ok');
const busca = await call('eumaeus_buscar_tutores', { busca: `Teste MCP ${stamp}` });
line('buscar_tutores', busca.data);
const tutorId = busca.data?.tutores?.[0]?.id;
for (const nome of ['Rex', 'Mel']) {
  const pet = await call('eumaeus_cadastrar_pet', { tutorId, nome, especie: 'Cão', raca: 'SRD', nascimento: '2022-01-10' });
  line(`cadastrar_pet ${nome}`, pet.erro ? pet.text : 'ok');
}
const pets = await call('eumaeus_buscar_pets', { tutorId }); line('pets do tutor', pets.data);
const petId = pets.data?.pets?.[0]?.id;
const ag = await call('eumaeus_agendar', { tutorId, petId, data: '2026-12-30', hora: '10:00', observacoes: 'teste MCP' });
line('agendar', ag.erro ? ag.text : 'ok');
const agenda = await call('eumaeus_listar_agendamentos', { de: '2026-12-30', ate: '2026-12-30', busca: `Teste MCP ${stamp}` }); line('agenda', agenda.data);
const upd = await call('eumaeus_atualizar_tutor', { id: tutorId, cpf: '52998224725' }); line('atualizar_tutor', upd.erro ? upd.text : 'ok');

const semConfirmar = await call('eumaeus_api', { metodo: 'DELETE', caminho: `/api/tutors/${tutorId}` }); line('DELETE sem confirmar', semConfirmar.text);
const bloqueado = await call('eumaeus_api', { metodo: 'POST', caminho: '/api/auth/login', corpo: {} }); line('auth bloqueado', bloqueado.text);
const generico = await call('eumaeus_api', { metodo: 'GET', caminho: '/api/inventory/movements' }); line('GET genérico', generico.erro ? generico.text : 'ok');
const mapa = await call('eumaeus_endpoints', { modulo: 'caixa' }); line('endpoints caixa', Array.isArray(mapa.data) ? mapa.data.length : mapa.text);

await client.close();
