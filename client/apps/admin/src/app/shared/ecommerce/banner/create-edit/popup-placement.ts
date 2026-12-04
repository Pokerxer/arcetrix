import type { BannerPopupConfig } from '@/types/banner.types';

export const POPUP_LAYOUT_OPTIONS = [
  { value: 'modal', label: 'Modal dialog' },
  { value: 'slide_in', label: 'Slide-in panel' },
  { value: 'notification', label: 'Notification' },
  { value: 'full_screen', label: 'Full-screen overlay' },
] as const;

export const POPUP_POSITION_OPTIONS = [
  { value: 'center', label: 'Center' },
  { value: 'top-left', label: 'Top left' },
  { value: 'top-right', label: 'Top right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'bottom-right', label: 'Bottom right' },
] as const;

export function resolvePopupPlacement(popup?: BannerPopupConfig) {
  const variant = popup?.variant ?? 'modal';
  const hasBackdrop = variant === 'modal' || variant === 'full_screen';
  const position = variant === 'full_screen' ? 'center'
    : popup?.position && (popup.position !== 'center' || hasBackdrop)
      ? popup.position
      : hasBackdrop ? 'center' : 'bottom-right';

  return { variant, position, hasBackdrop };
}
