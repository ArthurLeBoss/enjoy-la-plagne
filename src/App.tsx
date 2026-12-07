import { Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { isEnabled } from './flags';
import { AiguilleurPage } from './v0/AiguilleurPage';
import { QrPage } from './v0/QrPage';
import { LegalNoticePage, PrivacyPage } from './pages/LegalPages';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  const { t } = useTranslation();
  const v1 = isEnabled('v1');
  return (
    <div className="app">
      <a className="skip-link" href="#main">{t('common.skip')}</a>
      <Routes>
        {v1 ? null : <Route path="/" element={<AiguilleurPage />} />}
        <Route path="/qr" element={<QrPage />} />
        <Route path="/confidentialite" element={<PrivacyPage />} />
        <Route path="/mentions-legales" element={<LegalNoticePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}
