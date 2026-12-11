import { useTranslation } from 'react-i18next';
import { Screen } from '../ui/layout';
import { ButtonLink, EmptyState } from '../ui/primitives';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <Screen>
      <div className="screen__body">
        <EmptyState title={t('common.notFound')}>
          <ButtonLink to="/" kind="secondary" icon="home">{t('common.home')}</ButtonLink>
        </EmptyState>
      </div>
    </Screen>
  );
}
