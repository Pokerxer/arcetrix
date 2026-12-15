// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NotificationToolbar from './notification-toolbar';
import { emptyFilters, unreadByCategory } from './inbox-filters';
import { inboxTabSet } from './use-notification-inbox';

// Owner decision 2026-12-15 (option a): a super_admin/admin attached to a
// business sees platform notices AND that business's notices, so its inbox
// shows both tab sets. Server side: tenantNotificationRecipients.allowedTypes.

afterEach(cleanup);

describe('inboxTabSet', () => {
  it('maps role + business to the tab set', () => {
    expect(inboxTabSet('tenant_owner', 't1')).toBe('tenant');
    expect(inboxTabSet('tenant_staff', 't1')).toBe('tenant');
    expect(inboxTabSet('super_admin', null)).toBe('platform');
    expect(inboxTabSet('admin', undefined)).toBe('platform');
    expect(inboxTabSet('super_admin', 't1')).toBe('both');
    expect(inboxTabSet('admin', 't1')).toBe('both');
    expect(inboxTabSet(undefined, 't1')).toBe('tenant');
  });
});

function tabsFor(tabSet?: 'tenant' | 'platform' | 'both') {
  render(
    <NotificationToolbar
      filters={emptyFilters()}
      onChange={vi.fn()}
      counts={unreadByCategory([])}
      count={0}
      total={0}
      busy={false}
      loading={false}
      refresh={vi.fn()}
      order="date"
      setOrder={vi.fn()}
      tabSet={tabSet}
    />
  );
  return within(screen.getByRole('tablist'))
    .getAllByRole('tab')
    .map((tab) => tab.textContent?.replace(/\d+$/, '').trim());
}

describe('NotificationToolbar tabs', () => {
  it('tenant users keep the business tabs only (default)', () => {
    const tabs = tabsFor();
    expect(tabs).toContain('Stock');
    expect(tabs).not.toContain('Approvals');
  });

  it('platform admins without a business get platform tabs only', () => {
    const tabs = tabsFor('platform');
    expect(tabs).toContain('Approvals');
    expect(tabs).not.toContain('Stock');
  });

  it('platform admins with a business get both, with one "All"', () => {
    const tabs = tabsFor('both');
    for (const label of ['Stock', 'Expiry', 'Approvals', 'New businesses', 'System'])
      expect(tabs).toContain(label);
    expect(tabs.filter((t) => t === 'All')).toHaveLength(1);
  });
});
