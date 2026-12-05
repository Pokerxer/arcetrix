# GIG Logistics: API access request (draft)

Channel: giglogistics.com/contact-us. This is the target of the "Reach Out" button
on /developer. The form is a single "Tell us how" textarea with no name or email
fields, so the reply contact must be written into the message itself.
Alternative channel: info@giglogistics.com.

Status: DRAFT. Not sent.

---

Hello GIG Logistics team,

I'm writing from DrinksHarbour (drinksharbour.com), an online drinks marketplace
in Nigeria. We'd like to integrate GIGL delivery directly into our checkout through
your third-party API at thirdpartynode.theagilitysystems.com, and we need your help
getting set up.

We plan to:
- quote delivery at checkout with /price/v3,
- book shipments automatically after payment with /capture/preshipment,
- track waybills with /track/mobileShipment and show the status to customers.

Could you please help us with the following?
1. API access on a merchant account for the live server, and a test account on the
   dev server (dev-thirdpartynode.theagilitysystems.com).
2. Any merchant or e-commerce pricing and onboarding requirements.
3. Confirmation that you can carry sealed, packaged alcoholic beverages (wine and
   spirits) for an e-commerce merchant, and any packaging rules that apply.
4. What the unlabelled enum values mean: PickUpOptions (0/1), ShipmentType (0/1/4)
   and CustomerType (0/1).
5. Whether you offer webhooks or callbacks for shipment status changes, or whether
   we should poll the tracking endpoint.
6. Whether cash on delivery is available to API merchants, and how remittance works.

Please reply to: [NAME], [EMAIL], [PHONE]

Thank you,
[NAME]
DrinksHarbour
