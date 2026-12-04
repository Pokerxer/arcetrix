# DrinksHarbour request and media hardening

22 November 2026. Removed the blanket POS route exemption from browser-session
CSRF validation. POS terminals and administrative clients that supply bearer
tokens continue through their normal token guards. The two public POS login paths
and the three public analytics collection paths remain exempt by exact path.

Single and bulk Cloudinary deletion through the shared upload API now require a
platform admin role. Tenant listing editors remove image references from the
listing. Permanent cleanup of unused tenant uploads requires platform review
because the current upload API does not establish ownership or reference counts
for a shared asset identifier.

Verification used fixtures and the production upload router with a stubbed media
provider. No Cloudinary entries were changed. CSRF, media roles, tenant isolation,
order access, and analytics route tests passed (37). A separate loopback HTTP run
was blocked by the workspace listener restriction.

Account verification follow-up. The six-digit codes use Node's cryptographic
random generator. Existing-account and pending-registration codes have separate
scopes, and expiry of an older code no longer deletes its replacement. Both
platform email verification APIs share per-IP limits of 15 checks per 15 minutes
and five send or resend requests per hour. The existing three attempts per code
remain in place. Codes are sent by email and excluded from API responses even
when the environment is set to development.

Request diagnostics use matched route templates in place of raw URLs, and
unmatched URL responses no longer echo the URL. Unexpected error details are
omitted from API replies. The verification code store and rate limits remain
process-local. This follow-up does not establish a shared limit across production
instances.
