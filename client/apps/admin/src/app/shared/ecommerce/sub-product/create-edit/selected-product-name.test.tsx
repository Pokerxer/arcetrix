// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';
import SelectedProductName from './selected-product-name';

afterEach(cleanup);

function setup(sp: Record<string, unknown> = {}) {
  let methods!: UseFormReturn<any>;
  function Harness() {
    methods = useForm({ defaultValues: { subProductData: { tenantLabel: null, ...sp } } });
    return (
      <FormProvider {...methods}>
        <SelectedProductName platformName="Hennessy VSOP 70cl" brandName="Hennessy" />
      </FormProvider>
    );
  }
  render(<Harness />);
  return () => methods.getValues('subProductData');
}
const openEditor = () => fireEvent.click(screen.getByRole('button', { name: /rename/i }));
const input = () => screen.getByRole('textbox', { name: /your name for this product/i });

describe('SelectedProductName', () => {
  it('shows the catalogue name with a rename button and no score until editing', () => {
    setup();
    expect(screen.getByText('Hennessy VSOP 70cl')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(/% match/)).toBeNull();
  });

  it('opens the editor as a modal dialog, not inside the card', () => {
    setup();
    openEditor();
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/Rename for your store/);
    expect(dialog.contains(input())).toBe(true);
  });

  it('puts the cursor in the name, selected, when the modal opens', async () => {
    setup();
    openEditor();
    await waitFor(() => expect(document.activeElement).toBe(input()));
    const el = input() as HTMLInputElement;
    expect(el.selectionStart).toBe(0);
    expect(el.selectionEnd).toBe(el.value.length);
  });

  it('shows the tenant name with the catalogue name underneath', () => {
    setup({ tenantLabel: 'Henkessy' });
    expect(screen.getByText('Henkessy')).toBeTruthy();
    expect(screen.getByText(/Catalogue name: Hennessy VSOP 70cl/)).toBeTruthy();
  });

  it('scores the name live while editing and accepts a close name', async () => {
    const values = setup();
    openEditor();
    fireEvent.change(input(), { target: { value: 'Henkessy' } });
    expect(screen.getByText(/88% match/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /apply name/i }));
    expect(values().tenantLabel).toBe('Henkessy');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Henkessy')).toBeTruthy();
  });

  it('warns and blocks an unrelated name', () => {
    const values = setup();
    openEditor();
    fireEvent.change(input(), { target: { value: 'Jameson' } });
    expect(screen.getByRole('alert').textContent).toMatch(/does not match/);
    expect((screen.getByRole('button', { name: /apply name/i }) as HTMLButtonElement).disabled).toBe(true);
    expect(values().tenantLabel).toBeNull();
  });

  it('the card and form keep the saved name while typing, until Apply name', () => {
    const values = setup({ tenantLabel: 'Henkessy' });
    openEditor();
    fireEvent.change(input(), { target: { value: 'Hennesy Special' } });
    expect(values().tenantLabel).toBe('Henkessy');
    const card = screen.getByRole('button', { name: /rename/i }).parentElement!;
    expect(card.textContent).toContain('Henkessy');
    expect(card.textContent).not.toContain('Hennesy Special');
    fireEvent.click(screen.getByRole('button', { name: /apply name/i }));
    expect(values().tenantLabel).toBe('Hennesy Special');
  });

  it('Cancel restores the name from before editing', async () => {
    const values = setup({ tenantLabel: 'Henkessy' });
    openEditor();
    fireEvent.change(input(), { target: { value: 'Jameson' } });
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(values().tenantLabel).toBe('Henkessy');
    expect(values().tenantLabelScore ?? null).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('typing the catalogue name, or Use catalogue name, follows the platform name', async () => {
    const values = setup({ tenantLabel: 'Henkessy' });
    openEditor();
    fireEvent.click(screen.getByRole('button', { name: /use catalogue name/i }));
    expect(values().tenantLabel).toBeNull();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a stale name shows the catalogue name and offers Keep / Use catalogue name', () => {
    const values = setup({ tenantLabel: 'Henkessy', tenantLabelStale: true });
    expect(screen.getByText('Hennessy VSOP 70cl')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /keep my name/i }));
    expect(values().tenantLabelKeep).toBe(true);
    expect(values().tenantLabelScore).toBe(88);
  });
});
