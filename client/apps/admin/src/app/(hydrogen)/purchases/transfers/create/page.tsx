'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import PurchasesNavHeader from '@/app/shared/purchases/purchases-nav-header';
import StockTransferCreate from '@/app/shared/purchases/stock-transfer-create';

function CreateTransferForm() {
  const sellFrom = useSearchParams().get('sellFrom');
  return <StockTransferCreate saleSourceId={sellFrom || undefined} />;
}

export default function CreateStockTransferPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <PurchasesNavHeader />
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Suspense>
          <CreateTransferForm />
        </Suspense>
      </main>
    </div>
  );
}
