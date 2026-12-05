'use client';

/**
 * Delivery-option selection for marketplace checkout.
 *
 * Renders the delivery options the server quoted (POST
 * /api/shipping/estimate?checkout=true returns an `options` array) as a
 * choice: doorstep delivery vs park collection, each with its own fee and
 * arrival window.
 *
 * Park pickup is DATA-GATED by the server: an option is only selectable when
 * its quote says `checkoutAvailable` and carries confirmed pickup points.
 * Until ops confirms carrier pickup locations (see
 * server/data/interstate-rates.js), pickup renders as an informational
 * estimate row — never a disabled control (audit item 10: an option the
 * customer can see but not finish is a broken attempt waiting to happen) —
 * and becomes a real choice the moment the data lands, with no code change.
 *
 * The fee shown here is display-only: the server re-prices the chosen option
 * from the parcel weight model when the order is written and again before
 * any charge (services/delivery/checkoutParcel.service.js).
 */

import React from 'react';
import {
  PiHouseBold,
  PiPackageBold,
  PiMapPinBold,
  PiCheckCircleBold,
} from 'react-icons/pi';

export type DeliveryOptionType = 'doorstep' | 'pickup';

export interface DeliveryOptionPoint {
  name: string;
}

export interface DeliveryOptionQuote {
  type: DeliveryOptionType;
  label: string;
  currency: string;
  fee: number;
  daysMin: number;
  daysMax: number;
  eta: string;
  checkoutAvailable: boolean;
  points: string[];
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);

const etaCopy = (option: DeliveryOptionQuote) =>
  option.daysMin === option.daysMax
    ? `Arrives in ${option.daysMin} day${option.daysMin === 1 ? '' : 's'}`
    : `Arrives in ${option.daysMin}–${option.daysMax} days`;

interface Props {
  options?: DeliveryOptionQuote[];
  selected: DeliveryOptionType;
  pickupPoint: string;
  onSelect: (type: DeliveryOptionType) => void;
  onPickPoint: (point: string) => void;
}

const DeliveryOptionPicker: React.FC<Props> = ({ options, selected, pickupPoint, onSelect, onPickPoint }) => {
  if (!options?.length) return null;

  return (
    <div className="mt-3 space-y-2" data-testid="delivery-option-picker">
      {options.map((option) => {
        const isDoorstep = option.type === 'doorstep';
        const selectable = isDoorstep || option.checkoutAvailable;
        const isSelected = selected === option.type;
        if (!selectable) {
          // Estimate-only: informative, not a control. The server refuses to
          // price this option until the rate table confirms pickup points.
          return (
            <div key={option.type} className="flex items-start gap-2.5 rounded-xl border border-dashed border-gray-200 bg-gray-50/60 px-3.5 py-3">
              <PiPackageBold size={18} className="text-gray-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-500">{option.label} — {fmt(option.fee)}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {etaCopy(option)} · Estimate only — collection isn&apos;t available for online payment yet.
                </p>
              </div>
            </div>
          );
        }
        return (
          <div key={option.type}>
            <label
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 cursor-pointer transition-all ${
                isSelected ? 'border-red-400 bg-red-50/60' : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <input
                type="radio"
                name="delivery-option"
                className="sr-only"
                checked={isSelected}
                onChange={() => onSelect(option.type)}
              />
              {isDoorstep
                ? <PiHouseBold size={18} className={isSelected ? 'text-red-600 flex-shrink-0 mt-0.5' : 'text-gray-400 flex-shrink-0 mt-0.5'} />
                : <PiPackageBold size={18} className={isSelected ? 'text-red-600 flex-shrink-0 mt-0.5' : 'text-gray-400 flex-shrink-0 mt-0.5'} />}
              <span className="flex-1 min-w-0">
                <span className={`text-sm font-bold ${isSelected ? 'text-red-800' : 'text-gray-800'}`}>
                  {option.label} — {option.fee === 0 ? 'Free' : fmt(option.fee)}
                </span>
                <span className={`block text-xs mt-0.5 ${isSelected ? 'text-red-600' : 'text-gray-500'}`}>{etaCopy(option)}</span>
              </span>
              {isSelected && <PiCheckCircleBold size={16} className="text-red-600 flex-shrink-0 mt-0.5" />}
            </label>
            {/* Pickup points: required for a pickup order; the server verifies
                the chosen point against the quote before any charge. */}
            {option.type === 'pickup' && isSelected && option.points.length > 0 && (
              <div className="mt-2 ml-1">
                <label className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
                  <PiMapPinBold size={12} /> Collection point
                </label>
                <select
                  className="w-full px-3 py-2.5 border border-gray-200 bg-gray-50 rounded-xl text-sm outline-none focus:bg-white focus:border-red-400 focus:ring-2 focus:ring-red-100"
                  value={pickupPoint}
                  onChange={(e) => onPickPoint(e.target.value)}
                >
                  <option value="">Select a pickup point</option>
                  {option.points.map((point) => (
                    <option key={point} value={point}>{point}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default DeliveryOptionPicker;
