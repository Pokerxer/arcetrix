'use client';
// My Profile (/profile): the signed-in user's real account, read from GET /api/users/me.
import { Button } from 'rizzui';
import { PiUserCircleDashedDuotone } from 'react-icons/pi';
import ProfileHeader, { LAUNCHER_GRADIENT } from './profile-header';
import ProfileDetails from './profile-details';
import { useMyAccount } from '@/app/shared/account-settings/use-my-account';
import { AccountError } from '@/app/shared/account-settings/account-load-state';

const shell = 'mx-auto w-full max-w-[1294px] pb-8';

function ProfileSkeleton() {
  return (
    <div role="status" aria-live="polite" className={shell}>
      <span className="sr-only">Loading your profile…</span>
      <div aria-hidden className="animate-pulse motion-reduce:animate-none">
        <div
          className="flex items-center gap-5 rounded-2xl p-5 opacity-80 sm:p-7 md:p-8"
          style={{ background: LAUNCHER_GRADIENT }}
        >
          <div className="h-20 w-20 shrink-0 rounded-full bg-white/20 md:h-24 md:w-24" />
          <div className="flex-1 space-y-3">
            <div className="h-3 w-24 rounded bg-white/20" />
            <div className="h-6 w-56 max-w-full rounded bg-white/25" />
            <div className="h-3 w-72 max-w-full rounded bg-white/15" />
          </div>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-4 rounded-2xl border border-muted p-5 md:p-6">
              <div className="h-9 w-32 rounded-xl bg-gray-100" />
              {[0, 1, 2].map((j) => (
                <div key={j} className="flex justify-between gap-4">
                  <div className="h-3 w-20 rounded bg-gray-100" />
                  <div className="h-3 w-28 rounded bg-gray-200" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProfileEmpty({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={shell}>
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-300 px-6 py-14 text-center">
        <PiUserCircleDashedDuotone aria-hidden className="h-12 w-12 text-gray-400" />
        <h1 className="text-lg font-semibold text-gray-900">No profile to show</h1>
        <p className="max-w-sm text-sm text-gray-500">
          We couldn&apos;t find account details for this session. Try again, or sign out and back in.
        </p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

export default function ProfileView() {
  const { account, loading, error, reload } = useMyAccount();
  if (loading && !account) return <ProfileSkeleton />;
  if (error && !account)
    return (
      <div className={shell}>
        <h1 className="sr-only">My profile</h1>
        <AccountError message={error} onRetry={reload} />
      </div>
    );
  if (!account) return <ProfileEmpty onRetry={reload} />;
  return (
    <div className={shell}>
      <ProfileHeader account={account} />
      <ProfileDetails account={account} />
    </div>
  );
}
