// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PurchasesCatalogCard from './purchases-catalog-card';

afterEach(cleanup);

it('keeps a size quantity empty until a replacement is typed or the field is left', () => {
  const update = vi.fn();
  function Catalogue() {
    const [quantity, setQuantity] = useState(1);
    return (
      <PurchasesCatalogCard
        product={{
          _id: 'wine',
          name: 'Test Wine',
          sku: 'WINE',
          baseSellingPrice: 600,
          costPrice: 500,
          taxRate: 0,
          sellWithoutSizeVariants: false,
          sizes: [{ size: '75cl', sellingPrice: 600, costPrice: 500 }],
        }}
        sizeQuantities={{ '75cl': quantity }}
        onAdd={vi.fn()}
        onRemove={vi.fn()}
        onSetQty={(_, next) => {
          update(next);
          setQuantity(next);
        }}
      />
    );
  }

  render(<Catalogue />);
  fireEvent.click(screen.getByRole('button', { name: 'Choose size · 1' }));
  const quantity = screen.getByRole<HTMLInputElement>('spinbutton', {
    name: 'Quantity for Test Wine 75cl',
  });

  fireEvent.focus(quantity);
  fireEvent.change(quantity, { target: { value: '' } });
  expect(quantity.value).toBe('');
  expect(update).not.toHaveBeenCalled();

  fireEvent.change(quantity, { target: { value: '24' } });
  expect(quantity.value).toBe('24');
  expect(update).toHaveBeenCalledExactlyOnceWith(24);

  fireEvent.change(quantity, { target: { value: '' } });
  expect(quantity.value).toBe('');
  fireEvent.blur(quantity);
  expect(quantity.value).toBe('24');
  expect(update).toHaveBeenCalledTimes(1);
});
