# DrinksHarbour Business accounts

Business organizations belong to authenticated users through organization-local
memberships. They use no ERM tenant, vendor, or marketplace account creation.
Use `requireBusinessMember` against the URL organization and opt into approval
for commercial mutations. Platform review requires an unscoped platform admin.

Membership roles, invitations, account transitions, and review history live on
the account document. Guard account and team writes with current membership and
status so a revoked member or stale review cannot make a later state change.
Invitation tokens are hashed at rest and bound to the invited login email.

Verification documents are capped and available only to account managers and
unscoped platform admins via authenticated downloads. Never include binary
document data or invitation secrets in account or team JSON. Membership policies
store configurable criteria for manual review and start without prescribed
discounts or spend thresholds.

Admin review supports status transitions, reason collection, account manager
assignment and tier policy updates. The customer dashboard reads purchase totals
from the verified receipts on business orders linked to completed procurement
requests. The same calculation reports NGN spend for membership review and
deducts the recorded cumulative refunds. Tier thresholds are advisory so that
manual approval can account for eligibility criteria beyond recorded spend.

The API routes are mounted at `/api/business`. Run
`cd server && node --test __tests__/businessAccount.test.js` for route
authorization, protected downloads and purchase metric regressions. A live
disposable MongoDB and safe test mail transport are needed for a full
application review and invitation round trip.
