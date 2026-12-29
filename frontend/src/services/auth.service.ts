import api from './api';

export type TeamRole = 'DONO' | 'GERENTE' | 'COMPRADOR' | 'CONFERENTE' | 'FINANCEIRO' | 'LEITURA';

export interface AuthProfile {
  userId: string;
  role: string;
  marketId: string;
  email: string;
  name: string;
  teamRole?: TeamRole | null;
  twoFactorEnabled?: boolean;
  /** Falta aceitar a versão vigente dos Termos, da Privacidade ou do Contrato de operador. */
  legalAcceptanceRequired?: boolean;
  emailConfirmed?: boolean;
}

export interface LoginResponse {
  token: string;
  userId: string;
  role: string;
  marketId: string;
  /** Verificação em duas etapas: falta o código do aplicativo. */
  mfaRequired?: boolean;
  mfaChallenge?: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  marketName: string;
  /** Somente dígitos: o backend normaliza e extrai a raiz do CNPJ. */
  marketCnpj?: string;
  marketPhone?: string;
  /** Plano escolhido na tela. A conta sempre nasce no gratuito. */
  intendedPlan?: string;
  /** Caixa "Li e aceito os Termos, a Política de privacidade e o Contrato de operador". Obrigatória. */
  acceptLegal: boolean;
  /** Só o formulário do site manda (vazio = sem anúncio). App e Bipaê nunca mandam. */
  adSource?: { fbc?: string; campaign?: string };
}

export interface RegisterResponse {
  userId: string;
  marketId: string;
  status: string;
  message: string;
}

const authService = {
  async login(email: string, password: string, keepConnected = false): Promise<LoginResponse> {
    const response = await api.post('/v1/auth/login', { email, password, keepConnected });
    return response.data;
  },

  async loginSecondStep(challenge: string, code: string): Promise<LoginResponse> {
    const response = await api.post('/v1/auth/login/2fa', { challenge, code });
    return response.data;
  },

  async register(payload: RegisterRequest): Promise<RegisterResponse> {
    const response = await api.post('/v1/auth/register', payload);
    return response.data;
  },

  async me(): Promise<AuthProfile> {
    const response = await api.get('/v1/auth/me');
    return response.data;
  },

  /** Registra o aceite da versão vigente dos documentos legais e devolve o perfil atualizado. */
  async acceptLegal(): Promise<AuthProfile> {
    const response = await api.post('/v1/auth/legal-acceptance');
    return response.data;
  },

  async logout(): Promise<void> {
    await api.post('/v1/auth/logout');
  },
};

export default authService;
