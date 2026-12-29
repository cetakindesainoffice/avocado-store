import { describe, expect, it } from 'vitest';
import { addDays, todayWib } from '@/lib/domain/dates';
import { buildDashboard, buildReport } from '@/lib/domain/reports';
import type { Database, Order, StockBatch } from '@/lib/domain/types';
import { createSeedDatabase } from '@/lib/seed';

const NOW = new Date('2026-06-15T03:00:00.000Z'); // 15 Jun 2026 10:00 WIB
const D = '2026-06-15';

function batch(db: Database, code: string): StockBatch {
  const found = db.stock_batches.find((item) => item.batch_code === code);
  if (!found) throw new Error(`Batch ${code} tidak ada di seed.`);
  return found;
}

function orderByName(db: Database, name: string): Order {
  const found = db.orders.find((item) => item.customer_name === name);
  if (!found) throw new Error(`Pesanan ${name} tidak ada di seed.`);
  return found;
}

describe('seed demo relatif terhadap tanggal pertama (D WIB)', () => {
  const db = createSeedDatabase(NOW);

  it('produk & pengaturan awal', () => {
    expect(db.schema_version).toBe(1);
    expect(db.seeded_at).toBe(NOW.toISOString());
    expect(db.products).toHaveLength(2);
    const fresh = db.products.find((p) => p.id === 'prod-fresh')!;
    const frozen = db.products.find((p) => p.id === 'prod-frozen')!;
    expect(fresh).toMatchObject({
      name: 'Alpukat Segar',
      category: 'FRESH_KG',
      unit_label: 'kg',
      price: 30_000,
      is_active: true,
      image_data: '',
    });
    expect(fresh.description.length).toBeGreaterThan(0);
    expect(frozen).toMatchObject({
      name: 'Alpukat Frozen 500 g',
      category: 'FROZEN_500G',
      unit_label: '500g',
      price: 22_000,
      is_active: true,
      image_data: '',
    });
    expect(frozen.description.length).toBeGreaterThan(0);
    expect(fresh.created_at).toBe(
      new Date(`${addDays(D, -90)}T08:00:00+07:00`).toISOString(),
    );

    expect(db.settings.store_name).toBe('Apokat-Apoket');
    expect(db.settings.qris_image_data.startsWith('data:image/svg+xml')).toBe(
      true,
    );
    expect(db.settings.banners).toEqual([]);
    expect(db.settings.updated_at).toBe(NOW.toISOString());
  });

  it('siklus batch historis: terpakai, dikonversi, dan kedaluwarsa', () => {
    expect(db.stock_batches).toHaveLength(11);

    const hist1 = batch(db, 'FR-HIST-1');
    expect(hist1).toMatchObject({
      initial_qty: 2,
      remaining_qty: 0,
      unit_cost: 15_500,
      status: 'DEPLETED',
      received_date: addDays(D, -65),
      expiry_date: addDays(D, -50),
    });

    const hist2 = batch(db, 'FR-HIST-2');
    expect(hist2).toMatchObject({
      initial_qty: 3,
      remaining_qty: 0,
      unit_cost: 16_500,
      status: 'DEPLETED',
      received_date: addDays(D, -48),
      expiry_date: addDays(D, -25),
    });

    const hist3 = batch(db, 'FR-HIST-3');
    expect(hist3).toMatchObject({
      initial_qty: 4,
      remaining_qty: 0,
      unit_cost: 17_000,
      status: 'CONVERTED',
      received_date: addDays(D, -28),
      expiry_date: addDays(D, -12),
    });

    // Batch kedaluwarsa: terjual 2 (D-10) + 1 (D-2), susut 2 hari ini → sisa 1.
    const expired = batch(db, 'FR-EXP');
    expect(expired).toMatchObject({
      initial_qty: 6,
      remaining_qty: 1,
      unit_cost: 17_000,
      status: 'EXPIRED',
      expiry_date: addDays(D, -1),
    });

    const frozenHist = batch(db, 'FZ-HIST-1');
    expect(frozenHist).toMatchObject({
      product_id: 'prod-frozen',
      initial_qty: 20,
      remaining_qty: 11,
      unit_cost: 9_000,
      status: 'ACTIVE',
      expiry_date: addDays(D, 40),
    });
  });

  it('batch stok hari ini & mendatang sesuai FEFO', () => {
    const conv = batch(db, 'FR-CONV');
    expect(conv).toMatchObject({
      initial_qty: 2,
      remaining_qty: 1, // 1 kg dikonversi hari ini
      unit_cost: 17_500,
      status: 'ACTIVE',
      expiry_date: addDays(D, 2),
    });
    const near = batch(db, 'FR-NEAR');
    expect(near).toMatchObject({
      initial_qty: 10,
      remaining_qty: 8, // 2 kg terjual hari ini (FEFO mengambil batch ini)
      unit_cost: 18_000,
      status: 'ACTIVE',
      expiry_date: addDays(D, 1),
    });
    const safe = batch(db, 'FR-SAFE');
    expect(safe).toMatchObject({
      initial_qty: 12,
      remaining_qty: 12,
      unit_cost: 18_500,
      status: 'ACTIVE',
      expiry_date: addDays(D, 6),
    });
    const baru = batch(db, 'FR-NEW');
    expect(baru).toMatchObject({
      initial_qty: 20,
      remaining_qty: 20,
      unit_cost: 19_000,
      status: 'ACTIVE',
      received_date: D,
      expiry_date: addDays(D, 10),
    });
  });

  it('konversi historis & hari ini beserta batch keluaran frozen', () => {
    expect(db.frozen_conversions).toHaveLength(2);
    const hist = db.frozen_conversions.find((c) => c.source_qty_kg === 2)!;
    expect(hist).toMatchObject({
      source_product_id: 'prod-fresh',
      target_product_id: 'prod-frozen',
      output_qty_500g: 4,
      source_batch_id: batch(db, 'FR-HIST-3').id,
      new_expiry_date: addDays(D, 72),
      notes: 'Konversi stok menjelang matang (data demo)',
    });
    expect(hist.converted_at).toBe(
      new Date(`${addDays(D, -18)}T11:00:00+07:00`).toISOString(),
    );
    const histOut = db.stock_batches.find((b) => b.id === hist.output_batch_id)!;
    expect(histOut).toMatchObject({
      product_id: 'prod-frozen',
      initial_qty: 4,
      remaining_qty: 4,
      unit_cost: 8_500, // 2 × 17.000 / 4
      status: 'ACTIVE',
      received_date: addDays(D, -18),
      expiry_date: addDays(D, 72),
    });
    expect(histOut.batch_code).toBe('FZ-CONV-HIST');

    const today = db.frozen_conversions.find((c) => c.source_qty_kg === 1)!;
    expect(today).toMatchObject({
      source_batch_id: batch(db, 'FR-CONV').id,
      output_qty_500g: 2,
      new_expiry_date: addDays(D, 90),
      notes: 'Konversi hari ini (data demo)',
    });
    const todayStartMs = new Date(`${D}T00:00:00+07:00`).getTime();
    expect(Date.parse(today.converted_at)).toBeGreaterThanOrEqual(todayStartMs);
    expect(Date.parse(today.converted_at)).toBeLessThanOrEqual(NOW.getTime());
    expect(todayWib(new Date(today.converted_at))).toBe(D);
    const todayOut = db.stock_batches.find(
      (b) => b.id === today.output_batch_id,
    )!;
    expect(todayOut).toMatchObject({
      batch_code: 'FZ-CONV-TODAY',
      product_id: 'prod-frozen',
      initial_qty: 2,
      remaining_qty: 2,
      unit_cost: 8_750, // 1 × 17.500 / 2
      status: 'ACTIVE',
      expiry_date: addDays(D, 90),
    });
  });

  it('satu-satunya susut demo tercatat hari ini pada batch kedaluwarsa', () => {
    expect(db.waste_logs).toHaveLength(1);
    const waste = db.waste_logs[0];
    expect(waste).toMatchObject({
      product_id: 'prod-fresh',
      batch_id: batch(db, 'FR-EXP').id,
      qty: 2,
      unit_label: 'kg',
      reason: 'Busuk dan tidak layak jual',
      estimated_loss: 34_000,
    });
    expect(todayWib(new Date(waste.logged_at))).toBe(D);
    expect(Date.parse(waste.logged_at)).toBeLessThanOrEqual(NOW.getTime());
    expect(Date.parse(waste.logged_at)).toBeGreaterThanOrEqual(
      new Date(`${D}T00:00:00+07:00`).getTime(),
    );
  });

  it('pesanan: 6 terkonfirmasi, 1 dibatalkan, 3 menunggu konfirmasi', () => {
    expect(db.orders).toHaveLength(10);
    expect(
      db.orders.filter((o) => o.status === 'CONFIRMED'),
    ).toHaveLength(6);
    expect(
      db.orders.filter((o) => o.status === 'CANCELLED'),
    ).toHaveLength(1);
    expect(db.orders.filter((o) => o.status === 'PENDING')).toHaveLength(3);

    const sari = orderByName(db, 'Ibu Sari');
    expect(sari).toMatchObject({
      payment_method: 'CASH_AT_STORE',
      payment_proof_url_or_data: null,
      fulfillment_type: 'PICKUP',
      total_amount: 60_000,
      total_cost: 31_000, // 2 × 15.500
      status: 'CONFIRMED',
    });
    expect(sari.order_code).toMatch(
      new RegExp(`^AVC-${addDays(D, -60).slice(2).replace(/-/g, '')}-`),
    );

    const hendra = orderByName(db, 'Bapak Hendra');
    expect(hendra).toMatchObject({
      payment_method: 'TRANSFER',
      total_amount: 134_000,
      total_cost: 67_500, // 3×16.500 + 2×9.000
    });
    expect(hendra.payment_proof_url_or_data?.startsWith('data:image/svg')).toBe(
      true,
    );

    const maya = orderByName(db, 'Ibu Maya');
    expect(maya).toMatchObject({ total_amount: 104_000, total_cost: 52_000 });
    const rizky = orderByName(db, 'Bapak Rizky');
    expect(rizky).toMatchObject({ total_amount: 104_000, total_cost: 52_000 });
    const lestari = orderByName(db, 'Ibu Lestari');
    expect(lestari).toMatchObject({ total_amount: 52_000, total_cost: 26_000 });

    const dimas = orderByName(db, 'Bapak Dimas');
    expect(dimas).toMatchObject({
      payment_method: 'CASH_AT_STORE',
      payment_proof_url_or_data: null,
      total_amount: 104_000, // 2 kg × 30.000 + 2 pack × 22.000
      total_cost: 54_000, // 2 × 18.000 + 2 × 9.000
      status: 'CONFIRMED',
    });
    expect(todayWib(new Date(dimas.created_at))).toBe(D);
    expect(todayWib(new Date(dimas.confirmed_at!))).toBe(D);
    const dimasItems = db.order_items.filter((i) => i.order_id === dimas.id);
    expect(dimasItems.map((i) => [i.product_name_snapshot, i.qty])).toEqual([
      ['Alpukat Segar', 2],
      ['Alpukat Frozen 500 g', 2],
    ]);

    // Semua waktu kejadian tidak boleh melewati `now`.
    for (const order of db.orders) {
      expect(Date.parse(order.created_at)).toBeLessThanOrEqual(NOW.getTime());
      if (order.confirmed_at) {
        expect(Date.parse(order.confirmed_at)).toBeLessThanOrEqual(
          NOW.getTime(),
        );
      }
    }
  });

  it('pembatalan tidak memotong stok', () => {
    const andi = orderByName(db, 'Andi Wijaya');
    expect(andi).toMatchObject({
      status: 'CANCELLED',
      payment_method: 'TRANSFER',
      total_amount: 30_000,
      total_cost: 0,
      confirmed_at: null,
    });
    expect(andi.payment_proof_url_or_data?.startsWith('data:image/svg')).toBe(
      true,
    );
    const andiItems = db.order_items.filter((i) => i.order_id === andi.id);
    expect(andiItems[0].qty).toBe(1);
    // Tidak ada alokasi stok untuk pesanan batal.
    const andiAllocations = db.order_item_allocations.filter((a) =>
      andiItems.some((i) => i.id === a.order_item_id),
    );
    expect(andiAllocations).toHaveLength(0);
    // Sisa stok konsisten dengan perhitungan di atas (tidak berkurang 1 kg lagi).
    expect(batch(db, 'FR-NEAR').remaining_qty).toBe(8);
  });

  it('antrean PENDING: bukti transfer/QRIS ada, Bayar di Toko tanpa bukti', () => {
    const siti = orderByName(db, 'Siti Rahma');
    expect(siti).toMatchObject({
      status: 'PENDING',
      payment_method: 'TRANSFER',
      fulfillment_type: 'DELIVERY',
      total_amount: 82_000, // 2 × 30.000 + 1 × 22.000
      total_cost: 0,
      confirmed_at: null,
    });
    expect(siti.payment_proof_url_or_data?.startsWith('data:image/svg')).toBe(
      true,
    );
    expect(siti.notes).toContain('Jl. Melati No. 8');
    const sitiItems = db.order_items.filter((i) => i.order_id === siti.id);
    expect(sitiItems.map((i) => [i.product_id, i.qty])).toEqual([
      ['prod-fresh', 2],
      ['prod-frozen', 1],
    ]);

    const budi = orderByName(db, 'Budi Santoso');
    expect(budi).toMatchObject({
      status: 'PENDING',
      payment_method: 'QRIS',
      fulfillment_type: 'PICKUP',
      total_amount: 30_000,
      total_cost: 0,
    });
    expect(budi.payment_proof_url_or_data?.startsWith('data:image/svg')).toBe(
      true,
    );

    const dewi = orderByName(db, 'Dewi Lestari');
    expect(dewi).toMatchObject({
      status: 'PENDING',
      payment_method: 'CASH_AT_STORE',
      payment_proof_url_or_data: null,
      total_amount: 44_000,
      total_cost: 0,
    });
    // Pesanan PENDING belum memotong stok.
    expect(batch(db, 'FR-NEAR').remaining_qty).toBe(8);
    expect(batch(db, 'FZ-HIST-1').remaining_qty).toBe(11);
    for (const order of db.orders.filter((o) => o.status !== 'CONFIRMED')) {
      const items = db.order_items.filter((i) => i.order_id === order.id);
      const allocations = db.order_item_allocations.filter((a) =>
        items.some((i) => i.id === a.order_item_id),
      );
      expect(allocations).toHaveLength(0);
    }
  });

  it('laporan harian D: omzet, HPP, laba kotor, susut, dan konversi terpisah', () => {
    const report = buildReport(db, 'daily', D, NOW);
    expect(report.label).toBe('Harian — 15 Juni 2026');
    expect(report.file_part).toBe(`harian-${D}`);
    expect(report.summary).toEqual({
      omzet: 104_000,
      transaction_count: 1,
      fresh_kg_sold: 2,
      frozen_packs_sold: 2,
      conversion_kg: 1,
      conversion_packs: 2,
      hpp: 54_000,
      gross_profit: 50_000,
      waste_loss: 34_000,
    });
    // Laba kotor tidak dikurangi nilai susut.
    expect(report.summary.gross_profit).toBe(
      report.summary.omzet - report.summary.hpp,
    );
    expect(report.transactions).toHaveLength(1);
    expect(report.transactions[0].order.customer_name).toBe('Bapak Dimas');
    expect(report.transactions[0].hpp).toBe(54_000);
    expect(report.transactions[0].gross_profit).toBe(50_000);
    expect(report.wastes).toHaveLength(1);
    expect(report.wastes[0]).toMatchObject({
      qty: 2,
      estimated_loss: 34_000,
      batch_code: 'FR-EXP',
      product_name: 'Alpukat Segar',
    });
    expect(report.conversions).toHaveLength(1);
    expect(report.conversions[0]).toMatchObject({
      source_qty_kg: 1,
      output_qty_500g: 2,
      source_product_name: 'Alpukat Segar',
      target_product_name: 'Alpukat Frozen 500 g',
    });
    expect(report.conversions[0].source_batch_code).toBe('FR-CONV');
    expect(report.conversions[0].output_batch_code).toBe('FZ-CONV-TODAY');
    // Snapshot stok berjalan: hanya batch dengan sisa > 0.
    expect(report.stock).toHaveLength(8);
    expect(report.stock.every((row) => row.batch.remaining_qty > 0)).toBe(true);
  });

  it('dashboard: ringkasan hari ini, stok sellable, peringatan, dan antrean', () => {
    const dash = buildDashboard(db, NOW);
    expect(dash.today_date).toBe(D);
    expect(dash.today_omzet).toBe(104_000);
    expect(dash.today_transactions).toBe(1);
    expect(dash.today_waste_loss).toBe(34_000);
    expect(dash.pending_orders).toBe(3);
    expect(dash.pending_order_preview.map((o) => o.customer_name)).toEqual([
      'Dewi Lestari',
      'Budi Santoso',
      'Siti Rahma',
    ]);
    // Sellable fresh: FR-CONV 1 + FR-NEAR 8 + FR-SAFE 12 + FR-NEW 20 (FR-EXP kedaluwarsa).
    expect(dash.fresh_stock_kg).toBe(41);
    // Frozen: FZ-HIST-1 11 + hasil konversi 4 + 2.
    expect(dash.frozen_stock_packs).toBe(17);
    expect(dash.near_expiry.map((row) => row.batch.batch_code)).toEqual([
      'FR-NEAR',
      'FR-CONV',
    ]);
    expect(dash.near_expiry.map((row) => row.days_left)).toEqual([1, 2]);
    expect(dash.expired.map((row) => row.batch.batch_code)).toEqual([
      'FR-EXP',
    ]);
    expect(dash.expired[0].days_left).toBe(-1);
    // Konsistensi dengan laporan bulanan berjalan.
    const monthly = buildReport(db, 'monthly', D.slice(0, 7), NOW);
    expect(dash.month_omzet).toBe(monthly.summary.omzet);
    expect(dash.month_transactions).toBe(monthly.summary.transaction_count);
    expect(dash.month_waste_loss).toBe(monthly.summary.waste_loss);
  });

  it('invarian stok & akuntansi', () => {
    for (const stock of db.stock_batches) {
      expect(Number.isInteger(stock.initial_qty)).toBe(true);
      expect(Number.isInteger(stock.remaining_qty)).toBe(true);
      expect(Number.isInteger(stock.unit_cost)).toBe(true);
      expect(stock.initial_qty).toBeGreaterThan(0);
      expect(stock.remaining_qty).toBeGreaterThanOrEqual(0);
      expect(stock.remaining_qty).toBeLessThanOrEqual(stock.initial_qty);
      if (stock.status === 'ACTIVE') {
        expect(stock.remaining_qty).toBeGreaterThan(0);
        expect(stock.expiry_date >= D).toBe(true);
      } else if (stock.status === 'DEPLETED' || stock.status === 'CONVERTED') {
        expect(stock.remaining_qty).toBe(0);
      } else {
        expect(stock.expiry_date < D).toBe(true);
        expect(stock.remaining_qty).toBeGreaterThan(0);
      }
      expect(stock.received_date <= stock.expiry_date).toBe(true);
      expect(stock.received_date <= D).toBe(true);
    }

    // Kuantitas habis: initial = remaining + terjual + susut + konversi.
    const consumed = new Map<string, number>();
    for (const a of db.order_item_allocations) {
      consumed.set(a.batch_id, (consumed.get(a.batch_id) ?? 0) + a.qty);
    }
    for (const w of db.waste_logs) {
      consumed.set(w.batch_id, (consumed.get(w.batch_id) ?? 0) + w.qty);
    }
    for (const c of db.frozen_conversions) {
      consumed.set(
        c.source_batch_id,
        (consumed.get(c.source_batch_id) ?? 0) + c.source_qty_kg,
      );
    }
    for (const stock of db.stock_batches) {
      expect(stock.remaining_qty + (consumed.get(stock.id) ?? 0)).toBe(
        stock.initial_qty,
      );
    }

    // Batch hasil konversi = output_qty_500g dan belum pernah dikonsumsi.
    for (const c of db.frozen_conversions) {
      const output = db.stock_batches.find((b) => b.id === c.output_batch_id)!;
      expect(output.product_id).toBe(c.target_product_id);
      expect(output.initial_qty).toBe(c.output_qty_500g);
      expect(output.remaining_qty).toBe(c.output_qty_500g);
    }

    // Uang bulat: total pesanan = jumlah subtotal item; biaya aktual = alokasi.
    for (const order of db.orders) {
      const items = db.order_items.filter((i) => i.order_id === order.id);
      expect(items.length).toBeGreaterThan(0);
      expect(order.total_amount).toBe(
        items.reduce((sum, i) => sum + i.subtotal, 0),
      );
      for (const item of items) {
        expect(Number.isInteger(item.unit_price_snapshot)).toBe(true);
        expect(Number.isInteger(item.subtotal)).toBe(true);
        expect(item.subtotal).toBe(item.qty * item.unit_price_snapshot);
      }
      const allocations = db.order_item_allocations.filter((a) =>
        items.some((i) => i.id === a.order_item_id),
      );
      if (order.status === 'CONFIRMED') {
        expect(order.confirmed_at).not.toBeNull();
        const cost = allocations.reduce((sum, a) => sum + a.qty * a.unit_cost, 0);
        expect(order.total_cost).toBe(cost);
      } else {
        expect(order.total_cost).toBe(0);
        expect(order.confirmed_at).toBeNull();
        expect(allocations).toHaveLength(0);
      }
    }

    // Nilai susut = qty × modal batch; alokasi merujuk batch & item valid.
    for (const w of db.waste_logs) {
      const stock = db.stock_batches.find((b) => b.id === w.batch_id)!;
      expect(w.estimated_loss).toBe(w.qty * stock.unit_cost);
    }
    for (const a of db.order_item_allocations) {
      expect(a.qty).toBeGreaterThan(0);
      const item = db.order_items.find((i) => i.id === a.order_item_id)!;
      const stock = db.stock_batches.find((b) => b.id === a.batch_id)!;
      expect(item.product_id).toBe(stock.product_id);
      expect(a.unit_cost).toBe(stock.unit_cost);
    }
  });

  it('tanggal seed bergeser mengikuti D, termasuk lintas tahun', () => {
    const jan1 = new Date('2026-01-01T05:00:00.000Z'); // 1 Jan 2026 12:00 WIB
    const dbJan = createSeedDatabase(jan1);
    expect(todayWib(jan1)).toBe('2026-01-01');
    expect(dbJan.seeded_at).toBe(jan1.toISOString());
    expect(batch(dbJan, 'FR-NEW').expiry_date).toBe('2026-01-11');
    expect(batch(dbJan, 'FR-NEW').received_date).toBe('2026-01-01');
    expect(batch(dbJan, 'FR-EXP').expiry_date).toBe('2025-12-31');
    expect(batch(dbJan, 'FR-EXP').status).toBe('EXPIRED');
    const histJan = dbJan.orders.find((o) => o.customer_name === 'Ibu Sari')!;
    expect(histJan.order_code).toMatch(/^AVC-251102-/);
    expect(todayWib(new Date(histJan.created_at))).toBe('2025-11-02');
    // Laporan hari ini tetap berisi aktivitas demo yang sama.
    expect(buildReport(dbJan, 'daily', '2026-01-01', jan1).summary).toEqual({
      omzet: 104_000,
      transaction_count: 1,
      fresh_kg_sold: 2,
      frozen_packs_sold: 2,
      conversion_kg: 1,
      conversion_packs: 2,
      hpp: 54_000,
      gross_profit: 50_000,
      waste_loss: 34_000,
    });
    expect(buildReport(dbJan, 'daily', '2025-11-02', jan1).summary.omzet).toBe(
      60_000,
    );

    const dec31 = new Date('2026-12-31T05:00:00.000Z'); // 31 Des 2026 12:00 WIB
    const dbDec = createSeedDatabase(dec31);
    expect(todayWib(dec31)).toBe('2026-12-31');
    expect(batch(dbDec, 'FR-NEW').expiry_date).toBe('2027-01-10');
    expect(batch(dbDec, 'FZ-HIST-1').expiry_date).toBe('2027-02-09');
    const convToday = dbDec.frozen_conversions.find(
      (c) => c.source_qty_kg === 1,
    )!;
    expect(convToday.new_expiry_date).toBe('2027-03-31');
    const output = dbDec.stock_batches.find(
      (b) => b.id === convToday.output_batch_id,
    )!;
    expect(output.expiry_date).toBe('2027-03-31');
    expect(output.status).toBe('ACTIVE');
    // Tetap valid saat tahun berganti.
    const janNext = buildReport(dbDec, 'daily', '2026-12-31', dec31);
    expect(janNext.summary.omzet).toBe(104_000);
    expect(janNext.summary.waste_loss).toBe(34_000);
    // Batch FR-CONV dan FR-NEAR tahun baru tetap belum kedaluwarsa.
    expect(batch(dbDec, 'FR-CONV').expiry_date).toBe('2027-01-02');
    expect(batch(dbDec, 'FR-NEAR').expiry_date).toBe('2027-01-01');
    expect(batch(dbDec, 'FR-CONV').status).toBe('ACTIVE');
    expect(batch(dbDec, 'FR-NEAR').status).toBe('ACTIVE');
  });

  it('seed deterministik secara struktur untuk tanggal yang sama', () => {
    const a = createSeedDatabase(NOW);
    const b = createSeedDatabase(new Date(NOW.getTime()));
    const normalize = (db: Database) =>
      db.stock_batches
        .map((s) => [
          s.batch_code,
          s.received_date,
          s.expiry_date,
          s.initial_qty,
          s.remaining_qty,
          s.unit_cost,
          s.status,
        ])
        .sort();
    expect(normalize(a)).toEqual(normalize(b));
    expect(
      a.orders
        .map((o) => [
          o.customer_name,
          o.status,
          o.payment_method,
          o.total_amount,
          o.total_cost,
        ])
        .sort(),
    ).toEqual(
      b.orders
        .map((o) => [
          o.customer_name,
          o.status,
          o.payment_method,
          o.total_amount,
          o.total_cost,
        ])
        .sort(),
    );
    // Id & kode pesanan acak tetapi unik.
    expect(new Set(a.orders.map((o) => o.order_code)).size).toBe(10);
    expect(new Set(a.orders.map((o) => o.id)).size).toBe(10);
  });
});
