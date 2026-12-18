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
import type { CreateOrderInput, Database } from '@/lib/domain/types';
import {
  NOW,
  TODAY,
  addBatch,
  createBase,
  expectDomainError,
  placeOrder,
} from './helpers';

function orderCosts(db: Database, orderId: string) {
  const items = db.order_items.filter((item) => item.order_id === orderId);
  const allocations = db.order_item_allocations.filter((allocation) =>
    items.some((item) => item.id === allocation.order_item_id),
  );
  return { items, allocations };
}

describe('checkout: pesanan PENDING tanpa memotong stok', () => {
  it('membuat pesanan PENDING dengan snapshot dan total yang benar', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 10, 18_000, addDays(TODAY, 5), 'FR-1');
    addBatch(fx, fx.frozen.id, 8, 9_000, addDays(TODAY, 40), 'FZ-1');
    const before = structuredClone(fx.db.stock_batches);

    const { order, items, db } = placeOrder(
      fx,
      [
        { product_id: fx.fresh.id, qty: 2 },
        { product_id: fx.frozen.id, qty: 3 },
      ],
      {
        name: '  Siti Rahma  ',
        contact: ' 0812-0000 ',
        fulfillment: 'DELIVERY',
        notes: '  Jl. Melati No. 8  ',
      },
    );

    expect(order.order_code).toMatch(/^AVC-\d{6}-[A-Z0-9]{4}$/);
    expect(order.order_code.slice(4, 10)).toBe('260615'); // YYMMDD WIB
    expect(order.status).toBe('PENDING');
    expect(order.customer_name).toBe('Siti Rahma');
    expect(order.customer_contact).toBe('0812-0000');
    expect(order.fulfillment_type).toBe('DELIVERY');
    expect(order.notes).toBe('Jl. Melati No. 8');
    expect(order.payment_method).toBe('CASH_AT_STORE');
    expect(order.payment_proof_url_or_data).toBeNull();
    expect(order.total_amount).toBe(2 * 30_000 + 3 * 22_000);
    expect(order.total_cost).toBe(0);
    expect(order.created_at).toBe(NOW.toISOString());
    expect(order.confirmed_at).toBeNull();

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      product_id: fx.fresh.id,
      product_name_snapshot: 'Alpukat Segar',
      unit_label_snapshot: 'kg',
      qty: 2,
      unit_price_snapshot: 30_000,
      unit_cost_snapshot: 0,
      subtotal: 60_000,
    });
    expect(items[1]).toMatchObject({
      product_id: fx.frozen.id,
      product_name_snapshot: 'Alpukat Frozen 500 g',
      unit_label_snapshot: '500g',
      qty: 3,
      unit_price_snapshot: 22_000,
      subtotal: 66_000,
    });
    // Stok tidak berubah dan tidak ada alokasi.
    expect(db.stock_batches).toEqual(before);
    expect(db.order_item_allocations).toHaveLength(0);
    expect(db.orders).toHaveLength(1);
  });

  it('mewajibkan bukti untuk TRANSFER dan QRIS, tidak untuk Bayar di Toko', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 20, 18_000, addDays(TODAY, 5), 'FR-1');

    for (const method of ['TRANSFER', 'QRIS'] as const) {
      expectDomainError(
        () => placeOrder(fx, [{ product_id: fx.fresh.id, qty: 1 }], { method }),
        /Bukti pembayaran wajib/,
      );
      expectDomainError(
        () =>
          placeOrder(fx, [{ product_id: fx.fresh.id, qty: 1 }], {
            method,
            proof: '   ',
          }),
        /Bukti pembayaran wajib/,
      );
      const ok = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 1 }], {
        method,
        proof: '  data:image/png;base64,AAA  ',
      });
      expect(ok.order.payment_method).toBe(method);
      expect(ok.order.payment_proof_url_or_data).toBe(
        'data:image/png;base64,AAA',
      );
    }

    const cash = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 1 }], {
      method: 'CASH_AT_STORE',
      proof: 'data:image/png;base64,BBB',
    });
    expect(cash.order.payment_proof_url_or_data).toBeNull();
    // Semua pesanan masih PENDING dan stok utuh.
    expect(fx.db.orders.every((order) => order.status === 'PENDING')).toBe(true);
    expect(fx.db.stock_batches[0].remaining_qty).toBe(20);
  });

  it('validasi input checkout: data wajib, qty integer, stok, produk aktif, item unik', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 3, 18_000, addDays(TODAY, 5), 'FR-1');
    const validItem = [{ product_id: fx.fresh.id, qty: 2 }];

    expectDomainError(() => placeOrder(fx, validItem, { name: '   ' }), /Nama/);
    expectDomainError(() => placeOrder(fx, validItem, { contact: '  ' }), /Kontak/);
    expectDomainError(() => placeOrder(fx, []), /Keranjang masih kosong/);

    for (const qty of [0, -1, 1.5, 2.5]) {
      expectDomainError(
        () => placeOrder(fx, [{ product_id: fx.fresh.id, qty }]),
        /Jumlah item/,
      );
    }
    expectDomainError(
      () => placeOrder(fx, [{ product_id: fx.fresh.id, qty: 4 }]),
      /tidak mencukupi/,
    );
    expectDomainError(
      () =>
        placeOrder(fx, [
          { product_id: fx.fresh.id, qty: 1 },
          { product_id: fx.fresh.id, qty: 1 },
        ]),
      /tidak boleh muncul lebih dari sekali/,
    );
    expectDomainError(
      () => placeOrder(fx, [{ product_id: 'tidak-ada', qty: 1 }]),
      /tidak ditemukan/,
    );
    expectDomainError(
      () =>
        createOrder(
          fx.db,
          {
            customer_name: 'A',
            customer_contact: 'B',
            fulfillment_type: 'PICKUP',
            payment_method: 'GOPAY',
            items: [{ product_id: fx.fresh.id, qty: 1 }],
          } as unknown as CreateOrderInput,
          NOW,
          TODAY,
        ),
      /Metode pembayaran/,
    );
    expectDomainError(
      () =>
        createOrder(
          fx.db,
          {
            customer_name: 'A',
            customer_contact: 'B',
            fulfillment_type: 'DINE_IN',
            payment_method: 'CASH_AT_STORE',
            items: [{ product_id: fx.fresh.id, qty: 1 }],
          } as unknown as CreateOrderInput,
          NOW,
          TODAY,
        ),
      /pengambilan/,
    );
    // Batas stok tersedia boleh dipesan penuh.
    const full = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 3 }]);
    expect(full.order.total_amount).toBe(90_000);
    expect(fx.db.stock_batches[0].remaining_qty).toBe(3);
  });

  it('snapshot harga & nama tidak berubah walau produk diperbarui', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 10, 18_000, addDays(TODAY, 5), 'FR-1');
    const created = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 2 }]);

    fx.db = updateProduct(
      fx.db,
      fx.fresh.id,
      { name: 'Nama Baru', price: 99_000, is_active: true },
      new Date('2026-06-15T04:00:00.000Z'),
    ).db;
    const item = fx.db.order_items.find(
      (entry) => entry.order_id === created.order.id,
    )!;
    expect(item.product_name_snapshot).toBe('Alpukat Segar');
    expect(item.unit_price_snapshot).toBe(30_000);
    expect(item.subtotal).toBe(60_000);
    expect(fx.db.orders[0].total_amount).toBe(60_000);

    const confirmed = confirmOrder(
      fx.db,
      created.order.id,
      new Date('2026-06-15T05:00:00.000Z'),
      TODAY,
    );
    expect(confirmed.order.total_amount).toBe(60_000);
    expect(confirmed.order.total_cost).toBe(36_000);
    expect(confirmed.db.order_items[0].product_name_snapshot).toBe(
      'Alpukat Segar',
    );
  });
});

describe('konfirmasi pesanan: validasi menyeluruh & FEFO', () => {
  it('mengurangi beberapa batch FEFO dan menghitung HPP aktual', () => {
    const fx = createBase();
    // Sengaja dimasukkan tidak berurutan.
    addBatch(fx, fx.fresh.id, 5, 20_000, addDays(TODAY, 10), 'FR-LATE', {
      received: addDays(TODAY, -1),
    });
    addBatch(fx, fx.fresh.id, 3, 19_000, addDays(TODAY, 5), 'FR-MID', {
      received: addDays(TODAY, -1),
    });
    addBatch(fx, fx.fresh.id, 2, 18_000, addDays(TODAY, 2), 'FR-EARLY', {
      received: addDays(TODAY, -1),
    });
    addBatch(fx, fx.fresh.id, 10, 1_000, addDays(TODAY, -1), 'FR-EXPIRED', {
      received: addDays(TODAY, -5),
    });

    const created = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 4 }]);
    const confirmed = confirmOrder(fx.db, created.order.id, NOW, TODAY);
    const { items, allocations } = orderCosts(confirmed.db, created.order.id);

    expect(confirmed.order.status).toBe('CONFIRMED');
    expect(confirmed.order.confirmed_at).toBe(NOW.toISOString());
    // 2 kg dari FR-EARLY @18.000 + 2 kg dari FR-MID @19.000
    expect(confirmed.order.total_cost).toBe(2 * 18_000 + 2 * 19_000);
    expect(items[0].unit_cost_snapshot).toBe(18_500);
    expect(items[0].subtotal).toBe(120_000);

    const byBatch = new Map(
      confirmed.db.stock_batches.map((batch) => [batch.batch_code, batch]),
    );
    expect(
      allocations.map((allocation) => ({
        batch: confirmed.db.stock_batches.find(
          (batch) => batch.id === allocation.batch_id,
        )!.batch_code,
        qty: allocation.qty,
        unit_cost: allocation.unit_cost,
      })),
    ).toEqual([
      { batch: 'FR-EARLY', qty: 2, unit_cost: 18_000 },
      { batch: 'FR-MID', qty: 2, unit_cost: 19_000 },
    ]);
    expect(byBatch.get('FR-EARLY')).toMatchObject({
      remaining_qty: 0,
      status: 'DEPLETED',
    });
    expect(byBatch.get('FR-MID')).toMatchObject({
      remaining_qty: 1,
      status: 'ACTIVE',
    });
    expect(byBatch.get('FR-LATE')).toMatchObject({
      remaining_qty: 5,
      status: 'ACTIVE',
    });
    expect(byBatch.get('FR-EXPIRED')).toMatchObject({
      remaining_qty: 10,
      status: 'EXPIRED',
    });
  });

  it('FEFO tie-breaker: received_date lebih lama lalu batch_code', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 2, 15_000, addDays(TODAY, 3), 'FR-B', {
      received: addDays(TODAY, -2),
    });
    addBatch(fx, fx.fresh.id, 2, 16_000, addDays(TODAY, 3), 'FR-A', {
      received: addDays(TODAY, -2),
    });
    addBatch(fx, fx.fresh.id, 2, 17_000, addDays(TODAY, 3), 'FR-Z', {
      received: addDays(TODAY, -3),
    });
    const created = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 3 }]);
    const confirmed = confirmOrder(fx.db, created.order.id, NOW, TODAY);
    const codes = confirmed.db.order_item_allocations.map(
      (allocation) =>
        confirmed.db.stock_batches.find(
          (batch) => batch.id === allocation.batch_id,
        )!.batch_code,
    );
    expect(codes).toEqual(['FR-Z', 'FR-A']);
    expect(confirmed.order.total_cost).toBe(2 * 17_000 + 1 * 16_000);
  });

  it('pesanan multi-produk: total_cost = jumlah biaya aktual item', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 5, 18_000, addDays(TODAY, 5), 'FR-1');
    addBatch(fx, fx.frozen.id, 1, 8_000, addDays(TODAY, 20), 'FZ-1');
    addBatch(fx, fx.frozen.id, 10, 9_500, addDays(TODAY, 40), 'FZ-2');

    const created = placeOrder(fx, [
      { product_id: fx.fresh.id, qty: 2 },
      { product_id: fx.frozen.id, qty: 6 },
    ]);
    expect(created.order.total_amount).toBe(2 * 30_000 + 6 * 22_000);
    const confirmed = confirmOrder(fx.db, created.order.id, NOW, TODAY);
    // Fresh: 2 × 18.000 = 36.000. Frozen: 1 × 8.000 + 5 × 9.500 = 55.500.
    expect(confirmed.order.total_cost).toBe(36_000 + 55_500);
    const items = confirmed.db.order_items.filter(
      (item) => item.order_id === created.order.id,
    );
    const freshItem = items.find((item) => item.product_id === fx.fresh.id)!;
    const frozenItem = items.find((item) => item.product_id === fx.frozen.id)!;
    expect(freshItem.unit_cost_snapshot).toBe(18_000);
    expect(frozenItem.unit_cost_snapshot).toBe(Math.round(55_500 / 6)); // 9250
    const fz1 = confirmed.db.stock_batches.find((b) => b.batch_code === 'FZ-1')!;
    const fz2 = confirmed.db.stock_batches.find((b) => b.batch_code === 'FZ-2')!;
    expect(fz1).toMatchObject({ remaining_qty: 0, status: 'DEPLETED' });
    expect(fz2).toMatchObject({ remaining_qty: 5, status: 'ACTIVE' });
  });

  it('stok tidak cukup saat konfirmasi: gagal total tanpa perubahan sebagian', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 4, 18_000, addDays(TODAY, 5), 'FR-1');
    addBatch(fx, fx.frozen.id, 5, 9_000, addDays(TODAY, 30), 'FZ-1');

    const first = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 3 }]);
    const second = placeOrder(fx, [
      { product_id: fx.fresh.id, qty: 2 },
      { product_id: fx.frozen.id, qty: 4 },
    ]);

    fx.db = confirmOrder(fx.db, first.order.id, NOW, TODAY).db;
    const snapshotBefore = structuredClone(fx.db);

    let thrown: unknown;
    try {
      confirmOrder(fx.db, second.order.id, NOW, TODAY);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toMatch(/tidak mencukupi/);
    // Tidak ada perubahan data sebagian: stok, alokasi, dan pesanan kedua utuh.
    expect(fx.db).toEqual(snapshotBefore);
    const freshBatch = fx.db.stock_batches.find(
      (b) => b.batch_code === 'FR-1',
    )!;
    const frozenBatch = fx.db.stock_batches.find(
      (b) => b.batch_code === 'FZ-1',
    )!;
    expect(freshBatch.remaining_qty).toBe(1);
    expect(frozenBatch.remaining_qty).toBe(5); // item frozen tidak ikut terpotong
    const secondOrder = fx.db.orders.find((o) => o.id === second.order.id)!;
    expect(secondOrder.status).toBe('PENDING');
    expect(secondOrder.confirmed_at).toBeNull();
    expect(secondOrder.total_cost).toBe(0);
    expect(
      orderCosts(fx.db, second.order.id).allocations,
    ).toHaveLength(0);

    // Setelah stok segar ditambah, konfirmasi yang sama berhasil.
    addBatch(fx, fx.fresh.id, 2, 19_000, addDays(TODAY, 6), 'FR-2');
    const retried = confirmOrder(fx.db, second.order.id, NOW, TODAY);
    expect(retried.order.status).toBe('CONFIRMED');
    expect(
      retried.db.stock_batches.find((b) => b.batch_code === 'FR-1')!.remaining_qty,
    ).toBe(0);
    expect(
      retried.db.stock_batches.find((b) => b.batch_code === 'FZ-1')!.remaining_qty,
    ).toBe(1);
  });

  it('batch yang kedaluwarsa saat konfirmasi tidak dapat dialokasikan', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 3, 18_000, TODAY, 'FR-TODAY');
    const created = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 2 }]);
    const tomorrow = new Date(`${addDays(TODAY, 1)}T03:00:00.000Z`);
    expectDomainError(
      () => confirmOrder(fx.db, created.order.id, tomorrow, addDays(TODAY, 1)),
      /tidak mencukupi/,
    );
    expect(fx.db.orders[0].status).toBe('PENDING');
    expect(fx.db.stock_batches[0].remaining_qty).toBe(3);
  });

  it('hanya pesanan PENDING yang dapat dikonfirmasi atau dibatalkan', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 5, 18_000, addDays(TODAY, 5), 'FR-1');
    const created = placeOrder(fx, [{ product_id: fx.fresh.id, qty: 1 }]);

    const confirmed = confirmOrder(fx.db, created.order.id, NOW, TODAY);
    fx.db = confirmed.db;
    expectDomainError(
      () => confirmOrder(fx.db, created.order.id, NOW, TODAY),
      /Menunggu Konfirmasi/,
    );
    expectDomainError(
      () => cancelOrder(fx.db, created.order.id, TODAY),
      /Menunggu Konfirmasi/,
    );
    expect(fx.db.stock_batches[0].remaining_qty).toBe(4);
    expectDomainError(() => confirmOrder(fx.db, 'tidak-ada', NOW, TODAY), /tidak ditemukan/);
    expectDomainError(() => cancelOrder(fx.db, 'tidak-ada', TODAY), /tidak ditemukan/);
  });

  it('pembatalan tidak memotong stok dan bersifat final', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 5, 18_000, addDays(TODAY, 5), 'FR-1');
    const created = placeOrder(
      fx,
      [{ product_id: fx.fresh.id, qty: 3 }],
      { method: 'TRANSFER', proof: 'data:image/jpeg;base64,AAA' },
    );
    const cancelled = cancelOrder(fx.db, created.order.id, TODAY);
    expect(cancelled.order.status).toBe('CANCELLED');
    expect(cancelled.order.confirmed_at).toBeNull();
    expect(cancelled.order.total_cost).toBe(0);
    expect(cancelled.db.stock_batches[0].remaining_qty).toBe(5);
    expect(cancelled.db.order_item_allocations).toHaveLength(0);
    expect(cancelled.db.order_items[0].unit_cost_snapshot).toBe(0);

    expectDomainError(
      () => cancelOrder(cancelled.db, created.order.id, TODAY),
      /Menunggu Konfirmasi/,
    );
    expectDomainError(
      () => confirmOrder(cancelled.db, created.order.id, NOW, TODAY),
      /Menunggu Konfirmasi/,
    );
  });
});

describe('konversi alpukat segar ke frozen 500 g', () => {
  function convert(
    fx: ReturnType<typeof createBase>,
    sourceBatchId: string,
    qtyKg: number,
    packs: number,
    expiry: string,
    extra: { notes?: string; now?: Date; today?: string; targetId?: string } = {},
  ) {
    return convertToFrozen(
      fx.db,
      {
        source_batch_id: sourceBatchId,
        target_product_id: extra.targetId ?? fx.frozen.id,
        source_qty_kg: qtyKg,
        output_qty_500g: packs,
        new_expiry_date: expiry,
        notes: extra.notes,
      },
      extra.now ?? fx.now,
      extra.today ?? fx.today,
    );
  }

  it('menghitung modal per pack, mengurangi sumber, dan mencatat konversi', () => {
    const fx = createBase();
    const source = addBatch(
      fx,
      fx.fresh.id,
      5,
      18_000,
      addDays(TODAY, 5),
      'FR-SRC',
    ).batch;

    const result = convert(fx, source.id, 3, 6, addDays(TODAY, 90), {
      notes: '  Mendekati matang  ',
    });
    const sourceAfter = result.db.stock_batches.find((b) => b.id === source.id)!;
    expect(sourceAfter.remaining_qty).toBe(2);
    expect(sourceAfter.status).toBe('ACTIVE');

    expect(result.batch).toMatchObject({
      product_id: fx.frozen.id,
      initial_qty: 6,
      remaining_qty: 6,
      unit_cost: 9_000,
      received_date: TODAY,
      expiry_date: addDays(TODAY, 90),
      status: 'ACTIVE',
      created_at: NOW.toISOString(),
    });
    expect(result.batch.batch_code).toMatch(/^FZ-/);
    expect(result.conversion).toMatchObject({
      source_batch_id: source.id,
      source_product_id: fx.fresh.id,
      source_qty_kg: 3,
      target_product_id: fx.frozen.id,
      output_qty_500g: 6,
      output_batch_id: result.batch.id,
      new_expiry_date: addDays(TODAY, 90),
      converted_at: NOW.toISOString(),
      notes: 'Mendekati matang',
    });
    expect(result.db.frozen_conversions).toHaveLength(1);
    expect(result.db.stock_batches).toHaveLength(2);
    // Input asli tidak berubah.
    expect(source.remaining_qty).toBe(5);
  });

  it('output pack dapat diubah dan pembulatan modal mengikuti round', () => {
    const fx = createBase();
    const source = addBatch(
      fx,
      fx.fresh.id,
      5,
      18_000,
      addDays(TODAY, 5),
      'FR-SRC',
    ).batch;
    const custom = convert(fx, source.id, 3, 4, addDays(TODAY, 90));
    expect(custom.batch.unit_cost).toBe(Math.round((3 * 18_000) / 4)); // 13500
    fx.db = custom.db;

    const fx2 = createBase();
    const source2 = addBatch(
      fx2,
      fx2.fresh.id,
      5,
      10_001,
      addDays(TODAY, 5),
      'FR-ROUND',
    ).batch;
    const rounded = convert(fx2, source2.id, 1, 2, addDays(TODAY, 90));
    expect(rounded.batch.unit_cost).toBe(5001); // 5000.5 → 5001
    const roundedUp = convert(
      { ...fx2, db: rounded.db },
      source2.id,
      1,
      2,
      addDays(TODAY, 90),
    );
    expect(roundedUp.batch.unit_cost).toBe(5001);
    expect(roundedUp.conversion.notes).toBeNull();
  });

  it('konversi seluruh sisa menandai batch sumber CONVERTED', () => {
    const fx = createBase();
    const source = addBatch(
      fx,
      fx.fresh.id,
      2,
      17_500,
      addDays(TODAY, 2),
      'FR-FULL',
    ).batch;
    const result = convert(fx, source.id, 2, 4, addDays(TODAY, 90));
    const sourceAfter = result.db.stock_batches.find((b) => b.id === source.id)!;
    expect(sourceAfter.remaining_qty).toBe(0);
    expect(sourceAfter.status).toBe('CONVERTED');
    expect(result.batch.unit_cost).toBe(8_750);
  });

  it('menolak sumber tidak valid, target salah, dan tanggal kedaluwarsa salah', () => {
    const fx = createBase();
    const freshBatch = addBatch(
      fx,
      fx.fresh.id,
      4,
      18_000,
      addDays(TODAY, 2),
      'FR-NEAR',
    ).batch;
    const frozenBatch = addBatch(
      fx,
      fx.frozen.id,
      4,
      9_000,
      addDays(TODAY, 40),
      'FZ-READY',
    ).batch;
    const expiredBatch = addBatch(
      fx,
      fx.fresh.id,
      5,
      17_000,
      addDays(TODAY, -1),
      'FR-EXP',
      { received: addDays(TODAY, -4) },
    ).batch;

    // Qty / pack harus integer positif.
    for (const qty of [0, -1, 1.5]) {
      expectDomainError(() => convert(fx, freshBatch.id, qty, 2, addDays(TODAY, 90)));
      expectDomainError(() => convert(fx, freshBatch.id, 1, qty, addDays(TODAY, 90)));
    }
    // Melebihi sisa batch.
    expectDomainError(
      () => convert(fx, freshBatch.id, 5, 10, addDays(TODAY, 90)),
      /melebihi sisa batch/,
    );
    // Sumber kedaluwarsa atau sudah tidak aktif.
    expectDomainError(
      () => convert(fx, expiredBatch.id, 1, 2, addDays(TODAY, 90)),
      /tidak aktif atau sudah kedaluwarsa/,
    );
    // Sumber harus produk segar; target harus produk frozen.
    expectDomainError(
      () => convert(fx, frozenBatch.id, 1, 2, addDays(TODAY, 90)),
      /alpukat segar/,
    );
    expectDomainError(
      () => convert(fx, freshBatch.id, 1, 2, addDays(TODAY, 90), { targetId: fx.fresh.id }),
      /Alpukat Frozen 500 g/,
    );
    // Tanggal kedaluwarsa baru: wajib > hari ini dan > expiry sumber.
    expectDomainError(
      () => convert(fx, freshBatch.id, 1, 2, TODAY),
      /setelah hari ini/,
    );
    expectDomainError(
      () => convert(fx, freshBatch.id, 1, 2, addDays(TODAY, -2)),
      /setelah hari ini/,
    );
    expectDomainError(
      () => convert(fx, freshBatch.id, 1, 2, addDays(TODAY, 2)),
      /lebih panjang/,
    );
    expectDomainError(
      () => convert(fx, freshBatch.id, 1, 2, addDays(TODAY, 1)),
      /lebih panjang/,
    );
    expectDomainError(
      () => convert(fx, freshBatch.id, 1, 2, 'bukan-tanggal'),
      /tidak valid/,
    );
    expectDomainError(
      () =>
        convertToFrozen(
          fx.db,
          {
            source_batch_id: 'tidak-ada',
            target_product_id: fx.frozen.id,
            source_qty_kg: 1,
            output_qty_500g: 2,
            new_expiry_date: addDays(TODAY, 90),
          },
          NOW,
          TODAY,
        ),
      /tidak ditemukan/,
    );
    // Tidak ada perubahan data akibat semua kegagalan di atas.
    expect(fx.db.frozen_conversions).toHaveLength(0);
    expect(
      fx.db.stock_batches.find((b) => b.id === freshBatch.id)!.remaining_qty,
    ).toBe(4);
  });
});

describe('pencatatan barang busuk (susut)', () => {
  function waste(
    db: Database,
    batchId: string,
    qty: number,
    opts: {
      reason?: string;
      incident?: string;
      now?: Date;
      today?: string;
    } = {},
  ) {
    return logWaste(
      db,
      {
        batch_id: batchId,
        qty,
        reason: opts.reason ?? 'Busuk dan tidak layak jual',
        incident_date: opts.incident ?? opts.today ?? TODAY,
      },
      opts.now ?? NOW,
      opts.today ?? TODAY,
    );
  }

  it('batch kedaluwarsa tetap EXPIRED dan nilai susut = qty × modal', () => {
    const fx = createBase();
    const batch = addBatch(
      fx,
      fx.fresh.id,
      5,
      17_000,
      addDays(TODAY, -1),
      'FR-EXP',
      { received: addDays(TODAY, -5) },
    ).batch;
    const result = waste(fx.db, batch.id, 2, { reason: '  Busuk  ' });
    const after = result.db.stock_batches.find((b) => b.id === batch.id)!;
    expect(after.remaining_qty).toBe(3);
    expect(after.status).toBe('EXPIRED');
    expect(result.waste).toMatchObject({
      product_id: fx.fresh.id,
      batch_id: batch.id,
      qty: 2,
      unit_label: 'kg',
      reason: 'Busuk',
      estimated_loss: 34_000,
      logged_at: NOW.toISOString(),
    });
    expect(result.db.waste_logs).toHaveLength(1);
  });

  it('batch non-kedaluwarsa: sebagian tetap ACTIVE, habis menjadi DEPLETED', () => {
    const fx = createBase();
    const fresh = addBatch(
      fx,
      fx.fresh.id,
      5,
      12_000,
      addDays(TODAY, 5),
      'FR-A',
    ).batch;
    const frozen = addBatch(
      fx,
      fx.frozen.id,
      3,
      9_000,
      addDays(TODAY, 20),
      'FZ-A',
    ).batch;

    const partial = waste(fx.db, fresh.id, 2);
    fx.db = partial.db;
    expect(fx.db.stock_batches.find((b) => b.id === fresh.id)).toMatchObject({
      remaining_qty: 3,
      status: 'ACTIVE',
    });
    expect(partial.waste.estimated_loss).toBe(24_000);

    const full = waste(fx.db, fresh.id, 3);
    fx.db = full.db;
    expect(fx.db.stock_batches.find((b) => b.id === fresh.id)).toMatchObject({
      remaining_qty: 0,
      status: 'DEPLETED',
    });
    expect(full.waste.estimated_loss).toBe(36_000);

    // Batch habis tidak bisa dicatat susut lagi.
    expectDomainError(() => waste(fx.db, fresh.id, 1), /tidak memiliki sisa/);

    // Batch frozen: satuan pack 500 g.
    const frozenWaste = waste(fx.db, frozen.id, 1);
    fx.db = frozenWaste.db;
    expect(frozenWaste.waste.unit_label).toBe('500g');
    expect(frozenWaste.waste.estimated_loss).toBe(9_000);
    expect(fx.db.stock_batches.find((b) => b.id === frozen.id)).toMatchObject({
      remaining_qty: 2,
      status: 'ACTIVE',
    });
  });

  it('tanggal kejadian masa lalu mempertahankan jam pencatatan WIB', () => {
    const fx = createBase();
    const batch = addBatch(
      fx,
      fx.fresh.id,
      5,
      10_000,
      addDays(TODAY, 10),
      'FR-A',
    ).batch;
    // now = 2026-06-15T03:45:12.345Z = 10:45:12.345 WIB
    const now = new Date('2026-06-15T03:45:12.345Z');
    const past = waste(fx.db, batch.id, 1, {
      incident: '2026-06-12',
      now,
    });
    expect(past.waste.logged_at).toBe(
      new Date('2026-06-12T10:45:12.345+07:00').toISOString(),
    );
    expect(past.waste.logged_at).toBe('2026-06-12T03:45:12.345Z');
  });

  it('validasi input susut', () => {
    const fx = createBase();
    const batch = addBatch(
      fx,
      fx.fresh.id,
      3,
      10_000,
      addDays(TODAY, 5),
      'FR-A',
    ).batch;
    for (const qty of [0, -1, 1.5]) {
      expectDomainError(() => waste(fx.db, batch.id, qty), /Jumlah barang busuk/);
    }
    expectDomainError(() => waste(fx.db, batch.id, 4), /melebihi sisa batch/);
    expectDomainError(
      () => waste(fx.db, batch.id, 1, { reason: '   ' }),
      /Alasan/,
    );
    expectDomainError(
      () => waste(fx.db, batch.id, 1, { incident: addDays(TODAY, 1) }),
      /tidak boleh di masa depan/,
    );
    expectDomainError(
      () => waste(fx.db, batch.id, 1, { incident: '2026-02-30' }),
      /tidak valid/,
    );
    expectDomainError(() => waste(fx.db, 'tidak-ada', 1), /tidak ditemukan/);
    expect(fx.db.waste_logs).toHaveLength(0);
    expect(fx.db.stock_batches[0].remaining_qty).toBe(3);
  });
});
