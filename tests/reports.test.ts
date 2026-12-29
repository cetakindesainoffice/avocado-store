import { describe, expect, it } from 'vitest';
import { addDays } from '@/lib/domain/dates';
import {
  cancelOrder,
  confirmOrder,
  convertToFrozen,
  createOrder,
  logWaste,
  updateProduct,
} from '@/lib/domain/operations';
import { buildDashboard, buildReport } from '@/lib/domain/reports';
import type {
  CreateOrderItemInput,
  Database,
  FulfillmentType,
  PaymentMethod,
  Report,
} from '@/lib/domain/types';
import {
  NOW,
  TODAY,
  addBatch,
  createBase,
  type Fixture,
} from './helpers';

const ACTUAL_TODAY = '2026-06-15';

function confirmAt(
  fx: Fixture,
  items: CreateOrderItemInput[],
  confirmedAt: string,
  opts: {
    createdAt?: string;
    name?: string;
    method?: PaymentMethod;
    proof?: string | null;
    fulfillment?: FulfillmentType;
  } = {},
) {
  const confirmedDate = new Date(confirmedAt);
  const createdDate = opts.createdAt
    ? new Date(opts.createdAt)
    : new Date(confirmedDate.getTime() - 60 * 60 * 1000);
  const created = createOrder(
    fx.db,
    {
      customer_name: opts.name ?? 'Pelanggan',
      customer_contact: '0812-0000',
      fulfillment_type: opts.fulfillment ?? 'PICKUP',
      notes: null,
      payment_method: opts.method ?? 'CASH_AT_STORE',
      payment_proof_url_or_data: opts.proof ?? null,
      items,
    },
    createdDate,
    ACTUAL_TODAY,
  );
  fx.db = created.db;
  const confirmed = confirmOrder(
    fx.db,
    created.order.id,
    confirmedDate,
    ACTUAL_TODAY,
  );
  fx.db = confirmed.db;
  return confirmed.order;
}

function findBatch(db: Database, code: string) {
  const batch = db.stock_batches.find((b) => b.batch_code === code);
  if (!batch) throw new Error(`Batch ${code} tidak ditemukan`);
  return batch;
}

/**
 * Skenario laporan lengkap dengan pesanan lintas batas hari/bulan/tahun WIB.
 * Semua stok awal cukup besar (100 kg segar, 100 pack frozen).
 */
function buildScenario() {
  const fx = createBase(ACTUAL_TODAY, NOW);
  addBatch(fx, fx.fresh.id, 100, 20_000, '2027-06-01', 'FR-MAIN', {
    received: '2025-12-01',
  });
  addBatch(fx, fx.frozen.id, 100, 9_000, '2027-06-01', 'FZ-MAIN', {
    received: '2025-12-01',
  });
  const freshId = fx.fresh.id;
  const frozenId = fx.frozen.id;

  // A: 2025-12-31 23:59:59 WIB → hanya tahun 2025.
  confirmAt(fx, [{ product_id: freshId, qty: 1 }], '2025-12-31T16:59:59.000Z', {
    name: 'A',
  });
  // B: 2026-01-01 00:00:00 WIB → 1 Januari 2026.
  confirmAt(
    fx,
    [
      { product_id: freshId, qty: 2 },
      { product_id: frozenId, qty: 1 },
    ],
    '2025-12-31T17:00:00.000Z',
    { name: 'B' },
  );
  // C: 2026-02-28 23:59:59.999 WIB → Februari 2026.
  confirmAt(fx, [{ product_id: freshId, qty: 2 }], '2026-02-28T16:59:59.999Z', {
    name: 'C',
  });
  // D: 2026-03-01 00:00:00 WIB → Maret 2026 (bukan Februari).
  confirmAt(fx, [{ product_id: freshId, qty: 3 }], '2026-02-28T17:00:00.000Z', {
    name: 'D',
  });
  // E: 2026-06-14 23:59:59.999 WIB → 14 Juni 2026.
  confirmAt(
    fx,
    [
      { product_id: freshId, qty: 1 },
      { product_id: frozenId, qty: 2 },
    ],
    '2026-06-14T16:59:59.999Z',
    { name: 'E' },
  );
  // F: 2026-06-15 00:00:00 WIB → 15 Juni 2026.
  confirmAt(fx, [{ product_id: frozenId, qty: 2 }], '2026-06-14T17:00:00.000Z', {
    name: 'F',
  });
  // G: 2026-12-31 23:59:59.999 WIB → Desember 2026.
  confirmAt(fx, [{ product_id: freshId, qty: 1 }], '2026-12-31T16:59:59.999Z', {
    name: 'G',
  });
  // H: 2027-01-01 00:00:00 WIB → hanya tahun 2027.
  confirmAt(fx, [{ product_id: freshId, qty: 1 }], '2026-12-31T17:00:00.000Z', {
    name: 'H',
  });
  // I: dibuat 30 Juni 22:00 WIB, dikonfirmasi 1 Juli 00:05 WIB → Juli 2026.
  confirmAt(fx, [{ product_id: freshId, qty: 2 }], '2026-06-30T17:05:00.000Z', {
    createdAt: '2026-06-30T15:00:00.000Z',
    name: 'I',
  });

  // Konversi: 10 Juni (2 kg → 4 pack) dan 20 Mei (1 kg → 3 pack).
  const freshBatchId = findBatch(fx.db, 'FR-MAIN').id;
  const convJune = convertToFrozen(
    fx.db,
    {
      source_batch_id: freshBatchId,
      target_product_id: frozenId,
      source_qty_kg: 2,
      output_qty_500g: 4,
      new_expiry_date: '2027-12-31',
      notes: 'Konversi Juni',
    },
    new Date('2026-06-10T02:15:00.000Z'),
    ACTUAL_TODAY,
  );
  fx.db = convJune.db;
  const convMay = convertToFrozen(
    fx.db,
    {
      source_batch_id: freshBatchId,
      target_product_id: frozenId,
      source_qty_kg: 1,
      output_qty_500g: 3,
      new_expiry_date: '2027-12-31',
      notes: 'Konversi Mei',
    },
    new Date('2026-05-20T02:15:00.000Z'),
    ACTUAL_TODAY,
  );
  fx.db = convMay.db;

  // Susut: 15 Juni (segar 1 kg = 20.000; frozen 2 pack = 18.000) dan 31 Mei (segar 2 kg = 40.000).
  const frozenBatchId = findBatch(fx.db, 'FZ-MAIN').id;
  fx.db = logWaste(
    fx.db,
    {
      batch_id: freshBatchId,
      qty: 1,
      reason: 'Busuk Juni',
      incident_date: ACTUAL_TODAY,
    },
    NOW,
    ACTUAL_TODAY,
  ).db;
  fx.db = logWaste(
    fx.db,
    {
      batch_id: frozenBatchId,
      qty: 2,
      reason: 'Frozen rusak Juni',
      incident_date: ACTUAL_TODAY,
    },
    NOW,
    ACTUAL_TODAY,
  ).db;
  fx.db = logWaste(
    fx.db,
    {
      batch_id: freshBatchId,
      qty: 2,
      reason: 'Busuk akhir Mei',
      incident_date: '2026-05-31',
    },
    NOW,
    ACTUAL_TODAY,
  ).db;

  // Pesanan PENDING (tidak dihitung omzet, tidak memotong stok).
  const pending = createOrder(
    fx.db,
    {
      customer_name: 'Siti Pending',
      customer_contact: '0812-1111',
      fulfillment_type: 'PICKUP',
      notes: null,
      payment_method: 'CASH_AT_STORE',
      payment_proof_url_or_data: null,
      items: [{ product_id: freshId, qty: 5 }],
    },
    new Date('2026-06-15T02:00:00.000Z'),
    ACTUAL_TODAY,
  );
  fx.db = pending.db;

  // Pesanan CANCELLED (tidak dihitung, tidak memotong stok).
  const cancelledCreated = createOrder(
    fx.db,
    {
      customer_name: 'Andi Dibatalkan',
      customer_contact: '0812-2222',
      fulfillment_type: 'PICKUP',
      notes: null,
      payment_method: 'TRANSFER',
      payment_proof_url_or_data: 'data:image/png;base64,AAA',
      items: [{ product_id: freshId, qty: 4 }],
    },
    new Date('2026-06-15T02:30:00.000Z'),
    ACTUAL_TODAY,
  );
  fx.db = cancelOrder(cancelledCreated.db, cancelledCreated.order.id, ACTUAL_TODAY).db;

  // Ubah nama & harga produk setelah transaksi → snapshot transaksi tetap lama.
  fx.db = updateProduct(
    fx.db,
    freshId,
    { name: 'Alpukat Premium Baru', price: 99_000, is_active: true },
    NOW,
  ).db;

  return fx;
}

function expectSummary(
  report: Report,
  expected: {
    omzet: number;
    count: number;
    fresh: number;
    frozen: number;
    hpp: number;
    profit: number;
    waste: number;
    convKg: number;
    convPacks: number;
  },
) {
  expect(report.summary).toEqual({
    omzet: expected.omzet,
    transaction_count: expected.count,
    fresh_kg_sold: expected.fresh,
    frozen_packs_sold: expected.frozen,
    conversion_kg: expected.convKg,
    conversion_packs: expected.convPacks,
    hpp: expected.hpp,
    gross_profit: expected.profit,
    waste_loss: expected.waste,
  });
}

describe('laporan periode WIB & pemisahan Nilai Susut', () => {
  const fx = buildScenario();
  const baseReport = {
    omzet: 0,
    count: 0,
    fresh: 0,
    frozen: 0,
    hpp: 0,
    profit: 0,
    waste: 0,
    convKg: 0,
    convPacks: 0,
  };

  it('laporan harian memakai batas 00:00–23:59:59.999 WIB', () => {
    const june15 = buildReport(fx.db, 'daily', '2026-06-15', NOW);
    expect(june15.label).toBe('Harian — 15 Juni 2026');
    expect(june15.file_part).toBe('harian-2026-06-15');
    expect(june15.store_name).toBe('Apokat-Apoket');
    expect(june15.generated_at).toBe(NOW.toISOString());
    expect(june15.start_iso).toBe('2026-06-15T00:00:00.000+07:00');
    expect(june15.end_iso).toBe('2026-06-15T23:59:59.999+07:00');
    expectSummary(june15, {
      ...baseReport,
      omzet: 44_000,
      count: 1,
      fresh: 0,
      frozen: 2,
      hpp: 18_000,
      profit: 26_000,
      waste: 38_000,
    });
    expect(june15.transactions.map((t) => t.order.customer_name)).toEqual(['F']);
    // Nilai susut terpisah: laba kotor tidak dikurangi susut.
    expect(june15.summary.gross_profit).toBe(
      june15.summary.omzet - june15.summary.hpp,
    );
    expect(june15.wastes).toHaveLength(2);
    expect(june15.wastes.every((w) => w.logged_at === NOW.toISOString())).toBe(
      true,
    );

    const june14 = buildReport(fx.db, 'daily', '2026-06-14', NOW);
    expectSummary(june14, {
      ...baseReport,
      omzet: 74_000,
      count: 1,
      fresh: 1,
      frozen: 2,
      hpp: 38_000,
      profit: 36_000,
    });
    expect(june14.transactions[0].order.customer_name).toBe('E');

    const june10 = buildReport(fx.db, 'daily', '2026-06-10', NOW);
    expectSummary(june10, {
      ...baseReport,
      convKg: 2,
      convPacks: 4,
    });
    expect(june10.conversions).toHaveLength(1);
    expect(june10.conversions[0]).toMatchObject({
      source_qty_kg: 2,
      output_qty_500g: 4,
      notes: 'Konversi Juni',
      new_expiry_date: '2027-12-31',
    });
    expect(june10.conversions[0].source_product_id).toBe(fx.fresh.id);
    expect(june10.conversions[0].target_product_id).toBe(fx.frozen.id);
    expect(june10.conversions[0].source_batch_code).toBe('FR-MAIN');

    const may31 = buildReport(fx.db, 'daily', '2026-05-31', NOW);
    expectSummary(may31, { ...baseReport, waste: 40_000 });
    expect(may31.transactions).toHaveLength(0);
    expect(may31.wastes).toHaveLength(1);
    expect(may31.wastes[0].reason).toBe('Busuk akhir Mei');

    const jan1 = buildReport(fx.db, 'daily', '2026-01-01', NOW);
    expectSummary(jan1, {
      ...baseReport,
      omzet: 82_000,
      count: 1,
      fresh: 2,
      frozen: 1,
      hpp: 49_000,
      profit: 33_000,
    });
  });

  it('laporan rentang tanggal memakai batas WIB tanggal mulai s.d. tanggal akhir', () => {
    const june1to15 = buildReport(
      fx.db,
      'custom',
      '2026-06-01..2026-06-15',
      NOW,
    );
    expect(june1to15.period_type).toBe('custom');
    expect(june1to15.period_value).toBe('2026-06-01..2026-06-15');
    expect(june1to15.label).toBe(
      'Rentang Tanggal — 1 Juni 2026 s.d. 15 Juni 2026',
    );
    expect(june1to15.file_part).toBe('rentang-2026-06-01-sd-2026-06-15');
    expect(june1to15.start_iso).toBe('2026-06-01T00:00:00.000+07:00');
    expect(june1to15.end_iso).toBe('2026-06-15T23:59:59.999+07:00');
    expectSummary(june1to15, {
      ...baseReport,
      omzet: 118_000,
      count: 2,
      fresh: 1,
      frozen: 4,
      hpp: 56_000,
      profit: 62_000,
      waste: 38_000,
      convKg: 2,
      convPacks: 4,
    });
    expect(june1to15.transactions.map((t) => t.order.customer_name)).toEqual([
      'E',
      'F',
    ]);

    const june14only = buildReport(
      fx.db,
      'custom',
      '2026-06-14..2026-06-14',
      NOW,
    );
    expectSummary(june14only, {
      ...baseReport,
      omzet: 74_000,
      count: 1,
      fresh: 1,
      frozen: 2,
      hpp: 38_000,
      profit: 36_000,
    });
    expect(june14only.transactions[0].order.customer_name).toBe('E');
    expect(june14only.wastes).toHaveLength(0);

    // Rentang lintas bulan: 20 Mei s.d. 10 Juni mencakup konversi Mei & Juni.
    const may20toJune10 = buildReport(
      fx.db,
      'custom',
      '2026-05-20..2026-06-10',
      NOW,
    );
    expect(may20toJune10.transactions).toHaveLength(0);
    expect(may20toJune10.conversions).toHaveLength(2);
    expect(may20toJune10.wastes.map((w) => w.reason)).toEqual([
      'Busuk akhir Mei',
    ]);
    expectSummary(may20toJune10, {
      ...baseReport,
      convKg: 3,
      convPacks: 7,
      waste: 40_000,
    });
  });

  it('laporan bulanan: batas bulan, transaksi mengikuti confirmed_at, susut & konversi terpisah', () => {
    const june = buildReport(fx.db, 'monthly', '2026-06', NOW);
    expect(june.label).toBe('Bulanan — Juni 2026');
    expect(june.file_part).toBe('bulanan-2026-06');
    expectSummary(june, {
      ...baseReport,
      omzet: 118_000,
      count: 2,
      fresh: 1,
      frozen: 4,
      hpp: 56_000,
      profit: 62_000,
      waste: 38_000,
      convKg: 2,
      convPacks: 4,
    });
    expect(june.transactions.map((t) => t.order.customer_name)).toEqual([
      'E',
      'F',
    ]);
    // Pesanan I dibuat Juni tetapi dikonfirmasi 1 Juli → tidak masuk Juni.
    expect(
      june.transactions.some((t) => t.order.customer_name === 'I'),
    ).toBe(false);
    // Susut Mei dan konversi Mei tidak ikut Juni.
    expect(june.wastes.map((w) => w.reason).sort()).toEqual([
      'Busuk Juni',
      'Frozen rusak Juni',
    ]);
    expect(june.conversions.map((c) => c.notes)).toEqual(['Konversi Juni']);

    const july = buildReport(fx.db, 'monthly', '2026-07', NOW);
    expectSummary(july, {
      ...baseReport,
      omzet: 60_000,
      count: 1,
      fresh: 2,
      hpp: 40_000,
      profit: 20_000,
    });
    expect(july.transactions[0].order.customer_name).toBe('I');
    expect(july.conversions).toHaveLength(0);
    expect(july.wastes).toHaveLength(0);

    const may = buildReport(fx.db, 'monthly', '2026-05', NOW);
    expectSummary(may, {
      ...baseReport,
      waste: 40_000,
      convKg: 1,
      convPacks: 3,
    });
    expect(may.summary.omzet).toBe(0);
    expect(may.summary.gross_profit).toBe(0);
    expect(may.summary.waste_loss).toBe(40_000);
    expect(may.conversions[0].source_qty_kg).toBe(1);
    expect(may.conversions[0].output_qty_500g).toBe(3);

    const feb = buildReport(fx.db, 'monthly', '2026-02', NOW);
    expectSummary(feb, {
      ...baseReport,
      omzet: 60_000,
      count: 1,
      fresh: 2,
      hpp: 40_000,
      profit: 20_000,
    });
    expect(feb.transactions[0].order.customer_name).toBe('C'); // D jatuh 1 Maret WIB

    const jan = buildReport(fx.db, 'monthly', '2026-01', NOW);
    expectSummary(jan, {
      ...baseReport,
      omzet: 82_000,
      count: 1,
      fresh: 2,
      frozen: 1,
      hpp: 49_000,
      profit: 33_000,
    });

    const dec2025 = buildReport(fx.db, 'monthly', '2025-12', NOW);
    expectSummary(dec2025, {
      ...baseReport,
      omzet: 30_000,
      count: 1,
      fresh: 1,
      hpp: 20_000,
      profit: 10_000,
    });
  });

  it('laporan tahunan: 1 Jan–31 Des WIB, tahun kabisat, dan pemisahan susut', () => {
    const y2026 = buildReport(fx.db, 'yearly', '2026', NOW);
    expect(y2026.label).toBe('Tahunan — 2026');
    expect(y2026.file_part).toBe('tahunan-2026');
    expectSummary(y2026, {
      omzet: 440_000,
      count: 7,
      fresh: 11,
      frozen: 5,
      hpp: 265_000,
      profit: 175_000,
      waste: 78_000,
      convKg: 3,
      convPacks: 7,
    });
    expect(y2026.transactions.map((t) => t.order.customer_name)).toEqual([
      'B',
      'C',
      'D',
      'E',
      'F',
      'I',
      'G',
    ]);
    expect(y2026.summary.gross_profit).toBe(
      y2026.summary.omzet - y2026.summary.hpp,
    );
    expect(y2026.wastes).toHaveLength(3);
    expect(y2026.conversions).toHaveLength(2);

    const y2025 = buildReport(fx.db, 'yearly', '2025', NOW);
    expectSummary(y2025, {
      ...baseReport,
      omzet: 30_000,
      count: 1,
      fresh: 1,
      hpp: 20_000,
      profit: 10_000,
    });
    expect(y2025.transactions[0].order.customer_name).toBe('A');

    const y2027 = buildReport(fx.db, 'yearly', '2027', NOW);
    expectSummary(y2027, {
      ...baseReport,
      omzet: 30_000,
      count: 1,
      fresh: 1,
      hpp: 20_000,
      profit: 10_000,
    });
    expect(y2027.transactions[0].order.customer_name).toBe('H');
  });

  it('memakai snapshot item lama & menampilkan rincian stok berjalan', () => {
    const june = buildReport(fx.db, 'monthly', '2026-06', NOW);
    const orderE = june.transactions.find((t) => t.order.customer_name === 'E')!;
    // Produk segar sudah diganti nama & harga menjadi 99.000, tetapi snapshot tetap.
    expect(orderE.items).toHaveLength(2);
    expect(orderE.items[0]).toMatchObject({
      product_name: 'Alpukat Segar',
      unit_label: 'kg',
      qty: 1,
      unit_price: 30_000,
      subtotal: 30_000,
    });
    expect(orderE.items[0].allocations).toEqual([
      { batch_code: 'FR-MAIN', qty: 1, unit_cost: 20_000 },
    ]);
    expect(orderE.items[1]).toMatchObject({
      product_name: 'Alpukat Frozen 500 g',
      unit_label: '500g',
      qty: 2,
      unit_price: 22_000,
      subtotal: 44_000,
    });
    expect(orderE.items[1].allocations).toEqual([
      { batch_code: 'FZ-MAIN', qty: 2, unit_cost: 9_000 },
    ]);
    expect(orderE.order.total_amount).toBe(74_000);
    expect(orderE.order.total_cost).toBe(38_000);
    expect(orderE.hpp).toBe(38_000);
    expect(orderE.gross_profit).toBe(36_000);

    // Stok saat ini hanya batch dengan remaining_qty > 0.
    expect(june.stock.every((row) => row.batch.remaining_qty > 0)).toBe(true);
    const mainFresh = june.stock.find((row) => row.batch.batch_code === 'FR-MAIN')!;
    expect(mainFresh.batch.remaining_qty).toBe(81); // 100 - 13 terjual - 3 konversi - 3 susut
    expect(mainFresh.batch.status).toBe('ACTIVE');
    const mainFrozen = june.stock.find((row) => row.batch.batch_code === 'FZ-MAIN')!;
    expect(mainFrozen.batch.remaining_qty).toBe(93); // 100 - 5 terjual - 2 susut
    expect(june.stock).toHaveLength(4); // 2 batch awal + 2 batch hasil konversi
    const converted = june.stock.filter(
      (row) => row.batch.batch_code !== 'FR-MAIN' && row.batch.batch_code !== 'FZ-MAIN',
    );
    expect(converted.map((row) => row.batch.remaining_qty).sort()).toEqual([3, 4]);

    // Pesanan PENDING & CANCELLED tidak masuk laporan/stok.
    expect(
      fx.db.orders.find((o) => o.customer_name === 'Siti Pending')!.status,
    ).toBe('PENDING');
    expect(
      fx.db.orders.find((o) => o.customer_name === 'Andi Dibatalkan')!.status,
    ).toBe('CANCELLED');
    const stockAfterCancel = buildReport(fx.db, 'daily', '2026-06-15', NOW).stock;
    expect(
      stockAfterCancel.find((row) => row.batch.batch_code === 'FR-MAIN')!.batch
        .remaining_qty,
    ).toBe(81);
  });

  it('dashboard menampilkan ringkasan hari ini/bulan berjalan dan Nilai Susut terpisah', () => {
    const dash = buildDashboard(fx.db, NOW);
    expect(dash.today_date).toBe('2026-06-15');
    expect(dash.today_omzet).toBe(44_000);
    expect(dash.today_transactions).toBe(1);
    expect(dash.today_waste_loss).toBe(38_000);
    expect(dash.month_omzet).toBe(118_000);
    expect(dash.month_transactions).toBe(2);
    expect(dash.month_waste_loss).toBe(38_000);
    expect(dash.pending_orders).toBe(1);
    expect(dash.pending_order_preview).toHaveLength(1);
    expect(dash.pending_order_preview[0].customer_name).toBe('Siti Pending');
    expect(dash.fresh_stock_kg).toBe(81);
    expect(dash.frozen_stock_packs).toBe(100);
    expect(dash.near_expiry).toHaveLength(0);
    expect(dash.expired).toHaveLength(0);
    // Omzet dashboard tidak dipengaruhi Nilai Susut.
    expect(dash.month_omzet).toBe(44_000 + 74_000);
  });

  it('dashboard: peringatan batch mendekati busuk & kedaluwarsa', () => {
    const base = createBase(ACTUAL_TODAY, NOW);
    const fx = { ...base };
    const fresh = fx.fresh.id;
    const frozen = fx.frozen.id;

    // H+2, hari ini, H-1 (kedaluwarsa), H+3, H+1 frozen, H-5 frozen kedaluwarsa
    addBatch(fx, fresh, 5, 18_000, addDays(TODAY, 2), 'FR-PLUS2');
    addBatch(fx, fresh, 3, 18_000, TODAY, 'FR-TODAY');
    addBatch(fx, fresh, 2, 17_000, addDays(TODAY, -1), 'FR-EXP1', {
      received: addDays(TODAY, -4),
    });
    addBatch(fx, fresh, 4, 18_500, addDays(TODAY, 3), 'FR-PLUS3');
    addBatch(fx, frozen, 6, 9_000, addDays(TODAY, 1), 'FZ-PLUS1');
    addBatch(fx, frozen, 4, 8_000, addDays(TODAY, -5), 'FZ-EXP5', {
      received: addDays(TODAY, -10),
    });
    // Batch habis terjual (DEPLETED) tidak boleh muncul di peringatan meskipun
    // tanggal kedaluwarsanya dekat. FEFO menghabiskan FR-TODAY lebih dulu.
    addBatch(fx, fresh, 2, 19_000, addDays(TODAY, 10), 'FR-PLUS10');
    const firstSale = createOrder(
      fx.db,
      {
        customer_name: 'Beli 1',
        customer_contact: '0812',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'CASH_AT_STORE',
        payment_proof_url_or_data: null,
        items: [{ product_id: fresh, qty: 2 }],
      },
      new Date('2026-06-15T01:00:00.000Z'),
      ACTUAL_TODAY,
    );
    fx.db = confirmOrder(
      firstSale.db,
      firstSale.order.id,
      new Date('2026-06-15T01:05:00.000Z'),
      ACTUAL_TODAY,
    ).db;
    const secondSale = createOrder(
      fx.db,
      {
        customer_name: 'Beli 2',
        customer_contact: '0812',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'CASH_AT_STORE',
        payment_proof_url_or_data: null,
        items: [{ product_id: fresh, qty: 1 }],
      },
      new Date('2026-06-15T01:20:00.000Z'),
      ACTUAL_TODAY,
    );
    fx.db = confirmOrder(
      secondSale.db,
      secondSale.order.id,
      new Date('2026-06-15T01:25:00.000Z'),
      ACTUAL_TODAY,
    ).db;
    const exhausted = fx.db.stock_batches.find(
      (batch) => batch.batch_code === 'FR-TODAY',
    )!;
    expect(exhausted.remaining_qty).toBe(0);
    expect(exhausted.status).toBe('DEPLETED');

    // Dua pesanan PENDING; yang lebih baru harus tampil lebih dulu.
    fx.db = createOrder(
      fx.db,
      {
        customer_name: 'Pending Lama',
        customer_contact: '0812',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'CASH_AT_STORE',
        payment_proof_url_or_data: null,
        items: [{ product_id: fresh, qty: 1 }],
      },
      new Date('2026-06-15T01:10:00.000Z'),
      ACTUAL_TODAY,
    ).db;
    fx.db = createOrder(
      fx.db,
      {
        customer_name: 'Pending Baru',
        customer_contact: '0812',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'QRIS',
        payment_proof_url_or_data: 'data:image/png;base64,AAA',
        items: [{ product_id: fresh, qty: 1 }],
      },
      new Date('2026-06-15T02:10:00.000Z'),
      ACTUAL_TODAY,
    ).db;

    const dash = buildDashboard(fx.db, NOW);
    // Stok segar sellable: FR-PLUS2 5 + FR-PLUS3 4 + FR-PLUS10 2
    // (FR-EXP1 kedaluwarsa; FR-TODAY habis/DEPLETED).
    expect(dash.fresh_stock_kg).toBe(11);
    expect(dash.frozen_stock_packs).toBe(6);
    expect(dash.near_expiry.map((row) => row.batch.batch_code)).toEqual([
      'FZ-PLUS1',
      'FR-PLUS2',
    ]);
    expect(dash.near_expiry.map((row) => row.days_left)).toEqual([1, 2]);
    expect(dash.expired.map((row) => row.batch.batch_code)).toEqual([
      'FZ-EXP5',
      'FR-EXP1',
    ]);
    expect(dash.expired.every((row) => row.batch.remaining_qty > 0)).toBe(true);
    expect(
      dash.near_expiry.some((row) => row.batch.batch_code === 'FR-TODAY'),
    ).toBe(false);
    expect(dash.pending_orders).toBe(2);
    expect(dash.pending_order_preview.map((o) => o.customer_name)).toEqual([
      'Pending Baru',
      'Pending Lama',
    ]);
    expect(dash.today_omzet).toBe(90_000); // 3 kg × 30.000
    expect(dash.today_transactions).toBe(2);
    expect(dash.today_waste_loss).toBe(0);
  });
});
