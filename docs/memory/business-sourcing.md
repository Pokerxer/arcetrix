# DrinksHarbour Business sourcing

Internal BusinessSourcing records key on business request and line. Keep supplier identities, availability confirmations, quoted costs, allocations, and margins behind platform-admin authorization. Do not send internal references, costs, margins, or notes in customer request and quotation projections. Supplier allocations are proposals validated against confirmed external quotes or observed marketplace warehouse availability. They do not create inventory reservations or purchase orders.

Platform external suppliers live outside tenant-owned Vendors. Existing PurchaseOrders need a real tenant warehouse and SubProducts, so link supplier POs only when those identities are known. Apply supplier alternative naming to customer-facing quote approval and source records. Pricing calculates in kobo and marks below-margin proposals requiring a reason from a platform super-admin.

Sourcing mutations compare and increment the procurement request revision in the same transaction as the line save. Quotation issuance serializes with sourcing through that revision.

The admin workspace can preview a draft through the same availability and allocation checks used for saves. Preview does not write a line or advance the request revision. Pricing reports the lowest unit price that meets the target margin at the entered discount, using the same rounding as the saved totals. A null version identifies a draft for a line that has never been saved.

New lines with a comparable marketplace match are prefilled with a draft allocation. The recommender maximizes quantity coverage, then minimizes platform acquisition cost across eligible tenant warehouses using quantity-triggered pack rates. For case, carton, crate and pack requests, convert warehouse stock and prices using the matched size's configured pack count. Ambiguous variants and pack counts require manual review. The selection is a stock observation and remains a draft until staff save. Preview and save recheck stock and the canonical platform cost.

The sourcing editor shows physical unit quantity and price, while saved quote quantities and prices remain in the customer's requested units. Marketplace vendor options calculate the platform rate at the warehouse's allocated quantity. Selling markup uses the weighted allocated platform cost per physical unit, or an entered manual cost if there is no allocation. It rounds the physical unit price in kobo before converting to the per-pack quotation price. A manual cost alone does not create a supplier allocation.

Staff can search the catalogue from each editable sourcing line by name, SKU or barcode and choose a vendor for that product. Vendor options show size, packaging, pack count, platform cost per physical unit and warehouse coverage. A linked request keeps its original product identity. An unlinked line can be matched to an exact catalogue name, and a different product requires buyer permission for alternatives. The sourcing offer carries the selected product ID, and preview/save derive the substitution name and verify the product, tenant listing, size, warehouse and canonical price.

The order line header provides Save and a supplier and pricing settings control. Open settings to edit external supplier offers, review allocations or preview margin. The default line view focuses on the product, vendor, quantities and prices.

Product search resets the vendor picker until staff choose a vendor or manual sourcing. Listings with no usable offer are visible as disabled choices. The buyer catalogue records the container when a size identifies it. Sourcing also resolves the older catalogue bottle default for explicitly named cans and kegs.

Outer packaging such as `pack-6` describes the vendor's pack and does not reject a bottle line for the same size. Source availability and pricing remain in the customer's requested units, while the editor shows the vendor pack count alongside them.

The vendor dropdown uses the app's anchored listbox pattern. It groups offers by vendor, shows variant and packaging beside the platform cost per unit, and gives availability its own label. The selected vendor and size stay visible when the dropdown closes.

If the buyer allows alternatives, staff can search for a substitute product and select its size from the vendor dropdown. The supplier and pack must support the requested quantity and unit. Marketplace sourcing stores the catalogue replacement name and size, and the quotation carries those values for buyer approval.

A single selected pack-based vendor exposes an editable physical unit quantity. Packs convert using that vendor's pack size, and applying a changed quantity rechecks the selected warehouse and recalculates its pricing tier. Pack requests keep whole packs in the saved allocation, while requests placed in individual units can adjust by one unit.

Replacement product search uses the app's combobox pattern. Choosing a result keeps input focus stable through pointer selection and supports selecting with the arrow keys and Enter before the vendor and size step.

Pack size can be overridden on a sourcing line. For pack-denominated requests the override changes physical units per requested pack and is reflected in the customer quotation. For individual-unit requests it changes the pack grouping. The vendor's stock units and quantity-based pricing thresholds continue to come from its listing.

Prepare quotations as staff-only saved drafts. The shared platform document dialog renders the chosen quotation template and sends that PDF to the saved customer email or WhatsApp number. Sending publishes the same version, and a failed delivery can be retried from quotation history. An edited request or sourcing allocation after drafting requires a new draft.
