'use client';
// Account Settings → Password & security: change password, then two-factor.
// A password change revokes every session server-side (passwordChangedAt +
// refresh-token revocation), so success signs this browser out too.
import { useCallback, useState, type FormEvent } from 'react';
import { useSession } from 'next-auth/react';
import { Button, Password, Text, Title } from 'rizzui';
import { PiCheckCircleFill, PiCircle } from 'react-icons/pi';
import { signOutAndRevoke } from '@/utils/sign-out';
import HorizontalFormBlockWrapper from './horiozontal-block';
import MfaSettings from './mfa-settings';
import ActiveSessions from './active-sessions';
import SecurityActivity from './security-activity';
import { AccountError, AccountLoading } from './account-load-state';
import { changeMyPassword } from './account-api';
import {
  PASSWORD_RULES,
  validatePasswordChange,
  type FieldErrors,
  type PasswordValues,
} from './account-format';
import { useMyAccount } from './use-my-account';

const EMPTY: PasswordValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

export default function PasswordSettingsView() {
  const { token, account, loading, error, reload, replace } = useMyAccount();
  const { update } = useSession();
  const [activityKey, setActivityKey] = useState(0);
  // The server retires every access token after MFA on/off and "sign out
  // other sessions". Ask NextAuth for a fresh one now (this device's refresh
  // token is still valid) so the next request does not 401.
  const rotateTokens = useCallback(async () => {
    try {
      await update({ forceRefresh: true });
    } finally {
      setActivityKey((n) => n + 1);
    }
  }, [update]);
  if (loading && !account) return <AccountLoading />;
  if (error && !account)
    return <AccountError message={error} onRetry={reload} />;
  if (!account) return null;
  return (
    <div className="mx-auto w-full max-w-screen-2xl @container">
      <PasswordForm token={token} />
      <MfaSettings
        account={account}
        token={token}
        onChanged={reload}
        onAccount={replace}
        onTokensRotated={rotateTokens}
      />
      <ActiveSessions token={token} onTokensRotated={rotateTokens} />
      <SecurityActivity token={token} refreshKey={activityKey} />
    </div>
  );
}

export function PasswordForm({
  token,
  onChanged = () => void signOutAndRevoke(),
}: {
  token: string;
  onChanged?: () => void;
}) {
  const [values, setValues] = useState<PasswordValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<keyof PasswordValues>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [done, setDone] = useState(false);

  const set =
    (key: keyof PasswordValues) => (event: { target: { value: string } }) => {
      const next = { ...values, [key]: event.target.value };
      setValues(next);
      if (errors[key]) setErrors(validatePasswordChange(next));
    };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validatePasswordChange(values);
    setErrors(found);
    setSaveError('');
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await changeMyPassword(token, values.currentPassword, values.newPassword);
      setValues(EMPTY);
      setDone(true);
      window.setTimeout(onChanged, 2500);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Your password could not be changed.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <div
        role="status"
        className="my-8 rounded-lg border border-green-200 bg-green-50 p-4"
      >
        <Title as="h2" className="text-base font-semibold text-green-800">
          Password changed
        </Title>
        <Text className="mt-1 text-sm text-green-800">
          For your security you have been signed out everywhere. Sign in again
          with your new password.
        </Text>
        <Button className="mt-3" size="sm" onClick={onChanged}>
          Sign in again
        </Button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} aria-label="Change password">
      <div className="border-b border-dashed border-muted py-8">
        <Title as="h2" className="text-lg font-semibold text-gray-900">
          Password
        </Title>
        <Text className="mt-1 text-sm text-gray-500">
          Changing your password signs you out on every device.
        </Text>
      </div>
      <HorizontalFormBlockWrapper
        title="Current password"
        childrenWrapperClassName="@3xl:grid-cols-1"
      >
        <Password
          label="Current password"
          autoComplete="current-password"
          value={values.currentPassword}
          onChange={set('currentPassword')}
          error={errors.currentPassword}
        />
      </HorizontalFormBlockWrapper>
      <HorizontalFormBlockWrapper title="New password">
        <Password
          label="New password"
          autoComplete="new-password"
          value={values.newPassword}
          onChange={set('newPassword')}
          error={errors.newPassword}
          aria-describedby="password-rules"
        />
        <Password
          label="Confirm new password"
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={set('confirmPassword')}
          error={errors.confirmPassword}
        />
        <ul
          id="password-rules"
          className="col-span-full grid gap-1 text-sm sm:grid-cols-2"
        >
          {PASSWORD_RULES.map((rule) => {
            const met = rule.test(values.newPassword);
            return (
              <li
                key={rule.id}
                className={
                  met
                    ? 'flex items-center gap-2 text-green-700'
                    : 'flex items-center gap-2 text-gray-500'
                }
              >
                {met ? (
                  <PiCheckCircleFill aria-hidden />
                ) : (
                  <PiCircle aria-hidden />
                )}
                <span>
                  {rule.label}
                  <span className="sr-only">
                    {met ? ' (met)' : ' (not met)'}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </HorizontalFormBlockWrapper>
      {saveError && (
        <Text
          role="alert"
          className="mt-6 rounded-md bg-red-50 p-3 text-sm text-red-700"
        >
          {saveError}
        </Text>
      )}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={() => {
            setValues(EMPTY);
            setErrors({});
            setSaveError('');
          }}
        >
          Clear
        </Button>
        <Button type="submit" isLoading={saving}>
          Update password
        </Button>
      </div>
    </form>
  );
}
