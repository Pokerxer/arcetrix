'use client';
// A2 — Branch drawer: readiness checklist, editable pickup details (address
// object + weekly hours), address verification, Enable (only when every check
// passes) / Disable (→ A5). Shapes follow server/services/pickup/admin.js.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Drawer } from 'rizzui';
import { PiCheckCircleFill, PiXCircleFill, PiXBold } from 'react-icons/pi';
import toast from 'react-hot-toast';
import { pickupAdminApi } from './api';
import {
  addressChanged,
  branchToForm,
  buildBranchPatch,
  canVerifyAddress,
  DAY_NAMES,
  formatAddress,
  WINDOW_MAX,
  WINDOW_MIN,
  type BranchForm,
  type BranchPatch,
} from './branch-form';
import { branchAction, impactSentences, summarizeChecks } from './branch-state';
import { describePickupError, PickupApiError } from './errors';
import { formatDateTime } from './format';
import { branchCheckLabel, branchStateMeta, orderChecks } from './labels';
import { pickupRoutes } from './query';
import type { BranchCheck, PickupBranch } from './types';
import { Chip, inputClass, ReasonDialog } from './ui';

type Pending = null | 'enable' | 'disable' | 'verify' | 'save';

const ADDRESS_FIELDS: {
  key: keyof BranchForm['address'];
  label: string;
  required?: boolean;
}[] = [
  { key: 'line1', label: 'Street address', required: true },
  { key: 'line2', label: 'Address line 2' },
  { key: 'landmark', label: 'Landmark' },
  { key: 'city', label: 'City', required: true },
  { key: 'state', label: 'State', required: true },
];

export default function BranchDrawer({
  token,
  tenantId,
  tenantName,
  branch,
  vendorEnabled,
  onClose,
  onChanged,
}: {
  token: string;
  tenantId: string;
  tenantName: string;
  branch: PickupBranch | null;
  vendorEnabled: boolean;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const [pending, setPending] = useState<Pending>(null);
  const [failedChecks, setFailedChecks] = useState<BranchCheck[] | null>(null);
  const [form, setForm] = useState<BranchForm | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [patch, setPatch] = useState<BranchPatch | null>(null);

  useEffect(() => {
    setFailedChecks(null);
    setFormErrors([]);
    setForm(branch ? branchToForm(branch) : null);
  }, [branch]);

  const checks = useMemo(
    () => orderChecks(failedChecks ?? branch?.checks ?? []),
    [failedChecks, branch]
  );

  if (!branch || !form)
    return (
      <Drawer isOpen={false} onClose={onClose} placement="right">
        <span />
      </Drawer>
    );
  const current = branch;
  const summary = summarizeChecks(checks);
  const action = branchAction({ state: current.state, checks }, vendorEnabled);
  const blockerListId = `pickup-blockers-${current.shopId}`;
  const clearsVerification = !!(
    patch &&
    current.addressVerifiedAt &&
    addressChanged(current.address, patch.address)
  );

  async function run(kind: Exclude<Pending, null>, reason: string) {
    try {
      if (kind === 'enable') {
        await pickupAdminApi.enableBranch(token, tenantId, current.shopId, {
          reason,
        });
        toast.success(
          `Pickup enabled at ${current.name}. Variants stay off until approved.`
        );
      } else if (kind === 'disable') {
        const result = await pickupAdminApi.disableBranch(
          token,
          tenantId,
          current.shopId,
          { reason }
        );
        toast.success(
          `Pickup off at ${current.name}. ${result.unpaid} unpaid, ${result.awaitingPayment} awaiting payment and ${result.paid} paid orders remain visible.`
        );
      } else if (kind === 'verify') {
        await pickupAdminApi.verifyAddress(token, tenantId, current.shopId, {
          reason,
        });
        toast.success('Pickup address marked verified.');
      } else {
        if (!patch) return;
        await pickupAdminApi.updateBranch(token, tenantId, current.shopId, {
          ...patch,
          reason,
        });
        toast.success(
          clearsVerification
            ? 'Branch details saved. The address changed, so it must be verified again.'
            : 'Branch pickup details saved.'
        );
      }
      setFailedChecks(null);
      setPending(null);
      await onChanged();
    } catch (error) {
      if (
        error instanceof PickupApiError &&
        error.code === 'BRANCH_CHECKS_FAILED' &&
        error.checks
      ) {
        // Show the server's fresh checklist inline and close the reason dialog.
        setFailedChecks(error.checks);
        setPending(null);
        toast.error(describePickupError(error));
        return;
      }
      throw new Error(describePickupError(error));
    }
  }

  function startSave() {
    if (!form) return;
    const built = buildBranchPatch(form);
    if (!built.ok) {
      setFormErrors(built.errors);
      return;
    }
    setFormErrors([]);
    setPatch(built.patch);
    setPending('save');
  }

  const setAddress = (key: keyof BranchForm['address'], value: string) =>
    setForm((f) => (f ? { ...f, address: { ...f.address, [key]: value } } : f));
  const setHours = (day: number, field: 'open' | 'close', value: string) =>
    setForm((f) =>
      f
        ? {
            ...f,
            hours: f.hours.map((h) =>
              h.day === day ? { ...h, [field]: value } : h
            ),
          }
        : f
    );

  return (
    <Drawer
      isOpen
      onClose={onClose}
      placement="right"
      size="md"
      containerClassName="w-full sm:max-w-[480px]"
    >
      <div className="flex h-full flex-col bg-white">
        <header className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-gray-900">
              {current.name}
            </p>
            <p className="text-xs text-gray-500">{tenantName} · Branch</p>
          </div>
          <div className="flex items-center gap-2">
            <Chip meta={branchStateMeta(current.state)} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded p-1 text-gray-500 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-[#b20202]/30"
            >
              <PiXBold />
            </button>
          </div>
        </header>
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          <section aria-labelledby="pickup-checklist-heading">
            <div className="flex items-center justify-between">
              <h3
                id="pickup-checklist-heading"
                className="text-sm font-semibold text-gray-900"
              >
                Readiness checklist
              </h3>
              <span className="text-xs text-gray-500">
                {summary.passed} / {summary.total}
              </span>
            </div>
            {failedChecks && (
              <p
                role="alert"
                className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-800"
              >
                The server re-checked this branch and it cannot be enabled yet.
              </p>
            )}
            <ul id={blockerListId} className="mt-3 space-y-3">
              {checks.length === 0 && (
                <li className="text-sm text-gray-500">No checks reported.</li>
              )}
              {checks.map((check) => (
                <li key={check.key} className="flex gap-2">
                  {check.ok ? (
                    <PiCheckCircleFill
                      className="mt-0.5 shrink-0 text-emerald-600"
                      aria-label="Passed"
                    />
                  ) : (
                    <PiXCircleFill
                      className="mt-0.5 shrink-0 text-red-600"
                      aria-label="Blocker"
                    />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${check.ok ? 'text-gray-900' : 'text-red-800'}`}
                    >
                      {branchCheckLabel(check)}
                    </p>
                    {check.detail && (
                      <p className="text-xs text-gray-600">{check.detail}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section
            className="space-y-3"
            aria-labelledby="pickup-details-heading"
          >
            <h3
              id="pickup-details-heading"
              className="text-sm font-semibold text-gray-900"
            >
              Pickup details customers see
            </h3>
            <p className="text-xs text-gray-600">
              {formatAddress(current.address)} ·{' '}
              {current.addressVerifiedAt ? (
                <span className="text-emerald-700">
                  verified {formatDateTime(current.addressVerifiedAt)}
                </span>
              ) : (
                <span className="text-amber-700">not verified</span>
              )}
            </p>
            <fieldset className="grid grid-cols-2 gap-3">
              <legend className="col-span-2 mb-1 text-sm font-medium">
                Public pickup address
              </legend>
              {ADDRESS_FIELDS.map((field) => (
                <label
                  key={field.key}
                  className={`block text-sm ${field.key === 'line1' || field.key === 'line2' ? 'col-span-2' : ''}`}
                >
                  {field.label}
                  {field.required && <span className="text-red-600"> *</span>}
                  <input
                    className={`mt-1 ${inputClass}`}
                    maxLength={200}
                    value={form.address[field.key]}
                    onChange={(e) => setAddress(field.key, e.target.value)}
                  />
                </label>
              ))}
              <p className="col-span-2 text-xs text-gray-500">
                Changing any address field clears its verification.
              </p>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-sm font-medium">
                Pickup hours (leave both blank = closed)
              </legend>
              <div className="space-y-2">
                {form.hours.map((row) => (
                  <div
                    key={row.day}
                    className="grid grid-cols-[6.5rem_1fr_1fr] items-center gap-2 text-sm"
                  >
                    <span>{DAY_NAMES[row.day]}</span>
                    <input
                      type="time"
                      aria-label={`${DAY_NAMES[row.day]} opens`}
                      className={inputClass}
                      value={row.open}
                      onChange={(e) =>
                        setHours(row.day, 'open', e.target.value)
                      }
                    />
                    <input
                      type="time"
                      aria-label={`${DAY_NAMES[row.day]} closes`}
                      className={inputClass}
                      value={row.close}
                      onChange={(e) =>
                        setHours(row.day, 'close', e.target.value)
                      }
                    />
                  </div>
                ))}
              </div>
            </fieldset>
            <label className="block text-sm">
              Pickup instructions
              <textarea
                rows={2}
                maxLength={1000}
                className={`mt-1 ${inputClass}`}
                value={form.instructions}
                onChange={(e) =>
                  setForm({ ...form, instructions: e.target.value })
                }
              />
            </label>
            <label className="block text-sm">
              Pickup window (minutes, {WINDOW_MIN}–{WINDOW_MAX})
              <input
                inputMode="numeric"
                className={`mt-1 ${inputClass}`}
                placeholder="120"
                value={form.windowMinutes}
                onChange={(e) =>
                  setForm({ ...form, windowMinutes: e.target.value })
                }
              />
            </label>
            {formErrors.length > 0 && (
              <ul role="alert" className="space-y-1 text-sm text-red-700">
                {formErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={startSave}>
                Save details
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!canVerifyAddress(current.address)}
                title={
                  canVerifyAddress(current.address)
                    ? undefined
                    : 'Save street, city and state first'
                }
                onClick={() => setPending('verify')}
              >
                Mark address verified
              </Button>
            </div>
            {!canVerifyAddress(current.address) && (
              <p className="text-xs text-gray-500">
                Save the street, city and state before verifying the address.
              </p>
            )}
          </section>

          <section className="rounded-xl border p-3 text-sm">
            <p>
              Variants: {current.counts.approved} approved ·{' '}
              {current.counts.eligible} eligible
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <Link
                className="font-medium text-[#b20202] underline-offset-2 hover:underline"
                href={pickupRoutes.branchVariants(tenantId, current.shopId)}
              >
                Manage variants
              </Link>
              <Link
                className="text-gray-600 underline-offset-2 hover:underline"
                href={pickupRoutes.audit(tenantId, current.shopId)}
              >
                History
              </Link>
            </div>
          </section>
        </div>
        <footer className="space-y-2 border-t px-5 py-4">
          {action.kind === 'disable' ? (
            <Button
              variant="outline"
              color="danger"
              className="w-full"
              onClick={() => setPending('disable')}
            >
              Disable branch
            </Button>
          ) : (
            <>
              {action.disabled && (
                <p
                  id={`${blockerListId}-why`}
                  className="text-sm text-amber-800"
                >
                  {action.why}
                </p>
              )}
              <Button
                className="w-full"
                disabled={action.disabled}
                aria-describedby={
                  action.disabled
                    ? `${blockerListId}-why ${blockerListId}`
                    : undefined
                }
                onClick={() => setPending('enable')}
              >
                Enable branch
              </Button>
              <p className="text-xs text-gray-500">
                Variants stay off until approved in Manage variants.
              </p>
            </>
          )}
        </footer>
      </div>

      <ReasonDialog
        open={pending === 'enable'}
        title={`Enable pickup at ${current.name}?`}
        confirmLabel="Enable branch"
        onCancel={() => setPending(null)}
        onConfirm={(reason) => run('enable', reason)}
      >
        <p>
          New reservations can start at this branch for approved, eligible
          variants only.
        </p>
      </ReasonDialog>
      <ReasonDialog
        open={pending === 'disable'}
        tone="danger"
        title={`Turn off pickup at ${current.name}?`}
        confirmLabel="Turn off pickup"
        onCancel={() => setPending(null)}
        onConfirm={(reason) => run('disable', reason)}
      >
        <p>Stops new reservations. Existing orders remain visible.</p>
        <p className="font-medium">Right now at {current.name}:</p>
        <ul className="list-disc pl-5">
          {impactSentences(current.openOrders).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </ReasonDialog>
      <ReasonDialog
        open={pending === 'verify'}
        title="Mark the pickup address verified?"
        confirmLabel="Mark verified"
        onCancel={() => setPending(null)}
        onConfirm={(reason) => run('verify', reason)}
      >
        <p>{formatAddress(current.address)}</p>
        <p className="text-xs text-gray-500">
          Record how it was verified (visit, photo, call) in the reason.
        </p>
      </ReasonDialog>
      <ReasonDialog
        open={pending === 'save'}
        title="Save branch pickup details?"
        confirmLabel="Save details"
        onCancel={() => setPending(null)}
        onConfirm={(reason) => run('save', reason)}
      >
        <p>Customers see these after the branch confirms.</p>
        {clearsVerification && (
          <p className="font-medium text-amber-800">
            The address changed: its verification will be cleared and must be
            done again.
          </p>
        )}
      </ReasonDialog>
    </Drawer>
  );
}
