'use client';

import { useId, useState } from 'react';
import { PiPlus, PiTrash, PiX } from 'react-icons/pi';
import { useBusinessAction } from './business-api';
import { buttonClass, Feedback, Field, inputClass, primary } from './ui';

export type DraftLine = {
  key: string;
  name: string;
  quantity: string;
  unit: string;
  size: string;
  packaging: string;
  allowAlternatives: boolean;
};

export const newDraftLine = (): DraftLine => ({
  key: crypto.randomUUID(),
  name: '',
  quantity: '1',
  unit: 'unit',
  size: '',
  packaging: '',
  allowAlternatives: true,
});

/** The same rules the server applies in `normalizeLine`, so the button only
 *  enables when the request will be accepted. A numeric unit is OCR/price
 *  noise (e.g. "16000"), never a real unit. */
export function lineProblem(line: DraftLine) {
  const quantity = Number(line.quantity);
  if (!line.name.trim()) return 'Enter a product name.';
  if (
    line.quantity.trim() === '' ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 100_000
  ) {
    return 'Enter a whole quantity from 1 to 100,000.';
  }
  if (/^\d+([.,]\d+)?$/.test(line.unit.trim()))
    return 'Enter a unit such as bottle, can or case, not a number.';
  return null;
}

export function draftPayload(line: DraftLine) {
  return {
    name: line.name.trim(),
    quantity: Number(line.quantity),
    unit: line.unit.trim() || 'unit',
    ...(line.size.trim() && { size: line.size.trim() }),
    ...(line.packaging.trim() && { packaging: line.packaging.trim() }),
    allowAlternatives: line.allowAlternatives,
  };
}

/** Staff add product lines to an open request by hand. Lines are free text;
 *  each one is matched to a catalogue product and vendor in Sourcing. */
export default function AddProductLines({
  requestPath,
  call,
  onAdded,
  disabled = false,
}: {
  requestPath: string;
  call: <T>(
    path: string,
    method?: string,
    body?: unknown
  ) => Promise<{ data: T }>;
  onAdded: () => void;
  disabled?: boolean;
}) {
  const id = useId();
  const action = useBusinessAction();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>(() => [newDraftLine()]);
  const problems = lines.map(lineProblem);
  const invalid = problems.some(Boolean);

  function update(key: string, changes: Partial<DraftLine>) {
    setLines((previous) =>
      previous.map((line) =>
        line.key === key ? { ...line, ...changes } : line
      )
    );
  }

  function close() {
    setOpen(false);
    setLines([newDraftLine()]);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (invalid || action.working) return;
    void action.perform(
      async () => {
        await call(`${requestPath}/items`, 'POST', {
          source: 'manual',
          items: lines.map(draftPayload),
        });
        close();
        onAdded();
      },
      `${lines.length} product line${lines.length === 1 ? '' : 's'} added.`
    );
  }

  if (!open)
    return (
      <div className="space-y-2">
        <button
          type="button"
          className={buttonClass}
          disabled={disabled}
          aria-controls={id}
          aria-expanded={false}
          onClick={() => setOpen(true)}
        >
          <PiPlus aria-hidden /> Add product line
        </button>
        {action.notice && (
          <p role="status" className="text-sm text-gray-700">
            {action.notice}
          </p>
        )}
      </div>
    );

  return (
    <form
      id={id}
      onSubmit={submit}
      aria-label="Add product lines"
      className="space-y-3 rounded-xl border border-muted bg-gray-50/60 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Add product lines</h3>
        <button
          type="button"
          className={buttonClass}
          aria-label="Close add product lines"
          onClick={close}
          disabled={action.working}
        >
          <PiX aria-hidden />
        </button>
      </div>
      <fieldset disabled={action.working} className="min-w-0 space-y-3">
        {lines.map((line, index) => (
          <div
            key={line.key}
            className="space-y-2 rounded-lg border border-muted bg-white p-3"
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_6rem_7rem_7rem_7rem]">
              <div className="col-span-2 sm:col-span-1">
                <Field label="Product">
                  <input
                    className={inputClass}
                    maxLength={200}
                    required
                    value={line.name}
                    aria-label={`Product name ${index + 1}`}
                    placeholder="e.g. Monin Caramel Syrup"
                    onChange={(event) =>
                      update(line.key, { name: event.target.value })
                    }
                  />
                </Field>
              </div>
              <Field label="Quantity">
                <input
                  className={inputClass}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100000}
                  step={1}
                  required
                  value={line.quantity}
                  aria-label={`Quantity ${index + 1}`}
                  onChange={(event) =>
                    update(line.key, { quantity: event.target.value })
                  }
                />
              </Field>
              <Field label="Unit">
                <input
                  className={inputClass}
                  maxLength={40}
                  value={line.unit}
                  aria-label={`Unit ${index + 1}`}
                  placeholder="bottle"
                  onChange={(event) =>
                    update(line.key, { unit: event.target.value })
                  }
                />
              </Field>
              <Field label="Size">
                <input
                  className={inputClass}
                  maxLength={100}
                  value={line.size}
                  aria-label={`Size ${index + 1}`}
                  placeholder="70cl"
                  onChange={(event) =>
                    update(line.key, { size: event.target.value })
                  }
                />
              </Field>
              <Field label="Packaging">
                <input
                  className={inputClass}
                  maxLength={100}
                  value={line.packaging}
                  aria-label={`Packaging ${index + 1}`}
                  placeholder="bottle"
                  onChange={(event) =>
                    update(line.key, { packaging: event.target.value })
                  }
                />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={line.allowAlternatives}
                  onChange={(event) =>
                    update(line.key, {
                      allowAlternatives: event.target.checked,
                    })
                  }
                />
                Allow alternatives
              </label>
              <button
                type="button"
                className={buttonClass}
                aria-label={`Remove product line ${index + 1}`}
                disabled={lines.length === 1}
                onClick={() =>
                  setLines((previous) =>
                    previous.filter((entry) => entry.key !== line.key)
                  )
                }
              >
                <PiTrash aria-hidden /> Remove
              </button>
            </div>
            {problems[index] &&
              (line.name || line.quantity !== '1' || line.unit !== 'unit') && (
                <p className="text-xs text-red-700">{problems[index]}</p>
              )}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={buttonClass}
            disabled={lines.length >= 50}
            onClick={() =>
              setLines((previous) => [...previous, newDraftLine()])
            }
          >
            <PiPlus aria-hidden /> Add another line
          </button>
          <button
            type="submit"
            className={primary}
            disabled={invalid || action.working}
          >
            {action.working
              ? 'Adding…'
              : `Add ${lines.length} line${lines.length === 1 ? '' : 's'} to request`}
          </button>
        </div>
      </fieldset>
      <Feedback error={action.failure} />
    </form>
  );
}
