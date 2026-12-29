import { addDays, todayWib, wibIso } from './domain/dates';
import {
  addStockBatch,
  cancelOrder,
  confirmOrder,
  convertToFrozen,
  createEmptyDatabase,
  createOrder,
  logWaste,
} from './domain/operations';
import type {
  CreateOrderItemInput,
  Database,
  FulfillmentType,
  Order,
  PaymentMethod,
  StockBatch,
} from './domain/types';

function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

function proofPlaceholder(title: string, subtitle: string, color: string): string {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">
  <rect width="480" height="320" rx="24" fill="#f8fafc"/>
  <rect x="24" y="24" width="432" height="64" rx="14" fill="${color}"/>
  <text x="48" y="64" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">${title}</text>
  <rect x="24" y="108" width="432" height="188" rx="14" fill="#ffffff" stroke="#e2e8f0"/>
  <text x="48" y="152" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#0f172a">${subtitle}</text>
  <text x="48" y="188" font-family="Arial, sans-serif" font-size="14" fill="#475569">Status: BERHASIL (DEMO)</text>
  <text x="48" y="214" font-family="Arial, sans-serif" font-size="14" fill="#475569">Dokumen ini hanya contoh bukti untuk data awal.</text>
  <line x1="48" y1="236" x2="432" y2="236" stroke="#e2e8f0" stroke-width="2"/>
  <text x="48" y="268" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Apokat-Apoket - Data Demo</text>
</svg>`;
  return svgDataUrl(svg);
}

function qrisPlaceholder(): string {
  const cells: string[] = [];
  const n = 21;
  const size = 11;
  const originX = (480 - n * size) / 2;
  const originY = 110;
  const inFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (inFinder(r, c)) continue;
      if ((r * 3 + c * 5 + r * c) % 7 < 3) {
        cells.push(
          `<rect x="${originX + c * size}" y="${originY + r * size}" width="${size}" height="${size}" fill="#0f172a"/>`,
        );
      }
    }
  }
  const finder = (x: number, y: number) =>
    `<rect x="${x}" y="${y}" width="${7 * size}" height="${7 * size}" fill="#0f172a"/>` +
    `<rect x="${x + size}" y="${y + size}" width="${5 * size}" height="${5 * size}" fill="#ffffff"/>` +
    `<rect x="${x + 2 * size}" y="${y + 2 * size}" width="${3 * size}" height="${3 * size}" fill="#0f172a"/>`;
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="480" height="560" viewBox="0 0 480 560">
  <rect width="480" height="560" rx="24" fill="#ffffff"/>
  <rect x="0" y="0" width="480" height="82" rx="24" fill="#166534"/>
  <text x="240" y="40" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">QRIS DEMO</text>
  <text x="240" y="64" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#dcfce7">Apokat-Apoket - contoh gambar QRIS</text>
  <rect x="${originX - 12}" y="${originY - 12}" width="${n * size + 24}" height="${n * size + 24}" rx="10" fill="#ffffff" stroke="#e2e8f0"/>
  ${cells.join('')}
  ${finder(originX, originY)}
  ${finder(originX + (n - 7) * size, originY)}
  ${finder(originX, originY + (n - 7) * size)}
  <text x="240" y="${originY + n * size + 38}" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#334155">Ganti gambar ini di menu Pengaturan Admin</text>
  <text x="240" y="${originY + n * size + 60}" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#64748b">Gambar hanya placeholder offline, bukan QRIS asli.</text>
</svg>`;
  return svgDataUrl(svg);
}

export function createSeedDatabase(now: Date = new Date()): Database {
  const D = todayWib(now);
  const dayStartMs = new Date(`${D}T00:00:00+07:00`).getTime();
  const span = Math.max(0, now.getTime() - dayStartMs);
  const todayAt = (fraction: number) =>
    new Date(dayStartMs + Math.floor(span * fraction));
  const at = (date: string, time: string) => new Date(`${date}T${time}+07:00`);

  let db = createEmptyDatabase(now);
  const productIso = wibIso(addDays(D, -90), '08:00:00');
  db.products = [
    {
      id: 'prod-fresh',
      name: 'Alpukat Segar',
      category: 'FRESH_KG',
      unit_label: 'kg',
      price: 30_000,
      description:
        'Alpukat segar pilihan untuk konsumsi harian. Dijual per kilogram.',
      image_data: '',
      is_active: true,
      created_at: productIso,
      updated_at: productIso,
    },
    {
      id: 'prod-frozen',
      name: 'Alpukat Frozen 500 g',
      category: 'FROZEN_500G',
      unit_label: '500g',
      price: 22_000,
      description:
        'Alpukat matang yang dibekukan per 500 gram agar lebih tahan lama.',
      image_data: '',
      is_active: true,
      created_at: productIso,
      updated_at: productIso,
    },
  ];
  db.settings = {
    ...db.settings,
    banners: [],
    qris_image_data: qrisPlaceholder(),
    updated_at: now.toISOString(),
  };

  const proofTransfer = proofPlaceholder(
    'BUKTI TRANSFER',
    'Transfer Bank Contoh Nusantara',
    '#0f766e',
  );
  const proofQris = proofPlaceholder(
    'BUKTI QRIS',
    'Pembayaran QRIS Demo',
    '#7c3aed',
  );

  const addBatch = (params: {
    product_id: string;
    batch_code: string;
    qty: number;
    unit_cost: number;
    received: string;
    expiry: string;
    createdNow?: Date;
  }): StockBatch => {
    const result = addStockBatch(
      db,
      {
        product_id: params.product_id,
        qty: params.qty,
        unit_cost: params.unit_cost,
        received_date: params.received,
        expiry_date: params.expiry,
        batch_code: params.batch_code,
      },
      params.createdNow ?? at(params.received, '08:00:00'),
      params.received,
    );
    db = result.db;
    return result.batch;
  };

  const placeOrder = (params: {
    date: string;
    createdNow?: Date;
    confirmedNow?: Date;
    cancelledNow?: Date;
    payment_method: PaymentMethod;
    proof?: string | null;
    items: CreateOrderItemInput[];
    name: string;
    contact: string;
    fulfillment?: FulfillmentType;
    notes?: string | null;
  }): Order => {
    const created = createOrder(
      db,
      {
        customer_name: params.name,
        customer_contact: params.contact,
        fulfillment_type: params.fulfillment ?? 'PICKUP',
        notes: params.notes ?? null,
        payment_method: params.payment_method,
        payment_proof_url_or_data: params.proof ?? null,
        items: params.items,
      },
      params.createdNow ?? at(params.date, '09:30:00'),
      params.date,
    );
    db = created.db;
    if (params.cancelledNow) {
      db = cancelOrder(db, created.order.id, params.date).db;
    } else {
      db = confirmOrder(
        db,
        created.order.id,
        params.confirmedNow ?? at(params.date, '10:00:00'),
        params.date,
      ).db;
    }
    return created.order;
  };

  const fresh = 'prod-fresh';
  const frozen = 'prod-frozen';

  /* ----------------------------- Batch historis ---------------------------- */
  addBatch({
    product_id: fresh,
    batch_code: 'FR-HIST-1',
    qty: 2,
    unit_cost: 15_500,
    received: addDays(D, -65),
    expiry: addDays(D, -50),
  });

  /* ------------------------- Riwayat penjualan lampau ---------------------- */
  placeOrder({
    date: addDays(D, -60),
    payment_method: 'CASH_AT_STORE',
    items: [{ product_id: fresh, qty: 2 }],
    name: 'Ibu Sari',
    contact: '0812-1111-0001',
  });

  // Batch berikutnya ditambahkan berurutan sesuai kronologi agar normalisasi
  // status kedaluwarsa terhadap tanggal kejadian tidak saling memengaruhi.
  addBatch({
    product_id: fresh,
    batch_code: 'FR-HIST-2',
    qty: 3,
    unit_cost: 16_500,
    received: addDays(D, -48),
    expiry: addDays(D, -25),
  });

  addBatch({
    product_id: frozen,
    batch_code: 'FZ-HIST-1',
    qty: 20,
    unit_cost: 9_000,
    received: addDays(D, -50),
    expiry: addDays(D, 40),
  });

  placeOrder({
    date: addDays(D, -40),
    payment_method: 'TRANSFER',
    proof: proofTransfer,
    items: [
      { product_id: fresh, qty: 3 },
      { product_id: frozen, qty: 2 },
    ],
    name: 'Bapak Hendra',
    contact: '0812-1111-0002',
  });

  addBatch({
    product_id: fresh,
    batch_code: 'FR-HIST-3',
    qty: 4,
    unit_cost: 17_000,
    received: addDays(D, -28),
    expiry: addDays(D, -12),
  });

  placeOrder({
    date: addDays(D, -20),
    payment_method: 'CASH_AT_STORE',
    items: [
      { product_id: fresh, qty: 2 },
      { product_id: frozen, qty: 2 },
    ],
    name: 'Ibu Maya',
    contact: '0812-1111-0003',
  });

  const hist3 = db.stock_batches.find(
    (batch) => batch.batch_code === 'FR-HIST-3',
  );
  if (!hist3) throw new Error('Seed gagal: batch FR-HIST-3 tidak ditemukan.');

  /* ----------------------- Konversi frozen historis ----------------------- */
  {
    const converted = convertToFrozen(
      db,
      {
        source_batch_id: hist3.id,
        target_product_id: frozen,
        source_qty_kg: 2,
        output_qty_500g: 4,
        new_expiry_date: addDays(D, -18 + 90),
        notes: 'Konversi stok menjelang matang (data demo)',
      },
      at(addDays(D, -18), '11:00:00'),
      addDays(D, -18),
    );
    db = converted.db;
    // Kode batch keluaran dibuat tetap agar seed deterministik.
    const output = db.stock_batches.find((b) => b.id === converted.batch.id);
    if (output) output.batch_code = 'FZ-CONV-HIST';
  }

  addBatch({
    product_id: fresh,
    batch_code: 'FR-EXP',
    qty: 6,
    unit_cost: 17_000,
    received: addDays(D, -12),
    expiry: addDays(D, -1),
  });

  placeOrder({
    date: addDays(D, -10),
    payment_method: 'TRANSFER',
    proof: proofTransfer,
    items: [
      { product_id: fresh, qty: 2 },
      { product_id: frozen, qty: 2 },
    ],
    name: 'Bapak Rizky',
    contact: '0812-1111-0004',
  });

  addBatch({
    product_id: fresh,
    batch_code: 'FR-CONV',
    qty: 2,
    unit_cost: 17_500,
    received: addDays(D, -4),
    expiry: addDays(D, 2),
  });
  addBatch({
    product_id: fresh,
    batch_code: 'FR-NEAR',
    qty: 10,
    unit_cost: 18_000,
    received: addDays(D, -3),
    expiry: addDays(D, 1),
  });
  addBatch({
    product_id: fresh,
    batch_code: 'FR-SAFE',
    qty: 12,
    unit_cost: 18_500,
    received: addDays(D, -2),
    expiry: addDays(D, 6),
  });

  placeOrder({
    date: addDays(D, -2),
    payment_method: 'CASH_AT_STORE',
    items: [
      { product_id: fresh, qty: 1 },
      { product_id: frozen, qty: 1 },
    ],
    name: 'Ibu Lestari',
    contact: '0812-1111-0005',
  });

  /* ------------------------------ Aktivitas hari ini ----------------------- */
  addBatch({
    product_id: fresh,
    batch_code: 'FR-NEW',
    qty: 20,
    unit_cost: 19_000,
    received: D,
    expiry: addDays(D, 10),
    createdNow: todayAt(0.15),
  });

  const convBatch = db.stock_batches.find(
    (batch) => batch.batch_code === 'FR-CONV',
  );
  if (!convBatch) throw new Error('Seed gagal: batch FR-CONV tidak ditemukan.');

  // Konversi hari ini memastikan laporan bulanan selalu memiliki data konversi.
  {
    const converted = convertToFrozen(
      db,
      {
        source_batch_id: convBatch.id,
        target_product_id: frozen,
        source_qty_kg: 1,
        output_qty_500g: 2,
        new_expiry_date: addDays(D, 90),
        notes: 'Konversi hari ini (data demo)',
      },
      todayAt(0.4),
      D,
    );
    db = converted.db;
    const output = db.stock_batches.find((b) => b.id === converted.batch.id);
    if (output) output.batch_code = 'FZ-CONV-TODAY';
  }

  placeOrder({
    date: D,
    createdNow: todayAt(0.6),
    confirmedNow: todayAt(0.65),
    payment_method: 'CASH_AT_STORE',
    items: [
      { product_id: fresh, qty: 2 },
      { product_id: frozen, qty: 2 },
    ],
    name: 'Bapak Dimas',
    contact: '0812-1111-0006',
  });

  // Pesanan dibatalkan: tidak pernah memotong stok.
  {
    const created = createOrder(
      db,
      {
        customer_name: 'Andi Wijaya',
        customer_contact: '0812-1111-0007',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'TRANSFER',
        payment_proof_url_or_data: proofTransfer,
        items: [{ product_id: fresh, qty: 1 }],
      },
      todayAt(0.7),
      D,
    );
    db = cancelOrder(created.db, created.order.id, D).db;
  }

  // Susut hari ini dari batch yang sudah kedaluwarsa (sebagian, sisanya tetap tampil).
  const expiredBatch = db.stock_batches.find(
    (batch) => batch.batch_code === 'FR-EXP',
  );
  if (!expiredBatch) throw new Error('Seed gagal: batch FR-EXP tidak ditemukan.');
  {
    const wasted = logWaste(
      db,
      {
        batch_id: expiredBatch.id,
        qty: 2,
        reason: 'Busuk dan tidak layak jual',
        incident_date: D,
      },
      todayAt(0.8),
      D,
    );
    db = wasted.db;
  }

  // Antrean pesanan menunggu konfirmasi admin.
  {
    db = createOrder(
      db,
      {
        customer_name: 'Siti Rahma',
        customer_contact: '0812-2222-0001',
        fulfillment_type: 'DELIVERY',
        notes: 'Antar ke Jl. Melati No. 8, Yogyakarta (setelah konfirmasi admin).',
        payment_method: 'TRANSFER',
        payment_proof_url_or_data: proofTransfer,
        items: [
          { product_id: fresh, qty: 2 },
          { product_id: frozen, qty: 1 },
        ],
      },
      todayAt(0.9),
      D,
    ).db;
    db = createOrder(
      db,
      {
        customer_name: 'Budi Santoso',
        customer_contact: '0812-2222-0002',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'QRIS',
        payment_proof_url_or_data: proofQris,
        items: [{ product_id: fresh, qty: 1 }],
      },
      todayAt(0.92),
      D,
    ).db;
    db = createOrder(
      db,
      {
        customer_name: 'Dewi Lestari',
        customer_contact: '0812-2222-0003',
        fulfillment_type: 'PICKUP',
        notes: 'Akan bayar di toko saat pengambilan.',
        payment_method: 'CASH_AT_STORE',
        payment_proof_url_or_data: null,
        items: [{ product_id: frozen, qty: 2 }],
      },
      todayAt(0.94),
      D,
    ).db;
  }

  db.seeded_at = now.toISOString();
  return db;
}
