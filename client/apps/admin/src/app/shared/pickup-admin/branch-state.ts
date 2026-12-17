// A1/A2/A5 derived state: checklist summary, which branch action is offered,
// vendor header counts, and the disable-impact copy. Pure.
import { plural } from './format';
import type { BranchCheck, PickupBranch, TenantPickupOverview } from './types';

export interface ChecklistSummary {
  passed: number;
  total: number;
  blockers: BranchCheck[];
}

export function summarizeChecks(checks: BranchCheck[]): ChecklistSummary {
  const blockers = checks.filter((check) => !check.ok);
  return {
    passed: checks.length - blockers.length,
    total: checks.length,
    blockers,
  };
}

export type BranchAction =
  | { kind: 'enable'; disabled: false }
  | { kind: 'enable'; disabled: true; why: string }
  | { kind: 'disable' };

/** Enable only when every check passes and the branch is not already on. */
export function branchAction(
  branch: Pick<PickupBranch, 'state' | 'checks'>,
  vendorEnabled: boolean
): BranchAction {
  if (branch.state === 'on') return { kind: 'disable' };
  const { blockers } = summarizeChecks(branch.checks);
  if (blockers.length > 0)
    return {
      kind: 'enable',
      disabled: true,
      why: `${plural(blockers.length, 'blocker')} must be fixed before this branch can accept pickup reservations.`,
    };
  if (!vendorEnabled)
    return {
      kind: 'enable',
      disabled: true,
      why: 'Turn the vendor switch on first.',
    };
  return { kind: 'enable', disabled: false };
}

export function vendorTotals(overview: TenantPickupOverview) {
  return overview.branches.reduce(
    (acc, branch) => ({
      approved: acc.approved + (branch.counts?.approved ?? 0),
      eligible: acc.eligible + (branch.counts?.eligible ?? 0),
      unpaid: acc.unpaid + (branch.openOrders?.unpaid ?? 0),
      paid: acc.paid + (branch.openOrders?.paid ?? 0),
    }),
    { approved: 0, eligible: 0, unpaid: 0, paid: 0 }
  );
}

/** Amber strip when the vendor is on but no branch accepts pickup yet. */
export function vendorNotice(overview: TenantPickupOverview): {
  tone: 'info' | 'warning';
  text: string;
} {
  if (overview.vendor.enabled && overview.vendor.enabledBranchCount === 0)
    return {
      tone: 'warning',
      text: 'Vendor is on, but no branch is accepting pickup yet.',
    };
  return {
    tone: 'info',
    text: 'Enabling the vendor does not enable any branch. Each branch and each variant must be approved separately.',
  };
}

export interface ImpactLine {
  label: string;
  unpaid: number;
  paid: number;
}

/** A5 bullet copy for one scope (a branch, or a vendor total). */
export function impactSentences(
  line: Pick<ImpactLine, 'unpaid' | 'paid'>
): string[] {
  return [
    `${plural(line.unpaid, 'unpaid reservation')} — staff can still confirm, collect payment or cancel them.`,
    `${line.paid} paid, not collected — stays in "Paid / Ready to hand over" until collected or refunded.`,
  ];
}

export function vendorImpact(overview: TenantPickupOverview): ImpactLine[] {
  return overview.branches
    .filter(
      (branch) =>
        (branch.openOrders?.unpaid ?? 0) + (branch.openOrders?.paid ?? 0) > 0
    )
    .map((branch) => ({
      label: branch.name,
      unpaid: branch.openOrders.unpaid,
      paid: branch.openOrders.paid,
    }));
}
