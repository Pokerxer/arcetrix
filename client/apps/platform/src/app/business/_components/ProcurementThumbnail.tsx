'use client';

import { useState } from 'react';
import Image from 'next/image';
import { PiImage } from 'react-icons/pi';

export default function ProcurementThumbnail({ src, name, variant = 'line' }: { src?: string; name: string; variant?: 'line' | 'compact' | 'catalogue' }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const validSrc = src && (/^https:\/\//i.test(src) || /^\/(?![\/\\])/.test(src));

  const compact = variant === 'compact';
  const catalogue = variant === 'catalogue';
  const frame = catalogue
    ? 'h-36 w-full bg-zinc-50 min-[400px]:h-40 sm:h-56'
    : `rounded-xl border border-gray-100 bg-white ${compact ? 'size-12' : 'size-16 min-[380px]:size-20 sm:size-24'}`;

  return <div className={`relative grid shrink-0 place-items-center overflow-hidden ${frame}`}>
    {validSrc && failedSrc !== src ? <Image
      src={src} alt={name} fill unoptimized sizes={catalogue ? '(min-width: 1024px) 300px, (min-width: 640px) 45vw, 50vw' : compact ? '48px' : '(min-width: 640px) 96px, (min-width: 380px) 80px, 64px'}
      className={catalogue ? "object-contain p-2" : "object-contain p-1.5"} onError={() => setFailedSrc(src)}
    /> : <PiImage role="img" aria-label="No product image available" className={catalogue ? "size-12 text-zinc-300" : "size-6 text-gray-400"} />}
  </div>;
}
