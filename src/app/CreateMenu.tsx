import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Sheet } from '../ui/layout';
import { Icon } from '../ui/Icon';

/** E18 · Menu Créer : une activité ou une question. */
export function CreateMenu({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet title={t('create.menu.title')} onClose={onClose}>
      <Link to="/activites/nouvelle" className="menu-item" onClick={onClose}>
        <Icon name="cal" size={28} />
        <span className="menu-item__text">
          <span className="menu-item__label">{t('create.menu.activity')}</span>
          <span className="menu-item__help">{t('create.menu.activityHelp')}</span>
        </span>
        <Icon name="chevR" size={22} />
      </Link>
      <Link to="/questions/nouvelle" className="menu-item" onClick={onClose}>
        <Icon name="q" size={28} />
        <span className="menu-item__text">
          <span className="menu-item__label">{t('create.menu.question')}</span>
          <span className="menu-item__help">{t('create.menu.questionHelp')}</span>
        </span>
        <Icon name="chevR" size={22} />
      </Link>
    </Sheet>
  );
}
