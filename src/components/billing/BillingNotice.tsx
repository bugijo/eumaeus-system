import { useMyBilling } from '@/api/userApi';

const SUPPORT_WHATSAPP = '5516997710878';
const whatsappLink = `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent('Olá! Quero regularizar a cobrança da assinatura do Eumaeus.')}`;

/** Aviso no topo do painel enquanto a cobrança está recusada dentro da tolerância de 7 dias. */
export default function BillingNotice() {
  const { data } = useMyBilling();
  if (!data) return null;
  const deadline = new Date(data.deadline).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  return (
    <div role="alert" className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
      <p>A cobrança da assinatura não foi aprovada. Regularize até {deadline} para evitar a suspensão do acesso.</p>
      <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-medium underline">
        Falar com a equipe no WhatsApp
      </a>
    </div>
  );
}
