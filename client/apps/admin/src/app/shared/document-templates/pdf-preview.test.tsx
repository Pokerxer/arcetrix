// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderDocument } from '@/utils/print/pdf-render';
import PdfPreview from './pdf-preview';
import { templateSample } from './template-sample';

vi.mock('@/utils/print/pdf-render', () => ({ renderDocument: vi.fn() }));

it('opens a print-ready PDF separately from the regular preview', async () => {
  const normal = new Blob(['normal'], { type: 'application/pdf' });
  const printable = new Blob(['printable'], { type: 'application/pdf' });
  const pdf = {
    output: vi.fn().mockReturnValueOnce(normal).mockReturnValueOnce(printable),
    autoPrint: vi.fn(),
  };
  vi.mocked(renderDocument).mockReturnValue(pdf as unknown as ReturnType<typeof renderDocument>);
  const createObjectURL = vi.fn().mockReturnValueOnce('blob:preview').mockReturnValueOnce('blob:print');
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }));
  const view = render(<PdfPreview model={templateSample()} exportControls />);
  try {
    const print = await screen.findByRole('link', { name: 'Print PDF' });
    expect(print.getAttribute('href')).toBe('blob:print');
    expect(print.getAttribute('target')).toBe('_blank');
    expect(screen.getByTitle('Invoice PDF preview').getAttribute('src')).toBe('blob:preview');
    expect(pdf.autoPrint).toHaveBeenCalledOnce();
    expect(createObjectURL.mock.calls).toEqual([[normal], [printable]]);
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
  expect(revokeObjectURL.mock.calls).toEqual([['blob:preview'], ['blob:print']]);
});
