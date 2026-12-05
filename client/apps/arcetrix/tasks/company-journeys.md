# Arcetrix company and marketplace journeys

The company homepage keeps the approved Core-red hero and live operations diagram. A paper section guides businesses to Core, a branded website, or DrinksHarbour. A customer-channel example shows how a retailer uses all three, and links to four detailed business workflows.

The DrinksHarbour page uses an existing DrinksHarbour editorial image, with paths to shopping, vendor registration, and order support on the marketplace. This page explains the vendor workflow in Arcetrix Core and which team has responsibility for orders. The marketplace provides current products, prices and delivery options.

Solutions covers retail, wholesale, showrooms, and beverage sellers. Each section explains the work a team does, how Core or a managed site fits, and where to start. An illustrated workflow describes intended use without presenting a customer testimonial.

The page structure lives in the three App Router page files. Stable repeatable workflow content lives in `src/content/business-solutions.ts`. The two CSS modules in `src/components/landing` style these pages. Global chrome, Core and payment are owned by their corresponding site workstreams.

## Verification

Next.js prerendered all three pages in an isolated production build. Parsed markup confirmed the canonical addresses, descriptions, primary headings, skip target, section anchors, offer links, marketplace destinations and image alternative text. The full Arcetrix TypeScript check passed. A local preview attempt hit the sandbox's listener restriction, so viewport and pointer checks remain pending.
