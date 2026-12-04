# POS size barcode

POS scans resolve against the current shop's catalogue and add the matched
size through the existing POS cart callback. The offline cache needs the
size barcode in addition to its SKU. The shared ReceiptPaper owns the
branding line for both checkout slips and order history reprints.

Barcode lookup is exact and preserves leading zeroes and case. An exact barcode
wins over a SKU. With focus in product search, an Enter-terminated scan adds
one unit and clears the search. POS scan capture skips unrelated form fields
and the payment view. Cached terminals need to refresh online once to acquire
barcode data that older snapshots omitted.
