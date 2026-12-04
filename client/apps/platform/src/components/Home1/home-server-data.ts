import { cache } from 'react';
import { fetchFlashSaleProducts } from './flash-sale-data';

// Per-request memo of the homepage sale list, shared by the sale section and
// the "More deals" continuation (which drops products already shown above).
// React `cache` scopes it to one server render, so prices are never reused
// across requests.
export const getHomeSaleProducts = cache((apiUrl: string) => fetchFlashSaleProducts(apiUrl, null, false));
