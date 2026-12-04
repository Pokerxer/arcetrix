import { cache } from 'react';
import type { Metadata } from 'next';
import OrderView from '@/app/shared/ecommerce/order/order-view';
import { metaObject } from '@/config/site.config';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { orderService, type Order } from '@/services/order.service';

type Props = { params: Promise<{ id: string }> };

// cache() keeps generateMetadata and the page render to a single round-trip.
const fetchOrder = cache(async (id: string): Promise<Order | null> => {
  try {
    const user = await getAuthenticatedUser();
    if (!user?.token) return null;
    return await orderService.getOrder(user.token, id);
  } catch {
    // OrderView renders the error state from a null order
    return null;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const order = await fetchOrder(id);
  return metaObject(order?.orderNumber ? `Order #${order.orderNumber}` : 'Order Details');
}

export default async function OrderDetailsPage({ params }: Props) {
  const id = (await params).id;

  // Fetch on the server — data arrives with the initial HTML, no client waterfall.
  // Next dedupes this against the identical call in generateMetadata.
  const order = await fetchOrder(id);

  return <OrderView key={id} orderId={id} initialOrder={order} />;
}
