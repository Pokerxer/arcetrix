---
name: pilot-italy-milan
description: Milan, Italy (EUR; Lombardy / Comune di Milano) retailer-owned alcohol pilot - legal, tax, privacy and payment checklist with sources and status (draft research, no sign-off).
type: reference
updated: 2026-12-16
status: draft
---
# Italy - Milan pilot checklist (EUR)

> **Not legal advice; no legal sign-off.** Planning research from official sources read on 2026-12-16. "Verified (official source)" means the cited official page states the point; it is not a compliance certificate. No accounts were created and no one was contacted.

**Scope:** Comune di Milano, Regione Lombardia. Model per [README](./README.md): local licensed retailer (e.g. esercizio di vicinato / enoteca), own stock, own payment account, retailer handles refunds, one retailer per order, DrinksHarbour flat software fee only, no unattended handover, no cross-border alcohol.

**Important source note:** Italy is consolidating tax law into *testi unici*. Normattiva shows DPR 633/1972 art. 16 (VAT rate) repealed by D.Lgs. 19 gennaio 2026 n. 10 with effect after 31-12-2026, and D.Lgs. 32/2023 (DAC7) art. 1 repealed by D.Lgs. 5 agosto 2026 n. 141 (testo unico adempimenti e accertamento, reported to apply from 2027-01-01). Re-check successor articles before any 2027 launch.

**Owner roles used:** Retailer titolare, DH Platform owner, DH Privacy owner, DH Finance owner, Local adviser (avvocato / commercialista).

## Checklist

| Item | Retailer responsibility | Platform responsibility | Status | Source | Owner role |
|---|---|---|---|---|---|
| I1 Retail shop authorisation (esercizio di vicinato) at dispatch premises | Hold SCIA/authorisation for food-and-drink retail at the premises in Milan (D.Lgs. 114/1998 + Lombardy regional rules). | Record SCIA protocol, settore merceologico, address. | Needs local adviser/provider confirmation | D.Lgs. 114/1998 art. 7 and L.R. Lombardia 6/2010 not read | Retailer titolare |
| I2 Online / distance selling SCIA | E-commerce sale requires SCIA declaring art. 5 requirements and the product sector. | Show only retailers with recorded e-commerce SCIA. | Verified (official source) | [D.Lgs. 114/1998 art. 18 c.3](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:1998-03-31;114~art18) (receiving office not stated) | Retailer titolare |
| I3 Food business registration (alimentare) | Register as food business operator per HACCP/Reg. 852/2004 via SUAP/ATS. | Record registration. | Needs local adviser/provider confirmation | Not read | Retailer titolare |
| I4 Pilot retailer identified with authorisation evidence | Provide SCIA, food registration, excise status, VAT number. | Hold evidence before activation. | Blocked | No retailer named ([foundation decisions](../2026-10-25-foundation-decisions.md)) | DH Platform owner |
| I5 Excise (accisa) position of retail outlet | TUA art. 29: retail outlets selling excisable alcohol may need denuncia/licenza fiscale (c.2, c.4) or, for products under contrassegno and beer, a single communication via SUAP (c.2-bis). Which applies to the pilot shop is unresolved. | Store excise status; no duty-suspended stock on platform. | Needs local adviser/provider confirmation | [TUA D.Lgs. 504/1995 art. 29](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:1995-10-26;504~art29) (vigente dal 5-4-2025) | Local adviser |
| I6 Duty-paid sourcing / contrassegno on spirits | Buy only duty-paid stock from authorised suppliers; spirits carry contrassegno fiscale where required. | No platform sourcing role. | Needs local adviser/provider confirmation | ADM guidance not read | Retailer titolare |
| I7 Sale to minors prohibited; ID request duty | Whoever sells alcohol must ask for an ID document at purchase unless majority is obvious; sale to under-18 = fine €250-1,000, repeat €500-2,000 + suspension. | Age gate and DOB capture; support ID check; never treat checkbox as sufficient. | Verified (official source) | [L. 125/2001 art. 14-ter](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2001-03-30;125~art14ter) | Retailer titolare |
| I8 How the ID duty applies to online orders and delivery | Agree with adviser whether check at order, at handover, or both. | Driver ID step at door; no unattended handover. | Needs local adviser/provider confirmation | art. 14-ter does not address distance sales | Local adviser |
| I9 Takeaway sale hours 24:00-06:00 | Esercizi di vicinato must stop takeaway alcohol sales 24:00-06:00 (except 31 Dec/1 Jan and 15/16 Aug nights). Whether this governs delivery orders is unconfirmed. | Default: block checkout and dispatch 24:00-06:00. | Verified (official source) | [D.L. 117/2007 art. 6 c.2-bis/2-ter](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legge:2007-08-03;117~art6) | Retailer titolare |
| I10 Public-area / vending sale 24:00-07:00 | Not applicable to shop delivery, but no vending/locker handover. | No locker or automated handover for alcohol. | Verified (official source) | [L. 125/2001 art. 14-bis](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2001-03-30;125~art14bis) | DH Platform owner |
| I11 Comune di Milano ordinances (movida zones, takeaway glass/hours) | Check current ordinanze for the dispatch zone. | Configurable local hour restrictions per premises. | Needs local adviser/provider confirmation | comune.milano.it not read | Retailer titolare |
| I12 Advertising limits (L. 125/2001 art. 13) | Own marketing compliant. | No ads in places mainly frequented by under-18s or aimed at minors; no therapeutic claims; no minors drinking; no positive portrayal of drinking; spirits broadcast ban 16:00-19:00. Fine amounts shown in lire on the page read; current amounts to confirm. | Verified (official source) | [L. 125/2001 art. 13](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2001-03-30;125~art13) | DH Platform owner |
| I13 Self-regulatory ad code (IAP) and AGCOM rules | Follow IAP code art. 22 (alcohol). | Same for DH-run campaigns. | Needs local adviser/provider confirmation | Not read | DH Platform owner |
| I14 Exact-variant pre-contract food info (distance selling) | Provide mandatory particulars per exact variant before purchase and at delivery. | Product page per variant. | Needs local adviser/provider confirmation | Reg. (EU) 1169/2011 art. 14 (EUR-Lex unreadable; same text verified in UK retained version) | Retailer titolare |
| I15 Italian language and national labelling sanctions | Label/online info in Italian (Reg. 1169/2011 art. 15; D.Lgs. 231/2017). | Italian product content per variant. | Needs local adviser/provider confirmation | Not read | Retailer titolare |
| I16 Spirits / wine specific labelling (Reg. 2019/787; wine ingredients/e-label) | Ensure variant data (category, ABV, allergens, wine ingredients/nutrition e-label where applicable). | Fields per variant. | Needs local adviser/provider confirmation | EUR-Lex unreadable | Retailer titolare |
| I17 Withdrawal right (Codice del Consumo) | 14-day withdrawal applies; exceptions: perishable goods, sealed hygiene goods opened, alcohol only if price fixed at contract, delivery after 30 days and value market-dependent. | Show retailer's withdrawal info; never declare alcohol non-returnable by default. | Verified (official source) | [D.Lgs. 206/2005 art. 59](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-09-06;206~art59) | Retailer titolare |
| I18 Pre-contract info and trader identity | Retailer identity, P.IVA, address, complaints, withdrawal form. | Show retailer as seller on every page/receipt (seller of record). | Needs local adviser/provider confirmation | Codice del Consumo artt. 49-51 not read | Local adviser |
| I19 VAT 22% | Retailer invoices/receipts (scontrino/documento commerciale) and accounts for IVA. | Display EUR VAT-inclusive prices. | Verified (official source) | [DPR 633/1972 art. 16](https://www.normattiva.it/uri-res/N2Ls?urn:nir:presidente.repubblica:decreto:1972-10-26;633~art16!vig=2026-12-16) (22%, version in force to 31-12-2026; successor testo unico from 2027) | Retailer titolare |
| I20 E-receipt / corrispettivi telematici for online sales | Transmit corrispettivi as required. | None, unless DH generates receipts. | Needs local adviser/provider confirmation | Not read | Retailer titolare |
| I21 VAT on DH software fee | n/a | Reverse charge on B2B service to an Italian business; check DH registration duties. | Needs local adviser/provider confirmation | Not researched | DH Finance owner |
| I22 EU deemed supplier (Art. 14a VAT Directive) | n/a | Expected not to apply to an Italian seller of Italian stock; confirm. | Needs local adviser/provider confirmation | EUR-Lex unreadable | DH Finance owner |
| I23 DAC7 platform reporting | Provide seller identification data on request. | Flow (b) likely reportable; non-EU operator must register in one Member State. Italian transposition being moved to D.Lgs. 141/2026. | Needs local adviser/provider confirmation | [D.Lgs. 32/2023 on Normattiva](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2023-03-01;32) (art. 1 shown repealed) | DH Finance owner |
| I24 EU DSA intermediary/platform duties | n/a | Trader traceability (Art. 30), notice and action, Art. 6(3) seller-impression risk, micro/small exemption (Art. 19). | Needs local adviser/provider confirmation | EUR-Lex unreadable; see [README](./README.md) | Local adviser |
| I25 GDPR roles, DPA, EU representative (Art. 27) | Retailer controller. | DH processor DPA; DH (non-EU) assess Art. 27 representative. | Needs local adviser/provider confirmation | Not read | DH Privacy owner |
| I26 Nigeria-based staff access = third-country transfer | n/a | Nigeria is not on the EU adequacy list; need SCCs + transfer impact assessment or access controls before any staff access. | Blocked | [EU adequacy decisions](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en) (Nigeria absent; verified) | DH Privacy owner |
| I27 Payment provider: Stripe | Retailer's own account; disclose alcohol. | Do not sign up. Alcohol not on Stripe's list for Italy (only CA, IN, ID, TH); still subject to review. | Needs local adviser/provider confirmation | [Stripe restricted businesses](https://stripe.com/legal/restricted-businesses) | Retailer titolare |
| I28 Payment provider: Adyen | Retailer applies; extra documents. | Do not sign up. Alcohol sales Restricted (R) for merchants and platforms. | Verified (official source) | [Adyen list](https://www.adyen.com/legal/list-restricted-prohibited) | Retailer titolare |
| I29 Payment provider: Paystack | n/a | Italian merchant availability not confirmed (terms page 403). | Needs local adviser/provider confirmation | paystack.com/terms (unreadable) | DH Finance owner |
| I30 Checkout flow (a) vs (b) sign-off | Accept seller-of-record role. | Neither flow automatically exempt. | Blocked | [README](./README.md) | Local adviser |

## Status count

Verified (official source): 8 · Needs local adviser/provider confirmation: 19 · Blocked: 3

## Top blockers

1. **I4** no pilot retailer with SCIA, food registration and excise-status evidence.
2. **I26** no GDPR transfer mechanism for Nigeria-based staff access (Nigeria not adequate).
3. **I30** flow (a)/(b) not signed off; DAC7 (I23) and DSA (I24) duties under (b) unconfirmed, with Italian DAC7 text moving to D.Lgs. 141/2026.

## Next actions (owner decisions, not done here)

Commission a Milan adviser on I1, I5, I8, I9 (delivery vs takeaway hours), I11; obtain readable EUR-Lex texts for DSA, 1169/2011 and 2019/787; confirm DAC7 successor article numbers effective 2027.
