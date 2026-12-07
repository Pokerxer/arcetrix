// @vitest-environment jsdom
// Real Recharts: stacked segments must drill into their own row, and every
// drawn series must be named in a legend.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StackedChart } from '../warehouse-analysis-charts';
import type { GroupRow2 } from '../warehouse-analysis-helpers';
import type { StockRow } from '@/services/warehouseStock.service';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 1000,
    bottom: 500,
    width: 1000,
    height: 500,
    toJSON: () => ({}),
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) {
        this.callback(
          [
            { target, contentRect: { width: 1000, height: 500 } },
          ] as ResizeObserverEntry[],
          this as unknown as ResizeObserver
        );
      }
      unobserve() {}
      disconnect() {}
    }
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const stock = (id: string) => ({ _id: id }) as StockRow;
const row = (label: string, values: Record<string, number>): GroupRow2 => ({
  label,
  isoKey: label,
  __total__: Object.values(values).reduce((s, v) => s + v, 0),
  orders: 1,
  orderList: [],
  ...values,
});

it('a zero segment does not shift later segments onto the wrong row', () => {
  const onSegmentClick = vi.fn();
  const { container } = render(
    <StackedChart
      rows={[row('First', { A: 0, B: 5 }), row('Second', { A: 3, B: 4 })]}
      series={['A', 'B']}
      chartType="bar"
      measure="on_hand_qty"
      groupLabel="Warehouse"
      measureLabel="On hand"
      orderMap={{
        First: { B: [stock('f-b')] },
        Second: { A: [stock('s-a')], B: [stock('s-b')] },
      }}
      onSegmentClick={onSegmentClick}
    />
  );
  const [seriesA] = Array.from(container.querySelectorAll('.recharts-bar'));
  const drawn = Array.from(
    seriesA.querySelectorAll('.recharts-bar-rectangle path')
  );
  expect(drawn.length).toBeGreaterThan(0);
  drawn.forEach((path) => fireEvent.click(path));
  expect(onSegmentClick).toHaveBeenCalledWith('Second', 'A', [stock('s-a')]);
  expect(onSegmentClick).not.toHaveBeenCalledWith(
    'First',
    'A',
    expect.anything()
  );
});

it('names every drawn series in a legend, folding the long tail into Others', () => {
  const series = Array.from({ length: 11 }, (_, i) => `s${i}`);
  const values = Object.fromEntries(series.map((s, i) => [s, 20 - i]));
  render(
    <StackedChart
      rows={[row('Main', values)]}
      series={series}
      seriesLabels={Object.fromEntries(series.map((s) => [s, `Series ${s}`]))}
      chartType="bar"
      measure="on_hand_qty"
      groupLabel="Warehouse"
      measureLabel="On hand"
      orderMap={{ Main: {} }}
      onSegmentClick={() => {}}
    />
  );
  const legend = screen.getByRole('list', { name: 'Chart legend' });
  expect(legend.textContent).toContain('Series s0');
  expect(legend.textContent).toContain('Series s6');
  expect(legend.textContent).not.toContain('Series s7');
  expect(legend.textContent).toContain('4 others');
});
