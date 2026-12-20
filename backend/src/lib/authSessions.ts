// Encerra todas as sessões de login de uma conta (troca de senha, desativação, mudança de acesso).
// Aceita o prisma ou um cliente de transação.
export const revokeAllSessions = async (client: any, authProfileId: number): Promise<void> => {
  await client.authSession.deleteMany({ where: { authProfileId } });
  await client.authProfile.update({ where: { id: authProfileId }, data: { refreshToken: null } });
};
