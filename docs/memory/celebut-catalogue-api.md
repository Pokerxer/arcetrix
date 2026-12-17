# Celebut catalogue integration

The first integration contract is a restricted Nigeria catalogue feed. Activation
requires a dedicated credential digest. The API contract and activation steps live in
[the Celebut guide](../api/celebut-catalogue.md).

## DrinksHarbour activation

Set the production catalogue and order key digests as described in the API
guides, then deploy the backend. The feed uses published, public marketplace
beverages with orderable stock and current pricing from an eligible seller.
Product publication or stock changes are picked up automatically. Status
reads for existing orders remain independent of catalogue changes.

Product description content follows the public product page. Each variant identifies one size offer and owns its unit price, pack threshold, discounted unit price and pack total.
