import ModuleNavHeader from '@/app/shared/module-nav-header';
import {
  PiBellRingingDuotone,
  PiIdentificationCardDuotone,
  PiShieldCheckDuotone,
  PiUserCircleDuotone,
} from 'react-icons/pi';
import { routes } from '@/config/routes';

/**
 * Account module chrome for the signed-in user's own pages: My Profile and its
 * settings. The old /forms/profile-settings/* URLs redirect here.
 */
export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="-mx-4 -mt-2 flex flex-col md:-mx-5 lg:-mx-6 3xl:-mx-8">
      <div className="px-4 md:px-5 lg:px-6 3xl:px-8">
        <ModuleNavHeader
          brand="Account"
          tabs={[
            { label: 'Profile', href: routes.account.profile, icon: <PiUserCircleDuotone /> },
            { label: 'My details', href: routes.account.settings, icon: <PiIdentificationCardDuotone /> },
            { label: 'Password & security', href: routes.account.security, icon: <PiShieldCheckDuotone /> },
            { label: 'Notifications', href: routes.account.notifications, icon: <PiBellRingingDuotone /> },
          ]}
        />
      </div>
      <div className="flex-1 px-4 pb-10 pt-6 md:px-10 lg:px-14">{children}</div>
    </div>
  );
}
