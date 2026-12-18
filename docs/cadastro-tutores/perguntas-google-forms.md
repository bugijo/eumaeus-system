# Google Forms — cadastro de tutor e pet

As perguntas abaixo seguem os campos que o Eumaeus guarda. As respostas não entram sozinhas
no sistema: alguém da equipe precisa digitá-las em **Tutores → Novo** e depois em **Pets → Novo**.

## Antes de criar

| Configuração | Valor |
|---|---|
| Configurações → Respostas → Coletar endereços de e-mail | **Não coletar** (o e-mail é uma pergunta própria, opcional) |
| Configurações → Respostas → Permitir edição após o envio | Desligado |
| Configurações → Respostas → Limitar a 1 resposta | Desligado (exige login no Google e afasta quem não tem conta) |
| Planilha de respostas | Não criar planilha compartilhada; ler as respostas pelo próprio Forms |
| Quem edita o formulário | Só a conta da clínica |
| Depois de cadastrar no sistema | Excluir a resposta no Forms (Respostas → Individual → lixeira) |

## Descrição do formulário (colar no topo)

> Cadastro para atendimento na clínica e no pet shop. Seus dados são usados para o cadastro do
> tutor e dos pets, para o atendimento, para contato sobre consultas, vacinas e serviços, e para
> cobrança e emissão de nota. Este formulário fica no Google Forms; depois que o cadastro é
> feito no nosso sistema, a resposta é apagada do formulário. Não repassamos seus dados a outras
> empresas, salvo quando a lei exigir. Você pode pedir a correção ou a exclusão dos dados a
> qualquer momento.

## Seção 1 — Tutor

| # | Pergunta | Tipo | Obrigatória | Validação |
|---|---|---|---|---|
| 1 | Nome completo | Resposta curta | Sim | — |
| 2 | Celular / WhatsApp com DDD | Resposta curta | Sim | Expressão regular → Corresponde: `^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$` · mensagem: "Informe com DDD, ex.: (16) 99999-9999" |
| 3 | E-mail | Resposta curta | Não | Texto → E-mail · ajuda: "Se não tiver, deixe em branco" |
| 4 | CPF | Resposta curta | Não | Expressão regular → Corresponde: `^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$` · ajuda: "Usado em cobrança e nota fiscal" |
| 5 | Endereço (rua, número, bairro, cidade) | Parágrafo | Não | — |
| 6 | Quantos pets você quer cadastrar? | Múltipla escolha: 1, 2, 3 | Sim | Ativar "Ir para a seção com base na resposta" |

O Forms confere só o formato do CPF. O dígito verificador é conferido pelo Eumaeus na hora de digitar:
se o sistema recusar, confirme o CPF com o tutor.

## Seção 2 — Pet 1 (e seções 3 e 4 iguais, para Pet 2 e Pet 3)

| # | Pergunta | Tipo | Obrigatória |
|---|---|---|---|
| 1 | Nome do pet | Resposta curta | Sim |
| 2 | Espécie | Múltipla escolha: Cão, Gato, Outro… | Sim |
| 3 | Raça (se não souber, escreva SRD) | Resposta curta | Não |
| 4 | Data de nascimento (se não souber, a idade aproximada) | Resposta curta | Não |

Navegação: resposta "1" na pergunta 6 → Seção 2 e depois Enviar; "2" → Seções 2 e 3; "3" → Seções 2, 3 e 4.

## Seção final — Autorizações

| # | Pergunta | Tipo | Obrigatória |
|---|---|---|---|
| 1 | Aceito receber lembretes de vacinas, consultas e serviços por WhatsApp ou e-mail | Caixa de seleção | Não |
| 2 | Aceito receber ofertas e novidades da loja | Caixa de seleção | Não |

## Mensagem para enviar o link (revisar antes de mandar)

> Olá! Estamos atualizando o cadastro dos tutores e pets. Leva 2 minutos:
> [link do formulário]
> Se preferir, preenchemos juntos na próxima visita.

## Como digitar no Eumaeus

| Resposta do Forms | Campo no Eumaeus |
|---|---|
| Nome completo | Tutores → Nome Completo |
| E-mail em branco | Marcar "Tutor não tem e-mail" |
| CPF | Tutores → CPF (aceita com ou sem pontos) |
| Pet: nome, espécie, raça | Pets → Nome, Espécie, Raça |
| Idade aproximada (sem data) | Pets → Data de nascimento: 1º de janeiro do ano estimado |
| Autorizações | Ainda sem campo na tela de cadastro (o banco já tem preferências de comunicação, sem tela); guardar a ficha assinada ou anotar |
