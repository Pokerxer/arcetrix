export interface VendorSize {
  _id: string;
  size: string;
  colorName?: string;
  optionName?: string;
  imageScope?: 'variant' | 'color' | 'option';
  image?: { url: string; alt?: string } | null;
  displayName: string;
  stock: number;
  availableStock?: number;
  inStock?: boolean;
  availability: string;
  price: number;
  originalPrice: number;
  displayPrice: string;
  currencySymbol: string;
  /** ISO currency of `price` from the server pricing (default 'NGN'). Display conversion uses it. */
  currency?: string;
  discount?: { label?: string; percentage?: number; type?: string; value?: number; hasDiscount?: boolean } | null;
  volumeMl?: number;
  isDefault?: boolean;
  minOrderQuantity: number;
  maxOrderQuantity?: number;
  packUnitPrice?: number | null;
  packThreshold?: number | null;
  packSavingsPct?: number | null;
  packPlatformCostPrice?: number | null;
}
