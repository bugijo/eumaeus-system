// Gerado por scripts/gerar-endpoints.mjs a partir de backend/src/routes. Não editar à mão.
export interface Endpoint { modulo: string; metodo: string; caminho: string }
export const ENDPOINTS: Endpoint[] = [
 {
  "modulo": "tutores",
  "metodo": "GET",
  "caminho": "/api/tutors/stats"
 },
 {
  "modulo": "tutores",
  "metodo": "GET",
  "caminho": "/api/tutors"
 },
 {
  "modulo": "tutores",
  "metodo": "GET",
  "caminho": "/api/tutors/:id"
 },
 {
  "modulo": "tutores",
  "metodo": "POST",
  "caminho": "/api/tutors"
 },
 {
  "modulo": "tutores",
  "metodo": "PUT",
  "caminho": "/api/tutors/:id"
 },
 {
  "modulo": "tutores",
  "metodo": "DELETE",
  "caminho": "/api/tutors/:id"
 },
 {
  "modulo": "pets",
  "metodo": "GET",
  "caminho": "/api/pets"
 },
 {
  "modulo": "pets",
  "metodo": "GET",
  "caminho": "/api/pets/:id"
 },
 {
  "modulo": "pets",
  "metodo": "POST",
  "caminho": "/api/pets"
 },
 {
  "modulo": "pets",
  "metodo": "PUT",
  "caminho": "/api/pets/:id"
 },
 {
  "modulo": "pets",
  "metodo": "DELETE",
  "caminho": "/api/pets/:id"
 },
 {
  "modulo": "agenda",
  "metodo": "GET",
  "caminho": "/api/appointments"
 },
 {
  "modulo": "agenda",
  "metodo": "GET",
  "caminho": "/api/appointments/:id"
 },
 {
  "modulo": "agenda",
  "metodo": "POST",
  "caminho": "/api/appointments"
 },
 {
  "modulo": "agenda",
  "metodo": "PUT",
  "caminho": "/api/appointments/:id"
 },
 {
  "modulo": "agenda",
  "metodo": "PATCH",
  "caminho": "/api/appointments/:id/status"
 },
 {
  "modulo": "agenda",
  "metodo": "DELETE",
  "caminho": "/api/appointments/:id"
 },
 {
  "modulo": "prontuario",
  "metodo": "POST",
  "caminho": "/api/records/direct"
 },
 {
  "modulo": "prontuario",
  "metodo": "POST",
  "caminho": "/api/records/:appointmentId"
 },
 {
  "modulo": "prontuario",
  "metodo": "GET",
  "caminho": "/api/records/pets/:petId/records"
 },
 {
  "modulo": "prontuario",
  "metodo": "GET",
  "caminho": "/api/records/appointments/:appointmentId/record"
 },
 {
  "modulo": "prontuario",
  "metodo": "GET",
  "caminho": "/api/records/products"
 },
 {
  "modulo": "estoque",
  "metodo": "GET",
  "caminho": "/api/products"
 },
 {
  "modulo": "estoque",
  "metodo": "GET",
  "caminho": "/api/products/stats"
 },
 {
  "modulo": "estoque",
  "metodo": "GET",
  "caminho": "/api/products/:id"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/products"
 },
 {
  "modulo": "estoque",
  "metodo": "PUT",
  "caminho": "/api/products/:id"
 },
 {
  "modulo": "estoque",
  "metodo": "DELETE",
  "caminho": "/api/products/:id"
 },
 {
  "modulo": "painel",
  "metodo": "GET",
  "caminho": "/api/dashboard/stats"
 },
 {
  "modulo": "painel",
  "metodo": "GET",
  "caminho": "/api/dashboard/upcoming-appointments"
 },
 {
  "modulo": "painel",
  "metodo": "GET",
  "caminho": "/api/dashboard/recent-activities"
 },
 {
  "modulo": "painel",
  "metodo": "GET",
  "caminho": "/api/dashboard/activity"
 },
 {
  "modulo": "painel",
  "metodo": "GET",
  "caminho": "/api/dashboard/assistant"
 },
 {
  "modulo": "painel",
  "metodo": "GET",
  "caminho": "/api/dashboard/assistant/reminders"
 },
 {
  "modulo": "painel",
  "metodo": "POST",
  "caminho": "/api/dashboard/assistant/reminders/:id/snooze"
 },
 {
  "modulo": "painel",
  "metodo": "POST",
  "caminho": "/api/dashboard/assistant/reminders/:id/dismiss"
 },
 {
  "modulo": "painel",
  "metodo": "POST",
  "caminho": "/api/dashboard/assistant/reminders/:id/resolve"
 },
 {
  "modulo": "faturas",
  "metodo": "POST",
  "caminho": "/api/invoices/from-appointment/:appointmentId"
 },
 {
  "modulo": "faturas",
  "metodo": "GET",
  "caminho": "/api/invoices/stats"
 },
 {
  "modulo": "faturas",
  "metodo": "GET",
  "caminho": "/api/invoices"
 },
 {
  "modulo": "faturas",
  "metodo": "GET",
  "caminho": "/api/invoices/appointment/:appointmentId"
 },
 {
  "modulo": "faturas",
  "metodo": "GET",
  "caminho": "/api/invoices/:id"
 },
 {
  "modulo": "faturas",
  "metodo": "PATCH",
  "caminho": "/api/invoices/:id/status"
 },
 {
  "modulo": "faturas",
  "metodo": "POST",
  "caminho": "/api/invoices/:id/discounts"
 },
 {
  "modulo": "faturas",
  "metodo": "POST",
  "caminho": "/api/invoices/:id/issue-nfe"
 },
 {
  "modulo": "faturas",
  "metodo": "GET",
  "caminho": "/api/invoices/:id/nfe-status"
 },
 {
  "modulo": "faturas",
  "metodo": "GET",
  "caminho": "/api/invoices/:id/nfe-pdf"
 },
 {
  "modulo": "faturas",
  "metodo": "DELETE",
  "caminho": "/api/invoices/:id/cancel-nfe"
 },
 {
  "modulo": "agenda",
  "metodo": "GET",
  "caminho": "/api/availability"
 },
 {
  "modulo": "agenda",
  "metodo": "GET",
  "caminho": "/api/availability/check"
 },
 {
  "modulo": "servicos",
  "metodo": "POST",
  "caminho": "/api/services"
 },
 {
  "modulo": "servicos",
  "metodo": "PUT",
  "caminho": "/api/services/:id"
 },
 {
  "modulo": "servicos",
  "metodo": "DELETE",
  "caminho": "/api/services/:id"
 },
 {
  "modulo": "servicos",
  "metodo": "GET",
  "caminho": "/api/services"
 },
 {
  "modulo": "servicos",
  "metodo": "GET",
  "caminho": "/api/services/categories"
 },
 {
  "modulo": "servicos",
  "metodo": "GET",
  "caminho": "/api/services/:id"
 },
 {
  "modulo": "comunicacao",
  "metodo": "PUT",
  "caminho": "/api/tutors/:tutorId/communication-preferences"
 },
 {
  "modulo": "comunicacao",
  "metodo": "GET",
  "caminho": "/api/tutors/:tutorId/communication-preferences"
 },
 {
  "modulo": "comunicacao",
  "metodo": "GET",
  "caminho": "/api/tutors/:tutorId/communication-history"
 },
 {
  "modulo": "comunicacao",
  "metodo": "POST",
  "caminho": "/api/communication/outbox/dispatch-simulation"
 },
 {
  "modulo": "pacotes",
  "metodo": "GET",
  "caminho": "/api/packages"
 },
 {
  "modulo": "pacotes",
  "metodo": "POST",
  "caminho": "/api/packages"
 },
 {
  "modulo": "pacotes",
  "metodo": "POST",
  "caminho": "/api/packages/:packageId/purchases"
 },
 {
  "modulo": "pacotes",
  "metodo": "GET",
  "caminho": "/api/packages/contracts/:contractId"
 },
 {
  "modulo": "pacotes",
  "metodo": "POST",
  "caminho": "/api/packages/contracts/:contractId/consume"
 },
 {
  "modulo": "pacotes",
  "metodo": "POST",
  "caminho": "/api/packages/sessions/:sessionId/reverse"
 },
 {
  "modulo": "estoque",
  "metodo": "GET",
  "caminho": "/api/inventory/lots"
 },
 {
  "modulo": "estoque",
  "metodo": "GET",
  "caminho": "/api/inventory/movements"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/receipts"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/issues"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/changes"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/adjustments"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/losses"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/returns"
 },
 {
  "modulo": "estoque",
  "metodo": "GET",
  "caminho": "/api/inventory/nfe"
 },
 {
  "modulo": "estoque",
  "metodo": "GET",
  "caminho": "/api/inventory/nfe/:id(\\\\d+)/xml"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/nfe/preview"
 },
 {
  "modulo": "estoque",
  "metodo": "POST",
  "caminho": "/api/inventory/nfe/import"
 },
 {
  "modulo": "vacinas",
  "metodo": "GET",
  "caminho": "/api/vaccinations/pets/:petId"
 },
 {
  "modulo": "vacinas",
  "metodo": "POST",
  "caminho": "/api/vaccinations/pets/:petId"
 },
 {
  "modulo": "receitas",
  "metodo": "POST",
  "caminho": "/api/records/:recordId/prescriptions"
 },
 {
  "modulo": "receitas",
  "metodo": "GET",
  "caminho": "/api/records/:recordId/prescriptions"
 },
 {
  "modulo": "receitas",
  "metodo": "GET",
  "caminho": "/api/prescriptions/:id"
 },
 {
  "modulo": "receitas",
  "metodo": "GET",
  "caminho": "/api/prescriptions/:id/versions"
 },
 {
  "modulo": "receitas",
  "metodo": "PUT",
  "caminho": "/api/prescriptions/:id"
 },
 {
  "modulo": "receitas",
  "metodo": "PATCH",
  "caminho": "/api/prescriptions/:id/review"
 },
 {
  "modulo": "receitas",
  "metodo": "GET",
  "caminho": "/api/prescriptions/:id/print"
 },
 {
  "modulo": "receitas",
  "metodo": "GET",
  "caminho": "/api/prescriptions/:id/pdf"
 },
 {
  "modulo": "receitas",
  "metodo": "POST",
  "caminho": "/api/prescriptions/:id/shares"
 },
 {
  "modulo": "receitas",
  "metodo": "POST",
  "caminho": "/api/prescription-shares/:shareId/queue"
 },
 {
  "modulo": "receitas",
  "metodo": "GET",
  "caminho": "/api/prescription-shares/:shareId"
 },
 {
  "modulo": "receitas",
  "metodo": "DELETE",
  "caminho": "/api/prescriptions/:id"
 },
 {
  "modulo": "receitas",
  "metodo": "GET",
  "caminho": "/api/prescriptions"
 },
 {
  "modulo": "financeiro",
  "metodo": "GET",
  "caminho": "/api/financial/centers"
 },
 {
  "modulo": "financeiro",
  "metodo": "GET",
  "caminho": "/api/financial/expenses"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/centers"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/accounting/prepare"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/accounting/pdf"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/accounting/share"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/accounting/share/:shareId/queue"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/expenses"
 },
 {
  "modulo": "financeiro",
  "metodo": "GET",
  "caminho": "/api/financial/allocation-rules"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/allocation-rules"
 },
 {
  "modulo": "financeiro",
  "metodo": "DELETE",
  "caminho": "/api/financial/allocation-rules/:id"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/expenses/allocated"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/invoices/:id/payments"
 },
 {
  "modulo": "financeiro",
  "metodo": "POST",
  "caminho": "/api/financial/payments/:paymentId/reverse"
 },
 {
  "modulo": "caixa/vendas",
  "metodo": "GET",
  "caminho": "/api/sales"
 },
 {
  "modulo": "caixa/vendas",
  "metodo": "GET",
  "caminho": "/api/sales/barcode/:code"
 },
 {
  "modulo": "caixa/vendas",
  "metodo": "GET",
  "caminho": "/api/sales/chargeable-services"
 },
 {
  "modulo": "caixa/vendas",
  "metodo": "GET",
  "caminho": "/api/sales/:id"
 },
 {
  "modulo": "caixa/vendas",
  "metodo": "POST",
  "caminho": "/api/sales"
 },
 {
  "modulo": "caixa/vendas",
  "metodo": "POST",
  "caminho": "/api/sales/:id/cancel"
 },
 {
  "modulo": "ajuda",
  "metodo": "GET",
  "caminho": "/api/help/articles"
 },
 {
  "modulo": "ajuda",
  "metodo": "GET",
  "caminho": "/api/help/assistant/status"
 },
 {
  "modulo": "ajuda",
  "metodo": "POST",
  "caminho": "/api/help/assistant"
 },
 {
  "modulo": "caixa",
  "metodo": "GET",
  "caminho": "/api/cash/current"
 },
 {
  "modulo": "caixa",
  "metodo": "GET",
  "caminho": "/api/cash/sessions"
 },
 {
  "modulo": "caixa",
  "metodo": "POST",
  "caminho": "/api/cash/open"
 },
 {
  "modulo": "caixa",
  "metodo": "POST",
  "caminho": "/api/cash/movements"
 },
 {
  "modulo": "caixa",
  "metodo": "POST",
  "caminho": "/api/cash/close"
 },
 {
  "modulo": "equipe",
  "metodo": "GET",
  "caminho": "/api/users/roles"
 },
 {
  "modulo": "equipe",
  "metodo": "GET",
  "caminho": "/api/users/me/access"
 },
 {
  "modulo": "equipe",
  "metodo": "GET",
  "caminho": "/api/users/me/billing"
 },
 {
  "modulo": "equipe",
  "metodo": "POST",
  "caminho": "/api/users/me/password"
 },
 {
  "modulo": "equipe",
  "metodo": "GET",
  "caminho": "/api/users"
 },
 {
  "modulo": "equipe",
  "metodo": "POST",
  "caminho": "/api/users"
 },
 {
  "modulo": "equipe",
  "metodo": "PATCH",
  "caminho": "/api/users/:id"
 },
 {
  "modulo": "equipe",
  "metodo": "POST",
  "caminho": "/api/users/:id/password"
 },
 {
  "modulo": "especialistas",
  "metodo": "GET",
  "caminho": "/api/specialists"
 },
 {
  "modulo": "especialistas",
  "metodo": "POST",
  "caminho": "/api/specialists"
 },
 {
  "modulo": "especialistas",
  "metodo": "POST",
  "caminho": "/api/specialists/:id/availability"
 },
 {
  "modulo": "especialistas",
  "metodo": "POST",
  "caminho": "/api/specialists/assignments"
 },
 {
  "modulo": "especialistas",
  "metodo": "PATCH",
  "caminho": "/api/specialists/assignments/:id/confirm"
 },
 {
  "modulo": "configuracoes",
  "metodo": "GET",
  "caminho": "/api/settings/notifications"
 },
 {
  "modulo": "configuracoes",
  "metodo": "PUT",
  "caminho": "/api/settings/notifications"
 },
 {
  "modulo": "configuracoes",
  "metodo": "POST",
  "caminho": "/api/settings/notifications/test"
 },
 {
  "modulo": "configuracoes",
  "metodo": "POST",
  "caminho": "/api/settings/notifications/reset"
 },
 {
  "modulo": "configuracoes",
  "metodo": "GET",
  "caminho": "/api/settings/notifications/stats"
 },
 {
  "modulo": "configuracoes",
  "metodo": "GET",
  "caminho": "/api/settings/notifications/template-variables"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "GET",
  "caminho": "/api/care/hospitalizations"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/hospitalizations"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/hospitalizations/:id/tasks"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "PATCH",
  "caminho": "/api/care/hospitalization-tasks/:id/execute"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/hospitalizations/:id/prescriptions"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "PATCH",
  "caminho": "/api/care/hospitalizations/:id/discharge"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/hospitalizations/:id/handoffs"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "GET",
  "caminho": "/api/care/surgeries"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/surgeries"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/surgeries/:id/budgets"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/surgeries/:id/consents"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/surgeries/:id/checklist"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "PATCH",
  "caminho": "/api/care/surgery-checklist/:id/complete"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "POST",
  "caminho": "/api/care/surgeries/:id/instructions"
 },
 {
  "modulo": "internacao/cirurgia",
  "metodo": "PATCH",
  "caminho": "/api/care/surgery-instructions/:id/approve"
 },
 {
  "modulo": "pets",
  "metodo": "GET",
  "caminho": "/api/tutors/:tutorId/pets"
 },
 {
  "modulo": "pets",
  "metodo": "POST",
  "caminho": "/api/tutors/:tutorId/pets"
 }
];
