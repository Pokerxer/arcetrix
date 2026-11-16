# Platform super-admin account

A tenant-less platform super_admin exists on the real `drinksharbour` database:
`superadmin@drinksharbour.com` (role `super_admin`, no tenant, MFA off, created
2026-11-16). Login was verified live: HTTP 200, role `super_admin`, loginScope
`platform`. No credentials are recorded in this repository.

Create or reset this account with `server/scripts/create-platform-admin.js`
(run from `server/`; pass the password via `ADMIN_PASSWORD` or `--password` —
there is no default password, and the env form keeps it out of argv and shell
history). The script upserts idempotently, refuses customer/tenant accounts and
soft-deleted accounts unless `--promote` is given, never downgrades MFA on a
routine reset, and writes one `SUPER_ADMIN_ACCOUNT_CREATE` auditlogs entry per
write. Unit tests: `server/__tests__/createPlatformAdmin.test.js`.

Design and outcome: `docs/superpowers/specs/2026-11-16-platform-super-admin-design.md`.
