// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  buildPrintBody,
  buildPrintDocument,
  preparePrintElement,
} from './pos-receipt-print';

const CONTENT = '<div id="receipt">TOTAL ₦4,000</div>';

// The copies setting is a number a human types into a settings box. Everything
// it can arrive as — undefined from an old tenant document, 0, a float, or a
// fat-fingered 50 — must resolve to something printable rather than a blank
// slip or fifty of them.
describe('buildPrintBody', () => {
  it('renders a single copy bare, with no wrapper', () => {
    // The wrapper class carries the page-break; wrapping a single copy would
    // add a trailing blank page on every receipt.
    expect(buildPrintBody(CONTENT, 1)).toBe(CONTENT);
  });

  it('wraps each copy in a page-break container', () => {
    const body = buildPrintBody(CONTENT, 3);
    // The break itself is CSS on .dh-receipt-copy in RECEIPT_STYLES; here we
    // pin that every copy carries the class the stylesheet targets.
    expect(body.match(/dh-receipt-copy/g)).toHaveLength(3);
  });

  it('clamps to 5 copies', () => {
    const body = buildPrintBody(CONTENT, 50);
    expect(body.match(/dh-receipt-copy/g)).toHaveLength(5);
  });

  it('treats 0 and negatives as one copy', () => {
    expect(buildPrintBody(CONTENT, 0)).toBe(CONTENT);
    expect(buildPrintBody(CONTENT, -2)).toBe(CONTENT);
  });

  it('floors fractional copies', () => {
    expect(buildPrintBody(CONTENT, 2.9)).toBe(buildPrintBody(CONTENT, 2));
  });

  it('falls back to one copy for NaN / undefined', () => {
    expect(buildPrintBody(CONTENT, Number.NaN)).toBe(CONTENT);
    expect(
      buildPrintBody(CONTENT, undefined as unknown as number)
    ).toBe(CONTENT);
  });
});

/**
 * The printable node is the on-screen paper div. Its inline padding (24px 20px
 * 20px) exists to make the modal preview look like a slip; inline styles beat
 * the print stylesheet's `*` reset, so without stripping it the slip prints
 * 26px in / 28px down from the paper edge and wastes a third of an 80mm roll.
 */
function onScreenPaper(): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML =
    '<div style="background-color: rgb(255,255,255); color: rgb(17,17,17); ' +
    "font-family: 'Courier New', Courier, monospace; font-size: 12px; " +
    'line-height: 1.6; padding: 24px 20px 20px; overflow-y: auto">' +
    'TOTAL ₦4,000</div>';
  return host.firstElementChild as HTMLElement;
}

describe('preparePrintElement', () => {
  it('strips the modal card spacing that offsets the slip on paper', () => {
    const prepared = preparePrintElement(onScreenPaper());
    expect(prepared.style.padding).toBe('');
    expect(prepared.style.overflowY).toBe('');
    expect(prepared.classList.contains('dh-receipt-paper')).toBe(true);
  });

  it('keeps the receipt typography and colours intact', () => {
    const prepared = preparePrintElement(onScreenPaper());
    expect(prepared.style.color).toBe('rgb(17, 17, 17)');
    expect(prepared.style.fontFamily).toContain('Courier New');
    expect(prepared.outerHTML).toContain('TOTAL ₦4,000');
  });

  it('does not mutate the live receipt on screen', () => {
    const live = onScreenPaper();
    preparePrintElement(live);
    expect(live.style.padding).toBe('24px 20px 20px');
  });
});

describe('buildPrintDocument', () => {
  it('keeps the slip at thermal width and centres it on wider paper', () => {
    const html = buildPrintDocument(CONTENT, { title: 'RCP-001' });
    expect(html).toContain('RCP-001');
    expect(html).toContain(CONTENT);
    // 80mm roll is the target; max-width lets a 58mm roll shrink it, and the
    // auto margins keep a narrow slip centred when printed onto A4.
    expect(html).toMatch(/width:80mm/);
    expect(html).toMatch(/max-width:100%/);
    expect(html).toMatch(/margin:0 auto/);
    // Belt-and-braces: no inline spacing from the preview may leak onto paper.
    expect(html).toMatch(/\.dh-receipt-paper\{[^}]*padding:0!important/);
  });
});
