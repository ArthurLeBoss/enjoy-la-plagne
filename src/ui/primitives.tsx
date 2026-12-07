import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from './Icon';
import { CATEGORY_ICON, CATEGORY_KEY, QCATEGORY_ICON, type Category, type QCategory } from '../domain/catalog';

type Kind = 'primary' | 'brand' | 'secondary' | 'ghost' | 'danger' | 'dangerFill' | 'sun';
const KIND_CLASS: Record<Kind, string> = {
  primary: 'btn--primary', brand: 'btn--brand', secondary: 'btn--secondary', ghost: 'btn--ghost',
  danger: 'btn--danger', dangerFill: 'btn--danger-fill', sun: 'btn--sun'
};

type BtnOpts = { kind?: Kind; size?: 's' | 'm' | 'l'; inline?: boolean; icon?: IconName; loading?: boolean; badge?: ReactNode };

function btnClass({ kind = 'primary', size = 'l', inline }: BtnOpts, extra?: string) {
  return ['btn', KIND_CLASS[kind], size !== 'l' ? `btn--${size}` : '', inline ? 'btn--inline' : '', extra ?? ''].filter(Boolean).join(' ');
}

function BtnInner({ icon, loading, badge, size, children }: BtnOpts & { children: ReactNode }) {
  const isz = size === 's' ? 18 : size === 'm' ? 20 : 22;
  return (
    <>
      {loading ? <Icon name="spinner" size={isz} stroke={2.6} className="spin" /> : icon ? <Icon name={icon} size={isz} stroke={2.4} /> : null}
      {children}
      {badge !== undefined && badge !== null && badge !== 0 ? <span className="btn__badge">{badge}</span> : null}
    </>
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & BtnOpts>(function Button(
  { kind, size, inline, icon, loading, badge, className, children, type = 'button', disabled, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={btnClass({ kind, size, inline }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      <BtnInner icon={icon} loading={loading} badge={badge} size={size}>{children}</BtnInner>
    </button>
  );
});

export function ButtonLink({ to, children, kind, size, inline, icon, badge, className, state, ...rest }: BtnOpts & { to: string; children: ReactNode; className?: string; state?: unknown; 'aria-label'?: string }) {
  return (
    <Link to={to} state={state} className={btnClass({ kind, size, inline }, className)} {...rest}>
      <BtnInner icon={icon} badge={badge} size={size}>{children}</BtnInner>
    </Link>
  );
}

export function IconButton({ icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button type="button" aria-label={label} className={className ? `icon-btn ${className}` : 'icon-btn'} {...rest}>
      <Icon name={icon} size={22} />
    </button>
  );
}

export function CategoryTile({ cat, size = 28 }: { cat: Category | 'custom'; size?: number }) {
  return (
    <span className={`cat-tile cat-tile--${cat}`} style={{ width: size, height: size }}>
      <Icon name={CATEGORY_ICON[cat]} size={Math.round(size * 0.64)} stroke={2.4} />
    </span>
  );
}

export function CategoryTag({ cat, label }: { cat: Category | 'custom'; label?: string }) {
  const { t } = useTranslation();
  return (
    <span className="cat-tag">
      <CategoryTile cat={cat} />
      {label ?? (cat === 'custom' ? '' : t(CATEGORY_KEY[cat]))}
    </span>
  );
}

export function QCategoryTag({ cat }: { cat: QCategory }) {
  const { t } = useTranslation();
  return (
    <span className="qcat-tag">
      <Icon name={QCATEGORY_ICON[cat]} size={18} />
      {t(`qcategory.${cat}`)}
    </span>
  );
}

export function LangTag({ lang }: { lang: 'fr' | 'en' }) {
  const { t } = useTranslation();
  return <span className="lang-tag" lang={lang}>{t(`common.lang.${lang}`)}</span>;
}

type TagKind = 'full' | 'going' | 'cancelled' | 'ended' | 'waiting' | 'seasonal' | 'resolved' | 'noanswer' | 'pinned';
const TAG_DEF: Record<TagKind, [IconName, string]> = {
  full: ['users', 'card.full'], going: ['check', 'card.going'], cancelled: ['x', 'card.cancelled'], ended: ['checkCircle', 'card.ended'],
  waiting: ['clock', 'card.waiting'], seasonal: ['shield', 'card.seasonalOnly'], resolved: ['checkCircle', 'qcard.resolved'],
  noanswer: ['q', 'qcard.noAnswer'], pinned: ['pushpin', 'faq.pinned']
};
export function Tag({ kind, label }: { kind: TagKind; label?: string }) {
  const { t } = useTranslation();
  const [icon, key] = TAG_DEF[kind];
  return (
    <span className={`tag tag--${kind}`}>
      <Icon name={icon} size={16} stroke={2.6} />
      {label ?? t(key)}
    </span>
  );
}

type BannerKind = 'info' | 'privacy' | 'warning' | 'limit' | 'readonly' | 'success' | 'danger' | 'offline';
const BANNER_ICON: Record<BannerKind, IconName> = {
  info: 'info', privacy: 'eye', warning: 'warn', limit: 'lock', readonly: 'lock', success: 'checkCircle', danger: 'warn', offline: 'wifiOff'
};
export function Banner({ kind, title, children, action, onClose, icon, role }: {
  kind: BannerKind; title?: ReactNode; children?: ReactNode; action?: ReactNode; onClose?: () => void; icon?: IconName; role?: 'status' | 'alert';
}) {
  const { t } = useTranslation();
  return (
    <div role={role ?? (kind === 'danger' ? 'alert' : 'status')} className={`banner banner--${kind}`}>
      <Icon name={icon ?? BANNER_ICON[kind]} size={22} />
      <div className="banner__body">
        {title ? <b className="banner__title">{title}</b> : null}
        {children ? <span>{children}</span> : null}
        {action}
      </div>
      {onClose ? <IconButton icon="x" label={t('common.close')} onClick={onClose} /> : null}
    </div>
  );
}

export function Art({ width = 160 }: { width?: number }) {
  return (
    <svg viewBox="0 0 160 90" aria-hidden="true" className="art" style={{ width, height: (width * 90) / 160 }}>
      <circle className="sun" cx="118" cy="30" r="16" />
      <polygon className="m1" points="0,90 50,30 80,62 104,40 160,90" />
      <polygon className="snow" points="50,30 40,42 46,41 50,48 56,41 62,43" />
      <polygon className="m2" points="70,90 112,52 150,90" />
    </svg>
  );
}

export function EmptyState({ title, text, children, artWidth }: { title: ReactNode; text?: ReactNode; children?: ReactNode; artWidth?: number }) {
  return (
    <div className="empty">
      <Art width={artWidth} />
      <h2 className="empty__title">{title}</h2>
      {text ? <p className="empty__text">{text}</p> : null}
      {children ? <div className="empty__actions">{children}</div> : null}
    </div>
  );
}

export function Avatar({ pseudo, size = 40, highlight }: { pseudo: string; size?: number; highlight?: boolean }) {
  return (
    <span aria-hidden="true" className={highlight ? 'avatar avatar--hl' : 'avatar'} style={{ width: size, height: size, fontSize: Math.max(16, size * 0.42) }}>
      {pseudo.slice(0, 1)}
    </span>
  );
}

export function SectionTitle({ children, right, as: H = 'h2' }: { children: ReactNode; right?: ReactNode; as?: 'h2' | 'h3' }) {
  return (
    <div className="section-title">
      <H>{children}</H>
      {right}
    </div>
  );
}

export function InfoRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="info-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function DaySeparator({ children }: { children: ReactNode }) {
  return <h2 className="day-sep">{children}</h2>;
}

export function Bars({ filled, total }: { filled: number; total: number }) {
  return (
    <div className="bars" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <span key={i} className={i < filled ? 'on' : undefined} />)}
    </div>
  );
}

export function ListRow({ icon, label, help, value, to, onClick, danger, noChevron }: {
  icon?: IconName; label: ReactNode; help?: ReactNode; value?: ReactNode; to?: string; onClick?: () => void; danger?: boolean; noChevron?: boolean;
}) {
  const inner = (
    <>
      {icon ? <Icon name={icon} size={22} /> : null}
      <span className="list-row__text">
        <span className="list-row__label">{label}</span>
        {help ? <span className="list-row__help">{help}</span> : null}
      </span>
      {value ? <span className="list-row__value">{value}</span> : null}
      {noChevron ? null : <Icon name="chevR" size={20} className="muted" />}
    </>
  );
  const cls = danger ? 'list-row list-row--danger' : 'list-row';
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  if (onClick) return <button type="button" className={cls} onClick={onClick}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

export function Toast({ children, icon = 'checkCircle' }: { children: ReactNode; icon?: IconName }) {
  return (
    <div role="status" className="toast">
      <Icon name={icon} size={20} stroke={2.4} />
      <span>{children}</span>
    </div>
  );
}

export function Skeleton({ width, height = 16 }: { width: string; height?: number }) {
  return <span className="skel" style={{ width, height }} />;
}
