import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError, EumaeusClient, HttpMethod, NeedLoginError } from './client.js';
import { checkRequest, normalizePath } from './policy.js';
import { asList, matches, toText } from './format.js';
import { ENDPOINTS } from './endpoints.js';

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const ok = (value: unknown): ToolResult => ({ content: [{ type: 'text', text: toText(value) }] });
const fail = (message: string): ToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

const run = async (fn: () => Promise<unknown>): Promise<ToolResult> => {
  try {
    return ok(await fn());
  } catch (error) {
    if (error instanceof NeedLoginError) return fail(error.message);
    if (error instanceof ApiError) {
      const detail = error.status === 403
        ? ' (a conta usada pela IA não tem acesso a isso; o dono libera em Configurações → Equipe e acessos)'
        : '';
      return fail(`Eumaeus respondeu ${error.status}: ${error.message}${detail}`);
    }
    return fail(`Erro: ${(error as Error).message}`);
  }
};

const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;

const onlyDefined = (data: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));

const PAGE_LIMIT = 100;
const MAX_PAGES = 20;

/** Percorre as páginas de /api/tutors (a API não tem busca por texto). */
const allTutors = async (client: EumaeusClient): Promise<any[]> => {
  const rows: any[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const data: any = await client.request('GET', '/api/tutors', { query: { page, limit: PAGE_LIMIT } });
    const list = asList(data);
    rows.push(...list);
    const totalPages = Number(data?.pagination?.totalPages ?? data?.totalPages ?? 0);
    if (list.length < PAGE_LIMIT || (totalPages && page >= totalPages)) break;
  }
  return rows;
};

const tutorSummary = (t: any) => ({
  id: t.id, nome: t.name, telefone: t.phone,
  email: String(t.email || '').endsWith('@sem-email.invalid') ? '(sem e-mail)' : t.email,
  cpf: t.cpf || undefined, pets: Array.isArray(t.pets) ? t.pets.map((p: any) => ({ id: p.id, nome: p.name, especie: p.species })) : undefined,
});

export const registerTools = (server: McpServer, client: EumaeusClient): void => {
  // ---------- Leitura ----------
  server.registerTool('eumaeus_quem_sou', {
    title: 'Conta conectada',
    description: 'Mostra com qual conta e cargo a IA está conectada ao Eumaeus e quais módulos ela pode abrir. Use primeiro, se tiver dúvida de acesso.',
    annotations: READ,
  }, () => run(() => client.request('GET', '/api/users/me/access')));

  server.registerTool('eumaeus_painel', {
    title: 'Painel do dia',
    description: 'Resumo do estabelecimento: números do painel e próximos agendamentos.',
    annotations: READ,
  }, () => run(async () => ({
    resumo: await client.request('GET', '/api/dashboard/stats'),
    proximosAgendamentos: await client.request('GET', '/api/dashboard/upcoming-appointments').catch((e) => `indisponível: ${e.message}`),
  })));

  server.registerTool('eumaeus_buscar_tutores', {
    title: 'Buscar tutores',
    description: 'Procura tutores (clientes) por nome, telefone, e-mail ou CPF. Sem busca, lista os primeiros. Devolve id, contato e pets.',
    inputSchema: { busca: z.string().optional().describe('Nome, telefone, e-mail ou CPF (parte serve)'), limite: z.number().int().min(1).max(100).default(20) },
    annotations: READ,
  }, ({ busca, limite }) => run(async () => {
    const found = (await allTutors(client)).filter((t) => matches(busca, t.name, t.phone, t.email, t.cpf));
    return { total: found.length, tutores: found.slice(0, limite).map(tutorSummary) };
  }));

  server.registerTool('eumaeus_ver_tutor', {
    title: 'Ver tutor',
    description: 'Ficha completa de um tutor pelo id, com os pets.',
    inputSchema: { id: z.number().int().positive() },
    annotations: READ,
  }, ({ id }) => run(() => client.request('GET', `/api/tutors/${id}`)));

  server.registerTool('eumaeus_buscar_pets', {
    title: 'Buscar pets',
    description: 'Lista pets, filtrando por nome/raça/espécie e/ou pelo tutor.',
    inputSchema: { busca: z.string().optional(), tutorId: z.number().int().positive().optional(), limite: z.number().int().min(1).max(200).default(30) },
    annotations: READ,
  }, ({ busca, tutorId, limite }) => run(async () => {
    const list = asList(await client.request('GET', tutorId ? `/api/tutors/${tutorId}/pets` : '/api/pets'))
      .filter((p) => matches(busca, p.name, p.breed, p.species, p.tutor?.name));
    return {
      total: list.length,
      pets: list.slice(0, limite).map((p) => ({ id: p.id, nome: p.name, especie: p.species, raca: p.breed, nascimento: p.birthDate ? String(p.birthDate).slice(0, 10) : undefined, tutor: p.tutor ? { id: p.tutor.id, nome: p.tutor.name } : p.tutorId })),
    };
  }));

  server.registerTool('eumaeus_ver_pet', {
    title: 'Ver pet',
    description: 'Dados de um pet pelo id.',
    inputSchema: { id: z.number().int().positive() },
    annotations: READ,
  }, ({ id }) => run(() => client.request('GET', `/api/pets/${id}`)));

  server.registerTool('eumaeus_listar_agendamentos', {
    title: 'Listar agendamentos',
    description: 'Agenda. Filtra por período (datas YYYY-MM-DD), status e texto (nome do pet ou tutor).',
    inputSchema: {
      de: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      status: z.string().optional().describe('Ex.: SCHEDULED, CONFIRMED, IN_PROGRESS, COMPLETED, CANCELLED'),
      busca: z.string().optional(),
      limite: z.number().int().min(1).max(200).default(50),
    },
    annotations: READ,
  }, ({ de, ate, status, busca, limite }) => run(async () => {
    const day = (a: any) => String(a.appointmentDate || a.date || '').slice(0, 10);
    const byDate = asList(await client.request('GET', '/api/appointments'))
      .filter((a) => (!de || day(a) >= de) && (!ate || day(a) <= ate))
      .filter((a) => !status || String(a.status).toUpperCase() === status.toUpperCase());
    // A lista da API traz só os ids: completa os nomes de pet e tutor.
    const petNames = new Map<number, string>();
    const tutorNames = new Map<number, string>();
    if (byDate.length > 0) {
      for (const p of asList(await client.request('GET', '/api/pets'))) petNames.set(p.id, p.name);
      for (const t of await allTutors(client)) tutorNames.set(t.id, t.name);
    }
    const petName = (a: any) => a.pet?.name ?? petNames.get(a.petId);
    const tutorName = (a: any) => a.tutor?.name ?? tutorNames.get(a.tutorId);
    const list = byDate
      .filter((a) => matches(busca, petName(a), tutorName(a)))
      .sort((x, y) => String(x.appointmentDate || x.date).localeCompare(String(y.appointmentDate || y.date)));
    return {
      total: list.length,
      agendamentos: list.slice(0, limite).map((a) => ({
        id: a.id, data: day(a), hora: a.time, status: a.status,
        pet: { id: a.petId ?? a.pet?.id, nome: petName(a) },
        tutor: { id: a.tutorId ?? a.tutor?.id, nome: tutorName(a) },
        servicos: Array.isArray(a.services) ? a.services.map((s: any) => s.name) : undefined,
        observacoes: a.notes || undefined,
      })),
    };
  }));

  server.registerTool('eumaeus_buscar_produtos', {
    title: 'Buscar produtos',
    description: 'Estoque e catálogo: busca por nome, código de barras, categoria ou fornecedor. Pode listar só o estoque baixo (brinquedos não entram).',
    inputSchema: {
      busca: z.string().optional(),
      estoqueBaixo: z.boolean().default(false),
      limite: z.number().int().min(1).max(300).default(50),
    },
    annotations: READ,
  }, ({ busca, estoqueBaixo, limite }) => run(async () => {
    const list = asList(await client.request('GET', '/api/products'))
      .filter((p) => matches(busca, p.name, p.barcode, p.category, p.supplier))
      .filter((p) => !estoqueBaixo || (p.category !== 'Brinquedo' && Number(p.quantity) <= 10));
    return {
      total: list.length,
      produtos: list.slice(0, limite).map((p) => ({ id: p.id, nome: p.name, codigoBarras: p.barcode || undefined, categoria: p.category, quantidade: p.quantity, custo: p.costPrice, venda: p.salePrice, validade: p.expirationDate || undefined, fornecedor: p.supplier || undefined })),
    };
  }));

  server.registerTool('eumaeus_resumo_estoque', {
    title: 'Resumo do estoque',
    description: 'Totais do estoque: itens, valor, estoque baixo e validade próxima.',
    annotations: READ,
  }, () => run(() => client.request('GET', '/api/products/stats')));

  server.registerTool('eumaeus_listar_servicos', {
    title: 'Serviços',
    description: 'Catálogo de serviços (nome, preço, duração). O nome é usado ao agendar. priceVariable: true quer dizer preço "a partir de" (price é o mínimo; o valor final depende do animal).',
    annotations: READ,
  }, () => run(() => client.request('GET', '/api/services')));

  server.registerTool('eumaeus_listar_vendas', {
    title: 'Vendas do caixa',
    description: 'Vendas do PDV num período (datas YYYY-MM-DD).',
    inputSchema: { de: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), ate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() },
    annotations: READ,
  }, ({ de, ate }) => run(() => client.request('GET', '/api/sales', { query: { from: de, to: ate } })));

  server.registerTool('eumaeus_caixa_atual', {
    title: 'Caixa atual',
    description: 'Situação do caixa aberto (abertura, movimentos, totais).',
    annotations: READ,
  }, () => run(() => client.request('GET', '/api/cash/current')));

  // ---------- Cadastros ----------
  server.registerTool('eumaeus_cadastrar_tutor', {
    title: 'Cadastrar tutor',
    description: 'Cadastra um tutor (cliente). Sem e-mail, o sistema cria um e-mail de substituição. Busque antes com eumaeus_buscar_tutores para não duplicar.',
    inputSchema: {
      nome: z.string().min(2),
      telefone: z.string().min(8).describe('Celular com DDD'),
      email: z.string().email().optional(),
      cpf: z.string().optional().describe('Só números ou com pontuação; opcional'),
      endereco: z.string().optional(),
    },
    annotations: WRITE,
  }, ({ nome, telefone, email, cpf, endereco }) => run(() => client.request('POST', '/api/tutors', {
    body: onlyDefined({ name: nome, phone: telefone, email: email ?? '', noEmail: !email, cpf, address: endereco }),
  })));

  server.registerTool('eumaeus_atualizar_tutor', {
    title: 'Atualizar tutor',
    description: 'Altera dados de um tutor. Envie só os campos que mudam.',
    inputSchema: {
      id: z.number().int().positive(),
      nome: z.string().min(2).optional(),
      telefone: z.string().min(8).optional(),
      email: z.string().email().optional(),
      cpf: z.string().optional(),
      endereco: z.string().optional(),
    },
    annotations: { ...WRITE, idempotentHint: true },
  }, ({ id, nome, telefone, email, cpf, endereco }) => run(async () => {
    const current: any = await client.request('GET', `/api/tutors/${id}`);
    const base = current?.data ?? current;
    return client.request('PUT', `/api/tutors/${id}`, {
      body: onlyDefined({
        name: nome ?? base.name, phone: telefone ?? base.phone, email: email ?? base.email,
        cpf: cpf ?? base.cpf ?? undefined, address: endereco ?? base.address ?? undefined,
      }),
    });
  }));

  server.registerTool('eumaeus_cadastrar_pet', {
    title: 'Cadastrar pet',
    description: 'Cadastra um pet para um tutor já cadastrado. Um tutor pode ter vários pets: chame uma vez por pet.',
    inputSchema: {
      tutorId: z.number().int().positive(),
      nome: z.string().min(1),
      especie: z.string().min(2).describe('Ex.: Cão, Gato'),
      raca: z.string().min(2).describe('Use SRD se não tiver raça definida'),
      nascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('YYYY-MM-DD (estimado, se o tutor só souber a idade)'),
    },
    annotations: WRITE,
  }, ({ tutorId, nome, especie, raca, nascimento }) => run(() => client.request('POST', '/api/pets', {
    body: { tutorId, name: nome, species: especie, breed: raca, birthDate: nascimento },
  })));

  server.registerTool('eumaeus_agendar', {
    title: 'Agendar',
    description: 'Cria um agendamento. O pet precisa ser do tutor informado. Para o serviço, use o nome exato do catálogo (eumaeus_listar_servicos). Se o serviço tiver preço "a partir de" (priceVariable), informe valor quando o usuário disser quanto cobrar; sem valor, fica o mínimo. Não invente valor.',
    inputSchema: {
      tutorId: z.number().int().positive(),
      petId: z.number().int().positive(),
      data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      hora: z.string().regex(/^\d{2}:\d{2}$/),
      servico: z.string().optional(),
      valor: z.number().nonnegative().optional().describe('Valor em reais, só para serviço de preço "a partir de"'),
      observacoes: z.string().optional(),
    },
    annotations: WRITE,
  }, ({ tutorId, petId, data, hora, servico, valor, observacoes }) => run(() => client.request('POST', '/api/appointments', {
    body: onlyDefined({ tutorId, petId, date: data, time: hora, serviceType: servico, servicePrice: valor, notes: observacoes }),
  })));

  server.registerTool('eumaeus_status_agendamento', {
    title: 'Mudar status do agendamento',
    description: 'Muda o status de um agendamento (ex.: CONFIRMED, IN_PROGRESS, COMPLETED, CANCELLED). Cancelar avisa o tutor quando a comunicação estiver ligada.',
    inputSchema: { id: z.number().int().positive(), status: z.string().min(3) },
    annotations: { ...WRITE, idempotentHint: true },
  }, ({ id, status }) => run(() => client.request('PATCH', `/api/appointments/${id}/status`, { body: { status } })));

  server.registerTool('eumaeus_cadastrar_produto', {
    title: 'Cadastrar produto',
    description: 'Cadastra um produto no estoque. Busque antes pelo código de barras para não duplicar.',
    inputSchema: {
      nome: z.string().min(2),
      quantidade: z.number().min(0),
      custo: z.number().min(0),
      venda: z.number().min(0).optional(),
      codigoBarras: z.string().optional(),
      categoria: z.string().optional().describe('Ex.: Medicamento, Ração, Brinquedo, Acessório'),
      fornecedor: z.string().optional(),
      validade: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    },
    annotations: WRITE,
  }, (a) => run(() => client.request('POST', '/api/products', {
    body: onlyDefined({ name: a.nome, quantity: a.quantidade, costPrice: a.custo, salePrice: a.venda, barcode: a.codigoBarras, category: a.categoria, supplier: a.fornecedor, expirationDate: a.validade }),
  })));

  server.registerTool('eumaeus_atualizar_produto', {
    title: 'Atualizar produto',
    description: 'Altera dados de um produto (preço, nome, código, categoria, validade). Para entrada de mercadoria prefira a API de estoque (eumaeus_api POST /api/inventory/receipts), que registra o movimento.',
    inputSchema: {
      id: z.number().int().positive(),
      nome: z.string().min(2).optional(),
      custo: z.number().min(0).optional(),
      venda: z.number().min(0).optional(),
      codigoBarras: z.string().optional(),
      categoria: z.string().optional(),
      fornecedor: z.string().optional(),
      validade: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    },
    annotations: { ...WRITE, idempotentHint: true },
  }, (a) => run(() => client.request('PUT', `/api/products/${a.id}`, {
    body: onlyDefined({ name: a.nome, costPrice: a.custo, salePrice: a.venda, barcode: a.codigoBarras, category: a.categoria, supplier: a.fornecedor, expirationDate: a.validade }),
  })));

  // ---------- Acesso geral ----------
  server.registerTool('eumaeus_endpoints', {
    title: 'Mapa da API',
    description: 'Lista os endpoints da API do Eumaeus por módulo, para usar com eumaeus_api quando não houver ferramenta própria.',
    inputSchema: { modulo: z.string().optional().describe('Filtra por módulo, ex.: estoque, financeiro, caixa') },
    annotations: READ,
  }, async ({ modulo }) => ok(ENDPOINTS.filter((e) => matches(modulo, e.modulo, e.caminho))));

  server.registerTool('eumaeus_api', {
    title: 'Chamada direta à API',
    description: 'Chama qualquer endpoint da API do Eumaeus com a conta conectada (veja eumaeus_endpoints). GET é livre. Exclusões, dinheiro, nota fiscal, acessos de pessoas e configurações exigem confirmar: true, e só depois que o usuário aprovar na conversa. Login, cadastro de clínica e portal do tutor são bloqueados.',
    inputSchema: {
      metodo: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
      caminho: z.string().describe('Ex.: /api/inventory/movements'),
      query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
      corpo: z.unknown().optional().describe('Corpo JSON para POST/PUT/PATCH'),
      confirmar: z.boolean().default(false),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, async ({ metodo, caminho, query, corpo, confirmar }) => {
    const decision = checkRequest(metodo as HttpMethod, caminho, confirmar);
    if (!decision.allowed) return fail(decision.reason);
    return run(() => client.request(metodo as HttpMethod, normalizePath(caminho), { query, body: metodo === 'GET' ? undefined : corpo }));
  });
};
