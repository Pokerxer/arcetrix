'use client';

// Registers tab: POS registers that draw stock from this location, plus
// "Add register", which creates a posSettings.shops entry with this location
// preset (same endpoint the till's "New Shop" uses).
import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { posApi } from '@/app/shared/point-of-sale/api';
import { routes } from '@/config/routes';
import type { LocationRegister } from '@/services/location-summary.service';

const inputClass = 'mt-1 block w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm';

export default function RegistersPanel({ token, warehouseId, registers, onChanged }: {
  token: string;
  warehouseId: string;
  registers: LocationRegister[];
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'retail' | 'wholesale'>('retail');
  const [saving, setSaving] = useState(false);

  async function create() {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await posApi.createShop(token, { name: name.trim(), mode, warehouse: warehouseId });
      toast.success('Register added');
      setAdding(false);
      setName('');
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not add the register');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="registers-heading" className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="registers-heading" className="text-base font-semibold">POS registers</h2>
          <p className="mt-1 text-sm text-gray-500">Tills that sell stock from this location.</p>
        </div>
        <div className="flex gap-2">
          <Link href={routes.pos.settings} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium">POS settings</Link>
          <button type="button" onClick={() => setAdding(value => !value)}
            className="rounded-lg bg-[#b20202] px-3 py-2 text-sm font-semibold text-white hover:bg-[#9f0101]">Add register</button>
        </div>
      </div>
      {adding && (
        <div className="mt-4 grid gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <label className="text-sm font-medium">
            Register name
            <input className={inputClass} value={name} onChange={event => setName(event.target.value)} maxLength={60} />
          </label>
          <label className="text-sm font-medium">
            Mode
            <select className={inputClass} value={mode} onChange={event => setMode(event.target.value as 'retail' | 'wholesale')}>
              <option value="retail">Retail</option>
              <option value="wholesale">Wholesale</option>
            </select>
          </label>
          <button type="button" onClick={create} disabled={saving || !name.trim()}
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Create register</button>
        </div>
      )}
      {registers.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">No registers draw stock from this location yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-gray-100">
          {registers.map(register => (
            <li key={register.shopId} className="flex items-center justify-between py-2.5 text-sm">
              <span className="font-medium text-gray-900">{register.name}</span>
              <span className="text-xs capitalize text-gray-500">
                {register.shopId === 'retail' ? 'Built-in · ' : ''}{register.mode}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
