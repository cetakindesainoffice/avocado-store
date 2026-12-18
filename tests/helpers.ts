import { expect } from 'vitest';
import { DomainError } from '@/lib/domain/errors';
import {
  createEmptyDatabase,
  createOrder,
  createProduct,
} from '@/lib/domain/operations';
import type {
  CreateOrderItemInput,
  Database,
  FulfillmentType,
  PaymentMethod,
  Product,
} from '@/lib/domain/types';
import { addStockBatch } from '@/lib/domain/operations';

export const TODAY = '2026-06-15';
export const NOW = new Date('2026-06-15T03:00:00.000Z'); // 10:00 WIB

export interface Fixture {
  db: Database;
  fresh: Product;
  frozen: Product;
  now: Date;
  today: string;
}

export function createBase(
  today: string = TODAY,
  now: Date = new Date(`${today}T03:00:00.000Z`),
): Fixture {
  let db = createEmptyDatabase(now);
  const freshResult = createProduct(
    db,
    { name: 'Alpukat Segar', category: 'FRESH_KG', price: 30_000 },
    now,
  );
  db = freshResult.db;
  const frozenResult = createProduct(
    db,
    { name: 'Alpukat Frozen 500 g', category: 'FROZEN_500G', price: 22_000 },
    now,
  );
  db = frozenResult.db;
  return {
    db,
    fresh: freshResult.product,
    frozen: frozenResult.product,
    now,
    today,
  };
}

export function addBatch(
  fx: Fixture,
  productId: string,
  qty: number,
  unitCost: number,
  expiry: string,
  batchCode: string,
  opts: { received?: string; now?: Date; today?: string } = {},
) {
  const result = addStockBatch(
    fx.db,
    {
      product_id: productId,
      qty,
      unit_cost: unitCost,
      received_date: opts.received ?? fx.today,
      expiry_date: expiry,
      batch_code: batchCode,
    },
    opts.now ?? fx.now,
    opts.today ?? fx.today,
  );
  fx.db = result.db;
  return result;
}

export interface OrderOptions {
  name?: string;
  contact?: string;
  fulfillment?: FulfillmentType;
  notes?: string | null;
  method?: PaymentMethod;
  proof?: string | null;
  now?: Date;
  today?: string;
}

export function placeOrder(
  fx: Fixture,
  items: CreateOrderItemInput[],
  opts: OrderOptions = {},
) {
  const result = createOrder(
    fx.db,
    {
      customer_name: opts.name ?? 'Pelanggan Uji',
      customer_contact: opts.contact ?? '08123456789',
      fulfillment_type: opts.fulfillment ?? 'PICKUP',
      notes: opts.notes ?? null,
      payment_method: opts.method ?? 'CASH_AT_STORE',
      payment_proof_url_or_data: opts.proof ?? null,
      items,
    },
    opts.now ?? fx.now,
    opts.today ?? fx.today,
  );
  fx.db = result.db;
  return result;
}

export function expectDomainError(fn: () => unknown, message?: RegExp) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    if (message) expect((error as Error).message).toMatch(message);
    return;
  }
  throw new Error('Fungsi seharusnya melempar DomainError.');
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
