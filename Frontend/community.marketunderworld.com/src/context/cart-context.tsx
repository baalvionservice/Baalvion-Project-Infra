"use client"

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { MARKET_UNDERWORLD_STORE_ID } from '@/lib/api/commerce';
import * as cartApi from '@/lib/api/cart';
import posthog from 'posthog-js';
import { useAuth } from './auth-context';

const CART_ID_KEY = 'mu_cart_id';

interface CartContextType {
  cart: cartApi.Cart | null;
  isLoading: boolean;
  itemCount: number;
  addItem: (item: { sku: string; name: string; price: number; quantity?: number; productId?: string | null; variantId?: string | null }) => Promise<void>;
  updateItemQuantity: (key: { variantId?: string | null; productId?: string | null }, quantity: number) => Promise<void>;
  removeItem: (key: { variantId?: string | null; productId?: string | null }) => Promise<void>;
  clear: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [cart, setCart] = useState<cartApi.Cart | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const syncedRef = useRef(false);
  const wasSignedIn = useRef(false);

  const ensureCart = useCallback(async (): Promise<cartApi.Cart> => {
    const storedId = typeof window !== 'undefined' ? window.localStorage.getItem(CART_ID_KEY) : null;
    if (storedId) {
      try {
        const existing = await cartApi.getCart(MARKET_UNDERWORLD_STORE_ID, storedId);
        setCart(existing);
        return existing;
      } catch {
        // Expired, deleted, or the guest session no longer verifies — fall through and start fresh.
      }
    }
    // Signed in on a new phone or computer: pick up the cart started elsewhere.
    const mine = await cartApi.getMyCart(MARKET_UNDERWORLD_STORE_ID).catch(() => null);
    if (mine) {
      window.localStorage.setItem(CART_ID_KEY, mine.id);
      setCart(mine);
      return mine;
    }
    const created = await cartApi.createCart(MARKET_UNDERWORLD_STORE_ID);
    if (typeof window !== 'undefined') window.localStorage.setItem(CART_ID_KEY, created.id);
    setCart(created);
    return created;
  }, []);

  useEffect(() => {
    let mounted = true;
    ensureCart().finally(() => {
      if (mounted) setIsLoading(false);
    });
    return () => { mounted = false; };
  }, [ensureCart]);

  // After signing in, one cart follows the shopper: what was added on this device before signing in
  // is merged into the cart they already had.
  useEffect(() => {
    if (!isAuthenticated || !cart || syncedRef.current) return;
    syncedRef.current = true;
    wasSignedIn.current = true;
    (async () => {
      const mine = await cartApi.getMyCart(MARKET_UNDERWORLD_STORE_ID);
      let next = cart;
      if (cart.userId == null) {
        const target = mine && mine.id !== cart.id ? mine.id : undefined;
        next = target && !cart.items.length ? mine! : await cartApi.claimCart(MARKET_UNDERWORLD_STORE_ID, cart.id, target);
      } else if (mine) {
        next = mine;
      }
      window.localStorage.setItem(CART_ID_KEY, next.id);
      setCart(next);
    })().catch(() => { syncedRef.current = false; });
  }, [isAuthenticated, cart]);

  // Signing out leaves nothing of that person's cart on the device.
  useEffect(() => {
    if (isAuthenticated || !wasSignedIn.current) return;
    wasSignedIn.current = false;
    syncedRef.current = false;
    window.localStorage.removeItem(CART_ID_KEY);
    setCart(null);
    ensureCart().catch(() => {});
  }, [isAuthenticated, ensureCart]);

  // Coming back to this tab shows what was added on another device in the meantime.
  useEffect(() => {
    if (!isAuthenticated) return;
    const refresh = () => {
      cartApi.getMyCart(MARKET_UNDERWORLD_STORE_ID)
        .then((mine) => { if (mine) { window.localStorage.setItem(CART_ID_KEY, mine.id); setCart(mine); } })
        .catch(() => {});
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [isAuthenticated]);

  const addItem: CartContextType['addItem'] = useCallback(async (item) => {
    const active = cart ?? await ensureCart();
    const updated = await cartApi.addCartItem(MARKET_UNDERWORLD_STORE_ID, active.id, {
      productId: item.productId ?? null,
      variantId: item.variantId ?? null,
      sku: item.sku,
      name: item.name,
      price: item.price,
      quantity: item.quantity ?? 1,
    });
    setCart(updated);
    try {
      posthog.capture('add_to_cart', {
        product_id: item.productId,
        variant_id: item.variantId,
        sku: item.sku,
        name: item.name,
        price: item.price,
        quantity: item.quantity ?? 1,
      });
    } catch { /* analytics must never break the cart */ }
  }, [cart, ensureCart]);

  const updateItemQuantity: CartContextType['updateItemQuantity'] = useCallback(async (key, quantity) => {
    if (!cart) return;
    const updated = await cartApi.updateCartItem(MARKET_UNDERWORLD_STORE_ID, cart.id, key, quantity);
    setCart(updated);
  }, [cart]);

  const removeItem: CartContextType['removeItem'] = useCallback(async (key) => {
    if (!cart) return;
    await cartApi.removeCartItem(MARKET_UNDERWORLD_STORE_ID, cart.id, key);
    const refreshed = await cartApi.getCart(MARKET_UNDERWORLD_STORE_ID, cart.id);
    setCart(refreshed);
  }, [cart]);

  const clear = useCallback(async () => {
    if (!cart) return;
    await cartApi.clearCart(MARKET_UNDERWORLD_STORE_ID, cart.id);
    const refreshed = await cartApi.getCart(MARKET_UNDERWORLD_STORE_ID, cart.id);
    setCart(refreshed);
  }, [cart]);

  const itemCount = (cart?.items ?? []).reduce((n, i) => n + i.quantity, 0);

  return (
    <CartContext.Provider value={{ cart, isLoading, itemCount, addItem, updateItemQuantity, removeItem, clear }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
