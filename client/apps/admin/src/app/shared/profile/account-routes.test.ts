import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { routes } from '@/config/routes';

const hydrogen = join(__dirname, '../../(hydrogen)');

it('points every account link at the /profile pages', () => {
  expect(routes.account).toEqual({
    profile: '/profile',
    settings: '/profile/settings',
    security: '/profile/security',
    notifications: '/profile/notifications',
  });
  // Older menu keys still used by sidebars/search resolve to the new pages.
  expect(routes.forms.profileSettings).toBe('/profile/settings');
  expect(routes.forms.notificationPreference).toBe('/profile/notifications');
  expect(routes.forms.personalInformation).toBe('/profile/settings');
});

it.each([
  ['page.tsx', '/profile/settings'],
  ['password/page.tsx', '/profile/security'],
  ['notification/page.tsx', '/profile/notifications'],
  ['profile/page.tsx', '/profile/settings'],
  ['team/page.tsx', '/profile/settings'],
  ['integration/page.tsx', '/profile/settings'],
])('old /forms/profile-settings/%s redirects to %s', (file, target) => {
  const source = readFileSync(join(hydrogen, 'forms/profile-settings', file), 'utf8');
  expect(source).toContain(`redirect('${target}')`);
});
