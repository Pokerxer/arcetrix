'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  PiFloppyDisk,
  PiGear,
  PiPlus,
  PiDownloadSimple,
  PiTrash,
} from 'react-icons/pi';
import { useSession } from 'next-auth/react';
import { packsLabel } from '../purchases/types';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import PurchaseLineActions from '../purchases/purchase-line-actions';
import { useBusinessAction, useBusinessResource } from './business-api';
import { downloadSourcingQuotation } from './business-quote-document';
import type { ProcurementRequest } from './records';
import {
  CataloguePicker,
  DraftPresentationLine,
  DraftProductLine,
  LineNumber,
  PresentationLine,
  SortableLine,
  lineIconButton,
  lineInput,
  lineLabel,
  lineValueBox,
} from './order-line-rows';
import StaffListUpload from './staff-list-upload';
import SourcingVendorPicker, { vendorKey } from './sourcing-vendor-picker';
import SourcingProductSearch from './sourcing-product-search';
import SourcingOffer, {
  marketplaceChoices,
  readOffer,
  savedOffer,
} from './sourcing-offer';
import type {
  MarketplaceOffer,
  Offer,
  SourcingLine,
  SourcingRecommendation,
  SourcingVendorOption,
  SourcingProduct,
  SourcingRecord,
  SourcingWorkspaceData,
  Supplier,
  SupplierPage,
} from './sourcing-types';
import styles from './sourcing-workspace.module.css';
import {
  buttonClass,
  Feedback,
  Field,
  inputClass,
  label,
  money,
  nameCase,
  panel,
  primary,
  Status,
} from './ui';
import { getCurrencySymbol } from '@/lib/currency';

const editableStages = [
  'submitted',
  'under_review',
  'sourcing_in_progress',
  'awaiting_supplier_quotations',
  'quotation_being_prepared',
  'revision_requested',
];
const statusValues = ['sourcing', 'available', 'partial', 'unavailable'];

export default function SourcingWorkspace({
  requestId,
  status,
  resource,
  onLinesAdded,
  request,
}: {
  requestId: string;
  /** The request, for the customer details on a printed draft quotation. */
  request?: ProcurementRequest;
  status: string;
  resource: ReturnType<typeof useBusinessResource<SourcingWorkspaceData>>;
  /** Reload everything that shows the request's lines (products, stepper, sourcing). */
  onLinesAdded?: () => void;
}) {
  const [totals, setTotals] = useState<Record<string, number>>({});
  const setLineTotal = useCallback((id: string, total: number) => {
    setTotals((previous) =>
      previous[id] === total ? previous : { ...previous, [id]: total }
    );
  }, []);
  const path = `/admin/requests/${requestId}/sourcing`;
  const requestPath = `/admin/requests/${encodeURIComponent(requestId)}`;
  // The supplier directory only feeds the external-supplier dropdown inside
  // each offer; vendor selection happens on the line, so no search UI.
  const directory = useBusinessResource<SupplierPage>(
    '/admin/suppliers?limit=100'
  );
  const editable =
    editableStages.includes(status) && resource.data?.data.editable !== false;
  const lines = resource.data?.data.items;
  const productLines = lines?.filter(
    (line) => !line.lineType || line.lineType === 'product'
  );
  const reviewed = productLines?.filter((line) =>
    ['available', 'partial', 'unavailable'].includes(
      line.sourcing?.status || ''
    )
  ).length;
  const { data: session } = useSession();
  const mayOverride = session?.user?.role === 'super_admin';
  const structure = useBusinessAction();
  const saveAll = useBusinessAction();
  // Each line registers how to save itself as a draft; the header button saves
  // every changed line in one go and reports the lines that could not be saved.
  const draftSavers = useRef(new Map<string, () => Promise<void>>());
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());
  const markDirty = useCallback(
    (id: string, changed: boolean) =>
      setDirty((previous) => {
        if (previous.has(id) === changed) return previous;
        const next = new Set(previous);
        if (changed) next.add(id);
        else next.delete(id);
        return next;
      }),
    []
  );
  const registerDraft = useCallback(
    (id: string, save: (() => Promise<void>) | null) => {
      if (save) draftSavers.current.set(id, save);
      else draftSavers.current.delete(id);
    },
    []
  );
  async function runDraftSaves() {
    const pending = [...dirty].filter((id) => draftSavers.current.has(id));
    const failures: string[] = [];
    for (const id of pending) {
      try {
        await draftSavers.current.get(id)!();
      } catch (error) {
        const name =
          lines?.find((line) => line.itemId === id)?.requested.name || 'A line';
        failures.push(
          `${nameCase(name)}: ${error instanceof Error ? error.message : 'could not be saved'}`
        );
      }
    }
    return { pending: pending.length, failures };
  }
  function saveDrafts() {
    const count = dirty.size;
    void saveAll.perform(
      async () => {
        const { pending, failures } = await runDraftSaves();
        resource.reload();
        if (failures.length) {
          throw new Error(
            `${pending - failures.length} of ${pending} lines saved. ${failures.join(' · ')}`
          );
        }
      },
      `${count} line${count === 1 ? '' : 's'} saved as draft.`
    );
  }
  // The download uses what is saved: unsaved lines are saved as drafts first so
  // the PDF matches the screen, then the latest lines are fetched.
  // Optional delivery charge for the draft PDF only; the issued quotation sets
  // its own delivery fee in the Quotations composer.
  const [deliveryFee, setDeliveryFee] = useState('');
  const deliveryAmount = deliveryFee.trim() === '' ? 0 : Number(deliveryFee);
  const deliveryInvalid = !(Number.isFinite(deliveryAmount) && deliveryAmount >= 0);
  function downloadQuotation() {
    if (!request || deliveryInvalid) return;
    void saveAll.perform(async () => {
      const { failures } = await runDraftSaves();
      if (failures.length)
        throw new Error(
          `Save these lines before downloading: ${failures.join(' · ')}`
        );
      const { data } = await resource.call<SourcingWorkspaceData>(path);
      resource.reload();
      if (
        !data.items.some(
          (line) => !line.lineType || line.lineType === 'product'
        )
      )
        throw new Error('Add product lines before downloading.');
      await downloadSourcingQuotation(request, data.items, deliveryAmount);
    }, 'Quotation downloaded.');
  }
  const [draft, setDraft] = useState<'product' | 'section' | 'note' | null>(
    null
  );
  const [panelOpen, setPanelOpen] = useState<'catalogue' | 'scan' | null>(null);
  // Optimistic order while a drag is being saved.
  const [order, setOrder] = useState<string[]>();
  const ordered =
    order && lines
      ? order
          .map((id) => lines.find((line) => line.itemId === id))
          .filter((line): line is SourcingLine => Boolean(line))
      : lines;
  const refresh = onLinesAdded ?? resource.reload;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function change(action: () => Promise<unknown>, notice: string) {
    void structure.perform(async () => {
      try {
        await action();
      } finally {
        setOrder(undefined);
        refresh();
      }
    }, notice);
  }
  const addLines = (items: object[], notice: string) =>
    change(async () => {
      await resource.call(`${requestPath}/items`, 'POST', {
        source: 'manual',
        items,
      });
      setDraft(null);
    }, notice);
  const editLine = (itemId: string, body: object) =>
    change(
      () => resource.call(`${requestPath}/items/${itemId}`, 'PATCH', body),
      'Line updated.'
    );
  const removeLine = (line: SourcingLine) => {
    const sourced = Boolean(line.sourcing);
    if (
      sourced &&
      !window.confirm(`Remove "${line.requested.name}" and its saved sourcing?`)
    )
      return;
    change(
      () => resource.call(`${requestPath}/items/${line.itemId}`, 'DELETE'),
      'Line removed.'
    );
  };
  function reorder(event: DragEndEvent) {
    const { active, over } = event;
    if (!ordered || !over || active.id === over.id) return;
    const ids = ordered.map((line) => line.itemId);
    const next = arrayMove(
      ids,
      ids.indexOf(String(active.id)),
      ids.indexOf(String(over.id))
    );
    setOrder(next);
    change(
      () => resource.call(`${requestPath}/items/order`, 'PUT', { order: next }),
      'Lines reordered.'
    );
  }

  let productNumber = 0;
  return (
    <section className={`${panel} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Sourcing workspace</h2>
          <p className="mt-1 text-sm text-gray-600">
            Compare quoted costs, confirm availability and allocate requested
            quantities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!!productLines?.length && (
            <span className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm tabular-nums">
              {reviewed} of {productLines.length} lines reviewed
            </span>
          )}
          {request && !!productLines?.length && (
            <label className="flex items-center gap-2 text-sm text-gray-600">
              Delivery fee ({getCurrencySymbol()})
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                placeholder="0"
                value={deliveryFee}
                onChange={(event) => setDeliveryFee(event.target.value)}
                aria-invalid={deliveryInvalid || undefined}
                className="h-10 w-28 rounded-lg border border-gray-200 px-2 text-right tabular-nums aria-[invalid]:border-red-400"
              />
            </label>
          )}
          {request && !!productLines?.length && (
            <button
              type="button"
              className={buttonClass}
              disabled={saveAll.working || structure.working || deliveryInvalid}
              title={deliveryInvalid ? 'Enter a delivery fee of 0 or more' : undefined}
              onClick={downloadQuotation}
            >
              <PiDownloadSimple aria-hidden /> Download quote
            </button>
          )}
          {editable && !!productLines?.length && (
            <button
              type="button"
              className={primary}
              disabled={!dirty.size || saveAll.working || structure.working}
              title={dirty.size ? undefined : 'No unsaved changes'}
              onClick={saveDrafts}
            >
              <PiFloppyDisk aria-hidden />{' '}
              {saveAll.working
                ? 'Saving…'
                : dirty.size
                  ? `Save draft (${dirty.size})`
                  : 'Save draft'}
            </button>
          )}
        </div>
      </div>
      {(saveAll.failure || saveAll.notice) && (
        <div>
          <Feedback error={saveAll.failure} />
          {!saveAll.failure && saveAll.notice && (
            <p role="status" className="text-sm text-gray-700">
              {saveAll.notice}
            </p>
          )}
        </div>
      )}
      {!editable && !!lines?.length && (
        <p className="text-sm text-gray-600">
          Sourcing is read-only at this stage.
        </p>
      )}
      <Feedback
        busy={resource.busy}
        error={resource.error || directory.error}
        retry={() => {
          resource.reload();
          directory.reload();
        }}
      />
      {lines && (
        <div className="overflow-hidden rounded-xl border border-muted">
          <h3 className="border-b border-muted px-4 py-3 text-base font-semibold sm:px-5">
            Order Lines
          </h3>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={reorder}
          >
            <SortableContext
              items={(ordered ?? []).map((line) => line.itemId)}
              strategy={verticalListSortingStrategy}
            >
              <div className="divide-y divide-gray-200">
                {(ordered ?? []).map((line) => {
                  const sortable =
                    editable &&
                    !structure.working &&
                    (ordered?.length ?? 0) > 1;
                  if (line.lineType === 'section' || line.lineType === 'note') {
                    const type = line.lineType;
                    return (
                      <SortableLine
                        key={line.itemId}
                        id={line.itemId}
                        disabled={!sortable}
                      >
                        {(handle) => (
                          <PresentationLine
                            type={type}
                            text={line.requested.name}
                            handle={editable ? handle : undefined}
                            editable={editable}
                            busy={structure.working}
                            onSave={(text) =>
                              editLine(line.itemId, { name: text })
                            }
                            onRemove={() => removeLine(line)}
                          />
                        )}
                      </SortableLine>
                    );
                  }
                  productNumber += 1;
                  const number = productNumber;
                  return (
                    <SortableLine
                      key={line.itemId}
                      id={line.itemId}
                      disabled={!sortable}
                    >
                      {(handle) => (
                        <LineEditor
                          number={number}
                          handle={editable ? handle : undefined}
                          editable={editable}
                          line={line}
                          path={`${path}/${line.itemId}`}
                          suppliers={directory.data?.data.suppliers || []}
                          call={resource.call}
                          reload={resource.reload}
                          mayOverride={mayOverride}
                          setLineTotal={setLineTotal}
                          structureBusy={structure.working || saveAll.working}
                          markDirty={markDirty}
                          registerDraft={registerDraft}
                          onQuantity={(quantity) =>
                            editLine(line.itemId, { quantity })
                          }
                          onRemove={() => removeLine(line)}
                        />
                      )}
                    </SortableLine>
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
          {editable && draft === 'product' && (
            <DraftProductLine
              number={productNumber + 1}
              requestPath={requestPath}
              call={resource.call}
              busy={structure.working}
              onCancel={() => setDraft(null)}
              onAdd={(choice) =>
                addLines(
                  [
                    {
                      ...choice,
                      quantity: 1,
                      unit: 'unit',
                      allowAlternatives: true,
                    },
                  ],
                  'Product line added.'
                )
              }
            />
          )}
          {editable && (draft === 'section' || draft === 'note') && (
            <DraftPresentationLine
              type={draft}
              busy={structure.working}
              onCancel={() => setDraft(null)}
              onSave={(text) =>
                addLines(
                  [{ lineType: draft, name: text }],
                  draft === 'section' ? 'Section added.' : 'Note added.'
                )
              }
            />
          )}
          {!lines.length && !draft && (
            <p className="px-4 py-4 text-sm text-gray-600 sm:px-5">
              {editable
                ? 'No order lines yet. Add a product, search the catalogue or scan a list.'
                : 'This request has no product lines.'}
            </p>
          )}
          {editable && (
            <PurchaseLineActions
              hasEmptyProductRow={draft === 'product' || structure.working}
              onAddProduct={() => setDraft('product')}
              onAddPresentationLine={(type) => setDraft(type)}
              onOpenCatalogue={() =>
                setPanelOpen((open) =>
                  open === 'catalogue' ? null : 'catalogue'
                )
              }
              onOpenScan={() =>
                setPanelOpen((open) => (open === 'scan' ? null : 'scan'))
              }
              scanTitle="Upload or paste a supplier list and match it to the catalogue"
            />
          )}
          {editable && panelOpen === 'catalogue' && (
            <CataloguePicker
              requestPath={requestPath}
              call={resource.call}
              busy={structure.working}
              onClose={() => setPanelOpen(null)}
              onAdd={(products) => {
                addLines(
                  products.map((product) => ({
                    name: product.name,
                    product: product._id,
                    quantity: 1,
                    unit: 'unit',
                    allowAlternatives: true,
                  })),
                  `${products.length} product line${products.length === 1 ? '' : 's'} added.`
                );
                setPanelOpen(null);
              }}
            />
          )}
          {editable && panelOpen === 'scan' && (
            <div className="border-t border-gray-100 p-3 sm:p-4">
              <StaffListUpload
                path={requestPath}
                call={resource.call}
                reload={() => {
                  setPanelOpen(null);
                  refresh();
                }}
              />
            </div>
          )}
          {(structure.failure || structure.notice) && (
            <div className="border-t border-gray-100 px-4 py-2 sm:px-5">
              <Feedback error={structure.failure} />
              {!structure.failure && structure.notice && (
                <p role="status" className="text-sm text-gray-700">
                  {structure.notice}
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {!!productLines?.length && (
        <div className="rounded-xl border border-muted p-4">
          <h3 className="mb-3 text-sm font-semibold">Sourcing summary</h3>
          <dl className="grid gap-2 text-sm tabular-nums">
            <div className="flex justify-between gap-3">
              <dt>Product lines</dt>
              <dd>{productLines.length}</dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-muted pt-2 font-semibold">
              <dt>Line totals incl. tax, before discounts and fees</dt>
              <dd>
                {money(
                  productLines.reduce(
                    (sum, line) => sum + (totals[line.itemId] || 0),
                    0
                  ) / 100
                )}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  );
}

function buildRows(quotes: Offer[] = []) {
  return quotes.map((saved, index) => ({
    key: String(index),
    saved,
    allocation: String(saved.allocatedQuantity ?? ''),
  }));
}

type OfferRow = { key: string; saved?: Offer; allocation: string };

function LineEditor({
  number,
  handle,
  line,
  suppliers,
  editable,
  mayOverride,
  call,
  path,
  reload,
  setLineTotal,
  structureBusy,
  onQuantity,
  onRemove,
  markDirty,
  registerDraft,
}: {
  number: number;
  handle?: ReactNode;
  structureBusy: boolean;
  /** Change the requested quantity (only before the line is sourced). */
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
  markDirty: (id: string, changed: boolean) => void;
  registerDraft: (id: string, save: (() => Promise<void>) | null) => void;
  line: SourcingLine;
  suppliers: Supplier[];
  editable: boolean;
  mayOverride: boolean;
  call: ReturnType<typeof useBusinessResource>['call'];
  path: string;
  reload: () => void;
  setLineTotal: (id: string, total: number) => void;
}) {
  const save = useBusinessAction();
  const recommend = useBusinessAction();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [record, setRecord] = useState(line.sourcing);
  const initialRecommendation =
    !line.sourcing && editable ? line.recommendation : null;
  const [rows, setRows] = useState<OfferRow[]>(() =>
    buildRows(record?.quotes ?? initialRecommendation?.quotes)
  );
  const [draftStatus, setDraftStatus] = useState(
    () => record?.status || initialRecommendation?.status || 'sourcing'
  );
  const [selectedProduct, setSelectedProduct] = useState(line.selectedProduct);
  const [awaitingVendor, setAwaitingVendor] = useState(false);
  const [packSizeOverride, setPackSizeOverride] = useState<number | null>(
    line.sourcing?.packSizeOverride ?? null
  );
  const [packSizeDraft, setPackSizeDraft] = useState<string>();
  const [unitQuantityDraft, setUnitQuantityDraft] = useState<string>();
  const [updatedOffers, setUpdatedOffers] = useState<MarketplaceOffer[]>();
  const [updatedOptions, setUpdatedOptions] =
    useState<SourcingVendorOption[]>();
  const [basePrice, setBasePrice] = useState(
    () =>
      record?.proposedUnitPrice || initialRecommendation?.proposedUnitPrice || 0
  );
  const [editedUnitPrice, setEditedUnitPrice] = useState<string>();
  const [markup, setMarkup] = useState(() =>
    String(record?.sellingMarkupPercent ?? '')
  );
  const [manualCost, setManualCost] = useState(() =>
    String(record?.manualUnitCost ?? '')
  );
  const [tax, setTax] = useState(() => String(record?.taxPercent ?? ''));
  const [quotedName, setQuotedName] = useState(() => record?.quotedName ?? '');
  const [requestedDraft, setRequestedDraft] = useState<string>();
  const [manualPack, setManualPack] = useState(() =>
    String(record?.manualPackSize ?? line.requestedPackSize ?? '')
  );
  const [editedCosts, setEditedCosts] = useState<Record<string, string>>({});
  const [formVersion, setFormVersion] = useState(0);
  const [changed, setChanged] = useState(false);
  const savedVersion = record ? (record.__v ?? 0) : -1;
  const latestVersion = line.sourcing ? (line.sourcing.__v ?? 0) : -1;
  const stale = latestVersion > savedVersion;
  const pricing = editable ? record?.pricing : line.sourcing?.pricing;
  const marketplace = marketplaceChoices(
    updatedOffers ?? line.marketplaceOffers
  );
  const allocated = rows.reduce(
    (sum, row) => sum + Number(row.allocation || 0),
    0
  );
  const automaticRows = rows.filter((row) => row.saved?.marketplaceAutomatic);
  const isPack = /^(packs?|cartons?|cases?|crates?)$/i.test(
    line.requested.unit?.trim()
  );
  const vendorOptions = updatedOptions ?? line.vendorOptions ?? [];
  const catalogPackSize = packSizeOverride ?? automaticRows[0]?.saved?.packSize;
  const unitsPerRequested =
    automaticRows[0]?.saved?.unitsPerRequested ||
    (isPack ? Number(manualPack) || 0 : 1);
  const sourceValue =
    automaticRows.length === rows.length && automaticRows.length === 1
      ? vendorKey(automaticRows[0].saved)
      : automaticRows.length
        ? 'automatic'
        : 'manual';
  const allocatedCost = rows.reduce(
    (sum, row) =>
      sum +
      Math.round(
        Number(editedCosts[row.key] ?? row.saved?.unitCost ?? 0) * 100
      ) *
        Number(row.allocation || 0),
    0
  );
  const cost =
    allocated > 0 && unitsPerRequested
      ? allocatedCost / (allocated * unitsPerRequested)
      : manualCost === ''
        ? undefined
        : Math.round(Number(manualCost) * 100);
  const adjustedPrice =
    markup !== '' && cost != null && unitsPerRequested
      ? (Math.round(cost * (1 + Number(markup) / 100) + 1e-9) *
          unitsPerRequested) /
        100
      : basePrice;
  const requestedPrice = editable
    ? adjustedPrice
    : line.sourcing?.proposedUnitPrice || 0;
  const unitPrice = unitsPerRequested
    ? Math.round((requestedPrice * 100) / unitsPerRequested) / 100
    : requestedPrice;
  const selectedSource = rows.length === 1 ? automaticRows[0] : undefined;
  const activePack =
    isPack || packSizeOverride != null || (catalogPackSize || 0) > 1
      ? selectedSource
      : undefined;
  const nextPackSize = Number(packSizeDraft);
  const validPackSize =
    Number.isSafeInteger(nextPackSize) &&
    nextPackSize >= 1 &&
    nextPackSize <= 100_000;
  const quantityForDisplay = activePack ? allocated : line.requested.quantity;
  const baseQuantity = unitsPerRequested
    ? quantityForDisplay * unitsPerRequested
    : null;
  const maxUnitQuantity = line.requested.quantity * unitsPerRequested;
  const pendingQuantity =
    unitQuantityDraft === undefined ? null : Number(unitQuantityDraft);
  const validQuantity =
    pendingQuantity != null &&
    Number.isSafeInteger(pendingQuantity) &&
    pendingQuantity >= unitsPerRequested &&
    pendingQuantity <= maxUnitQuantity &&
    pendingQuantity % unitsPerRequested === 0;
  const canEditQuantity = editable && Boolean(activePack) && !awaitingVendor;
  const taxRate = Number(tax);
  const validTax =
    tax === '' || (Number.isFinite(taxRate) && taxRate >= 0 && taxRate <= 100);
  const subtotal =
    Math.round(requestedPrice * 100) * (allocated || line.requested.quantity);
  const total = Math.round(
    subtotal * (1 + (validTax && tax !== '' ? taxRate : 0) / 100)
  );
  // The requested quantity itself is editable until the line is sourced; after
  // that, allocations are changed through the vendor quantity above.
  const canEditRequested = editable && !line.sourcing && !rows.length;
  const requestedValue = Number(requestedDraft);
  const validRequested =
    requestedDraft !== undefined &&
    Number.isSafeInteger(requestedValue) &&
    requestedValue >= 1 &&
    requestedValue <= 100_000;
  function commitRequested() {
    if (requestedDraft === undefined) return;
    if (validRequested) onQuantity(requestedValue);
    setRequestedDraft(undefined);
  }
  useEffect(() => {
    setLineTotal(line.itemId, Number.isSafeInteger(total) ? total : 0);
  }, [line.itemId, setLineTotal, total]);
  const remaining = line.requested.quantity - allocated;
  // A manually costed line has no supplier offers: platform cost + markup is
  // the whole workflow, so it saves as available without the settings panel.
  const manualPriced =
    manualCost !== '' && rows.every((row) => row.saved?.manualCost);
  const busy = save.working || recommend.working;

  function replaceDraft(next: SourcingRecord | null) {
    setRecord(next);
    setPackSizeOverride(next?.packSizeOverride ?? null);
    setPackSizeDraft(undefined);
    setUnitQuantityDraft(undefined);
    setAwaitingVendor(false);
    setRows(buildRows(next?.quotes));
    setDraftStatus(next?.status || 'sourcing');
    setBasePrice(next?.proposedUnitPrice || 0);
    setEditedUnitPrice(undefined);
    setMarkup(String(next?.sellingMarkupPercent ?? ''));
    setManualCost(String(next?.manualUnitCost ?? ''));
    setTax(String(next?.taxPercent ?? ''));
    setQuotedName(next?.quotedName ?? '');
    setManualPack(String(next?.manualPackSize ?? line.requestedPackSize ?? ''));
    setEditedCosts({});
    setFormVersion((value) => value + 1);
    setChanged(false);
  }

  function edit() {
    setChanged(true);
  }

  useEffect(() => {
    markDirty(line.itemId, changed);
  }, [changed, line.itemId, markDirty]);
  useEffect(
    () => () => markDirty(line.itemId, false),
    [line.itemId, markDirty]
  );

  // A draft keeps whatever is entered. The chosen status is kept only when the
  // allocation already supports it; otherwise the line stays "sourcing".
  function draftStatusFor(chosen: string) {
    if (manualPriced) return 'available';
    const quantity = line.requested.quantity;
    if (chosen === 'available' && allocated === quantity) return chosen;
    if (chosen === 'partial' && allocated > 0 && allocated < quantity)
      return chosen;
    if (chosen === 'unavailable' && allocated === 0) return chosen;
    return 'sourcing';
  }
  const saveDraftRef = useRef<() => Promise<void>>(async () => {});
  saveDraftRef.current = async () => {
    if (stale)
      throw new Error('a newer version exists — load the latest line first');
    if (busy) throw new Error('still working — try again in a moment');
    if (unitQuantityDraft !== undefined || packSizeDraft !== undefined)
      throw new Error('apply or cancel the quantity or pack size change first');
    if (remaining < 0)
      throw new Error('allocations exceed the requested quantity');
    if (!validTax) throw new Error('tax must be from 0 to 100%');
    if (!formRef.current) throw new Error('the line is not ready');
    const body = payload(formRef.current);
    const response = await call<SourcingRecord>(path, 'PUT', {
      ...body,
      status: draftStatusFor(String(body.status || 'sourcing')),
    });
    replaceDraft(response.data);
  };
  useEffect(() => {
    if (!editable) return;
    registerDraft(line.itemId, () => saveDraftRef.current());
    return () => registerDraft(line.itemId, null);
  }, [editable, line.itemId, registerDraft]);

  function updateRows(next: OfferRow[]) {
    setUnitQuantityDraft(undefined);
    setPackSizeDraft(undefined);
    setRows(next);
    edit();
  }

  function payload(form: HTMLFormElement) {
    const values = new FormData(form);
    return {
      proposedUnitPrice: adjustedPrice,
      sellingMarkupPercent: markup === '' ? null : Number(markup),
      taxPercent: tax === '' ? null : Number(tax),
      quotedName: quotedName.trim() || null,
      manualUnitCost: manualCost === '' ? null : Number(manualCost),
      packSizeOverride,
      manualPackSize: isPack && manualPack ? Number(manualPack) : null,
      // Manually costed lines send no offers — the server records the platform
      // cost itself. Marketplace rows chosen on the line are not rendered as
      // forms; their saved offer details are submitted as-is.
      quotes: manualPriced
        ? []
        : rows.map((row) =>
            row.saved?.marketplaceAutomatic || row.saved?.manualCost
              ? savedOffer(row.saved!, row.allocation)
              : readOffer(values, row.key)
          ),
      status: manualPriced ? 'available' : values.get('status'),
      notes: values.get('notes'),
      ...(mayOverride && { overrideReason: values.get('overrideReason') }),
      version: record ? savedVersion : null,
    };
  }

  function applyRecommendation(next: SourcingRecommendation) {
    setUnitQuantityDraft(undefined);
    setPackSizeOverride(null);
    setPackSizeDraft(undefined);
    setDraftStatus(next.status);
    setRows(
      buildRows(next.quotes).map((row) => ({
        ...row,
        key: crypto.randomUUID(),
      }))
    );
    setBasePrice(next.proposedUnitPrice);
    setEditedUnitPrice(undefined);
    setEditedCosts({});
    edit();
  }

  function chooseQuotedName(name: string) {
    // A catalogue product and a custom name are alternatives: picking a name
    // drops the marketplace selection and leaves the line for manual costing.
    setQuotedName(name);
    setSelectedProduct(undefined);
    setUpdatedOffers([]);
    setUpdatedOptions([]);
    setAwaitingVendor(false);
    if (automaticRows.length) chooseVendor('manual');
    edit();
  }

  function loadMarketplace(product: SourcingProduct) {
    setQuotedName('');
    const query = new URLSearchParams({ productId: product._id });
    void recommend.perform(async () => {
      const { data } = await call<{
        marketplaceOffers: MarketplaceOffer[];
        vendorOptions?: SourcingVendorOption[];
      }>(`${path}/recommendation?${query}`);
      setSelectedProduct(product);
      setAwaitingVendor(true);
      setPackSizeDraft(undefined);
      setUnitQuantityDraft(undefined);
      setUpdatedOffers(data.marketplaceOffers);
      setUpdatedOptions(data.vendorOptions || []);
    }, '');
  }

  function chooseVendor(value: string) {
    if (value === 'manual') {
      if (automaticRows.length) {
        setPackSizeOverride(null);
        setManualPack(String(line.requestedPackSize ?? ''));
      }
      setPackSizeDraft(undefined);
      setUnitQuantityDraft(undefined);
      setAwaitingVendor(false);
      setDraftStatus('sourcing');
      setBasePrice(automaticRows.length ? 0 : basePrice);
      setEditedUnitPrice(undefined);
      updateRows(rows.filter((row) => !row.saved?.marketplaceAutomatic));
      return;
    }
    const choice = vendorOptions.find(
      (option) => vendorKey(option.quotes[0]) === value
    );
    if (!choice) return;
    if (
      rows.some((row) => !row.saved?.marketplaceAutomatic) &&
      !window.confirm(
        'Replace the current supplier offers with this vendor selection?'
      )
    )
      return;
    setAwaitingVendor(false);
    applyRecommendation(choice);
  }

  function repriceQuantity(
    sourceRow: OfferRow,
    quantity: number,
    packSize: number | null
  ) {
    if (!sourceRow.saved || busy || stale) return;
    const params = new URLSearchParams({ quantity: String(quantity) });
    if (packSize != null) params.set('packSize', String(packSize));
    if (sourceRow.saved.productId)
      params.set('productId', sourceRow.saved.productId);
    const source = vendorKey(sourceRow.saved);
    const previous = sourceRow.saved?.marketplaceAutomatic
      ? savedOffer(sourceRow.saved, sourceRow.allocation)
      : formRef.current
        ? readOffer(new FormData(formRef.current), sourceRow.key)
        : sourceRow.saved;
    void recommend.perform(async () => {
      const { data } = await call<{ vendorOptions: SourcingVendorOption[] }>(
        `${path}/recommendation?${params}`
      );
      const choice = data.vendorOptions.find(
        (option) => vendorKey(option.quotes[0]) === source
      );
      const units = isPack ? (packSize ?? unitsPerRequested) : 1;
      if (
        !choice ||
        choice.allocatedQuantity !== quantity ||
        choice.unitsPerRequested !== units
      ) {
        throw new Error(
          'The selected warehouse cannot supply the resulting unit quantity.'
        );
      }
      const next = choice.quotes[0];
      setUnitQuantityDraft(undefined);
      setPackSizeDraft(undefined);
      setPackSizeOverride(packSize);
      setDraftStatus(
        quantity === line.requested.quantity ? 'available' : 'partial'
      );
      setRows(
        buildRows([{ ...previous, ...next }]).map((row) => ({
          ...row,
          key: crypto.randomUUID(),
        }))
      );
      setBasePrice(
        editedUnitPrice === undefined
          ? choice.proposedUnitPrice
          : (Math.round(Number(editedUnitPrice) * 100) * units) / 100
      );
      setEditedCosts({});
      edit();
    }, '');
  }

  function applyUnitQuantity() {
    if (activePack && validQuantity && pendingQuantity != null) {
      repriceQuantity(
        activePack,
        pendingQuantity / unitsPerRequested,
        packSizeOverride
      );
    }
  }

  function applyPackSize() {
    if (!validPackSize || busy || stale) return;
    if (selectedSource) {
      repriceQuantity(selectedSource, allocated, nextPackSize);
    } else {
      setManualPack(String(nextPackSize));
      setPackSizeOverride(nextPackSize);
      setPackSizeDraft(undefined);
      setBasePrice((Math.round(unitPrice * 100) * nextPackSize) / 100);
      edit();
    }
  }

  return (
    <article className="min-w-0 space-y-3 px-3 py-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        {handle}
        <LineNumber value={number} />
        <div className="min-w-0 flex-1">
          {editable ? (
            <SourcingProductSearch
              name={line.requested.name}
              selected={selectedProduct}
              quotedName={quotedName}
              disabled={busy || stale}
              path={path}
              call={call}
              onSelect={loadMarketplace}
              onQuotedName={chooseQuotedName}
            />
          ) : (
            <p className="break-words px-2 py-2 text-sm font-semibold">
              {nameCase(
                selectedProduct?.name ||
                  line.sourcing?.quotedName ||
                  line.requested.name
              )}
            </p>
          )}
        </div>
        <Status
          value={(editable ? draftStatus : line.sourcing?.status) || 'sourcing'}
        />
        {(editable || Boolean(line.sourcing?.quotes.length) || pricing) &&
          !manualPriced && (
            <button
              type="button"
              aria-label="Supplier and pricing settings"
              title="Supplier and pricing settings"
              aria-expanded={settingsOpen}
              aria-controls={`sourcing-settings-${line.itemId}`}
              className={lineIconButton}
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <PiGear className="size-4" aria-hidden />
            </button>
          )}
        {editable && (
          <button
            type="submit"
            form={`sourcing-form-${line.itemId}`}
            aria-label="Save sourcing line"
            className={`${primary} min-h-9 px-3`}
            disabled={
              busy ||
              stale ||
              awaitingVendor ||
              unitQuantityDraft !== undefined ||
              packSizeDraft !== undefined ||
              remaining < 0 ||
              !validTax
            }
          >
            {save.working ? 'Saving…' : 'Save'}
          </button>
        )}
        {editable && (
          <button
            type="button"
            className={lineIconButton}
            aria-label={`Remove ${line.requested.name}`}
            disabled={busy || structureBusy}
            onClick={onRemove}
          >
            <PiTrash className="size-4" aria-hidden />
          </button>
        )}
      </div>
      <div className="space-y-2 sm:pl-14">
        <p className="px-2 text-xs text-gray-600">
          Requested:{' '}
          <span className="font-medium text-gray-800">
            {nameCase(line.requested.name)}
          </span>
          {line.requested.size && ` · ${line.requested.size}`}
          {line.requested.packaging && ` · ${line.requested.packaging}`}
          {line.requested.allowAlternatives && ' · alternatives allowed'}
          {quotedName && (
            <>
              {' '}
              · Quoted as{' '}
              <span className="font-medium text-gray-800">{quotedName}</span>
              {editable && (
                <button
                  type="button"
                  className="ml-1 text-xs font-medium text-red-700 hover:underline"
                  disabled={busy || stale}
                  onClick={() => {
                    setQuotedName('');
                    edit();
                  }}
                >
                  Clear
                </button>
              )}
            </>
          )}
        </p>
        {editable && (
          <SourcingVendorPicker
            name={line.requested.name}
            value={awaitingVendor ? '' : sourceValue}
            options={vendorOptions}
            listings={updatedOffers ?? line.marketplaceOffers}
            quantity={line.requested.quantity}
            selectedUnitCost={
              automaticRows.length === 1 && cost != null
                ? cost / 100
                : undefined
            }
            disabled={busy || stale}
            loading={recommend.working}
            onChange={chooseVendor}
          />
        )}
      </div>
      <div className="grid grid-cols-2 items-start gap-x-2 gap-y-3 text-sm sm:grid-cols-5 sm:pl-14 xl:grid-cols-9">
        <LineCell title="SKU">
          <span className="block break-words px-2 py-2 text-gray-700">
            {selectedProduct?.sku || '—'}
          </span>
        </LineCell>
        {canEditQuantity ? (
          <LineCell title="Qty" htmlFor={`qty-${line.itemId}`}>
            <input
              id={`qty-${line.itemId}`}
              className={lineInput}
              type="number"
              inputMode="numeric"
              min={unitsPerRequested}
              max={maxUnitQuantity}
              step={unitsPerRequested}
              value={unitQuantityDraft ?? baseQuantity ?? ''}
              disabled={busy || stale || packSizeDraft !== undefined}
              aria-invalid={unitQuantityDraft !== undefined && !validQuantity}
              onChange={(event) =>
                setUnitQuantityDraft(
                  event.target.value !== '' &&
                    Number(event.target.value) === baseQuantity
                    ? undefined
                    : event.target.value
                )
              }
              onKeyDown={(event) => {
                if (event.key === 'Escape') setUnitQuantityDraft(undefined);
                if (event.key === 'Enter' && unitQuantityDraft !== undefined) {
                  event.preventDefault();
                  applyUnitQuantity();
                }
              }}
            />
            {unitQuantityDraft !== undefined && (
              <>
                {!validQuantity && (
                  <p className="px-2 text-xs text-red-700">
                    {isPack
                      ? `Enter a multiple of ${unitsPerRequested} up to ${maxUnitQuantity} units.`
                      : `Enter 1 to ${maxUnitQuantity} units.`}
                  </p>
                )}
                <div className="flex flex-wrap gap-1 px-1">
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={!validQuantity || busy || stale}
                    onClick={applyUnitQuantity}
                  >
                    Apply quantity
                  </button>
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={busy}
                    onClick={() => setUnitQuantityDraft(undefined)}
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </LineCell>
        ) : canEditRequested ? (
          <LineCell title="Qty" htmlFor={`qty-${line.itemId}`}>
            <input
              id={`qty-${line.itemId}`}
              className={lineInput}
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              step={1}
              value={requestedDraft ?? line.requested.quantity}
              disabled={busy || structureBusy}
              aria-invalid={requestedDraft !== undefined && !validRequested}
              onChange={(event) =>
                setRequestedDraft(
                  Number(event.target.value) === line.requested.quantity
                    ? undefined
                    : event.target.value
                )
              }
              onBlur={commitRequested}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setRequestedDraft(undefined);
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitRequested();
                }
              }}
            />
            {requestedDraft !== undefined && !validRequested && (
              <p className="px-2 text-xs text-red-700">
                Enter a whole quantity from 1 to 100,000.
              </p>
            )}
          </LineCell>
        ) : (
          <LineCell title="Qty">
            <span className="block px-2 py-2 tabular-nums">
              {baseQuantity?.toLocaleString('en-NG') || '—'}
            </span>
          </LineCell>
        )}
        {editable && (selectedSource || (isPack && !automaticRows.length)) ? (
          <LineCell title="Pack Size" htmlFor={`pack-${line.itemId}`}>
            <input
              id={`pack-${line.itemId}`}
              className={lineInput}
              type="number"
              inputMode="numeric"
              min={1}
              max={100000}
              step={1}
              value={
                packSizeDraft ?? (catalogPackSize || (isPack ? manualPack : 1))
              }
              disabled={
                busy ||
                stale ||
                awaitingVendor ||
                unitQuantityDraft !== undefined
              }
              aria-invalid={packSizeDraft !== undefined && !validPackSize}
              onChange={(event) => setPackSizeDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setPackSizeDraft(undefined);
                if (event.key === 'Enter' && packSizeDraft !== undefined) {
                  event.preventDefault();
                  applyPackSize();
                }
              }}
            />
            {packSizeDraft !== undefined && (
              <div className="flex flex-wrap gap-1 px-1">
                <button
                  type="button"
                  className={buttonClass}
                  disabled={!validPackSize || busy || stale}
                  onClick={applyPackSize}
                >
                  Apply pack size
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy}
                  onClick={() => setPackSizeDraft(undefined)}
                >
                  Cancel
                </button>
              </div>
            )}
          </LineCell>
        ) : (
          <LineCell title="Pack Size">
            <span className="block px-2 py-2 tabular-nums">
              {catalogPackSize || unitsPerRequested || '—'}
            </span>
          </LineCell>
        )}
        <LineCell title="Packs">
          <span className={lineValueBox}>
            {isPack
              ? `${quantityForDisplay} ${line.requested.unit.replace(/s$/i, '')}${quantityForDisplay === 1 ? '' : 's'}`
              : packsLabel(
                  quantityForDisplay,
                  catalogPackSize,
                  line.requested.unit?.replace(/s$/i, '') || 'unit'
                )}
          </span>
        </LineCell>
        {editable &&
        (!allocated || rows.every((row) => row.saved?.manualCost)) ? (
          <LineCell title={`Platform Cost (${getCurrencySymbol()})`} htmlFor={`cost-${line.itemId}`}>
            <input
              id={`cost-${line.itemId}`}
              className={lineInput}
              min="0"
              max="10000000000"
              step="0.01"
              type="number"
              value={manualCost}
              placeholder="0"
              disabled={busy || stale}
              onChange={(event) => {
                setManualCost(event.target.value);
                edit();
              }}
            />
          </LineCell>
        ) : (
          <LineCell title="Platform Cost">
            <span className="block px-2 py-2 tabular-nums">
              {cost == null ? '—' : money(cost / 100)}
            </span>
          </LineCell>
        )}
        {editable ? (
          <LineCell title="Markup %" htmlFor={`markup-${line.itemId}`}>
            <input
              id={`markup-${line.itemId}`}
              className={lineInput}
              min="0"
              step="any"
              type="number"
              value={markup}
              placeholder="0"
              disabled={busy || stale}
              onChange={(event) => {
                setMarkup(event.target.value);
                edit();
              }}
            />
          </LineCell>
        ) : (
          <LineCell title="Markup %">
            <span className="block px-2 py-2 tabular-nums">
              {markup === '' ? '—' : markup}
            </span>
          </LineCell>
        )}
        {editable ? (
          <LineCell title={`Unit Price (${getCurrencySymbol()})`} htmlFor={`price-${line.itemId}`}>
            <input
              id={`price-${line.itemId}`}
              className={lineInput}
              min="0"
              max="10000000000"
              step="0.01"
              type="number"
              aria-describedby={
                unitsPerRequested > 1 ? `pack-price-${line.itemId}` : undefined
              }
              value={
                markup === ''
                  ? (editedUnitPrice ?? (unitPrice || ''))
                  : unitPrice || ''
              }
              placeholder="0"
              readOnly={markup !== ''}
              disabled={busy || stale}
              onChange={(event) => {
                setEditedUnitPrice(event.target.value);
                setBasePrice(
                  (Math.round(Number(event.target.value) * 100) *
                    (unitsPerRequested || 1)) /
                    100
                );
                edit();
              }}
            />
            {unitsPerRequested > 1 && (
              <span
                id={`pack-price-${line.itemId}`}
                className="block px-2 text-xs font-normal text-gray-600"
              >
                {money(requestedPrice)} per{' '}
                {line.requested.unit.replace(/s$/i, '')}
              </span>
            )}
          </LineCell>
        ) : (
          <LineCell title="Unit Price">
            <span className="block px-2 py-2 tabular-nums">
              {money(unitPrice)}
            </span>
          </LineCell>
        )}
        {editable ? (
          <LineCell title="Tax %" htmlFor={`tax-${line.itemId}`}>
            <input
              id={`tax-${line.itemId}`}
              className={lineInput}
              min="0"
              max="100"
              step="any"
              type="number"
              value={tax}
              placeholder="0"
              disabled={busy || stale}
              aria-invalid={!validTax}
              onChange={(event) => {
                setTax(event.target.value);
                edit();
              }}
            />
          </LineCell>
        ) : (
          <LineCell title="Tax %">
            <span className="block px-2 py-2 tabular-nums">
              {tax === '' ? '0' : tax}
            </span>
          </LineCell>
        )}
        <LineCell title="Line Total">
          <span className={lineValueBox}>
            {Number.isSafeInteger(total) ? money(total / 100) : '—'}
          </span>
        </LineCell>
      </div>
      <div
        id={`sourcing-settings-${line.itemId}`}
        hidden={!settingsOpen}
        className={`${styles.reveal} space-y-4 rounded-lg border border-muted p-3 sm:p-4`}
      >
        {!editable && !!line.sourcing?.quotes.length && (
          <ul className="divide-y divide-gray-100 rounded-lg border border-muted px-3 text-sm">
            {line.sourcing.quotes.map((offer, index) => (
              <li className="break-words py-2" key={index}>
                {suppliers.find((supplier) => supplier._id === offer.supplierId)
                  ?.name ||
                  marketplace.find(
                    (option) =>
                      option.key ===
                      [
                        offer.tenantId,
                        offer.subProductId,
                        offer.sizeId,
                        offer.warehouseId,
                      ].join(':')
                  )?.label ||
                  offer.supplierId ||
                  offer.warehouseId}{' '}
                · {offer.allocatedQuantity} allocated ·{' '}
                {money(offer.unitCost || 0)} per unit
              </li>
            ))}
          </ul>
        )}
        {editable && (
          <form
            id={`sourcing-form-${line.itemId}`}
            ref={formRef}
            key={formVersion}
            onInvalidCapture={() => setSettingsOpen(true)}
            onChange={(event) => {
              const input = event.target;
              if (
                input instanceof HTMLInputElement &&
                input.name.endsWith(':unitCost')
              ) {
                const key = input.name.split(':')[0];
                setEditedCosts((previous) => ({
                  ...previous,
                  [key]: input.value,
                }));
              }
              edit();
            }}
            onSubmit={(event) => {
              event.preventDefault();
              if (
                busy ||
                stale ||
                awaitingVendor ||
                unitQuantityDraft !== undefined ||
                packSizeDraft !== undefined ||
                remaining < 0 ||
                !validTax
              )
                return;
              const form = event.currentTarget;
              void save.perform(async () => {
                const response = await call<SourcingRecord>(
                  path,
                  'PUT',
                  payload(form)
                );
                replaceDraft(response.data);
                reload();
              }, 'Sourcing line saved.');
            }}
          >
            <fieldset disabled={busy || stale} className="min-w-0 space-y-4">
              <div className="rounded-lg border border-muted bg-gray-50 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm tabular-nums">
                  <span className="font-semibold">
                    {allocated} of {line.requested.quantity} allocated
                  </span>
                  <span
                    className={
                      remaining < 0
                        ? 'font-medium text-red-700'
                        : 'text-gray-600'
                    }
                  >
                    {remaining < 0
                      ? `${-remaining} over requested quantity`
                      : remaining
                        ? `${remaining} remaining`
                        : 'Fully allocated'}
                  </span>
                </div>
                <div
                  aria-hidden
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200"
                >
                  <div
                    className="h-full rounded-full bg-brand motion-safe:transition-[width] motion-safe:duration-200"
                    style={{
                      width: `${Math.min(100, (allocated / Math.max(1, line.requested.quantity)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
              {!rows.some(
                (row) =>
                  !row.saved?.marketplaceAutomatic && !row.saved?.manualCost
              ) && (
                <p className="text-sm text-gray-600">
                  Add an external supplier here, or select a marketplace vendor
                  on the line.
                </p>
              )}
              {/* Marketplace and manual-cost allocations are set on the line itself;
              only external supplier offers are edited here. A manual cost row
              rendered as an offer form would demand a supplier and block Save. */}
              {rows
                .filter(
                  (row) =>
                    !row.saved?.marketplaceAutomatic && !row.saved?.manualCost
                )
                .map(({ key, saved, allocation }, index) => (
                  <SourcingOffer
                    key={key}
                    row={key}
                    index={index}
                    saved={saved}
                    suppliers={suppliers}
                    marketplace={marketplace}
                    allowAlternatives={line.requested.allowAlternatives}
                    costUnit={
                      isPack
                        ? line.requested.unit.replace(/s$/i, '')
                        : undefined
                    }
                    allocation={allocation}
                    setAllocation={(value) =>
                      updateRows(
                        rows.map((row) =>
                          row.key === key ? { ...row, allocation: value } : row
                        )
                      )
                    }
                    remove={() =>
                      updateRows(rows.filter((row) => row.key !== key))
                    }
                  />
                ))}
              <button
                type="button"
                className={buttonClass}
                disabled={rows.length >= 25}
                onClick={() =>
                  updateRows([
                    ...rows,
                    { key: crypto.randomUUID(), allocation: '' },
                  ])
                }
              >
                <PiPlus aria-hidden /> Add supplier offer
              </button>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Sourcing status">
                  <select
                    name="status"
                    className={inputClass}
                    value={draftStatus}
                    onChange={(event) => setDraftStatus(event.target.value)}
                  >
                    {statusValues.map((value) => (
                      <option key={value} value={value}>
                        {label(value)}
                      </option>
                    ))}
                  </select>
                </Field>
                {mayOverride && (
                  <Field label="Below-margin override reason">
                    <input
                      name="overrideReason"
                      className={inputClass}
                      defaultValue={record?.overrideReason}
                      maxLength={500}
                    />
                  </Field>
                )}
              </div>
            </fieldset>
          </form>
        )}
      </div>
      {editable && (
        <>
          {stale && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <span>A newer version of this line is available.</span>
              <button
                type="button"
                className={buttonClass}
                disabled={busy}
                onClick={() => {
                  if (
                    !changed ||
                    window.confirm(
                      'Discard your unsaved changes and load the latest sourcing line?'
                    )
                  ) {
                    setSelectedProduct(line.selectedProduct);
                    setUpdatedOffers(undefined);
                    setUpdatedOptions(undefined);
                    replaceDraft(line.sourcing);
                  }
                }}
              >
                Load latest line
              </button>
            </div>
          )}
          <Feedback
            error={recommend.failure || save.failure}
            retry={
              !stale && save.failure.includes('Reload') ? reload : undefined
            }
          />
          {!changed && save.notice && (
            <p role="status" className="text-sm text-gray-700">
              {save.notice}
            </p>
          )}
        </>
      )}
    </article>
  );
}

function LineCell({
  title,
  htmlFor,
  children,
}: {
  title: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 content-start gap-1">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={lineLabel}>
          {title}
        </label>
      ) : (
        <span className={lineLabel}>{title}</span>
      )}
      {children}
    </div>
  );
}
