// Em /src/controllers/authController.ts
import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'node:crypto';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { config } from '../config/env';
import { prisma } from '../lib/prisma';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';

const isRefreshTokenPayload = (
  payload: string | JwtPayload,
): payload is JwtPayload & { authProfileId: number } => (
  typeof payload !== 'string' &&
  Number.isInteger(payload.authProfileId) &&
  payload.authProfileId > 0
);

/**
 * Refresh token guardado só como hash: quem lê o banco (ou um dump de backup) não ganha sessões.
 * Tokens antigos, gravados em texto antes desta mudança, continuam aceitos até a próxima rotação.
 */
export const hashRefreshToken = (token: string): string => `sha256:${createHash('sha256').update(token).digest('hex')}`;
const storedRefreshMatches = (token: string) => ({ in: [hashRefreshToken(token), token] });

// Cada login vira uma sessão própria (AuthSession). Entrar em outro aparelho não derruba os demais.
export const MAX_SESSIONS_PER_PROFILE = 20;
const SESSION_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

const createSession = async (authProfileId: number, refreshToken: string): Promise<void> => {
  await prisma.authSession.create({ data: { authProfileId, tokenHash: hashRefreshToken(refreshToken) } });
  // Limpeza: sessões vencidas e o excedente mais antigo (o limite evita crescer sem fim).
  await prisma.authSession.deleteMany({
    where: { authProfileId, createdAt: { lt: new Date(Date.now() - SESSION_MAX_AGE_MS) } },
  });
  const extras = await prisma.authSession.findMany({
    where: { authProfileId },
    orderBy: { createdAt: 'desc' },
    skip: MAX_SESSIONS_PER_PROFILE,
    select: { id: true },
  });
  if (extras.length > 0) {
    await prisma.authSession.deleteMany({ where: { id: { in: extras.map((row: { id: number }) => row.id) } } });
  }
};

// Aceita a sessão por aparelho ou o refresh token legado gravado no AuthProfile (logins antigos).
const refreshTokenIsStored = async (authProfileId: number, refreshToken: string): Promise<boolean> => {
  const session = await prisma.authSession.findFirst({
    where: { authProfileId, tokenHash: hashRefreshToken(refreshToken) },
    select: { id: true },
  });
  if (session) return true;
  const legacy = await prisma.authProfile.count({
    where: { id: authProfileId, refreshToken: storedRefreshMatches(refreshToken) },
  });
  return legacy === 1;
};


// Hash de custo igual ao das senhas reais: e-mail inexistente leva o mesmo tempo que senha errada.
// Hash de 32 bytes aleatórios descartados (nenhuma senha corresponde a ele).
const DUMMY_PASSWORD_HASH = '$2b$12$dDN3F8b.0Q8IiadtDAM4n.UAMcsghKW1gO0EmaOz5KS.3sR3lNm6m';

export const shouldRejectProductionPassword = (
  password: unknown,
  environment = config.app.env,
): boolean => (
  environment.trim().toLowerCase() === 'production' &&
  (typeof password !== 'string' || password.length < 12)
);

export default {
  async login(req: Request, res: Response): Promise<Response | void> {
    try {
      const { email, password } = req.body;

      if (
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        shouldRejectProductionPassword(password)
      ) {
        return res.status(401).json({ message: 'Credenciais inválidas' });
      }

      // PASSO 1: Buscar o AuthProfile e TUDO que precisamos de uma só vez com 'include'.
      // Esta é a forma mais segura de garantir que o TypeScript entenda os dados.
      const authProfile = await prisma.authProfile.findUnique({
        where: { email },
        include: {
          user: {
            include: {
              role: true,
            },
          },
          tutor: true,
        },
      });

      // Sempre roda o bcrypt: sem isso, e-mail inexistente respondia em microssegundos e revelava quem tem conta.
      const isPasswordValid = await bcrypt.compare(password, authProfile?.password || DUMMY_PASSWORD_HASH);
      if (!authProfile || !isPasswordValid) {
        return res.status(401).json({ message: 'Credenciais inválidas' });
      }

      // Conta criada pela contratação online ainda sem o e-mail confirmado (só depois da senha certa).
      if ((authProfile as { emailVerifiedAt?: Date | null }).emailVerifiedAt === null) {
        return res.status(403).json({ message: 'Confirme seu e-mail para entrar. Enviamos o link na criação da conta.', code: 'EMAIL_NOT_VERIFIED' });
      }

      // O resto da nossa lógica condicional, agora com 100% de certeza dos tipos.
      let tokenPayload;
      let userPayload;

      if (authProfile.user) {
        if (authProfile.user.active === false) {
          return res.status(403).json({ message: 'Acesso revogado' });
        }
        const userRole = authProfile.user.role?.name || 'FUNCIONARIO';
        tokenPayload = { id: authProfile.user.id, type: 'user', role: userRole, clinicId: authProfile.user.clinicId };
        userPayload = { id: authProfile.user.id, name: authProfile.user.name, email: authProfile.email, role: userRole, type: 'user', clinicId: authProfile.user.clinicId };
      } else if (authProfile.tutor && !(authProfile.tutor as any).deletedAt) {
        tokenPayload = { id: authProfile.tutor.id, type: 'tutor', role: 'ADMIN', clinicId: authProfile.tutor.clinicId };
        userPayload = { id: authProfile.tutor.id, name: authProfile.tutor.name, email: authProfile.email, role: 'ADMIN', type: 'tutor', clinicId: authProfile.tutor.clinicId };
      } else {
        return res.status(403).json({ message: 'Acesso negado. Perfil não associado a uma conta ativa.' });
      }

      const accessToken = jwt.sign(tokenPayload, config.jwt.secret, {
        algorithm: 'HS256',
        expiresIn: config.jwt.accessExpiresIn,
      });
      // jti aleatório: dois logins no mesmo segundo geram tokens (e sessões) diferentes.
      const refreshToken = jwt.sign({ authProfileId: authProfile.id, jti: randomUUID() }, config.jwt.refreshSecret, {
        algorithm: 'HS256',
        expiresIn: config.jwt.refreshExpiresIn,
      });

      await createSession(authProfile.id, refreshToken);

      return res.status(200).json({ accessToken, refreshToken, user: userPayload });

    } catch {
      console.error('Erro no login.');
      return res.status(500).json({ message: "Erro interno do servidor" });
    }
  },

  async refresh(req: Request, res: Response): Promise<Response | void> {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        return res.status(401).json({ message: 'Refresh token não fornecido' });
      }

      // 1. Verificar se o refresh token é válido
      let decoded: JwtPayload & { authProfileId: number };
      try {
        const verifiedPayload = jwt.verify(refreshToken, config.jwt.refreshSecret, {
          algorithms: ['HS256'],
        });

        if (!isRefreshTokenPayload(verifiedPayload)) {
          return res.status(401).json({ message: 'Refresh token inválido' });
        }

        decoded = verifiedPayload;
      } catch {
        return res.status(401).json({ message: 'Refresh token inválido' });
      }

      // 2. Verificar se o refresh token existe no banco (sessão do aparelho ou legado) e buscar o perfil
      if (!(await refreshTokenIsStored(decoded.authProfileId, refreshToken))) {
        return res.status(401).json({ message: 'Refresh token não encontrado' });
      }
      const authProfile = await prisma.authProfile.findFirst({
        where: { id: decoded.authProfileId },
        include: {
          user: { include: { role: true } },
        },
      });

      if (!authProfile) {
        return res.status(401).json({ message: 'Refresh token não encontrado' });
      }

      // 3. Verifica se é um funcionário da clínica
      if (!authProfile.user) {
        return res.status(403).json({ message: 'Acesso negado. Apenas funcionários podem fazer login.' });
      }

      if (authProfile.user.active === false) {
        return res.status(403).json({ message: 'Acesso revogado' });
      }

      // 4. Gerar payload para funcionário
      const tokenPayload = { id: authProfile.user.id, type: 'user', role: authProfile.user.role.name, clinicId: authProfile.user.clinicId };
      const userPayload = { id: authProfile.user.id, name: authProfile.user.name, email: authProfile.email, role: authProfile.user.role.name, type: 'user', clinicId: authProfile.user.clinicId };

      // 5. Gerar novos tokens
      const newAccessToken = jwt.sign(tokenPayload, config.jwt.secret, {
        algorithm: 'HS256',
        expiresIn: config.jwt.accessExpiresIn,
      });
      // 6. Sem rotação do refresh token: o mesmo token continua válido até o logout explícito
      // ou a expiração. Assim abas ou requisições paralelas não derrubam a sessão umas das outras.
      // Trade-off: um refresh token vazado vale até expirar ou ser revogado pelo logout.
      // Confere de novo antes de responder: um logout ou revogação no meio do caminho vence.
      if (!(await refreshTokenIsStored(authProfile.id, refreshToken))) {
        return res.status(401).json({ message: 'Refresh token não encontrado' });
      }

      // 7. Enviar os novos tokens
      return res.status(200).json({
        accessToken: newAccessToken,
        refreshToken,
        user: userPayload,
      });
    } catch {
      console.error('Erro no refresh.');
      return res.status(500).json({ message: 'Erro interno do servidor' });
    }
  },

  async logout(req: AuthenticatedRequest, res: Response): Promise<Response | void> {
    const { refreshToken } = req.body ?? {};

    if (typeof refreshToken !== 'string' || refreshToken.length === 0 || !req.user) {
      return res.status(204).send();
    }

    let decoded: JwtPayload & { authProfileId: number };
    try {
      const verifiedPayload = jwt.verify(refreshToken, config.jwt.refreshSecret, {
        algorithms: ['HS256'],
      });

      if (!isRefreshTokenPayload(verifiedPayload)) {
        return res.status(204).send();
      }

      decoded = verifiedPayload;
    } catch {
      return res.status(204).send();
    }

    try {
      const authProfile = (await refreshTokenIsStored(decoded.authProfileId, refreshToken))
        ? await prisma.authProfile.findFirst({
          where: { id: decoded.authProfileId },
          include: {
            user: true,
            tutor: true,
          },
        })
        : null;

      const belongsToAuthenticatedAccount =
        (req.user.type === 'user' && authProfile?.user?.id === req.user.id) ||
        (req.user.type === 'tutor' && authProfile?.tutor?.id === req.user.id);

      if (!authProfile || !belongsToAuthenticatedAccount) {
        return res.status(204).send();
      }

      // Encerra só a sessão deste aparelho; as outras continuam.
      await prisma.authSession.deleteMany({
        where: { authProfileId: authProfile.id, tokenHash: hashRefreshToken(refreshToken) },
      });
      await prisma.authProfile.updateMany({
        where: {
          id: authProfile.id,
          refreshToken: storedRefreshMatches(refreshToken),
        },
        data: { refreshToken: null },
      });

      return res.status(204).send();
    } catch {
      console.error('Erro ao revogar sessão.');
      return res.status(500).json({ message: 'Erro interno do servidor' });
    }
  },
};
