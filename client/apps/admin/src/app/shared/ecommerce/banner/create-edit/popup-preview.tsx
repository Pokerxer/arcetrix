'use client';

import { PiImageBold, PiX } from 'react-icons/pi';
import cn from '@core/utils/class-names';
import type { BannerFormData } from '@/types/banner.types';
import { CTA_STYLE_STATIC_CLS, POSITION_GRID_CLS } from '../banner-shared';
import { POPUP_LAYOUT_OPTIONS, POPUP_POSITION_OPTIONS, resolvePopupPlacement } from './popup-placement';

const anchor = {
  center: 'items-center justify-center',
  'top-left': 'items-start justify-start',
  'top-right': 'items-start justify-end',
  'bottom-left': 'items-end justify-start',
  'bottom-right': 'items-end justify-end',
};

const frame = {
  modal: 'w-2/3 max-w-52',
  full_screen: 'w-[94%] max-w-72',
  slide_in: 'w-3/5 max-w-48',
  notification: 'w-4/5 max-w-56',
};

export function PopupPreview({ formData }: { formData: BannerFormData }) {
  const { variant, position, hasBackdrop } = resolvePopupPlacement(formData.popup);
  const notification = variant === 'notification';
  const title = POPUP_LAYOUT_OPTIONS.find(option => option.value === variant)?.label;
  const corner = POPUP_POSITION_OPTIONS.find(option => option.value === position)?.label;
  const hasCopy = formData.subtitle || formData.title || formData.description || formData.ctaText
    || formData.popup?.collectEmail || formData.popup?.couponCode;
  const textColor = formData.textColor;
  const overlayOpacity = (formData.overlayOpacity ?? 0) / 100;

  return (
    <div className="space-y-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-gray-50 p-3"
        aria-label="Popup placement preview" role="img">
        <div aria-hidden className="space-y-2">
          <div className="h-2 rounded bg-gray-200" />
          <div className="h-9 rounded bg-gray-200" />
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map(cell => <div key={cell} className="h-8 rounded bg-gray-200" />)}
          </div>
        </div>
        {hasBackdrop && <div aria-hidden className="absolute inset-0 bg-black/55" />}
        <div className={cn('absolute inset-0 flex p-2.5', anchor[position])}
          data-popup-layout={variant} data-popup-position={position}>
          <div className={cn('relative max-h-full overflow-hidden rounded-lg border border-gray-900/15 shadow-lg', frame[variant], notification && 'flex')}
            style={{ backgroundColor: formData.backgroundColor }}>
            <div className={cn('relative shrink-0', notification ? 'w-1/4 min-h-14' :
              variant === 'modal' && !hasCopy ? 'aspect-[3/4]' : 'h-16')}>
              {formData.image?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="absolute inset-0 h-full w-full object-contain" src={formData.image.url} alt="" />
              ) : (
                <PiImageBold aria-hidden className="absolute inset-0 m-auto size-6 text-gray-400" />
              )}
              {overlayOpacity > 0 && <div aria-hidden className="absolute inset-0 bg-black" style={{ opacity: overlayOpacity }} />}
            </div>
            {hasCopy && (
              <div className={cn('flex min-w-0 flex-1 flex-col gap-0.5 px-2 py-1.5', variant === 'modal'
                ? POSITION_GRID_CLS[formData.contentPosition ?? 'center'] : notification ? 'items-start' : 'items-center text-center')}
                style={{ color: textColor }}>
                {formData.subtitle && <p className="line-clamp-1 text-[9px]">{formData.subtitle}</p>}
                {formData.title && <p className="line-clamp-1 text-xs font-semibold">{formData.title}</p>}
                {formData.description && <p className="line-clamp-1 text-[9px]">{formData.description}</p>}
                {formData.popup?.collectEmail ? <span className="text-[9px] font-medium">Email signup</span> : (
                  formData.ctaText && <span className={cn('max-w-full truncate rounded px-1 py-0.5 text-[9px]', CTA_STYLE_STATIC_CLS[formData.ctaStyle ?? 'primary'])}>{formData.ctaText}</span>
                )}
                {formData.popup?.couponCode && !formData.popup.collectEmail && (
                  <span className="text-[9px] font-semibold">{formData.popup.couponCode}</span>
                )}
              </div>
            )}
            {formData.popup?.showCloseButton !== false && (
              <span aria-hidden className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-black/50 text-white"><PiX size={11} /></span>
            )}
          </div>
        </div>
      </div>
      <p className="text-xs text-gray-600">{title}{variant !== 'full_screen' && corner && ` · ${corner}`}</p>
    </div>
  );
}
