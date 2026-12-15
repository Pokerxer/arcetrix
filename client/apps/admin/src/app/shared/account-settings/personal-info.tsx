'use client';
// Account Settings → My Details: the signed-in user's name, phone and photo.
// Email, role and business are shown read-only (see Gaps in
// docs/superpowers/specs/RESUME-core-user-account.md for why email is not editable).
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Input, Text } from 'rizzui';
import toast from 'react-hot-toast';
import { PiEnvelopeSimple, PiPhone } from 'react-icons/pi';
import HorizontalFormBlockWrapper from './horiozontal-block';
import AvatarField from './avatar-field';
import { AccountError, AccountLoading } from './account-load-state';
import {
  updateMyAccount,
  type AccountUpdate,
  type MyAccount,
} from './account-api';
import {
  roleLabel,
  validateAccountUpdate,
  workspaceLabel,
  type FieldErrors,
} from './account-format';
import { useMyAccount } from './use-my-account';

const fromAccount = (a: MyAccount): AccountUpdate => ({
  firstName: a.firstName,
  lastName: a.lastName,
  phone: a.phone,
});

export default function PersonalInfoView() {
  const { token, account, loading, error, reload, replace } = useMyAccount();
  if (loading && !account) return <AccountLoading />;
  if (error && !account)
    return <AccountError message={error} onRetry={reload} />;
  if (!account) return null;
  return <PersonalInfoForm account={account} token={token} onSaved={replace} />;
}

export function PersonalInfoForm({
  account,
  token,
  onSaved,
}: {
  account: MyAccount;
  token: string;
  onSaved: (account: MyAccount) => void;
}) {
  const [values, setValues] = useState<AccountUpdate>(() =>
    fromAccount(account)
  );
  const [errors, setErrors] = useState<FieldErrors<keyof AccountUpdate>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => setValues(fromAccount(account)), [account]);

  const initial = fromAccount(account);
  const dirty = (Object.keys(initial) as (keyof AccountUpdate)[]).some(
    (key) => values[key].trim() !== initial[key].trim()
  );
  const workspace = workspaceLabel(account.tenant);

  const set =
    (key: keyof AccountUpdate) => (event: { target: { value: string } }) => {
      const next = { ...values, [key]: event.target.value };
      setValues(next);
      if (errors[key]) setErrors(validateAccountUpdate(next));
    };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const found = validateAccountUpdate(values);
    setErrors(found);
    setSaveError('');
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const saved = await updateMyAccount(token, values);
      onSaved(saved);
      toast.success('Your details were saved.');
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Your details could not be saved.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="@container"
      aria-label="My details"
    >
      <div className="mx-auto w-full max-w-screen-2xl">
        <HorizontalFormBlockWrapper
          title="Photo"
          description="Shown in the header and on your profile."
          childrenWrapperClassName="@3xl:grid-cols-1"
        >
          <AvatarField account={account} token={token} onSaved={onSaved} />
        </HorizontalFormBlockWrapper>

        <HorizontalFormBlockWrapper
          title="Name"
          description="Your first and last name."
        >
          <Input
            label="First name"
            autoComplete="given-name"
            value={values.firstName}
            onChange={set('firstName')}
            error={errors.firstName}
            maxLength={50}
          />
          <Input
            label="Last name"
            autoComplete="family-name"
            value={values.lastName}
            onChange={set('lastName')}
            error={errors.lastName}
            maxLength={50}
          />
        </HorizontalFormBlockWrapper>

        <HorizontalFormBlockWrapper
          title="Contact"
          description={`Your sign-in email (${account.emailVerified ? 'verified' : 'not verified'}) cannot be changed here.`}
        >
          <Input
            label="Email"
            type="email"
            value={account.email}
            readOnly
            disabled
            prefix={<PiEnvelopeSimple className="h-5 w-5 text-gray-500" />}
          />
          <Input
            label="Phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="+2348012345678"
            value={values.phone}
            onChange={set('phone')}
            error={errors.phone}
            prefix={<PiPhone className="h-5 w-5 text-gray-500" />}
          />
        </HorizontalFormBlockWrapper>

        <HorizontalFormBlockWrapper
          title="Workspace"
          description="Set by your administrator."
        >
          <Input
            label="Role"
            value={roleLabel(account.role)}
            readOnly
            disabled
          />
          <Input
            label="Business"
            value={`${workspace.name} · ${workspace.host}`}
            readOnly
            disabled
          />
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
            disabled={!dirty || saving}
            onClick={() => {
              setValues(initial);
              setErrors({});
              setSaveError('');
            }}
          >
            Discard changes
          </Button>
          <Button type="submit" isLoading={saving} disabled={!dirty}>
            Save details
          </Button>
        </div>
      </div>
    </form>
  );
}
