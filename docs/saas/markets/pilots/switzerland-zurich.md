---
name: pilot-switzerland-zurich
description: Zurich, Switzerland (CHF; Canton and City of Zurich) retailer-owned alcohol pilot - legal, tax, privacy and payment checklist with sources and status (draft research, no sign-off).
type: reference
updated: 2026-12-16
status: draft
---
# Switzerland - Zurich pilot checklist (CHF)

> **Not legal advice; no legal sign-off.** Planning research from official sources read on 2026-12-16. "Verified (official source)" means the cited official page states the point; it is not a compliance certificate. No accounts were created and no one was contacted.

**Scope:** City of Zurich within Canton Zurich. Model per [README](./README.md): local licensed retailer, own stock, own payment account, retailer handles refunds, one retailer per order, DrinksHarbour flat software fee only, no unattended handover, no cross-border alcohol (no imports into CH by DH).

**Key risk:** Swiss VAT treats a platform that brings seller and buyer together to conclude a sale **on the platform** as the supplier (Art. 20a MWSTG). Flow (b) may make DrinksHarbour the VAT supplier. See S20.

**Owner roles used:** Retailer owner, DH Platform owner, DH Privacy owner, DH Finance owner, Local adviser (Swiss lawyer / Treuhänder).

## Checklist

| Item | Retailer responsibility | Platform responsibility | Status | Source | Owner role |
|---|---|---|---|---|---|
| S1 Federal retail permit for spirits (Kleinhandelsbewilligung), incl. online | Selling spirits in a shop or online requires a retail permit from the canton the trade is run from (Art. 41a AlkG). | Record permit; block spirits listings without it. | Verified (official source) | [BAZG Handel mit Spirituosen](https://www.bazg.admin.ch/de/handel-mit-spirituosen) | Retailer owner |
| S2 City of Zurich patent for take-away/online alcohol sales | "Patent für den Handel mit alkoholhaltigen Getränken im Klein- und Mittelverkauf" with or without spirits; one per sales location; issued by Stadtpolizei (Bewilligung Gastro); base fee CHF 165 + spirits levy. | Record patent variant (with/without spirits) per location; restrict spirits if "without". | Verified (official source) | [Stadt Zürich Getränkehandel mit Alkohol](https://www.stadt-zuerich.ch/de/stadtleben/veranstaltungen-und-bewilligungen/gastgewerbe/getraenkehandel-mit-alkohol.html) | Retailer owner |
| S3 Online shop must have company seat in City of Zurich | For online shops the Firmensitz and sales location must be in the City of Zurich. | Only onboard retailers meeting this. | Verified (official source) | Same Stadt Zürich page | Retailer owner |
| S4 Pilot retailer identified with patent evidence | Provide patent, seat, location, VAT number. | Hold evidence before activation. | Blocked | No retailer named ([foundation decisions](../2026-10-25-foundation-decisions.md)) | DH Platform owner |
| S5 Cantonal law (Gastgewerbegesetz LS 935.11) and other Zurich municipalities | Check cantonal rules if dispatching outside city limits. | Limit delivery area to the permit's scope until confirmed. | Needs local adviser/provider confirmation | zh.ch law text not read | Local adviser |
| S6 Spirits tax and duty-paid sourcing | Buy taxed stock from Swiss suppliers/importers. | No platform sourcing/import role. | Needs local adviser/provider confirmation | BAZG page read did not state tax mechanics/rate | Retailer owner |
| S7 Age limits 16 / 18 | No beer, wine, cider to under-16 (Art. 14 LMG); no spirits, spirit mixes, alcopops/aperitifs to under-18 (AlkG). Cantons/sellers may be stricter. | Per-variant age class (16 or 18); stricter retailer setting allowed. | Verified (official source) | [BAZG Spirituosen Handelsverbote](https://www.bazg.admin.ch/de/spirituosen-handelsverbote); [BLV Info 2025/2.1](https://www.blv.admin.ch/dam/de/sd-web/hLeSay3Vqy56/informationsschreiben-2025-2.1-de.pdf) | Retailer owner |
| S8 Effective online age-check system | Online sellers must have an effective age-check system; may check at registration, purchase or delivery, in-house or outsourced. Sufficient: ID copy, ID-number verification, third-party age check; at delivery own trained staff checking ID, pickup with ID check, courier "adult signature". NOT sufficient: credit-card assumption, "over 18" checkbox, entering date of birth, terms-only statement. | Do not rely on DOB/checkbox; offer ID-based check or enforce ID check at handover. | Verified (official source) | [BLV Info 2025/2.1](https://www.blv.admin.ch/dam/de/sd-web/hLeSay3Vqy56/informationsschreiben-2025-2.1-de.pdf) | DH Platform owner |
| S9 Point-of-sale minimum-age notice and separation from non-alcoholic drinks | Alcohol must be clearly distinguishable from non-alcoholic drinks online; show notice that supply to minors is prohibited with the minimum age (Art. 42 para 1-2, 44 LGV). | Badge and age notice on every alcohol listing and in cart. | Verified (official source) | [BLV Info 2025/2.1](https://www.blv.admin.ch/dam/de/sd-web/hLeSay3Vqy56/informationsschreiben-2025-2.1-de.pdf) | DH Platform owner |
| S10 Handover to adult; no unattended delivery | Driver checks ID; no safe-place/locker for alcohol. | Disable unattended options; refusal outcome recorded. | Needs local adviser/provider confirmation | Derived from S7/S8; no explicit unattended rule read | Retailer owner |
| S11 Sale hours / Zurich restrictions on delivery times | Follow any patent or police hour conditions. | Configurable hours per premises. | Needs local adviser/provider confirmation | Not read | Retailer owner |
| S12 Other AlkG trade bans for spirits (vending machines, discounts, gifts, below-cost) | Comply with Art. 41 bans. | No spirits promotions/free gifts in product. | Needs local adviser/provider confirmation | fedlex AlkG not readable; BAZG page summarised only | Local adviser |
| S13 Spirits advertising (Art. 42b AlkG) | Only product-related advertising for spirits; no lifestyle; all discounts or special offers prohibited. Beer/wine not covered by AlkG limits. | No spirits discount banners, coupons or lifestyle imagery; beer/wine separate rules. | Verified (official source) | [BAZG Werbung Spirituosen](https://www.bazg.admin.ch/de/werbung-spirituosen-alkoholgesetz-schweiz) | DH Platform owner |
| S14 Zurich cantonal ad restrictions for addictive substances | Check cantonal rules (e.g. public-ground posters). | Same for DH campaigns. | Needs local adviser/provider confirmation | zh.ch Richtlinien PDF not read | DH Platform owner |
| S15 Food labelling for exact variant (LIV distance selling, official language) | Mandatory info per variant before purchase; at least one official language. | Per-variant data in German. | Needs local adviser/provider confirmation | LIV (SR 817.022.16) not readable | Retailer owner |
| S16 Right of withdrawal | Switzerland has no general statutory withdrawal for online purchases (to confirm); state retailer's own return policy. | Display retailer's policy; do not import EU 14-day wording by default. | Needs local adviser/provider confirmation | OR not readable | Local adviser |
| S17 Price indication (PBV) and UWG e-commerce info duties | CHF price incl. VAT; identity and contact details. | Show retailer identity as seller. | Needs local adviser/provider confirmation | Not read | Retailer owner |
| S18 VAT 8.1% | Retailer charges Swiss VAT at the normal rate (alcohol presumed excluded from 2.6% food rate, to confirm). | CHF VAT-inclusive display. | Verified (official source) | [ESTV MWST-Steuersätze](https://www.estv.admin.ch/de/mwst-steuersaetze-schweiz) (8.1% verified; alcohol exclusion not stated on page) | Retailer owner |
| S19 VAT on DH software fee | n/a | Foreign service supplier to Swiss business: reverse charge (Bezugsteuer) vs DH registration. | Needs local adviser/provider confirmation | Not researched | DH Finance owner |
| S20 Platform deemed supplier (Art. 20a MWSTG, from 2025-01-01) | n/a | If the sale is concluded on DH's platform (flow b), DH may be treated as the supplier for VAT; page does not address domestic seller/domestic goods. Do not build flow (b) for CH until resolved. | Blocked | [ESTV Plattformbesteuerung](https://www.estv.admin.ch/de/mwst-anmeldung-plattformbesteuerung) (rule verified; application to pilot unresolved) | DH Finance owner |
| S21 Swiss platform reporting (DPI / OECD model rules) | n/a | Check whether Switzerland has enacted seller reporting and from when. | Needs local adviser/provider confirmation | Not researched | DH Finance owner |
| S22 nFADP roles and contracts | Retailer controller. | DH processor contract; privacy notice; Swiss representative check (Art. 14 FADP). | Needs local adviser/provider confirmation | fedlex not readable | DH Privacy owner |
| S23 Nigeria-based staff access = cross-border disclosure | n/a | Annex 1 DSV list not readable in session; assume Nigeria not adequate; need Swiss-adapted SCCs or access controls. | Blocked | [BJ adequacy page](https://www.bj.admin.ch/de/schweizerische-anerkennung-von-staaten-die-einen-angemessenen-datenschutz-gewaehrleisten) (table not rendered) | DH Privacy owner |
| S24 Payment provider: Stripe | Retailer's own account; disclose alcohol. | Do not sign up. Alcohol not on Stripe list for CH (only CA, IN, ID, TH); still subject to review. | Needs local adviser/provider confirmation | [Stripe restricted businesses](https://stripe.com/legal/restricted-businesses) | Retailer owner |
| S25 Payment provider: Adyen | Retailer applies; extra documents. | Do not sign up. Alcohol sales Restricted (R). | Verified (official source) | [Adyen list](https://www.adyen.com/legal/list-restricted-prohibited) | Retailer owner |
| S26 Payment provider: Paystack / TWINT | n/a | Paystack CH availability unconfirmed (terms page 403); TWINT acquiring for alcohol not researched. | Needs local adviser/provider confirmation | Not readable | DH Finance owner |
| S27 Checkout flow (a) vs (b) sign-off | Accept seller-of-record role. | Neither flow automatically exempt; (b) has VAT risk (S20). | Blocked | [README](./README.md) | Local adviser |

## Status count

Verified (official source): 9 · Needs local adviser/provider confirmation: 14 · Blocked: 4

## Top blockers

1. **S20/S27** flow (b) may make DrinksHarbour the Swiss VAT supplier under Art. 20a MWSTG; flow not signed off.
2. **S4** no pilot retailer holding a City of Zurich patent (with spirits) and a company seat in the City of Zurich (S2/S3).
3. **S23** no nFADP cross-border mechanism for Nigeria-based staff access.

## Next actions (owner decisions, not done here)

Ask a Swiss Treuhänder about Art. 20a for domestic sellers; obtain readable AlkG/LMG/LGV/LIV/DSV texts; confirm age-check vendor meeting BLV "sufficient" list.
