'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input } from 'rizzui';
import { stepUpMfa } from '@/services/mfa.service';

export default function WarehouseAccessMfa({ token, onVerified, onCancel }: {
  token: string; onVerified: (proof: string) => Promise<void>; onCancel: () => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verifying || !code.trim()) return;
    setVerifying(true);
    const result = await stepUpMfa(code.trim(), token);
    if (result.success && result.mfaToken) {
      await onVerified(result.mfaToken);
    } else {
      setError(result.message ?? 'That code was not accepted.');
    }
    setCode('');
    setVerifying(false);
  }

  return (
    <form className="mt-4 max-w-sm space-y-3" onSubmit={verify}>
      <Input label="Verification code" autoComplete="one-time-code" value={code}
        onChange={event => setCode(event.target.value)} error={error || undefined} disabled={verifying} />
      <div className="flex gap-2">
        <Button type="submit" isLoading={verifying} disabled={verifying || !code.trim()}>Verify and continue</Button>
        <Button type="button" variant="outline" disabled={verifying} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
