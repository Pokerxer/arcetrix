'use client';

// The selected catalogue product's name on the edit page, with an inline
// "Rename" for the tenant's own name (SubProduct.tenantLabel, spec 2026-11-17).
// The name-match score only appears while the name is being edited
// (2026-12-07); under MIN_TENANT_LABEL_SCORE the edit cannot be applied and the
// form schema blocks Save (tenantLabelScore). Server rejects the same names.
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useFormContext } from 'react-hook-form';
import { PiPencilSimple, PiXBold } from 'react-icons/pi';
import { Modal } from 'rizzui/modal';
import { MIN_TENANT_LABEL_SCORE, normalise } from '@/utils/name-similarity';
import {
  tenantLabelScore,
  tenantLabelScoreMessage,
} from './tenant-label-score';

const F = 'subProductData';

function meterTone(score: number) {
  if (score < MIN_TENANT_LABEL_SCORE)
    return { bar: 'bg-red-500', text: 'text-red-700', label: 'No match' };
  if (score < 70)
    return { bar: 'bg-amber-500', text: 'text-amber-700', label: 'Weak match' };
  return { bar: 'bg-green-600', text: 'text-green-800', label: 'Good match' };
}

export default function SelectedProductName({
  platformName,
  brandName,
}: {
  platformName: string;
  brandName?: string;
}) {
  const { watch, setValue, formState } = useFormContext();
  const inputId = useId();
  const meterId = `${inputId}-meter`;
  const [editing, setEditing] = useState(false);
  // The modal edits a draft; the form (and the card) change only on Apply name.
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // The dialog puts initial focus on its first button (Close); move it to the
  // name, selected, so typing replaces it straight away.
  useEffect(() => {
    if (!editing) return;
    const t = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 60);
    return () => clearTimeout(t);
  }, [editing]);

  const label: string = watch(`${F}.tenantLabel`) || '';
  const keep = Boolean(watch(`${F}.tenantLabelKeep`));
  const stale = Boolean(watch(`${F}.tenantLabelStale`));
  const initialLabel: string =
    formState.defaultValues?.subProductData?.tenantLabel || '';

  const { score, blocked } = useMemo(
    () =>
      tenantLabelScore({
        label,
        initialLabel,
        keep,
        candidates: [platformName, brandName],
      }),
    [label, initialLabel, keep, platformName, brandName]
  );
  // Score of the draft being typed in the modal (the form's score above is what
  // blocks Save; it only changes once a name is applied).
  const draftCheck = useMemo(
    () =>
      tenantLabelScore({
        label: draft,
        initialLabel,
        keep: false,
        candidates: [platformName, brandName],
      }),
    [draft, initialLabel, platformName, brandName]
  );
  useEffect(() => {
    if (watch(`${F}.tenantLabelScore`) === score) return;
    setValue(`${F}.tenantLabelScore`, score, {
      shouldValidate: score !== null,
    });
  }, [score]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLabel = (value: string | null) => {
    setValue(`${F}.tenantLabel`, value, { shouldDirty: true });
    setValue(`${F}.tenantLabelStale`, false);
  };

  const open = () => {
    setDraft(label && !stale ? label : platformName);
    setEditing(true);
  };
  const cancel = () => setEditing(false);
  const useCatalogueName = () => {
    setLabel(null);
    setValue(`${F}.tenantLabelKeep`, false);
    setEditing(false);
  };
  const done = () => {
    if (draftCheck.blocked) return;
    const trimmed = draft.trim();
    // Typing the catalogue name itself means "follow the platform name".
    if (!trimmed || normalise(trimmed) === normalise(platformName))
      return useCatalogueName();
    setLabel(trimmed);
    setValue(`${F}.tenantLabelKeep`, false);
    setEditing(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      done();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
    }
  };
  const keepMyName = () => {
    setValue(`${F}.tenantLabelKeep`, true, { shouldDirty: true });
    setValue(`${F}.tenantLabelStale`, false);
  };

  const ownName = label.trim() && !stale ? label.trim() : '';
  const tone = draftCheck.score === null ? null : meterTone(draftCheck.score);
  const editor = (
    <Modal isOpen={editing} onClose={cancel} size="md" rounded="lg">
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-gray-900">
              Rename for your store
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Shown in your catalogue, POS and order history. Customers always
              see the catalogue name.
            </p>
          </div>
          <button
            type="button"
            onClick={cancel}
            aria-label="Close"
            className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          >
            <PiXBold className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Catalogue product
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-gray-900">
            {platformName}
          </p>
          {brandName && (
            <p className="truncate text-xs text-gray-500">{brandName}</p>
          )}
        </div>

        <label
          htmlFor={inputId}
          className="mt-5 block text-sm font-medium text-gray-900"
        >
          Your name for this product
        </label>
        <input
          id={inputId}
          ref={inputRef}
          type="text"
          maxLength={200}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          aria-invalid={draftCheck.blocked || undefined}
          aria-describedby={meterId}
          className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm focus:outline-none focus:ring-2 ${
            draftCheck.blocked
              ? 'border-red-400 focus:ring-red-100'
              : 'border-gray-300 focus:border-gray-900 focus:ring-gray-100'
          }`}
        />
        <div id={meterId} aria-live="polite" className="mt-2.5 min-h-[2.25rem]">
          {draftCheck.score !== null && tone ? (
            <>
              <div className="flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className={`h-full rounded-full transition-all ${tone.bar}`}
                    style={{ width: `${Math.max(draftCheck.score, 3)}%` }}
                  />
                </div>
                <span
                  className={`whitespace-nowrap text-xs font-semibold tabular-nums ${tone.text}`}
                >
                  {draftCheck.score}% match · {tone.label}
                </span>
              </div>
              {draftCheck.blocked && (
                <p
                  role="alert"
                  className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {tenantLabelScoreMessage(draftCheck.score, platformName)}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-gray-500">
              Typos, nicknames and your own wording are fine, as long as the
              name is for this product.
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
          <button
            type="button"
            onClick={useCatalogueName}
            className="mr-auto text-sm font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900"
          >
            Use catalogue name
          </button>
          <button
            type="button"
            onClick={cancel}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={done}
            disabled={draftCheck.blocked}
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Apply name
          </button>
        </div>
      </div>
    </Modal>
  );

  return (
    <div className="min-w-0">
      {editor}
      <div className="flex min-w-0 items-center gap-1.5">
        <p className="truncate text-sm font-semibold text-green-900">
          {ownName || platformName}
        </p>
        <button
          type="button"
          onClick={open}
          aria-label="Rename: your name for this product"
          title="Use your own name for this product"
          className="inline-flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-green-700 transition-colors hover:bg-green-100 hover:text-green-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-600"
        >
          <PiPencilSimple className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {ownName && (
        <p className="truncate text-xs text-green-700">
          Catalogue name: {platformName}
        </p>
      )}
      {stale && (
        <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
          Your name &ldquo;{label}&rdquo; was written for a different product,
          so the catalogue name is shown.
          <div className="mt-1.5 flex gap-3">
            <button
              type="button"
              onClick={keepMyName}
              className="font-semibold underline underline-offset-2"
            >
              Keep my name
            </button>
            <button
              type="button"
              onClick={useCatalogueName}
              className="font-semibold underline underline-offset-2"
            >
              Use catalogue name
            </button>
          </div>
        </div>
      )}
      {keep && score !== null && blocked && (
        <p role="alert" className="mt-1.5 text-xs text-red-700">
          {tenantLabelScoreMessage(score, platformName)}
        </p>
      )}
    </div>
  );
}
