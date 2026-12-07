import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Api } from '../data/api';
import { resolveApi } from '../data';
import { SessionProvider } from '../session/SessionProvider';
import { Shell } from './Shell';
import { Screen } from '../ui/layout';
import { EmptyState } from '../ui/primitives';
import { HomePage } from '../features/home/HomePage';
import { ProfilePage } from '../features/account/ProfilePage';
import { AccountCreatePage } from '../features/account/AccountCreatePage';
import { RecoveryCodePage } from '../features/account/RecoveryCodePage';
import { RestorePage } from '../features/account/RestorePage';
import { LegalNoticePage, PrivacyPage } from '../pages/LegalPages';
import { NotFoundPage } from '../pages/NotFoundPage';
import { QrPage } from '../v0/QrPage';
import { ActivitiesPage } from '../features/activities/ActivitiesPage';
import { ActivityDetailPage } from '../features/activities/ActivityDetailPage';
import { CreateActivityPage } from '../features/activities/CreateActivityPage';
import { ZonesPage } from '../features/zones/ZonesPage';
import { ChatPage } from '../features/chat/ChatPage';
import { QuestionsPage } from '../features/questions/QuestionsPage';
import { AskPage } from '../features/questions/AskPage';
import { QuestionDetailPage } from '../features/questions/QuestionDetailPage';
import { FaqPage } from '../features/questions/FaqPage';
import { AdminPage } from '../features/moderation/AdminPage';
import { NotificationsPage } from '../features/notifications/NotificationsPage';

export function AppV1({ api: given }: { api?: Api | null }) {
  const { t } = useTranslation();
  const [api, setApi] = useState<Api | null | undefined>(given);
  useEffect(() => {
    if (given !== undefined) return;
    void resolveApi().then(setApi);
  }, [given]);

  if (api === undefined) return null;
  if (api === null) {
    return (
      <Screen>
        <div className="screen__body">
          <EmptyState title={t('common.config.title')} text={t('common.config.text')} />
        </div>
      </Screen>
    );
  }
  return (
    <SessionProvider api={api}>
      <Shell>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/zones" element={<ZonesPage />} />
          <Route path="/activites" element={<ActivitiesPage />} />
          <Route path="/activites/nouvelle" element={<CreateActivityPage />} />
          <Route path="/activites/:id" element={<ActivityDetailPage />} />
          <Route path="/activites/:id/chat" element={<ChatPage />} />
          <Route path="/questions" element={<QuestionsPage />} />
          <Route path="/questions/nouvelle" element={<AskPage />} />
          <Route path="/questions/:id" element={<QuestionDetailPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/profil" element={<ProfilePage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/profil/notifications" element={<NotificationsPage />} />
          <Route path="/compte/nouveau" element={<AccountCreatePage />} />
          <Route path="/compte/code" element={<RecoveryCodePage />} />
          <Route path="/compte/retrouver" element={<RestorePage />} />
          <Route path="/qr" element={<QrPage />} />
          <Route path="/confidentialite" element={<PrivacyPage />} />
          <Route path="/mentions-legales" element={<LegalNoticePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Shell>
    </SessionProvider>
  );
}
