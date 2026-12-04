// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { expect, test, vi } from 'vitest';
import { useBarcodeScanner } from './useBarcodeScanner';

test('collects a full scan through controlled search rerenders and consumes Enter once', () => {
  const onScan = vi.fn();
  const onEnter = vi.fn();
  function Till() {
    const search = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState('');
    useBarcodeScanner((code) => onScan(code, query), { searchInput: search });
    return (
      <>
        <input
          aria-label="Search"
          ref={search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && onEnter()}
        />
        <input aria-label="Payment" />
      </>
    );
  }

  const view = render(<Till />);
  const search = screen.getByRole('textbox', { name: 'Search' });
  let now = 0;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    let value = '';
    for (const key of '001234') {
      now += 10;
      fireEvent.keyDown(search, { key });
      value += key;
      fireEvent.change(search, { target: { value } });
    }
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onScan).toHaveBeenCalledExactlyOnceWith('001234', '001234');
    expect(onEnter).not.toHaveBeenCalled();

    const payment = screen.getByRole('textbox', { name: 'Payment' });
    for (const key of '001234') {
      now += 10;
      fireEvent.keyDown(payment, { key });
    }
    fireEvent.keyDown(payment, { key: 'Enter' });
    expect(onScan).toHaveBeenCalledTimes(1);
  } finally {
    clock.mockRestore();
    view.unmount();
  }
});
