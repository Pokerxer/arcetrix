import type { ReactNode } from "react";

/**
 * One figure in both price books. Only the active region's span is displayed
 * (src/components/region/region.ts). Server component — no JS.
 */
export function RegionPrice({ intl, ng }: { intl: ReactNode; ng: ReactNode }) {
  return (
    <>
      <span className="region-intl">{intl}</span>
      <span className="region-ng">{ng}</span>
    </>
  );
}
