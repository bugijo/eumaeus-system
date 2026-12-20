# Eumaeus MCP

Servidor MCP que deixa uma IA usar o Eumaeus. Funciona de dois jeitos:

- **Pelo site** (`https://eumaeus.com.br/mcp`): Claude no navegador, no app do celular e no Desktop
  (conector personalizado), Meta Muse e outros clientes com MCP remoto. Login com OAuth na página do Eumaeus.
- **No computador** (stdio): Claude Code, Claude Desktop, Codex, Cursor.

Com isso a IA pode usar o Eumaeus com uma conta da equipe: buscar e cadastrar tutores e pets, agendar, consultar estoque,
vendas e caixa, e chamar qualquer endpoint da API com travas para ações sensíveis.

## Como funciona

- Roda no seu computador (transporte stdio). O cliente de IA inicia o processo.
- Entra no Eumaeus como uma **conta da equipe**. A senha é digitada uma vez no terminal e não é gravada;
  só o refresh token fica salvo em `~/.config/eumaeus-mcp/sessao.json` (permissão 600, fora do repositório).
- O access token (15 min) fica em memória e é renovado sozinho.
- O que a IA pode fazer é o que a conta pode fazer: cargo e módulos liberados pelo dono em
  **Configurações → Equipe e acessos**. A API recusa o resto (403).

## Conectar pelo site (Claude no navegador/celular, Meta Muse)

Endereço do conector: `https://eumaeus.com.br/mcp` (Streamable HTTP com OAuth; não precisa de chave).

- **Claude (claude.ai, app do celular, Desktop):** Configurações → Conectores → Adicionar conector personalizado,
  cole o endereço e clique em Conectar. Confira no seu plano se conectores personalizados estão liberados.
- **Meta Muse:** peça no chat: "Crie um conector personalizado chamado Eumaeus para o servidor MCP
  `https://eumaeus.com.br/mcp`, com Streamable HTTP e OAuth". Relatos de terceiros (dez/2026) dizem que o Muse pede aprovação a cada chamada; não testado aqui.

Ao conectar, abre a página **Conectar uma IA ao Eumaeus**: confira o nome do app e o site de volta,
entre com o e-mail e a senha da conta que a IA vai usar e autorize.

Como funciona por dentro (serviço `mcp` no `deploy/docker-compose.prod.yml`, rotas no `Caddyfile`):

- Cada conexão faz login próprio no Eumaeus (uma sessão por aparelho; não derruba o navegador nem o celular).
- O refresh token do Eumaeus fica criptografado (AES-256-GCM, chave `MCP_ENCRYPTION_KEY` do `deploy/.env`)
  no volume `mcp_data`; os tokens OAuth ficam só como hash. Access token OAuth: 1 hora; refresh: 90 dias, girando a cada uso.
- Tirar o acesso: desconectar no app de IA, trocar a senha da conta ou desativar o usuário. Nos dois últimos
  casos a conexão cai na próxima chamada.
- Limites contra senha chutada: 5 tentativas por pedido de login, 10 por IP a cada 15 minutos, mais o limitador da API.
- Registros (`docker compose logs mcp`): aplicativo registrado, login recusado, autorização e revogação. Sem senha nem token.

## 1. Criar a conta da IA (recomendado)

No Eumaeus, como dono: **Configurações → Equipe e acessos → novo usuário**, por exemplo
"Assistente IA", com e-mail próprio e senha forte. Escolha o cargo e marque só os módulos que a IA deve usar.

Por que uma conta separada: dá para ver e revogar o acesso da IA sem mexer na sua, e trocar a sua senha
não derruba a IA (nem o contrário). Usar a própria conta do dono também funciona, mas a IA passa a ter acesso a tudo.

## 2. Instalar e entrar

```bash
cd mcp
npm install
npm run build
npm run login        # pede e-mail e senha da conta da IA
```

Para sair e apagar a sessão: `node dist/index.js logout`.
Para usar outro endereço (ex.: o sistema local de testes): `EUMAEUS_API_URL=http://localhost:8088 npm run login`.

## 3. Ligar no cliente de IA

Troque `CAMINHO` pelo caminho completo da pasta `Eumaeus/mcp`.

**Claude Code**

```bash
claude mcp add eumaeus -- node CAMINHO/dist/index.js
```

**Claude Desktop** (`claude_desktop_config.json`) e clientes com o mesmo formato (Cursor etc.)

```json
{
  "mcpServers": {
    "eumaeus": { "command": "node", "args": ["CAMINHO/dist/index.js"] }
  }
}
```

**Codex** (`~/.codex/config.toml`)

```toml
[mcp_servers.eumaeus]
command = "node"
args = ["CAMINHO/dist/index.js"]
```

Variáveis opcionais: `EUMAEUS_API_URL` (padrão `https://eumaeus.com.br`) e `EUMAEUS_MCP_SESSION`
(arquivo da sessão).

## Ferramentas

| Tipo | Ferramentas |
|---|---|
| Leitura | `eumaeus_quem_sou`, `eumaeus_painel`, `eumaeus_buscar_tutores`, `eumaeus_ver_tutor`, `eumaeus_buscar_pets`, `eumaeus_ver_pet`, `eumaeus_listar_agendamentos`, `eumaeus_buscar_produtos`, `eumaeus_resumo_estoque`, `eumaeus_listar_servicos`, `eumaeus_listar_vendas`, `eumaeus_caixa_atual`, `eumaeus_endpoints` |
| Cadastro | `eumaeus_cadastrar_tutor`, `eumaeus_atualizar_tutor`, `eumaeus_cadastrar_pet`, `eumaeus_agendar`, `eumaeus_status_agendamento`, `eumaeus_cadastrar_produto`, `eumaeus_atualizar_produto` |
| Geral | `eumaeus_api`: qualquer endpoint (lista em `eumaeus_endpoints`) |

### Travas da `eumaeus_api`

- **Bloqueado**: login e sessão, cadastro de clínica, portal do tutor e troca da própria senha.
- **Exige `confirmar: true`** (a IA deve pedir sua aprovação antes): exclusões; tudo de caixa e vendas
  (abrir, sangria/suprimento, fechar, vender, cancelar); faturas e nota fiscal; despesas e financeiro;
  venda e consumo de pacotes; ajustes, perdas e mudanças de estoque; usuários e acessos; configurações; envio de comunicação.
- Entrada de mercadoria (`/api/inventory/receipts`) e cadastros clínicos comuns passam sem confirmação.
- O resto (consultas e cadastros comuns) passa direto, dentro do acesso da conta.

A trava é uma segunda camada. A proteção principal é o acesso da conta: libere à IA só os módulos necessários.

## Desenvolvimento

```bash
npm test                          # testes unitários (cliente e travas)
node scripts/gerar-endpoints.mjs  # atualiza src/endpoints.ts a partir das rotas do backend
# teste de ponta a ponta, só contra a API local:
EUMAEUS_API_URL=http://localhost:8088 EUMAEUS_MCP_SESSION=/tmp/sessao-teste.json \
TEST_OWNER_EMAIL=... TEST_OWNER_PASSWORD=... node scripts/smoke-local.mjs
```

## Limites conhecidos

- Remoto: só ferramentas (sem resources/prompts) e sem avisos espontâneos; a IA age quando você pede.
- Remoto (relatado por terceiros, não testado): o Muse pede aprovação a cada chamada, então tarefas agendadas dele ficam esperando seu toque.
- A API não tem busca por texto de tutores: a busca percorre até 2.000 tutores (20 páginas de 100).
- A agenda é filtrada no próprio MCP a partir da lista completa de agendamentos.
