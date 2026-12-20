export const INSTRUCTIONS = `Acesso ao Eumaeus (gestão de clínica veterinária e pet shop) com a conta da equipe que autorizou a conexão.
- Antes de cadastrar, procure (tutor, pet, produto) para não duplicar.
- Um tutor pode ter muitos pets; cadastre um por vez.
- Ações sensíveis (excluir, cancelar venda, nota fiscal, fechar caixa, acessos, configurações) pela eumaeus_api exigem confirmar: true, e só depois que o usuário aprovar explicitamente na conversa.
- Não invente dados: se faltar algo (telefone, data, preço), pergunte.
- O acesso é o da conta: se vier 403, o dono precisa liberar o módulo para essa conta.`;
