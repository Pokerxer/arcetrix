# Arcetrix website launch scope

Arcetrix is the parent technology company. Arcetrix Core runs operations across industries. DrinksHarbour is the customer-facing beverage marketplace. Arcetrix's managed sites operate under the client's brand and domain.

| Owner | Scope | Acceptance |
| --- | --- | --- |
| CEO | Site map, commercial decisions, pricing and handoffs | All three offers have clear buying paths and prices agree with checkout |
| Brand and marketplace | Home, DrinksHarbour, solutions | Business owners identify their path and marketplace shoppers reach DrinksHarbour |
| Managed websites and company | Websites, about, contact | Buyers understand scope and can open an enquiry with the selected topic |
| Core product | Core page and trial enquiries | Product walkthrough and plan guidance match current Core capabilities |
| Platform and payments | Shared navigation, website checkout, policies, support and deployment notes | Hosted payment validates the fixed deposit and resolves a return through the merchant account |
| Launch QA | Production build, route and flow checks | Public routes render, mobile and keyboard paths work, payment tests use a simulator or test merchant |

## Commercial decisions

- Core prices and trial terms come from the existing ERM billing plan. Arcetrix routes prospective clients to assisted onboarding and keeps Core subscription payments in Core.
- DrinksHarbour manages the shopper checkout and the seller's marketplace commercial terms. Arcetrix sends shoppers and marketplace vendors to the appropriate destination.
- Arcetrix's proposed launch packages are deliberately scoped. The 50% build deposit is the only amount collected here. The remaining build balance is due after approval and before launch. Monthly care starts at launch under the service agreement.
- The client supplies approved copy, brand assets and structured product data. Core subscriptions, advanced integration, domain registration, and paid third-party services are priced separately.
- Custom sites and work that exceeds the package scope require a quote. The public prices are proposed launch terms and should be confirmed by Arcetrix before production payment activation.

## Price evidence

Public Nigerian agency quotes are directional. Exact scope, care hours and platform expenses vary by agency.

- Alēthi quotes ₦450,000 for a five-page site. https://alethiconsulting.com/websites/resources/website-design-cost-nigeria/
- Brela lists a five-to-eight-page business site from ₦500,000 and starter e-commerce from ₦800,000. https://brela.agency/pricing
- Clickate lists e-commerce from ₦1,200,000 and maintenance from ₦75,000 per month. https://clickate.com/pricing/website-design-cost-nigeria

Pricing and checkout share `src/content/website-pricing.ts`. Review realised build hours, maintenance hours, margin and project conversion after the first five engagements before changing the package prices.

## Cost model to validate

These are planning assumptions and contribution targets before central overhead and taxes. They are not recorded Arcetrix costs. Model loaded delivery labour at ₦12,500 per hour and scope each fixed build to the hours below. Confirm actual labour, hosting, gateway and tax treatment before opening live checkout.

| Website package | Build hours | Direct labour | Build contribution | Monthly edit hours | Monthly infrastructure and incident allowance | Care contribution |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Brand Site | 24 | ₦300,000 | ₦150,000 (33%) | 1 | ₦15,000 | ₦17,500 (39%) |
| Showroom | 40 | ₦500,000 | ₦250,000 (33%) | 2 | ₦20,000 | ₦30,000 (40%) |
| Online Store | 64 | ₦800,000 | ₦400,000 (33%) | 4 | ₦25,000 | ₦45,000 (38%) |

Every additional four labour hours reduces build contribution by ₦50,000. Route work over the included page, catalogue or integration limits to a written change quote. Track setup conversion from the pricing page through verified deposit and track the actual build hours and first two months of care before revising rates.

## Handoff and verification

- [Site structure](../context/site-structure.md) is the route and source inventory. [Launch QA](launch-qa.md) records the verification journeys.
- Website deposit processing snapshots the package and agreement, then verifies the reference, currency and amount from Kora before confirming the deposit. The receipt shows the build balance and status. Remaining build invoices and care arrangements follow the written project agreement.
- The company site hands Core subscription billing to the existing workspace. DrinksHarbour continues to take shopper payments in the marketplace.
- Both the production build and the route smoke checks are required for application verification. Set up a test merchant and a test database before validating the real hosted Kora screens and webhook delivery.
