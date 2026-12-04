'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from 'rizzui';
import {
  warehouseAccessService,
  WarehouseAccessMfaRequired,
  type WarehouseAccessData,
  type WarehouseRecipient,
} from '@/services/warehouse-access.service';
import WarehouseAccessMfa from './warehouse-access-mfa';
import type { LocationRegister } from '@/services/location-summary.service';

// location:* actions are the multi-shop POS grants (Phase 2). Their presence
// anywhere in the tenant switches till restriction on (opt-in rollout).
const isLocationAction = (action: string) => action.startsWith('location:');

const selectClass = 'mt-1 block w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-700';

function personName(person: WarehouseAccessData['people'][number]) {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.email;
}

export default function WarehouseAccess({ token, mfaToken, warehouseId, registers }: {
  token: string;
  mfaToken?: string;
  /** Fix the editor to one location (the location page's Staff tab). */
  warehouseId?: string;
  /** POS registers at that location; enables the register picker. */
  registers?: LocationRegister[];
}) {
  const [data, setData] = useState<WarehouseAccessData>();
  const [chosenWarehouse, setWarehouse] = useState('');
  const warehouse = warehouseId ?? chosenWarehouse;
  const [selectedRegisters, setSelectedRegisters] = useState<string[]>([]);
  const [recipient, setRecipient] = useState('');
  const [selectedActions, setSelectedActions] = useState<string[]>([]);
  const [members, setMembers] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [proof, setProof] = useState<string>();
  const [challenge, setChallenge] = useState<'save' | 'remove'>();
  const locked = saving || Boolean(challenge);

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await warehouseAccessService.list(token));
    } catch (error) {
      setError((error as Error).message);
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const [subjectType, subject] = recipient.split(':') as [WarehouseRecipient['subjectType'], string];
  const match = data?.grants.find(grant =>
    grant.warehouse === warehouse && grant.subjectType === subjectType && grant.subject === subject
  );
  const roleMembers = subjectType === 'role'
    ? data?.people.filter(person => person.customRole === subject) ?? []
    : [];
  const effectiveGrants = subjectType === 'user'
    ? data?.grants.filter(grant => grant.warehouse === warehouse && (
      grant.subjectType === 'user' ? grant.subject === subject : grant.members.includes(subject)
    )) ?? []
    : [];

  useEffect(() => {
    setSelectedActions(match?.actions ?? []);
    setMembers(match?.members ?? []);
    setSelectedRegisters(match?.registers ?? []);
  }, [match, warehouse, recipient]);

  async function save(revoke = false, verified = proof ?? mfaToken) {
    if (!warehouse || !subject || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const location = { warehouse, subjectType, subject };
      if (revoke) await warehouseAccessService.revoke(token, location, verified);
      else {
        // Without the picker, keep whatever restriction is saved (the server
        // would otherwise reset it to "every register").
        const keptRegisters = registers ? selectedRegisters : match?.registers ?? [];
        await warehouseAccessService.save(token, {
          ...location, actions: selectedActions,
          members: roleMembers.filter(member => members.includes(member._id)).map(member => member._id),
          ...(keptRegisters.length || registers ? { registers: keptRegisters } : {}),
        }, verified);
      }
      setChallenge(undefined);
      await load();
      setNotice(revoke ? 'Warehouse assignment removed.' : 'Warehouse assignment saved.');
    } catch (error) {
      if (error instanceof WarehouseAccessMfaRequired) setChallenge(revoke ? 'remove' : 'save');
      else {
        setChallenge(undefined);
        setError((error as Error).message);
      }
    } finally {
      setSaving(false);
    }
  }

  const toggle = (selection: string[], value: string) => selection.includes(value)
    ? selection.filter(item => item !== value)
    : [...selection, value];

  return (
    <section aria-labelledby="warehouse-access-heading" className="rounded-xl border border-gray-200 p-5 dark:border-gray-700">
      <h2 id="warehouse-access-heading" className="text-base font-semibold">Warehouse Access</h2>
      <p className="mt-1 text-sm text-gray-500">Stock and transfer grants apply to staff inventory and transfer work. Purchase and transfer creation grants are available for setup.</p>
      {data && (data.grants.some(grant => grant.actions.some(isLocationAction)) ? (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Till restriction is on: staff can only use POS registers at locations where they hold a location POS permission.
        </p>
      ) : (
        <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">
          Till restriction is off — every cashier can use every register. Saving the first location POS assignment switches on till restriction for the whole business: from then on, staff can only use registers at locations they are assigned to.
        </p>
      ))}
      {error && <p role="alert" className="my-2 text-sm text-red-600">{error}</p>}
      {!data && !error && <p role="status" className="mt-3 text-sm">Loading warehouse assignments…</p>}
      {!data && error && <Button onClick={load} className="mt-3">Try again</Button>}
      {data && (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {!warehouseId && <label className="text-sm font-medium">
              Warehouse
              <select className={selectClass} value={warehouse} onChange={event => {
                setWarehouse(event.target.value);
                setRecipient('');
                setNotice('');
              }} disabled={locked}>
                <option value="">Choose a warehouse</option>
                {data.warehouses.map(location => (
                  <option key={location._id} value={location._id}>
                    {location.name} ({location.code}){location.isActive === false ? ' · inactive' : ''}
                  </option>
                ))}
              </select>
            </label>}
            <label className="text-sm font-medium">
              Person or role
              <select className={selectClass} value={recipient} onChange={event => {
                setRecipient(event.target.value);
                setNotice('');
              }} disabled={locked}>
                <option value="">Choose a person or role</option>
                <optgroup label="People">
                  {data.people.map(person => <option key={person._id} value={`user:${person._id}`}>{personName(person)} · {person.email}</option>)}
                </optgroup>
                <optgroup label="Roles">
                  {data.roles.map(role => <option key={role._id} value={`role:${role._id}`}>{role.name}</option>)}
                </optgroup>
                <optgroup label="Other existing assignments">
                  {data.grants.filter(grant => grant.warehouse === warehouse && !(grant.subjectType === 'user'
                    ? data.people.some(person => person._id === grant.subject)
                    : data.roles.some(role => role._id === grant.subject)
                  )).map(grant => (
                    <option key={grant.subject} value={`${grant.subjectType}:${grant.subject}`}>
                      Unavailable {grant.subjectType} · {grant.subject.slice(-6)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          </div>
          {warehouse && subject && (
            <div className="mt-4 space-y-4">
              {subjectType === 'user' && (
                <div className="space-y-1 text-sm text-gray-600 dark:text-gray-300">
                  <p className="font-medium">Saved permissions at this warehouse</p>
                  {effectiveGrants.length ? (
                    <ul className="space-y-1">
                      {effectiveGrants.map(grant => (
                        <li key={`${grant.subjectType}:${grant.subject}`}>
                          {grant.subjectType === 'user' ? 'Direct assignment' : data.roles.find(role => role._id === grant.subject)?.name}
                          {' · '}{grant.actions.map(action => data.actions[action]).join(', ')}
                        </li>
                      ))}
                    </ul>
                  ) : <p>No saved permissions.</p>}
                </div>
              )}
              <fieldset disabled={locked} className="grid gap-2 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-medium">Permissions</legend>
                {Object.entries(data.actions).map(([action, label]) => (
                  <label key={action} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={selectedActions.includes(action)} onChange={() => setSelectedActions(toggle(selectedActions, action))} />
                    {label}
                  </label>
                ))}
              </fieldset>
              {registers && selectedActions.some(isLocationAction) && (
                <fieldset disabled={locked} className="grid gap-2 sm:grid-cols-2">
                  <legend className="mb-2 text-sm font-medium">Registers (leave all unticked for every register here)</legend>
                  {registers.length === 0 && <p className="text-sm text-gray-500">No POS registers draw stock from this location yet.</p>}
                  {registers.map(register => (
                    <label key={register.shopId} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={selectedRegisters.includes(register.shopId)}
                        onChange={() => setSelectedRegisters(toggle(selectedRegisters, register.shopId))} />
                      {register.name}
                    </label>
                  ))}
                </fieldset>
              )}
              {subjectType === 'role' && (
                <fieldset disabled={locked} className="grid gap-2 sm:grid-cols-2">
                  <legend className="mb-2 text-sm font-medium">Approved role members</legend>
                  {roleMembers.length === 0 && <p className="text-sm text-gray-500">This role has no active members.</p>}
                  {roleMembers.map(person => (
                    <label key={person._id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={members.includes(person._id)} onChange={() => setMembers(toggle(members, person._id))} />
                      {personName(person)}
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => save()} disabled={locked || !selectedActions.length}>Save assignment</Button>
                {match && <Button variant="outline" onClick={() => save(true)} disabled={locked}>Remove assignment</Button>}
              </div>
              {challenge && <WarehouseAccessMfa token={token} onCancel={() => setChallenge(undefined)}
                onVerified={async verified => {
                  setProof(verified);
                  await save(challenge === 'remove', verified);
                }} />}
            </div>
          )}
          {notice && <p role="status" className="mt-2 text-sm text-green-700 dark:text-green-300">{notice}</p>}
        </>
      )}
    </section>
  );
}
