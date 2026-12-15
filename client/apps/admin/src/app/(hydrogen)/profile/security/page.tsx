import { metaObject } from '@/config/site.config';
import AccountPageHeader from '@/app/shared/profile/account-page-header';
import PasswordSettingsView from '@/app/shared/account-settings/password-settings';

export const metadata = {
  ...metaObject('Password & Security'),
};

export default function AccountSecurityPage() {
  return (
    <div className="@container">
      <AccountPageHeader
        title="Password & security"
        description="Change your password, manage two-factor sign-in and see where you’re signed in."
      />
      <div className="mx-auto w-full max-w-[1294px]">
        <PasswordSettingsView />
      </div>
    </div>
  );
}
