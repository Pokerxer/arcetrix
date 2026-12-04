import type { DocumentModel } from './doc-model';
export const DOCUMENT_EXPORT_EVENT = 'drinksharbour:document-export';
export type DocumentShareChannel = 'email' | 'whatsapp';
export interface DocumentShare {
  email?: string;
  phone?: string;
  send: (channel: DocumentShareChannel, pdf: string) => Promise<void>;
}

export interface DocumentExportRequest {
  models: DocumentModel[];
  share?: DocumentShare;
}
/** Bridge legacy non-React print helpers to the shared tenant-aware dialog. */
export function requestDocumentExport(model: DocumentModel | DocumentModel[], share?: DocumentShare): void {
  if (typeof window === 'undefined') return;
  const models = Array.isArray(model) ? model : [model];
  if (models.length)
    window.dispatchEvent(
      new CustomEvent<DocumentExportRequest>(DOCUMENT_EXPORT_EVENT, { detail: { models, share } })
    );
}
