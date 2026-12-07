import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isEnabled } from './flags';
import type { Api } from './data/api';
import { AiguilleurPage } from './v0/AiguilleurPage';
import { LegalNoticePage, PrivacyPage } from './pages/LegalPages';
import { NotFoundPage } from './pages/NotFoundPage';

// Chargement à la demande : la V0 reste légère, la V1 et le QR code arrivent quand on en a besoin.
const AppV1 = lazy(() => import('./app/AppV1').then((m) => ({ default: m.AppV1 })));
const QrPage = lazy(() => import('./v0/QrPage').then((m) => ({ default: m.QrPage })));

/** Sans le drapeau V1 : page aiguilleur (V0). Avec : l'app complète. */
export function App({ api }: { api?: Api | null }) {
  const { t } = useTranslation();
  const v1 = isEnabled('v1');
  return (
    <div className="app">
      <a className="skip-link" href="#main">{t('common.skip')}</a>
      <Suspense fallback={null}>
      {v1 ? (
        <AppV1 api={api} />
      ) : (
        <Routes>
          <Route path="/" element={<AiguilleurPage />} />
          <Route path="/qr" element={<QrPage />} />
          <Route path="/confidentialite" element={<PrivacyPage />} />
          <Route path="/mentions-legales" element={<LegalNoticePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      )}
      </Suspense>
    </div>
  );
}
