import React from 'react';
import { PiCheckCircleBold, PiClockBold, PiInfoBold, PiProhibitBold, PiWarningCircleBold, PiArrowsClockwiseBold } from 'react-icons/pi';
import { stateMeta, TONE_CLASSES, type PickupTone } from './pickupLogic';

// Icon per tone so state is never conveyed by colour alone (WCAG 1.4.1).
const TONE_ICON: Record<PickupTone, React.ComponentType<{ size?: number }>> = {
  neutral: PiProhibitBold,
  warning: PiClockBold,
  info: PiInfoBold,
  success: PiCheckCircleBold,
  danger: PiWarningCircleBold,
  review: PiArrowsClockwiseBold,
};

export default function PickupStateChip({ state }: { state: string }) {
  const meta = stateMeta(state);
  const IconCmp = TONE_ICON[meta.tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASSES[meta.tone]}`} data-state={state}>
      <IconCmp size={12} /> {meta.label}
    </span>
  );
}
