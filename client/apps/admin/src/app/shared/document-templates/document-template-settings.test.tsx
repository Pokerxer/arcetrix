// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { documentPreferences } from '@/services/document-template.service';
import type { DocumentModel } from '@/utils/print/doc-model';
import type { TemplatePreferences } from '@/utils/print/templates/registry';
import DocumentTemplateSettings from './document-template-settings';
import DocumentExportDialog from './document-export-dialog';
import { templateSample } from './template-sample';

vi.mock('./use-document-identity', () => ({
  useDocumentIdentity: () => ({
    token: 'owner-token',
    tenant: { slug: 'my-shop', name: 'My Shop' },
    hasTenant: true,
    scope: 'my-shop',
    status: 'authenticated',
    isPOS: false,
  }),
}));
vi.mock('@/hooks/use-authorization', () => ({
  useAuthorization: () => ({ checkPermission: () => true }),
}));
vi.mock('@/services/document-template.service', () => ({
  documentPreferences: vi.fn(),
}));
vi.mock('@/utils/print/pdf-render', () => ({ renderDocument: vi.fn() }));
vi.mock('./pdf-preview', () => ({
  default: ({ model }: { model: DocumentModel }) => (
    <output aria-label="Document preview">{model.templateId} · {model.companyName}</output>
  ),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('saves an invoice default and loads it in a new invoice export', async () => {
  let saved: TemplatePreferences = {
    version: 1,
    defaultTemplate: 'classic',
    families: { sales: 'modern', stock: 'ledger' },
  };
  vi.mocked(documentPreferences).mockImplementation(
    async (_token, _slug, changes) => {
      if (changes) saved = changes;
      return saved;
    }
  );

  const settings = render(<DocumentTemplateSettings />);
  const invoices = await screen.findByRole('combobox', { name: 'Invoices' });
  expect((invoices as HTMLSelectElement).value).toBe('');
  expect(screen.getByRole('status').textContent).toBe('modern · My Shop');

  fireEvent.change(invoices, { target: { value: 'balance-first' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save defaults' }));
  await screen.findByText('Document defaults saved.');
  expect(documentPreferences).toHaveBeenCalledWith('owner-token', 'my-shop', {
    version: 1,
    defaultTemplate: 'classic',
    families: { sales: 'modern', stock: 'ledger', invoice: 'balance-first' },
  });
  settings.unmount();

  const reopened = render(<DocumentTemplateSettings />);
  expect(
    (
      await screen.findByRole<HTMLSelectElement>('combobox', {
        name: 'Invoices',
      })
    ).value
  ).toBe('balance-first');
  reopened.unmount();

  const dialog = HTMLDialogElement.prototype;
  const showModal = dialog.showModal;
  dialog.showModal = function () {
    this.open = true;
  };
  try {
    render(
      <DocumentExportDialog
        request={{ models: [templateSample()] }}
        onClose={() => {}}
      />
    );
    const picker = await screen.findByRole<HTMLSelectElement>('combobox', {
      name: 'Template',
    });
    expect(picker.value).toBe('balance-first');
    fireEvent.change(picker, { target: { value: 'folio' } });
    expect(picker.value).toBe('folio');
    expect(saved.families?.invoice).toBe('balance-first');
  } finally {
    dialog.showModal = showModal;
  }
});

it('previews a platform invoice with its own letterhead and template defaults', async () => {
  vi.mocked(documentPreferences).mockClear();
  const dialog = HTMLDialogElement.prototype;
  const showModal = dialog.showModal;
  dialog.showModal = function () {
    this.open = true;
  };
  try {
    render(
      <DocumentExportDialog
        request={{ models: [{ ...templateSample('invoice', 'DrinksHarbour'), issuerScope: 'platform' }] }}
        onClose={() => {}}
      />
    );
    expect((await screen.findByLabelText('Document preview')).textContent).toBe('classic · DrinksHarbour');
    expect(documentPreferences).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Manage defaults' })).toBeNull();
  } finally {
    dialog.showModal = showModal;
  }
});

it('sends the selected quotation template through the chosen channel', async () => {
  const { renderDocument } = await import('@/utils/print/pdf-render');
  const renderPdf = vi.mocked(renderDocument);
  renderPdf.mockImplementation(model => ({
    output: () => `data:application/pdf;base64,${model.templateId}`,
  }) as ReturnType<typeof renderDocument>);
  const send = vi.fn().mockResolvedValue(undefined);
  const original = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  try {
    render(<DocumentExportDialog request={{
      models: [{ ...templateSample('sales'), kind: 'quotation', issuerScope: 'platform' }],
      share: { email: 'buyer@example.com', phone: '08012345678', send },
    }} onClose={() => {}} />);
    const picker = await screen.findByRole('combobox', { name: 'Template' });
    fireEvent.change(picker, { target: { value: 'folio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send by email' }));
    await screen.findByText('Quotation sent by email.');
    expect(send).toHaveBeenCalledWith('email', 'folio');
    fireEvent.click(screen.getByRole('button', { name: 'Send by WhatsApp' }));
    await screen.findByText('Quotation submitted to WhatsApp.');
    expect(send).toHaveBeenCalledWith('whatsapp', 'folio');
  } finally {
    HTMLDialogElement.prototype.showModal = original;
  }
});
