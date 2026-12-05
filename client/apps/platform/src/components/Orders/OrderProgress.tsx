'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import { STEPS } from './tracking-display';

/**
 * The five-step delivery timeline shared by the signed-in tracking page and
 * the guest status panel. Purely presentational; unknown statuses fall back
 * to the first step.
 */
export default function OrderProgress({ status }: { status: string }) {
  const statusLo = status?.toLowerCase() || 'pending';
  const currentIdx = STEPS.findIndex(s => s.key === statusLo);
  const idx = currentIdx >= 0 ? currentIdx : 0;

  return (
    <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-6">
      <h2 className="text-sm font-black text-stone-900 mb-6 flex items-center gap-2">
        <Icon.PiMapPinBold size={14} className="text-red-700" /> Delivery Progress
      </h2>
      <div className="flex items-start">
        {STEPS.map(({ key, label, sub, icon: Ic }, i) => {
          const done    = i <= idx;
          const current = i === idx;
          const isLast  = i === STEPS.length - 1;
          return (
            <React.Fragment key={key}>
              <div className="flex flex-col items-center flex-1 min-w-0">
                <div className={`w-11 h-11 rounded-full flex items-center justify-center border-2 transition-all ${
                  current ? 'bg-red-700 border-red-700 text-white shadow-lg shadow-red-200'
                  : done   ? 'bg-red-50 border-red-300 text-red-500'
                  :          'bg-stone-50 border-stone-200 text-stone-300'
                }`}>
                  {done && !current ? <Icon.PiCheckBold size={17} /> : <Ic size={17} />}
                </div>
                <p className={`mt-2 text-[10px] font-bold text-center leading-tight ${
                  current ? 'text-red-700' : done ? 'text-stone-700' : 'text-stone-300'
                }`}>{label}</p>
                <p className={`mt-0.5 text-[9px] text-center leading-tight hidden sm:block ${
                  current ? 'text-red-500' : done ? 'text-stone-400' : 'text-stone-200'
                }`}>{sub}</p>
                {current && (
                  <span className="mt-1.5 text-[9px] font-bold bg-red-100 text-red-600 px-2 py-0.5 rounded-full">Active</span>
                )}
              </div>
              {!isLast && (
                <div className={`flex-1 h-0.5 mt-5 mx-1 rounded-full ${i < idx ? 'bg-red-300' : 'bg-stone-200'}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
