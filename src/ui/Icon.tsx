import { ICON_PATHS, type IconName } from './icon-paths';

type Props = { name: IconName; size?: number; stroke?: number; className?: string };

export function Icon({ name, size = 20, stroke = 2.2, className }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className ? `icon ${className}` : 'icon'}
      style={{ width: size, height: size, strokeWidth: stroke }}
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }}
    />
  );
}
export type { IconName };
