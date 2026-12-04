'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PiShoppingCartSimpleFill } from 'react-icons/pi';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useModalCartContext } from '@/context/ModalCartContext';
import { cartReminderSummary } from './home-engagement';

// Lead-in for the homepage "Recommended For You" section. Auth and cart live in
// localStorage, so nothing renders until after mount: server HTML and the first
// client render are identical (no hydration mismatch). First-time visitors with
// an empty cart see the section exactly as before.
export default function WelcomeBackIntro() {
  const [mounted, setMounted] = useState(false);
  const { isAuthenticated, user } = useAuth();
  const { cartState } = useCart();
  const { openModalCart } = useModalCartContext();
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const reminder = cartReminderSummary(cartState.cartArray);
  if (!isAuthenticated && !reminder) return null;
  const name = isAuthenticated ? String(user?.firstName || '').trim() : '';

  return (
    <div className="mb-5">
      <p className="text-lg font-bold text-gray-900 md:text-xl">
        Welcome back{name ? `, ${name}` : ''} — pick up where you left off
      </p>
      {reminder && (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-red-100 bg-red-50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-red-600">
              <PiShoppingCartSimpleFill aria-hidden="true" className="h-5 w-5" />
            </span>
            <p className="min-w-0 text-sm text-gray-800">
              <span className="font-semibold">
                {reminder.count} {reminder.count === 1 ? 'item' : 'items'} in your cart
              </span>
              <span className="block truncate text-gray-600">{reminder.text}</span>
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={openModalCart}
              className="min-h-10 flex-1 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-800 hover:bg-gray-50 sm:flex-none"
            >
              View cart
            </button>
            <Link
              href="/checkout"
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 sm:flex-none"
            >
              Checkout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
