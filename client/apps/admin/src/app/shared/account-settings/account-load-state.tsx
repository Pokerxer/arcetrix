'use client';
// Loading and error panels shared by My Profile and Account Settings.
import { Button, Text } from 'rizzui';

export function AccountLoading({
  label = 'Loading your account…',
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-screen-2xl py-10"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden className="flex animate-pulse items-center gap-4">
        <div className="h-16 w-16 rounded-full bg-gray-200" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-48 max-w-full rounded bg-gray-200" />
          <div className="h-3 w-72 max-w-full rounded bg-gray-100" />
        </div>
      </div>
    </div>
  );
}

export function AccountError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto my-8 flex w-full max-w-screen-2xl flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <Text className="text-sm text-red-700">{message}</Text>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
