import { metaObject } from '@/config/site.config';
import AccountPageHeader from '@/app/shared/profile/account-page-header';
import PersonalInfoView from '@/app/shared/account-settings/personal-info';

export const metadata = {
  ...metaObject('Account settings'),
};

export default function AccountSettingsPage() {
  return (
    <div className="@container">
      <AccountPageHeader
        title="My details"
        description="Your name, photo and contact details."
      />
      <div className="mx-auto w-full max-w-[1294px]">
        <PersonalInfoView />
      </div>
    </div>
  );
}
