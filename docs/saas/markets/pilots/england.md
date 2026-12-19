---
name: pilot-england
description: England (GBP) retailer-owned alcohol pilot - legal, tax, privacy and payment checklist with sources and status (draft research, no sign-off).
type: reference
updated: 2026-12-16
status: draft
---
# England pilot checklist (GBP)

> **Not legal advice; no legal sign-off.** Planning research from official sources read on 2026-12-16. "Verified (official source)" means the cited official page states the point; it is not a compliance certificate. No accounts were created and no one was contacted.

**Scope:** England only (not Wales, Scotland, Northern Ireland). Model per [README](./README.md): local licensed retailer, own stock, own payment account, retailer handles refunds, one retailer per order, DrinksHarbour flat software fee only, no unattended handover, no cross-border alcohol.

**Owner roles used:** Retailer DPS (designated premises supervisor), Retailer owner, DH Platform owner, DH Privacy owner, DH Finance owner, Local adviser (England solicitor / tax adviser).

## Checklist

| Item | Retailer responsibility | Platform responsibility | Status | Source | Owner role |
|---|---|---|---|---|---|
| E1 Premises licence for off-sales | Hold a council premises licence authorising supply of alcohol for consumption off the premises at the dispatch premises. | Only list stock tied to a licensed dispatch premises; store licence number, council and expiry as evidence. | Verified (official source) | [gov.uk Alcohol licensing](https://www.gov.uk/guidance/alcohol-licensing) | Retailer owner |
| E2 DPS + personal licence | Name a DPS holding a personal licence; every sale made or authorised by a personal licence holder. | Record DPS name/licence reference per premises; block publishing if missing or expired. | Verified (official source) | [Licensing Act 2003 s.19](https://www.legislation.gov.uk/ukpga/2003/17/section/19) | Retailer DPS |
| E3 Where the sale takes place | Ensure stock is appropriated to the order at the licensed premises. | Route each order to one licensed premises; never pick from unlicensed storage. | Verified (official source) | [Licensing Act 2003 s.190](https://www.legislation.gov.uk/ukpga/2003/17/section/190) (sale treated as taking place where alcohol is appropriated to the contract) | DH Platform owner |
| E4 Licensed hours and licence conditions (incl. delivery conditions) | Sell and dispatch only within the hours and conditions on its own licence. | Let retailer configure sale/dispatch windows per premises; block checkout outside them. | Needs local adviser/provider confirmation | Licence-specific; read each licence | Retailer DPS |
| E5 Pilot retailer identified with licence evidence | Provide licence, DPS, council and hours documents. | Hold evidence before activation. | Blocked | No retailer named ([foundation decisions](../2026-10-25-foundation-decisions.md)) | DH Platform owner |
| E6 Duty-paid sourcing, AWRS checks | Buy only duty-paid stock; when buying from wholesalers, check the wholesaler is HMRC-approved, repeat regularly, keep records. Licensed retailers not setting out to sell to businesses do not need AWRS approval. | No platform duty-suspended stock; optional field for retailer's AWRS check log. | Verified (official source) | [gov.uk AWRS](https://www.gov.uk/guidance/the-alcohol-wholesaler-registration-scheme-awrs) | Retailer owner |
| E7 B2B sales by retailer | If the retailer regularly sells to businesses it may need AWRS approval. | Pilot is B2C only; block business-resale orders. | Verified (official source) | [gov.uk AWRS](https://www.gov.uk/guidance/the-alcohol-wholesaler-registration-scheme-awrs) | Retailer owner |
| E8 Offence: sale to under-18 | Do not sell to under-18s; take reasonable steps (asking for evidence of age that would convince a reasonable person). | Age gate is not a defence on its own; product must support retailer's checks. | Verified (official source) | [Licensing Act 2003 s.146](https://www.legislation.gov.uk/ukpga/2003/17/section/146) | Retailer DPS |
| E9 Age verification policy (mandatory condition, applies to off-sales) | Adopt policy; anyone appearing under 18 (or higher age, e.g. 25 for Challenge 25) must show ID with photo, date of birth and hologram or UV feature before being served. | Show policy age (e.g. Challenge 25) at checkout; record retailer's policy. | Verified (official source) | [SI 2014/2440 Sch. para 3](https://www.legislation.gov.uk/uksi/2014/2440/made/data.html) | Retailer DPS |
| E10 Age check at online order | Decide online check method (date of birth is weak); document it in policy. | Provide date-of-birth capture plus optional ID check integration; never claim it satisfies the licence alone. | Needs local adviser/provider confirmation | Policy design; s.146 above | Local adviser |
| E11 Handover to adult, no unattended delivery, refuse if intoxicated/under-age | Driver applies Challenge 25 at the door; no safe-place/locker/neighbour; return refused orders. | Disable unattended options for alcohol; driver app ID-check step; record refusal outcome. Licensing Act s.151 (delivery to children) not read in this session. | Needs local adviser/provider confirmation | [s.146](https://www.legislation.gov.uk/ukpga/2003/17/section/146); s.151 to confirm | Retailer DPS |
| E12 Third-party couriers | If using a courier, ensure courier applies age check on behalf of the licence holder. | Only offer couriers with an adult-signature/age-check service. | Needs local adviser/provider confirmation | Courier terms | Retailer owner |
| E13 Advertising (CAP Code s.18) | Own marketing complies. | DH listings, ads and emails: no appeal to under-18s; people shown drinking must not be or seem under 25; no medium with >25% under-18 audience; no link to driving, confidence, sexual success. | Verified (official source) | [CAP Code s.18](https://www.asa.org.uk/type/non_broadcast/code_section/18.html) | DH Platform owner |
| E14 Irresponsible promotions / below cost of duty+VAT | Price above duty+VAT floor; no irresponsible promotions where conditions apply. | Block retailer discount configs that breach this. | Needs local adviser/provider confirmation | gov.uk page mentions the ban only in summary | Retailer DPS |
| E15 Exact-variant pre-contract food info (distance selling) | Supply mandatory particulars for the exact size/vintage sold. | Show particulars on product page before purchase; all particulars at delivery. | Verified (official source) | [Retained Reg 1169/2011 Art. 14](https://www.legislation.gov.uk/eur/2011/1169/article/14) | Retailer owner |
| E16 Alcohol-specific labels (ABV, allergens, spirits/wine rules) | Ensure label data per variant (ABV, allergens, wine/spirit rules). | Store per-variant ABV/allergen fields; no null ABV shown as blank. | Needs local adviser/provider confirmation | Food Information Regs 2014 / retained spirits/wine rules not read | Retailer owner |
| E17 Cancellation right (CCRs 2013) | Give 14-day cancellation info; exceptions: rapidly deteriorating goods, sealed hygiene goods once opened, and alcohol only where price agreed at contract, delivery after 30 days and value market-dependent (en primeur). Normal bottles are NOT excepted. | Checkout shows retailer's cancellation info; never present all alcohol as non-returnable. | Verified (official source) | [CCRs 2013 reg 28](https://www.legislation.gov.uk/uksi/2013/3134/regulation/28) | Retailer owner |
| E18 Refunds | Retailer issues refunds from its own account. | No platform-held funds; show refund status only. | Needs local adviser/provider confirmation | Provider terms | Retailer owner |
| E19 VAT 20% | Retailer charges and accounts for VAT. | Prices shown VAT-inclusive in GBP; no VAT calculation by DH beyond display. | Verified (official source) | [gov.uk VAT rates](https://www.gov.uk/vat-rates) (standard 20%; product rate not checked) | Retailer owner |
| E20 VAT on DH software fee | n/a | DH (Nigeria entity) charging a UK business a software fee: reverse charge / UK VAT registration question. | Needs local adviser/provider confirmation | Not researched | DH Finance owner |
| E21 Marketplace deemed supplier | n/a | HMRC rules cover overseas sellers; UK-established retailer selling UK stock not described as in scope; redirect-only excluded. | Verified (official source) | [gov.uk online marketplaces VAT](https://www.gov.uk/guidance/vat-and-overseas-goods-sold-to-customers-in-the-uk-using-online-marketplaces) | DH Finance owner |
| E22 UK digital platform reporting | Provide seller details if requested. | Flow (b) likely in scope (connects sellers and can calculate amounts paid); redirect/advertise-only excluded. De minimis: <30 goods sales and ≤€2,000. Register as reporting platform operator if in scope; non-UK operator routes to confirm. | Needs local adviser/provider confirmation | [gov.uk reporting rules](https://www.gov.uk/guidance/reporting-rules-for-digital-platforms) (test and exclusions verified; DH residence position unverified) | DH Finance owner |
| E23 UK GDPR roles and DPA | Retailer is controller for its customers. | DH likely processor; sign DPA per retailer; privacy notice names both. | Needs local adviser/provider confirmation | ICO site not readable in session | DH Privacy owner |
| E24 Nigeria-based staff access = restricted transfer | n/a | Nigeria has no UK adequacy (not on ICO list per search; page not read). Need IDTA or UK Addendum + transfer risk assessment, or no-access controls, before any staff access. | Blocked | ICO international transfers guidance (to read) | DH Privacy owner |
| E25 UK representative (Art. 27) | n/a | DH has no UK establishment; check whether a UK representative is required. | Needs local adviser/provider confirmation | Not researched | DH Privacy owner |
| E26 Payment provider: Stripe | Retailer opens its own account; disclose alcohol. | Do not sign up. Stripe's restricted list read: alcohol not listed for UK (listed only for CA, IN, ID, TH). Eligibility is still at Stripe's review. | Needs local adviser/provider confirmation | [Stripe restricted businesses](https://stripe.com/legal/restricted-businesses) | Retailer owner |
| E27 Payment provider: Adyen | Retailer applies; expect extra documents. | Do not sign up. Alcohol sales = Restricted (R) for merchants and platforms: "additional documentation prior to onboarding". | Verified (official source) | [Adyen restricted/prohibited list](https://www.adyen.com/legal/list-restricted-prohibited) | Retailer owner |
| E28 Payment provider: Paystack | n/a | Paystack terms page returned 403; UK merchant availability not confirmed. Do not plan on Paystack for UK retailer accounts. | Needs local adviser/provider confirmation | paystack.com/terms (unreadable) | DH Finance owner |
| E29 Checkout flow (a) vs (b) sign-off | Accept seller-of-record role in terms. | See README comparison; neither flow automatically exempt. | Blocked | [README](./README.md) | Local adviser |

## Status count

Verified (official source): 13 · Needs local adviser/provider confirmation: 13 · Blocked: 3

## Top blockers

1. **E5** no pilot retailer with premises licence, DPS and hours evidence.
2. **E24** no UK GDPR transfer mechanism for Nigeria-based staff access.
3. **E29** flow (a)/(b) not signed off; flow (b) likely triggers UK digital platform reporting (E22).

## Next actions (owner decisions, not done here)

Read Licensing Act s.151 and the section 182 guidance on deliveries; read ICO transfer guidance; confirm DH VAT on the software fee; collect licence evidence from a named retailer.
