const esc = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export interface LoginPageInput {
  pendingId: string;
  clientName: string;
  redirectHost: string;
  email?: string;
  error?: string;
}

/** Página de consentimento e login. Sem JavaScript; o formulário volta para /authorize/login. */
export const renderLoginPage = (input: LoginPageInput): string => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Conectar IA ao Eumaeus</title>
<style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f6f5;color:#1d2a25;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{background:#fff;max-width:420px;width:calc(100% - 32px);padding:28px;border-radius:14px;box-shadow:0 4px 24px rgba(0,0,0,.08)}
h1{font-size:1.3rem;margin:0 0 12px}p{line-height:1.45;margin:0 0 12px}.app{font-weight:600}
.warn{background:#fff7e6;border:1px solid #f0d9a8;padding:10px 12px;border-radius:8px;font-size:.92rem}
.err{background:#fdecec;border:1px solid #f3b4b4;padding:10px 12px;border-radius:8px;color:#8a1c1c}
label{display:block;margin:14px 0 6px;font-weight:600}input{width:100%;box-sizing:border-box;padding:11px;border:1px solid #c9d3cf;border-radius:8px;font-size:1rem}
button{margin-top:18px;width:100%;padding:12px;border:0;border-radius:8px;background:#1f6f54;color:#fff;font-size:1rem;font-weight:600;cursor:pointer}
small{display:block;margin-top:14px;color:#5b6b65}
</style></head><body><main>
<h1>Conectar uma IA ao Eumaeus</h1>
<p><span class="app">${esc(input.clientName)}</span> quer usar o Eumaeus com a sua conta.</p>
<p class="warn">A IA vai poder fazer tudo o que essa conta pode fazer no sistema. Depois de autorizar, você volta para <strong>${esc(input.redirectHost)}</strong>. Se não foi você que pediu essa conexão, feche esta página.</p>
${input.error ? `<p class="err">${esc(input.error)}</p>` : ''}
<form method="post" action="/mcp/login" autocomplete="on">
<input type="hidden" name="pending" value="${esc(input.pendingId)}">
<label for="email">E-mail</label><input id="email" name="email" type="email" required value="${esc(input.email)}" autocomplete="username">
<label for="password">Senha</label><input id="password" name="password" type="password" required autocomplete="current-password">
<button type="submit">Entrar e autorizar</button>
</form>
<small>Para tirar o acesso depois: desconecte no app de IA, troque a senha da conta ou desative o usuário em Configurações → Equipe e acessos.</small>
</main></body></html>`;

export const renderMessagePage = (title: string, message: string): string =>
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>` +
  `<body style="font-family:system-ui,sans-serif;max-width:480px;margin:60px auto;padding:0 16px"><h1 style="font-size:1.3rem">${esc(title)}</h1><p>${esc(message)}</p></body></html>`;
