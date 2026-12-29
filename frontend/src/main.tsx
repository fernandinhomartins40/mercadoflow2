import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { DialogHost } from './components/common/Dialogs';
import { AuthProvider } from './context/AuthContext';
import { SuperAdminAuthProvider } from './context/SuperAdminAuthContext';
import { loadNativeSession } from './lib/nativeApp';
import { saveAdSource } from './lib/adSource';
// CSS global mínimo (Tailwind, base e diálogos). O do painel vem com PanelStyles.
import './tailwind.css';
import './styles/flow-core.css';

saveAdSource(window.location.search);

document.documentElement.lang = 'pt-BR';
document.documentElement.setAttribute('dir', 'ltr');
document.documentElement.setAttribute('data-locale', 'pt-BR');
document.body.setAttribute('data-locale', 'pt-BR');

// App MercadoFlow Gestão: o token guardado no aparelho precisa estar pronto antes do primeiro /me.
void loadNativeSession().then(() => ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SuperAdminAuthProvider>
          <App />
          <DialogHost />
        </SuperAdminAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
));
