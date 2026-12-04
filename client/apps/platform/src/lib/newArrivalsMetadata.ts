import { publicSiteOrigin } from '@/lib/publicSiteOrigin';
import { withSocialMetadata } from '@/lib/socialMetadata';

export const newArrivalsMetadata = withSocialMetadata({
  title: { absolute: 'New Drinks Arrivals in Nigeria | DrinksHarbour' },
  description: 'Browse recently added drinks on DrinksHarbour. Explore new wines, spirits and more, then check bottle sizes, seller prices and availability.',
  alternates: { canonical: `${publicSiteOrigin()}/new-arrivals` },
});
