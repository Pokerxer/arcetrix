// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import LocationCardStats from './location-card-stats';

afterEach(cleanup);

it('shows units, registers and staff for a location', () => {
  render(<LocationCardStats summary={{ warehouse: 'w', units: 1200, staffCount: 3,
    registers: [{ shopId: 'retail', name: 'Retail', mode: 'retail' }, { shopId: 'b', name: 'Bar', mode: 'retail' }] }} />);
  expect(screen.getByLabelText('Units on hand').textContent).toBe('1,200');
  expect(screen.getByLabelText('POS registers').textContent).toBe('2');
  expect(screen.getByLabelText('Staff assigned').textContent).toBe('3');
});

it('shortens large unit counts so they fit the card', () => {
  render(<LocationCardStats summary={{ warehouse: 'w', units: 38_412, staffCount: 0, registers: [] }} />);
  expect(screen.getByLabelText('Units on hand').textContent).toBe('38.4K');
});

it('shows a dash while the summary is unavailable', () => {
  render(<LocationCardStats />);
  expect(screen.getByLabelText('POS registers').textContent).toBe('—');
});
