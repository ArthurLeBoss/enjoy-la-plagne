import { useEffect, useRef, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from './Icon';
import { IconButton } from './primitives';
import { isEnabled } from '../flags';

function Ridge() {
  return (
    <svg className="header__ridge" viewBox="0 0 390 40" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="0,40 0,30 60,14 110,28 170,4 230,26 280,12 330,24 390,10 390,40" />
    </svg>
  );
}

export function BackButton({ to, label }: { to?: string; label?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const text = label ?? t('common.back');
  if (to) {
    return (
      <Link to={to} className="back-btn">
        <Icon name="back" size={24} stroke={2.4} />
        {text}
      </Link>
    );
  }
  return (
    <button type="button" className="back-btn" onClick={() => navigate(-1)}>
      <Icon name="back" size={24} stroke={2.4} />
      {text}
    </button>
  );
}

export function Header({ title, over, kicker, sub, back, right, extra, size = 'l', plain }: {
  title: ReactNode; over?: ReactNode; kicker?: ReactNode; sub?: ReactNode; back?: ReactNode; right?: ReactNode; extra?: ReactNode; size?: 'l' | 'm'; plain?: boolean;
}) {
  const titleCls = ['header__title', size === 'm' ? 'header__title--m' : '', plain ? 'header__title--plain' : ''].filter(Boolean).join(' ');
  return (
    <header className="header">
      <Ridge />
      {back || right ? (
        <div className="header__bar">
          {back ?? <span />}
          {right}
        </div>
      ) : null}
      <div className="header__content">
        {over ? <span className="header__over">{over}</span> : null}
        {kicker ? <p className="header__sub">{kicker}</p> : null}
        <h1 className={titleCls}>{title}</h1>
        {sub ? <p className="header__sub">{sub}</p> : null}
        {extra}
      </div>
    </header>
  );
}

const NAV: Array<[string, IconName, string]> = [
  ['/', 'home', 'nav.home'],
  ['/activites', 'cal', 'nav.activities'],
  ['/questions', 'q', 'nav.questions'],
  ['/profil', 'user', 'nav.profile']
];

/**
 * Onglets : la V2 ajoute « Dispos » (le brief prévoit la place dans la barre du bas), le lot 2 « Bons plans ».
 * Cinq onglets au plus : avec « Bons plans », « Dispos » reste accessible depuis le profil seulement.
 */
export function navItems(): Array<[string, IconName, string]> {
  const [home, acts, qs, profile] = NAV as [typeof NAV[0], typeof NAV[0], typeof NAV[0], typeof NAV[0]];
  if (isEnabled('bonsPlans')) return [home, acts, ['/bons-plans', 'map', 'nav.bonsPlans'], qs, profile];
  if (isEnabled('v2Availability')) return [home, acts, qs, ['/dispos', 'cal', 'nav.availability'], profile];
  return NAV;
}

export function BottomNav({ badges = {} }: { badges?: Record<string, number> }) {
  const { t } = useTranslation();
  const items = navItems();
  return (
    <nav className="bottom-nav" aria-label={t('nav.label')}>
      <div className="bottom-nav__inner" data-n={items.length} style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map(([to, icon, key]) => (
          <NavLink key={to} to={to} end={to === '/'}>
            {({ isActive }) => (
              <>
                <span style={{ position: 'relative' }}>
                  <Icon name={icon} size={24} stroke={isActive ? 2.4 : 2.1} />
                  {badges[to] ? <span className="nav-badge" aria-label={t('notif.unreadCount', { count: badges[to] })}>{badges[to]}</span> : null}
                </span>
                {t(key)}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function TopBar({ onCreate }: { onCreate?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="topbar">
      <div className="topbar__inner">
        <Link to="/" className="topbar__brand">{t('app.name')} · {t('app.station')}</Link>
        <nav aria-label={t('nav.label')}>
          {navItems().map(([to, , key]) => (
            <NavLink key={to} to={to} end={to === '/'}>{t(key)}</NavLink>
          ))}
        </nav>
        {onCreate ? (
          <button type="button" className="btn btn--primary btn--inline btn--m" onClick={onCreate}>
            <Icon name="plus" size={20} stroke={2.8} />
            {t('nav.create')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Fab({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="fab" onClick={onClick}>
      <Icon name="plus" size={22} stroke={2.8} />
      {t('nav.create')}
    </button>
  );
}

export function CtaBar({ children, help }: { children: ReactNode; help?: ReactNode }) {
  return (
    <div className="cta-bar">
      {children}
      {help ? <p className="cta-bar__help">{help}</p> : null}
    </div>
  );
}

/** Feuille modale (bas d'écran). Fermeture par Échap, clic sur le fond ou bouton. */
export function Sheet({ title, onClose, children, labelledBy }: { title?: ReactNode; onClose: () => void; children: ReactNode; labelledBy?: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Focus posé une seule fois à l'ouverture, rendu à l'élément d'origine à la fermeture.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, textarea, select, button:not([aria-label]), a, button');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, []);
  return (
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? 'sheet-title'} className="sheet">
        <span className="sheet__grip" aria-hidden="true" />
        {title ? (
          <div className="sheet__head">
            <h2 id={labelledBy ?? 'sheet-title'} className="sheet__title">{title}</h2>
            <IconButton icon="x" label={t('common.close')} onClick={onClose} />
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="footer">
      <Link to="/confidentialite">{t('footer.privacy')}</Link>
      <Link to="/mentions-legales">{t('footer.legal')}</Link>
      <span>{t('app.credit')}</span>
    </footer>
  );
}

export function Screen({ children, nav, cta, wide, className }: { children: ReactNode; nav?: boolean; cta?: boolean; wide?: boolean; className?: string }) {
  const cls = ['screen', nav ? 'screen--with-nav' : '', cta ? 'screen--with-cta' : '', wide ? 'screen--wide' : '', className ?? ''].filter(Boolean).join(' ');
  return <main id="main" className={cls}>{children}</main>;
}
