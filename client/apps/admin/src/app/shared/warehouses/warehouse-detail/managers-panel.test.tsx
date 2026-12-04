// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as adminUsers from '@/services/adminUser.service';
import { employeeService } from '@/services/employee.service';
import type { Warehouse } from '@/services/warehouse.service';
import ManagersPanel from './managers-panel';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("loads the tenant's own staff from the tenant-scoped employees list, not the platform users list", async () => {
  const platform = vi.spyOn(adminUsers, 'listAdminUsers').mockRejectedValue(new Error('Access denied. Required roles: admin, super_admin'));
  const employees = vi.spyOn(employeeService, 'getEmployees').mockResolvedValue({
    success: true,
    data: { employees: [
      { _id: 'u1', firstName: 'Ada', lastName: 'Obi', email: 'ada@wyn.test', role: 'tenant_staff' },
      { _id: 'u2', firstName: 'Bayo', lastName: 'Ade', email: 'bayo@wyn.test', role: 'tenant_admin' },
    ] },
  } as never);
  const warehouse = { _id: 'w1', name: 'Wyn City', managers: [{ _id: 'u2' }] } as unknown as Warehouse;
  render(<ManagersPanel warehouse={warehouse} token="t" onChanged={() => {}} />);
  expect(await screen.findByText('Ada Obi')).toBeTruthy();
  expect(screen.getByText('Bayo Ade')).toBeTruthy();
  expect(screen.queryByText(/Access denied/)).toBeNull();
  expect(employees).toHaveBeenCalledWith('t');
  expect(platform).not.toHaveBeenCalled();
  expect(screen.getByText('1 selected')).toBeTruthy();
});
