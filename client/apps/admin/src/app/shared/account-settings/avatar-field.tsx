'use client';
// Profile photo: validate locally, upload to POST /api/users/avatar, or remove.
import { useRef, useState, type ChangeEvent } from 'react';
import { Avatar, Button, Text } from 'rizzui';
import toast from 'react-hot-toast';
import { removeMyAvatar, uploadMyAvatar, type MyAccount } from './account-api';
import { validateAvatarFile } from './account-format';

export default function AvatarField({
  account,
  token,
  onSaved,
}: {
  account: MyAccount;
  token: string;
  onSaved: (account: MyAccount) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'' | 'upload' | 'remove'>('');
  const [error, setError] = useState('');

  async function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const problem = validateAvatarFile(file);
    setError(problem);
    if (problem) return;
    setBusy('upload');
    try {
      const avatarUrl = await uploadMyAvatar(token, file);
      onSaved({ ...account, avatarUrl });
      toast.success('Profile photo updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The photo could not be saved.'
      );
    } finally {
      setBusy('');
    }
  }

  async function onRemove() {
    setError('');
    setBusy('remove');
    try {
      await removeMyAvatar(token);
      onSaved({ ...account, avatarUrl: '' });
      toast.success('Profile photo removed.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The photo could not be removed.'
      );
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <Avatar
        src={account.avatarUrl || undefined}
        name={account.displayName}
        size="xl"
        className="!h-20 !w-20 shrink-0"
      />
      <div className="min-w-0">
        <input
          ref={input}
          id="account-avatar"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          onChange={onPick}
          aria-label="Choose profile photo"
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            isLoading={busy === 'upload'}
            disabled={!!busy}
            onClick={() => input.current?.click()}
            aria-describedby="account-avatar-help"
          >
            {account.avatarUrl ? 'Change photo' : 'Upload photo'}
          </Button>
          {account.avatarUrl && (
            <Button
              type="button"
              variant="text"
              isLoading={busy === 'remove'}
              disabled={!!busy}
              onClick={onRemove}
            >
              Remove
            </Button>
          )}
        </div>
        <Text id="account-avatar-help" className="mt-2 text-xs text-gray-500">
          JPEG, PNG or WebP, up to 2 MB.
        </Text>
        {error && (
          <Text role="alert" className="mt-1 text-xs text-red-600">
            {error}
          </Text>
        )}
      </div>
    </div>
  );
}
