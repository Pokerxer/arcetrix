import type { EventLine } from '@/lib/eventOffers';
import type { EventPlanState } from '@/lib/eventPlannerState';

/** Shared stage props for the /events planner. */
export type EventStageProps = { state: EventPlanState; onPatch: (patch: Partial<EventPlanState>) => void; today: string };
export type EventProductsProps = EventStageProps & {
  lines: EventLine[];
  onQuantity: (key: string, offerKey: string | null, quantity: number) => void;
  offersReady: boolean;
};
