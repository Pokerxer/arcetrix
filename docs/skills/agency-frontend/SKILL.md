---
name: agency-frontend
description: Implement or review DrinksHarbour storefront and dashboard UI, including Next.js routes, forms, responsive layouts, accessibility, and browser behavior.
---

# DrinksHarbour frontend

Apply this workflow in the active session. Read the root and nearest project instructions, then locate the route in `client/apps/platform` or `client/apps/admin`. Compare the closest working sibling flow and reuse its components, form patterns, route permissions, and styling where they fit.

- Identify the audience, tenant context, and primary action before editing. Keep pricing, availability, and order eligibility consistent with the server response.
- Place data fetching and tenant resolution at the existing route boundary. Use client components for interactions and split sizeable sections along meaningful boundaries.
- Cover loading, empty, error, and success states. Check keyboard access, visible focus, associated labels, and feedback after actions. Keep existing age verification and product availability behavior for alcoholic products.
- Verify the actual route at representative mobile and desktop widths. Exercise the changed interaction with keyboard and pointer input when a browser is available. Record the route and results, including checks blocked by missing credentials or services.

Inspired by the [Agency Agents Frontend Developer](https://github.com/msitarzewski/agency-agents/blob/main/engineering/engineering-frontend-developer.md).
