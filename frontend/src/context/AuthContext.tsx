import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { isOffersAppPath, resolveOffersWorkspace } from '../lib/offersApp';
import authService, { TeamRole } from '../services/auth.service';
import { clearCached, setCacheOwner } from '../hooks/useCached';
import { IS_GESTAO_APP, setSessionToken } from '../lib/nativeApp';

interface AuthState {
  teamRole?: TeamRole | null;
  twoFactorEnabled?: boolean;
  /** S1: falta aceitar a versão vigente dos documentos legais. */
  legalAcceptanceRequired?: boolean;
  emailConfirmed?: boolean;
  role: string | null;
  marketId: string | null;
  userId: string | null;
  email: string | null;
  name: string | null;
}

interface AuthContextValue extends AuthState {
  /** Devolve o desafio quando a conta pede o código do aplicativo (duas etapas). */
  login: (email: string, password: string, keepConnected?: boolean) => Promise<string | null>;
  loginSecondStep: (challenge: string, code: string) => Promise<void>;
  refresh: () => Promise<void>;
  /** Registra o aceite da versão vigente (tela de aceite do painel e do Bipaê). */
  acceptLegal: () => Promise<void>;
  logout: () => Promise<void>;
  loading: boolean;
}

/** Telas de dentro (loja, indústria e vendas). */
const PANEL = /^\/(app|industria|vendas)(\/|$)/;

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [state, setState] = useState<AuthState>({
    role: null,
    marketId: null,
    userId: null,
    email: null,
    name: null,
  });
  const [loading, setLoading] = useState(true);

  /** Quando o perfil foi lido pela última vez e em que tela: evita pedir de novo a cada clique. */
  const checkedAt = useRef(0);
  const lastPath = useRef('');

  useEffect(() => {
    const previousPath = lastPath.current;
    lastPath.current = location.pathname;
    const load = async () => {
      const shouldSkipForWorkspace =
        location.pathname.startsWith('/super-admin')
        || (isOffersAppPath(location.pathname) && resolveOffersWorkspace(location.search) === 'super-admin');

      if (shouldSkipForWorkspace) {
        setState({
          role: null,
          marketId: null,
          userId: null,
          email: null,
          name: null,
        });
        setLoading(false);
        return;
      }
      // O servidor confere a sessão em todo pedido; aqui basta reler o perfil de vez em
      // quando, não a cada clique.
      const age = Date.now() - checkedAt.current;
      const samePanel = PANEL.test(previousPath) && PANEL.test(location.pathname);
      if (state.userId && age < (samePanel ? 60_000 : 5_000)) {
        setLoading(false);
        return;
      }
      const before = checkedAt.current;
      try {
        applyMe(await authService.me());
      } catch (e) {
        // Entrou enquanto esta leitura antiga ainda esperava: ela não vale mais.
        if (checkedAt.current !== before) return;
        // Servidor lento ou sem internet não é sessão vencida: quem está dentro continua.
        const status = (e as { response?: { status?: number } })?.response?.status;
        const denied = status === 401 || status === 403;
        if (state.userId && !denied) return;
        if (denied) clearCached();
        setState({
          role: null,
          marketId: null,
          userId: null,
          email: null,
          name: null,
        });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [location.pathname, location.search]);

  const applyMe = (me: Awaited<ReturnType<typeof authService.me>>) => {
    setCacheOwner(me.userId);
    checkedAt.current = Date.now();
    setState({
      role: me.role,
      marketId: me.marketId,
      userId: me.userId,
      email: me.email,
      name: me.name,
      teamRole: me.teamRole ?? null,
      twoFactorEnabled: !!me.twoFactorEnabled,
      legalAcceptanceRequired: !!me.legalAcceptanceRequired,
      emailConfirmed: me.emailConfirmed,
    });
  };

  const loadMe = async () => {
    applyMe(await authService.me());
  };

  const acceptLegal = async () => {
    applyMe(await authService.acceptLegal());
  };

  const login = async (email: string, password: string, keepConnected = false) => {
    const response = await authService.login(email, password, keepConnected);
    if (response.mfaRequired && response.mfaChallenge) {
      return response.mfaChallenge;
    }
    await loadMe();
    return null;
  };

  const loginSecondStep = async (challenge: string, code: string) => {
    await authService.loginSecondStep(challenge, code);
    await loadMe();
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      // App MercadoFlow Gestão: sair sem internet também esquece o token do aparelho.
      if (IS_GESTAO_APP) await setSessionToken(null);
      clearCached();
      setState({ role: null, marketId: null, userId: null, email: null, name: null });
    }
  };

  return (
    <AuthContext.Provider value={{ ...state, login, loginSecondStep, refresh: loadMe, acceptLegal, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return ctx;
};
