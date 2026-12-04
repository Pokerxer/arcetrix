# Roles permissions hardening — 2026-09-07

The 2026-11-16 server change bounds tenant-admin delegation by the tenant admin
base role during tenant custom-role creation, permission edits, reactivation,
and assignment. Workspace settings write access is an example of a grant that
requires greater delegation authority. See the
[platform access-control plan](../platform-access-control-plan.md)
for the owner-managed warehouse assignments and rollout checklist.

Owners configure direct and custom-role grants in Roles & Permissions. Role
grants bind to each approved member's assignment revision. Staff Listing
Details uses live stock-view grants, and its stock CSV rechecks grants on each
request. The same scope applies to staff inventory reports and counted
adjustments. Staff transfer views, dispatch and receipt are warehouse-scoped,
and receipt posting is transactional. Existing manager operations and reports
still need to be integrated.

The admin `/roles-permissions` route delegates to
`client/apps/admin/src/app/shared/roles-permissions/`.

Latest hardening keeps the People table aligned with server policy:

- `RolesPermissionsView` filters assignable custom roles to active roles for the
  current audience before passing them to `UsersTable`.
- `UsersTable` receives `audience` and locks custom-role assignment by surface:
  platform roles only refine platform `admin`; tenant roles only refine
  `tenant_admin` and `tenant_staff`.
- `super_admin` and `tenant_owner` status actions are disabled from this screen.
- The custom-role select has an explicit `No custom role` option for clearing.

Do not broaden client assignment options unless the server contract changes in
`server/services/user.service.js`, `server/controllers/employee.controller.js`,
and `server/services/role.service.js`.
