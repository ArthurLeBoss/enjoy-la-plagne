import { lazy, Suspense, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Api } from '../data/api';
import { resolveApi } from '../data';
import { SessionProvider } from '../session/SessionProvider';
import { CategoriesProvider } from '../domain/categories';
import { isEnabled } from '../flags';
import { Shell } from './Shell';
import { Screen } from '../ui/layout';
import { EmptyState } from '../ui/primitives';
import { HomePage } from '../features/home/HomePage';
import { LegalNoticePage, PrivacyPage } from '../pages/LegalPages';
import { NotFoundPage } from '../pages/NotFoundPage';

const ProfilePage = lazy(() => import('../features/account/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const AccountCreatePage = lazy(() => import('../features/account/AccountCreatePage').then((m) => ({ default: m.AccountCreatePage })));
const RecoveryCodePage = lazy(() => import('../features/account/RecoveryCodePage').then((m) => ({ default: m.RecoveryCodePage })));
const RestorePage = lazy(() => import('../features/account/RestorePage').then((m) => ({ default: m.RestorePage })));
const QrPage = lazy(() => import('../v0/QrPage').then((m) => ({ default: m.QrPage })));
const ActivitiesPage = lazy(() => import('../features/activities/ActivitiesPage').then((m) => ({ default: m.ActivitiesPage })));
const ActivityDetailPage = lazy(() => import('../features/activities/ActivityDetailPage').then((m) => ({ default: m.ActivityDetailPage })));
const CreateActivityPage = lazy(() => import('../features/activities/CreateActivityPage').then((m) => ({ default: m.CreateActivityPage })));
const ChatPage = lazy(() => import('../features/chat/ChatPage').then((m) => ({ default: m.ChatPage })));
const QuestionsPage = lazy(() => import('../features/questions/QuestionsPage').then((m) => ({ default: m.QuestionsPage })));
const AskPage = lazy(() => import('../features/questions/AskPage').then((m) => ({ default: m.AskPage })));
const QuestionDetailPage = lazy(() => import('../features/questions/QuestionDetailPage').then((m) => ({ default: m.QuestionDetailPage })));
const FaqPage = lazy(() => import('../features/questions/FaqPage').then((m) => ({ default: m.FaqPage })));
const AdminPage = lazy(() => import('../features/moderation/AdminPage').then((m) => ({ default: m.AdminPage })));
const NotificationsPage = lazy(() => import('../features/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));

const LieuxPage = lazy(() => import('../features/lieux/LieuxPage').then((m) => ({ default: m.LieuxPage })));
const LieuPage = lazy(() => import('../features/lieux/LieuPage').then((m) => ({ default: m.LieuPage })));
const ProposerLieuPage = lazy(() => import('../features/lieux/ProposerLieuPage').then((m) => ({ default: m.ProposerLieuPage })));
const IdeesPage = lazy(() => import('../features/idees/IdeesPage').then((m) => ({ default: m.IdeesPage })));
const AvailabilityPage = lazy(() => import('../features/availability/AvailabilityPage').then((m) => ({ default: m.AvailabilityPage })));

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
      <CategoriesProvider api={api}>
      <Shell>
        <Suspense fallback={<div className="screen" role="status" aria-label={t('common.loading')} />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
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
          {isEnabled('v2Availability') ? <Route path="/dispos" element={<AvailabilityPage />} /> : null}
          {isEnabled('bonsPlans') ? <Route path="/bons-plans" element={<LieuxPage />} /> : null}
          {isEnabled('bonsPlans') ? <Route path="/bons-plans/proposer" element={<ProposerLieuPage />} /> : null}
          {isEnabled('bonsPlans') ? <Route path="/bons-plans/:id" element={<LieuPage />} /> : null}
          {isEnabled('idees') ? <Route path="/idees" element={<IdeesPage />} /> : null}
          <Route path="/compte/nouveau" element={<AccountCreatePage />} />
          <Route path="/compte/code" element={<RecoveryCodePage />} />
          <Route path="/compte/retrouver" element={<RestorePage />} />
          <Route path="/qr" element={<QrPage />} />
          <Route path="/confidentialite" element={<PrivacyPage />} />
          <Route path="/mentions-legales" element={<LegalNoticePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </Shell>
      </CategoriesProvider>
    </SessionProvider>
  );
}
