---
name: international-pilot-legal-checklists
description: Index and checkout-flow legal note for the England, Milan and Zurich retailer-owned alcohol pilots (workstream 4 research, draft).
type: reference
updated: 2026-12-16
status: draft
---
# International pilot legal, tax and payment checklists

> **Not legal advice; no legal sign-off.** Research notes compiled from official sources on 2026-12-16 for planning only. Every "Verified (official source)" row means only that an official page was read and states that point; it does not mean the pilot complies. Nothing here was filed, registered, signed up for or sent to anyone.

## Pilot model (owner decision, recorded, not re-decided here)

- A **local licensed retailer** sells alcohol from **its own stock** to consumers near its **approved dispatch premises**.
- **One retailer per order.** Retailer-owned checkout: the **retailer's own payment account** receives the money and the retailer handles refunds.
- DrinksHarbour charges **only a flat software fee**.
- Out of scope: split payouts, commissions, wallets, platform-held funds, cross-border alcohol shipments, unattended alcohol handover.

## Files

| Pilot | File | Currency |
|---|---|---|
| England | [england.md](./england.md) | GBP |
| Italy, Milan (Lombardy / Comune di Milano) | [italy-milan.md](./italy-milan.md) | EUR |
| Switzerland, Zurich (Canton Zurich) | [switzerland-zurich.md](./switzerland-zurich.md) | CHF |

Status values used in every table: `Verified (official source)`, `Needs local adviser/provider confirmation`, `Blocked`.
Related context: [foundation decisions](../2026-10-25-foundation-decisions.md), [global operations runbook](../global-foundation-operations.md), strategy section "UK and future markets" in `docs/audits/specification-v3/strategy.md`.

## Checkout flow note: (a) redirect before cart vs (b) cart hosted on DrinksHarbour

**Neither flow is automatically exempt.** Both need local adviser sign-off per market before launch.

| Question | (a) Redirect to retailer's own site before cart creation | (b) Cart/order hosted on DrinksHarbour, retailer paid directly |
|---|---|---|
| Seller of record | Retailer, on its own site and terms. Clearest position. | Intended to be the retailer, but only if the page, terms, receipt and order emails clearly name the retailer as seller. If the shopper would reasonably think DrinksHarbour sells the goods, consumer-law exposure may shift (EU DSA Art. 6(3) concept; not read on EUR-Lex, see below). |
| UK digital platform reporting | HMRC says a site that "only redirects or transfers users to another website" and one that only lists or advertises are generally not digital platforms ([gov.uk](https://www.gov.uk/guidance/reporting-rules-for-digital-platforms)). Likely out of scope, adviser to confirm. | HMRC test: platform connects sellers to customers **and** holds or can calculate the amount paid to sellers. Hosting the order total likely meets the second limb even with retailer-owned payment. Treat as in scope until an adviser says otherwise. |
| EU DAC7 (Italy) | The DAC7 exclusions for redirect/advertise-only software are widely reported but the Italian text was not readable (D.Lgs. 32/2023 shows Art. 1 repealed by D.Lgs. 141/2026 on Normattiva). Adviser. | Likely a reporting platform operator for retailer sales above de minimis. Adviser. |
| UK VAT deemed supplier | HMRC rules make a marketplace liable for goods sold by **overseas** sellers; "redirects customers to other sites... with no further involvement" is excluded ([gov.uk](https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces)). A UK-established retailer selling UK stock is not described as in scope. | Same: page describes only overseas sellers. HMRC's marketplace definition (sets terms, facilitates payment, involved in ordering/delivery) may still be met by (b), relevant if a non-UK retailer is ever onboarded. |
| EU VAT deemed supplier (Art. 14a VAT Directive) | Not engaged by a pure redirect (adviser). | Generally aimed at non-EU sellers / imports; an Italian retailer selling Italian stock is expected to be outside it, but EUR-Lex was not readable here. Adviser. |
| Swiss VAT platform rule (Art. 20a MWSTG, from 2025-01-01) | Probably not engaged if the sale is concluded on the retailer's site. Adviser. | ESTV: if an operator uses an electronic platform to bring seller and buyer together **to conclude a sale on that platform**, it is treated as the supplier ([ESTV](https://www.estv.admin.ch/de/mwst-anmeldung-plattformbesteuerung)). Flow (b) is the risky flow in Switzerland; domestic-seller application not stated on the page. Adviser before any Swiss build of (b). |
| EU DSA / Italian marketplace duties | DrinksHarbour remains an intermediary for listings/ads (DSA hosting/platform duties, trader info) but not for the contract. | Online platform allowing distance contracts: trader traceability (Art. 30), interface design and the Art. 6(3) consumer-law carve-out. Micro/small exemption (Art. 19) to be checked. EUR-Lex was not machine-readable in this session, so all DSA points need adviser confirmation. |
| UK marketplace consumer rules | Retailer is the trader; DrinksHarbour still responsible for its own advertising/listing accuracy (CAP Code applies to marketing). | Same, plus clear trader identity before contract. DMCC Act 2024 points not researched. Adviser. |
| Alcohol licence position | Sale takes place where alcohol is appropriated to the contract (England: Licensing Act 2003 s.190). The retailer's premises licence covers the sale in both flows. | Same, but DrinksHarbour must not appear to "sell", take payment into its own account, or select stock from a location the retailer is not licensed for. |
| Privacy | DrinksHarbour processes browse/listing data only. | DrinksHarbour processes order, address and age-check data, likely as processor for the retailer (or joint controller); needs a DPA per retailer and a transfer mechanism for Nigeria-based staff access. |

**Practical recommendation for the owner's decision log (not a legal conclusion):** (a) minimises platform-operator exposure but loses checkout control; (b) is the product the codebase supports today (retailer-owned channel/account snapshots) but carries reporting duties in the UK/EU and a real deemed-supplier risk in Switzerland. Choose per market after adviser review; do not assume one answer for all three.

## Cross-pilot blockers (summary)

1. No named pilot retailer or licence evidence in any market.
2. No international-transfer mechanism (IDTA/UK Addendum, EU SCCs, Swiss SCCs) for Nigeria-based staff access; Nigeria is not on the EU adequacy list.
3. Flow (a) vs (b) not signed off by a local adviser; flow (b) in Switzerland may make DrinksHarbour the VAT supplier.

## Research gaps (sources not machine-readable in this session)

EUR-Lex (DSA, 1169/2011, 2019/787, VAT Directive), fedlex.admin.ch (AlkG, LMG, LGV, DSV, OR), ICO pages, Paystack terms, D.Lgs. 32/2023 body text, Italian D.Lgs. 231/2017. Rows depending on them are marked "Needs local adviser/provider confirmation".
