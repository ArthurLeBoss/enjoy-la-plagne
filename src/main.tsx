import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { initLanguage } from './i18n';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import { App } from './App';

const root = document.getElementById('root');
if (root) {
  // La langue (V1.5) est réglée avant le premier rendu ; sans le drapeau, c'est immédiat.
  void initLanguage().catch(() => undefined).finally(() => createRoot(root).render(
    <StrictMode>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
      </BrowserRouter>
    </StrictMode>
  ));
}
