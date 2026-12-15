'use client';
// Two-factor authentication (TOTP): status, set up, and turn off.
// Setup = password → enable (secret + otpauth URL) → scan → verify-setup
// (backup codes, shown once). Turning off needs a code AND the password.
import { useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Badge, Button, Input, Password, Text, Title } from 'rizzui';
import {
  confirmMfaSetup,
  disableMfa,
  startMfaSetup,
  type MfaSetup,
  type MyAccount,
} from './account-api';
import { regenerateBackupCodes } from './account-security-api';
import { formatAccountDate } from './account-format';

type Step = 'idle' | 'password' | 'scan' | 'codes' | 'disable' | 'regenerate' | 'newCodes';

export default function MfaSettings({
  account,
  token,
  onChanged,
  onAccount,
  onTokensRotated,
}: {
  account: MyAccount;
  token: string;
  /** Re-read the account once MFA state changed on the server. */
  onChanged: () => void;
  onAccount?: (account: MyAccount) => void;
  /**
   * Turning MFA on or off retires every access token (server tokenVersion),
   * this device's included: get a fresh one before reading the account again.
   */
  onTokensRotated?: () => Promise<void> | void;
}) {
  const [step, setStep] = useState<Step>('idle');
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setStep('idle');
    setSetup(null);
    setCode('');
    setPassword('');
    setError('');
  };
  const go = (next: Step) => {
    setError('');
    setStep(next);
  };
  const message = (err: unknown, fallback: string) =>
    err instanceof Error && err.message ? err.message : fallback;

  async function begin(event: FormEvent) {
    event.preventDefault();
    if (!password) {
      setError('Enter your current password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setSetup(await startMfaSetup(token, password));
      setPassword('');
      setStep('scan');
    } catch (err) {
      setError(message(err, 'Two-factor setup could not be started.'));
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setBackupCodes(await confirmMfaSetup(token, code.trim()));
      setCode('');
      setStep('codes');
      await onTokensRotated?.();
      onAccount?.({
        ...account,
        mfaEnabled: true,
        mfaEnabledAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(message(err, 'That code was not accepted.'));
    } finally {
      setBusy(false);
    }
  }

  async function turnOff(event: FormEvent) {
    event.preventDefault();
    if (!code.trim() || !password) {
      setError(
        'Enter a code from your authenticator app (or a backup code) and your current password.'
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      await disableMfa(token, code, password);
      reset();
      await onTokensRotated?.();
      onChanged();
    } catch (err) {
      setError(message(err, 'That code was not accepted.'));
    } finally {
      setBusy(false);
    }
  }

  async function regenerate(event: FormEvent) {
    event.preventDefault();
    if (!password) {
      setError('Enter your current password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const codes = await regenerateBackupCodes(token, password);
      setBackupCodes(codes);
      setPassword('');
      setStep('newCodes');
      onAccount?.({ ...account, mfaBackupCodesRemaining: codes.length });
    } catch (err) {
      setError(message(err, 'New backup codes could not be created.'));
    } finally {
      setBusy(false);
    }
  }

  const codeList = (
    <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-4">
      {backupCodes.map((c) => (
        <li key={c} className="rounded bg-white px-2 py-1 text-center">
          {c}
        </li>
      ))}
    </ul>
  );

  const passwordInput = (
    <Password
      label="Current password"
      autoComplete="current-password"
      value={password}
      onChange={(e) => setPassword(e.target.value)}
    />
  );

  return (
    <section aria-labelledby="mfa-title" className="mt-10">
      <div className="flex flex-col gap-2 border-b border-dashed border-muted pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Title
            as="h2"
            id="mfa-title"
            className="text-lg font-semibold text-gray-900"
          >
            Two-factor authentication
          </Title>
          <Text className="mt-1 text-sm text-gray-500">
            Ask for a code from an authenticator app when you sign in.
          </Text>
        </div>
        <Badge
          variant="flat"
          color={account.mfaEnabled ? 'success' : 'secondary'}
          className="self-start"
        >
          {account.mfaEnabled
            ? `On since ${formatAccountDate(account.mfaEnabledAt)}`
            : 'Off'}
        </Badge>
      </div>

      <div className="py-6">
        {step === 'idle' && !account.mfaEnabled && (
          <Button onClick={() => go('password')}>Set up two-factor</Button>
        )}
        {step === 'idle' && account.mfaEnabled && (
          <Button variant="outline" onClick={() => go('disable')}>
            Turn off two-factor
          </Button>
        )}

        {step === 'password' && (
          <form
            noValidate
            onSubmit={begin}
            className="max-w-md space-y-4"
            aria-label="Confirm password to set up two-factor"
          >
            <Text className="text-sm text-gray-600">
              Confirm it’s you before setting up two-factor.
            </Text>
            {passwordInput}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={reset}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={busy}>
                Continue
              </Button>
            </div>
          </form>
        )}

        {step === 'scan' && setup && (
          <form
            noValidate
            onSubmit={verify}
            className="grid gap-6 @3xl:grid-cols-[auto,1fr]"
            aria-label="Verify two-factor setup"
          >
            <div className="w-fit rounded-lg border border-muted bg-white p-3">
              <QRCodeSVG
                value={setup.otpauthUrl}
                size={176}
                aria-label="Authenticator QR code"
              />
            </div>
            <div className="min-w-0 space-y-4">
              <Text className="text-sm text-gray-600">
                Scan the code with Google Authenticator, 1Password or a similar
                app. Can’t scan? Enter this key:
              </Text>
              <code className="block break-all rounded bg-gray-100 px-3 py-2 text-sm">
                {setup.secret}
              </code>
              <Input
                label="6-digit code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={reset}
                  disabled={busy}
                >
                  Cancel
                </Button>
                <Button type="submit" isLoading={busy}>
                  Verify and turn on
                </Button>
              </div>
            </div>
          </form>
        )}

        {step === 'codes' && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4"
          >
            <Title as="h3" className="text-base font-semibold text-green-800">
              Two-factor is on
            </Title>
            <Text className="mt-1 text-sm text-green-800">
              Save these backup codes somewhere safe. Each works once if you
              lose your phone. They will not be shown again.
            </Text>
            {codeList}
            <Button
              className="mt-4"
              size="sm"
              onClick={() => {
                setBackupCodes([]);
                reset();
                onChanged();
              }}
            >
              I saved my codes
            </Button>
          </div>
        )}

        {step === 'idle' && account.mfaEnabled && (
          <div className="mt-6 flex flex-col gap-3 rounded-lg border border-muted p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Text className="text-sm font-medium text-gray-900">
                Backup codes
              </Text>
              <Text
                className={
                  account.mfaBackupCodesRemaining <= 2
                    ? 'text-sm text-amber-700'
                    : 'text-sm text-gray-500'
                }
              >
                {account.mfaBackupCodesRemaining === 0
                  ? 'No backup codes left. Create new ones so you can still sign in without your phone.'
                  : `${account.mfaBackupCodesRemaining} unused code${account.mfaBackupCodesRemaining === 1 ? '' : 's'} left. Each works once.`}
              </Text>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="self-start sm:self-center"
              onClick={() => go('regenerate')}
            >
              Create new codes
            </Button>
          </div>
        )}

        {step === 'regenerate' && (
          <form
            noValidate
            onSubmit={regenerate}
            className="max-w-md space-y-4"
            aria-label="Confirm password to create new backup codes"
          >
            <Text className="text-sm text-gray-600">
              Your old backup codes stop working as soon as the new ones are
              created. Confirm it’s you.
            </Text>
            {passwordInput}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={reset}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={busy}>
                Create new codes
              </Button>
            </div>
          </form>
        )}

        {step === 'newCodes' && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4"
          >
            <Title as="h3" className="text-base font-semibold text-green-800">
              New backup codes
            </Title>
            <Text className="mt-1 text-sm text-green-800">
              Save these somewhere safe. Your old codes no longer work, and
              these will not be shown again.
            </Text>
            {codeList}
            <Button
              className="mt-4"
              size="sm"
              onClick={() => {
                setBackupCodes([]);
                reset();
              }}
            >
              I saved my codes
            </Button>
          </div>
        )}

        {step === 'disable' && (
          <form
            noValidate
            onSubmit={turnOff}
            className="max-w-md space-y-4"
            aria-label="Turn off two-factor"
          >
            <Input
              label="Authenticator or backup code"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            {passwordInput}
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={reset}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" color="danger" isLoading={busy}>
                Turn off
              </Button>
            </div>
          </form>
        )}

        {error && (
          <Text role="alert" className="mt-4 text-sm text-red-600">
            {error}
          </Text>
        )}
      </div>
    </section>
  );
}
