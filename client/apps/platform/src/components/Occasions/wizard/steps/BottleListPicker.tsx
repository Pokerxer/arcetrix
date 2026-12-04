'use client';
import WeddingBottleList from '@/components/Weddings/WeddingBottleList';
import type { BottleListItem } from '@/lib/weddingBottleList';

/** Neutral-labelled wrapper so any occasion can mount the existing bottle-list picker. */
export default function BottleListPicker({ items, onChange }: { items: BottleListItem[]; onChange: (items: BottleListItem[]) => void }) {
  return <WeddingBottleList items={items} onChange={onChange} listLabel="occasion" />;
}
