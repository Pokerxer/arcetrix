import CommerceQueue from '@/app/shared/business-operations/commerce-queue';
export const metadata = { title: 'Business orders' };
export default function Page() {
  return <CommerceQueue orders />;
}
