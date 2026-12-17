import { redirect } from 'next/navigation';

// Account pages moved under /profile (Account module). Kept so old links and bookmarks still work.
export default function RetiredProfileSettingsRoute() {
  redirect('/profile/notifications');
}
