'use client';

// "Inspect & Pay at Pickup" — POS till screen (P1–P8). Branch scope = the POS
// session's active shop; the server enforces it. Behind NEXT_PUBLIC_PICKUP_ENABLED.

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { routes } from '@/config/routes';
import POSNavHeader from '@/app/shared/point-of-sale/pos-nav-header';
import { useOnlineStatus } from '@/app/shared/point-of-sale/offline/use-online-status';
import { pickupApi } from './api';
import { messageForError } from './messages';
import { PickupDetail } from './pickup-detail';
import { PickupQueue } from './pickup-queue';
import { PickupScan } from './pickup-scan';
import { MessageCard, SecondaryButton } from './pickup-ui';
import type { PosReservation } from './types';
import { usePickupContext } from './use-pickup-context';

export default function PickupPage() {
  const { ctx, staffName, shopId } = usePickupContext();
  const online = useOnlineStatus();
  const [selected, setSelected] = useState<PosReservation | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<unknown>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Switching shop must never leave another branch's order on screen.
  useEffect(() => {
    setSelected(null);
    setOpenError(null);
  }, [shopId]);

  const openById = useCallback(
    async (id: string) => {
      if (!ctx) return;
      setOpening(true);
      setOpenError(null);
      try {
        setSelected(await pickupApi.getOrder(ctx, id));
      } catch (e) {
        setOpenError(e);
      } finally {
        setOpening(false);
      }
    },
    [ctx]
  );

  const back = useCallback(() => {
    setSelected(null);
    setRefreshKey((k) => k + 1);
  }, []);

  return (
    <div className="flex min-h-dvh min-w-0 flex-col bg-gray-50 lg:h-dvh lg:overflow-hidden">
      <POSNavHeader />
      {!ctx ? (
        <div className="p-6">
          <MessageCard
            message={{
              title: 'Sign in at the till',
              body: 'Pickup orders need a till sign-in for this shop.',
              tone: 'neutral',
            }}
          >
            <Link
              href={routes.pos.login}
              className="inline-flex min-h-12 items-center rounded-xl bg-[#b20202] px-4 font-semibold text-white"
            >
              Go to till sign-in
            </Link>
          </MessageCard>
        </div>
      ) : selected ? (
        <PickupDetail
          key={selected.id}
          ctx={ctx}
          online={online}
          staffName={staffName}
          reservation={selected}
          onReservation={setSelected}
          onBack={back}
        />
      ) : (
        <>
          <div className="border-b border-gray-200 bg-white p-3 sm:p-4">
            <div className="mb-3 flex items-center gap-3">
              <h1 className="text-lg font-bold text-gray-900">Pickup Orders</h1>
              {!online && (
                <span className="rounded-full bg-gray-200 px-2.5 py-1 text-xs font-semibold text-gray-700">
                  Offline
                </span>
              )}
            </div>
            <PickupScan ctx={ctx} online={online} onOpen={setSelected} />
            {opening && (
              <p className="mt-2 text-sm text-gray-600">Opening order…</p>
            )}
            {openError != null && (
              <div className="mt-3">
                <MessageCard message={messageForError(openError)}>
                  <SecondaryButton onClick={() => setOpenError(null)}>
                    Dismiss
                  </SecondaryButton>
                </MessageCard>
              </div>
            )}
          </div>
          <PickupQueue
            ctx={ctx}
            online={online}
            onOpen={(id) => void openById(id)}
            refreshKey={refreshKey}
          />
        </>
      )}
    </div>
  );
}
