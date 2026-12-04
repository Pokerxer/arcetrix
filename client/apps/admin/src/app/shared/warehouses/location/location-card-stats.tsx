import type { LocationSummary } from '@/services/location-summary.service';

// Units / registers / staff row on a Shops & Locations card. Large unit
// counts go compact (38.4K) so they fit the narrow stat box.
const units = (value: number) => value >= 10_000
  ? new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
  : value.toLocaleString('en-NG');
export default function LocationCardStats({ summary }: { summary?: LocationSummary }) {
  const stats = [
    { label: 'Units on hand', short: 'Units', value: summary && units(summary.units) },
    { label: 'POS registers', short: 'Registers', value: summary && String(summary.registers.length) },
    { label: 'Staff assigned', short: 'Staff', value: summary && String(summary.staffCount) },
  ];
  return (
    <div className="mb-5 grid grid-cols-3 gap-2">
      {stats.map(stat => (
        <div key={stat.label} className="rounded-lg bg-gray-50 px-3 py-2" title={summary ? `${stat.label}: ${stat.label === 'Units on hand' ? summary.units.toLocaleString('en-NG') : stat.value}` : stat.label}>
          <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400">{stat.short}</p>
          <p aria-label={stat.label} className="mt-0.5 truncate text-base font-bold tabular-nums text-gray-900">{stat.value ?? '—'}</p>
        </div>
      ))}
    </div>
  );
}
