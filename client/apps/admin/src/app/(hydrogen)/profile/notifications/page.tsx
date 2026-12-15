import { metaObject } from '@/config/site.config';
import AccountPageHeader from '@/app/shared/profile/account-page-header';
import NotificationSettingsView from '@/app/shared/account-settings/notification-settings';

export const metadata = {
  ...metaObject('Notification settings'),
};

export default function AccountNotificationsPage() {
  return (
    <div className="@container">
      <AccountPageHeader
        title="Notifications"
        description="Choose which alerts reach you in Arcetrix Core."
      />
      <div className="mx-auto w-full max-w-[1294px]">
        <NotificationSettingsView />
      </div>
    </div>
  );
}
