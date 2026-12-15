'use client';

// Camera fallback for P3. Reuses the kiosk's html5-qrcode lifecycle
// (`startScannerSession` → `stopScannerSafely`), because html5-qrcode's stop()
// throws synchronously for a scanner that never reached SCANNING. Decodes
// arrive once per frame; the parent's lookup gate drops the repeats and
// `isBusy` drops frames while a lookup is in flight.

import { useEffect, useRef } from 'react';
import { startScannerSession } from '@/app/shared/employees/kiosk-scanner-utils';

const CONTAINER_ID = 'pickup-camera-scan';

export function PickupCamera({
  onDecode,
  onUnavailable,
  isBusy,
}: {
  onDecode: (text: string) => void;
  onUnavailable: () => void;
  isBusy: () => boolean;
}) {
  const decodeRef = useRef(onDecode);
  const unavailableRef = useRef(onUnavailable);
  const busyRef = useRef(isBusy);
  decodeRef.current = onDecode;
  unavailableRef.current = onUnavailable;
  busyRef.current = isBusy;

  useEffect(() => {
    const session = startScannerSession({
      createScanner: async () => {
        const mod = await import('html5-qrcode');
        return new mod.Html5Qrcode(CONTAINER_ID, {
          verbose: false,
          formatsToSupport: [mod.Html5QrcodeSupportedFormats.QR_CODE],
        });
      },
      listCameras: async () => {
        const mod = await import('html5-qrcode');
        return mod.Html5Qrcode.getCameras();
      },
      config: { fps: 8, qrbox: { width: 240, height: 240 }, aspectRatio: 1.0 },
      onDecode: (text) => decodeRef.current(text),
      onUnavailable: () => unavailableRef.current(),
      isBusy: () => busyRef.current(),
    });
    return () => {
      void session.dispose();
    };
  }, []);

  return (
    <div className="mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-3xl border-4 border-slate-800 bg-black">
      <div
        id={CONTAINER_ID}
        className="h-full w-full [&>video]:h-full [&>video]:w-full [&>video]:object-cover"
      />
    </div>
  );
}
