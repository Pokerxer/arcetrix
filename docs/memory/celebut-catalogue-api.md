# Celebut catalogue integration

The first integration contract is a restricted Nigeria catalogue feed. Activation
requires a dedicated credential digest and a DrinksHarbour-approved central
Product list. The API contract and activation steps live in
[the Celebut guide](../api/celebut-catalogue.md).

## DrinksHarbour activation

Set `CELEBUT_CATALOGUE_KEY_SHA256` to the lowercase SHA-256 digest of a dedicated
`dhc_` secret followed by 64 lowercase hex characters. Generate the secret
privately with `node -e "console.log('dhc_'+require('node:crypto').randomBytes(32).toString('hex'))"`.
Hash the full value, including the prefix, and place only the digest in the
server environment. Set `CELEBUT_CATALOGUE_PRODUCT_IDS` to the approved comma-separated
central Product IDs (1–250 distinct IDs). An absent or invalid setting disables
the feed. Deploy the server and check an authenticated list and detail request
before sharing the secret. Rotate by replacing the digest and redeploying.

Product description content follows the public product page. Each variant identifies one size offer and owns its unit price, pack threshold, discounted unit price and pack total.
