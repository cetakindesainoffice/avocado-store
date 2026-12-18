'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export interface CartLine {
  product_id: string;
  qty: number;
}

interface CartContextValue {
  items: CartLine[];
  loaded: boolean;
  totalCount: number;
  add: (productId: string, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const CART_KEY = 'avocadoid:v1:cart';
const CartContext = createContext<CartContextValue | null>(null);

function readCart(): CartLine[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const result: CartLine[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const productId = (entry as { product_id?: unknown }).product_id;
      const qty = (entry as { qty?: unknown }).qty;
      if (
        typeof productId === 'string' &&
        typeof qty === 'number' &&
        Number.isInteger(qty) &&
        qty > 0
      ) {
        result.push({ product_id: productId, qty });
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setItems(readCart());
    setLoaded(true);
    const handleStorage = (event: StorageEvent) => {
      if (event.key === CART_KEY || event.key === null) {
        setItems(readCart());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (items.length === 0) {
        window.localStorage.removeItem(CART_KEY);
      } else {
        window.localStorage.setItem(CART_KEY, JSON.stringify(items));
      }
    } catch {
      // Kuota penuh: keranjang tetap berjalan di memori.
    }
  }, [items, loaded]);

  const add = useCallback((productId: string, qty: number = 1) => {
    const safeQty = Math.max(1, Math.floor(qty));
    setItems((previous) => {
      const existing = previous.find((line) => line.product_id === productId);
      if (existing) {
        return previous.map((line) =>
          line.product_id === productId
            ? { ...line, qty: line.qty + safeQty }
            : line,
        );
      }
      return [...previous, { product_id: productId, qty: safeQty }];
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    const safeQty = Math.floor(qty);
    setItems((previous) => {
      if (!Number.isFinite(safeQty) || safeQty <= 0) {
        return previous.filter((line) => line.product_id !== productId);
      }
      return previous.map((line) =>
        line.product_id === productId ? { ...line, qty: safeQty } : line,
      );
    });
  }, []);

  const remove = useCallback((productId: string) => {
    setItems((previous) =>
      previous.filter((line) => line.product_id !== productId),
    );
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      loaded,
      totalCount: items.reduce((sum, line) => sum + line.qty, 0),
      add,
      setQty,
      remove,
      clear,
    }),
    [items, loaded, add, setQty, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart harus digunakan di dalam CartProvider.');
  return ctx;
}
