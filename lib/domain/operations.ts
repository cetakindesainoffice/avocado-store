import { isValidDateString, toWibDateString } from './dates';
import { DomainError } from './errors';
import { PAYMENT_LABELS, UNIT_LABELS } from './format';
import type {
  AddStockBatchInput,
  ConvertToFrozenInput,
  CreateOrderInput,
  Database,
  FrozenConversion,
  LogWasteInput,
  Order,
  OrderItem,
  OrderItemAllocation,
  Product,
  ProductAvailability,
  ProductCreateInput,
  ProductUpdateInput,
  SettingsUpdateInput,
  StockBatch,
  StoreBanner,
  StoreSettings,
  WasteLog,
} from './types';
import {
  optionalTrimmed,
  requireNonEmpty,
  requireNonNegativeInt,
  requirePositiveInt,
  requirePositiveMoney,
} from './validation';

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const MAX_STORE_BANNERS = 6;
export const MAX_PRODUCT_DESCRIPTION_LENGTH = 500;

export function randomToken(length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += TOKEN_ALPHABET[Math.floor(Math.random() * TOKEN_ALPHABET.length)];
  }
  return out;
}

export function newId(prefix: string): string {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${prefix}_${cryptoObj.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}${randomToken(8).toLowerCase()}`;
}

export function cloneDatabase(db: Database): Database {
  return JSON.parse(JSON.stringify(db)) as Database;
}

export function defaultSettings(now: Date = new Date()): StoreSettings {
  return {
    id: 'store',
    store_name: 'Apokat-Apoket',
    address: 'Jl. Alpukat Segar No. 1, Yogyakarta',
    phone: '0812-0000-0000',
    bank_name: 'Bank Contoh Nusantara',
    bank_account_number: '1234567890',
    bank_account_holder: 'Apokat-Apoket Demo',
    qris_image_data: '',
    payment_instructions:
      'Selesaikan pembayaran sesuai informasi di atas, lalu unggah bukti transaksi. Pesanan diproses setelah admin memverifikasi pembayaran.',
    banners: [],
    updated_at: now.toISOString(),
  };
}

/**
 * Memperbarui default branding lama yang tersimpan di pengaturan tanpa
 * mengubah nama toko/pemilik rekening yang sudah dikustomisasi admin.
 */
export function migrateLegacyStoreBranding(settings: StoreSettings): {
  settings: StoreSettings;
  changed: boolean;
} {
  let next = settings;
  let changed = false;
  if (next.store_name === 'Avocadoid') {
    next = { ...next, store_name: 'Apokat-Apoket' };
    changed = true;
  }
  if (next.bank_account_holder === 'Avocadoid Demo') {
    next = { ...next, bank_account_holder: 'Apokat-Apoket Demo' };
    changed = true;
  }
  return { settings: next, changed };
}

export function createEmptyDatabase(now: Date = new Date()): Database {
  return {
    schema_version: 1,
    seeded_at: now.toISOString(),
    products: [],
    stock_batches: [],
    frozen_conversions: [],
    orders: [],
    order_items: [],
    order_item_allocations: [],
    waste_logs: [],
    settings: defaultSettings(now),
  };
}

/**
 * Menandai batch ACTIVE yang sudah melewati expiry_date sebagai EXPIRED.
 * Mengembalikan objek database yang sama bila tidak ada perubahan.
 */
export function normalizeDatabase(
  db: Database,
  today: string,
): { db: Database; changed: boolean } {
  let changed = false;

  const batches = Array.isArray(db.stock_batches)
    ? db.stock_batches.map((batch) => {
        if (
          batch.status === 'ACTIVE' &&
          batch.remaining_qty > 0 &&
          batch.expiry_date < today
        ) {
          changed = true;
          return { ...batch, status: 'EXPIRED' as const };
        }
        return batch;
      })
    : db.stock_batches;

  // Kompatibilitas data lokal lama: produk belum memiliki description/image_data.
  const products = Array.isArray(db.products)
    ? db.products.map((product) => {
        if (!product || typeof product !== 'object') return product;
        let next = product;
        if (typeof product.description !== 'string') {
          next = { ...next, description: '' };
          changed = true;
        }
        if (typeof product.image_data !== 'string') {
          next = { ...next, image_data: '' };
          changed = true;
        }
        return next;
      })
    : db.products;

  // Kompatibilitas data lokal lama: pengaturan belum memiliki banners.
  let settings = db.settings;
  if (settings && typeof settings === 'object') {
    if (!Array.isArray(settings.banners)) {
      settings = { ...settings, banners: [] };
      changed = true;
    } else {
      const sanitized: StoreBanner[] = [];
      let bannersChanged = false;
      for (const banner of settings.banners) {
        if (
          sanitized.length < MAX_STORE_BANNERS &&
          banner &&
          typeof banner === 'object' &&
          typeof banner.id === 'string' &&
          banner.id.trim().length > 0 &&
          typeof banner.image_data === 'string' &&
          banner.image_data.startsWith('data:image/')
        ) {
          sanitized.push(banner);
        } else {
          bannersChanged = true;
        }
      }
      if (bannersChanged) {
        settings = { ...settings, banners: sanitized };
        changed = true;
      }
    }

    // Migrasi branding lama: default storefront yang tersimpan di data lokal
    // diperbarui ke nama baru tanpa mengubah pengaturan kustom admin.
    const branding = migrateLegacyStoreBranding(settings);
    if (branding.changed) {
      settings = branding.settings;
      changed = true;
    }
  }

  if (!changed) return { db, changed: false };
  return {
    db: { ...db, stock_batches: batches, products, settings },
    changed: true,
  };
}

export function sortFefo(a: StockBatch, b: StockBatch): number {
  return (
    a.expiry_date.localeCompare(b.expiry_date) ||
    a.received_date.localeCompare(b.received_date) ||
    a.batch_code.localeCompare(b.batch_code)
  );
}

/** Batch yang dapat dijual/dikonversi pada tanggal `today`. */
export function getSellableBatches(
  db: Database,
  productId: string,
  today: string,
): StockBatch[] {
  return db.stock_batches
    .filter(
      (batch) =>
        batch.product_id === productId &&
        batch.status === 'ACTIVE' &&
        batch.remaining_qty > 0 &&
        batch.expiry_date >= today,
    )
    .sort(sortFefo);
}

export function getSellableQty(
  db: Database,
  productId: string,
  today: string,
): number {
  return getSellableBatches(db, productId, today).reduce(
    (sum, batch) => sum + batch.remaining_qty,
    0,
  );
}

export function computeAvailability(
  db: Database,
  today: string,
): Record<string, ProductAvailability> {
  const result: Record<string, ProductAvailability> = {};
  for (const product of db.products) {
    const batches = getSellableBatches(db, product.id, today);
    result[product.id] = {
      product_id: product.id,
      sellable_qty: batches.reduce((sum, batch) => sum + batch.remaining_qty, 0),
      nearest_expiry: batches.length > 0 ? batches[0].expiry_date : null,
    };
  }
  return result;
}

/** Alokasi FEFO murni (tanpa mutasi) untuk daftar batch & qty yang diminta. */
export function allocateFefo(
  batches: StockBatch[],
  qty: number,
): Array<{ batch: StockBatch; qty: number }> | null {
  const ordered = [...batches].sort(sortFefo);
  const total = ordered.reduce((sum, batch) => sum + batch.remaining_qty, 0);
  if (total < qty) return null;
  const result: Array<{ batch: StockBatch; qty: number }> = [];
  let needed = qty;
  for (const batch of ordered) {
    if (needed <= 0) break;
    const take = Math.min(batch.remaining_qty, needed);
    if (take <= 0) continue;
    result.push({ batch, qty: take });
    needed -= take;
  }
  return needed === 0 ? result : null;
}

export function generateBatchCode(
  db: Database,
  category: Product['category'],
  today: string,
): string {
  const prefix = category === 'FRESH_KG' ? 'FR' : 'FZ';
  const datePart = today.slice(2).replace(/-/g, '');
  const existing = new Set(
    db.stock_batches.map((batch) => batch.batch_code.toUpperCase()),
  );
  for (let i = 0; i < 100; i += 1) {
    const code = `${prefix}-${datePart}-${randomToken(3)}`;
    if (!existing.has(code)) return code;
  }
  throw new DomainError('Gagal membuat kode batch unik.');
}

export function generateOrderCode(db: Database, now: Date): string {
  const datePart = toWibDateString(now).slice(2).replace(/-/g, '');
  const existing = new Set(db.orders.map((order) => order.order_code.toUpperCase()));
  for (let i = 0; i < 100; i += 1) {
    const code = `AVC-${datePart}-${randomToken(4)}`;
    if (!existing.has(code)) return code;
  }
  throw new DomainError('Gagal membuat kode pesanan unik.');
}

/* -------------------------------------------------------------------------- */
/* Produk                                                                      */
/* -------------------------------------------------------------------------- */

function assertValidCategory(category: unknown): asserts category is Product['category'] {
  if (category !== 'FRESH_KG' && category !== 'FROZEN_500G') {
    throw new DomainError('Kategori produk tidak valid.');
  }
}

function validateProductDescription(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new DomainError('Deskripsi produk tidak valid.');
  }
  const description = value.trim();
  if (description.length > MAX_PRODUCT_DESCRIPTION_LENGTH) {
    throw new DomainError(
      `Deskripsi produk maksimal ${MAX_PRODUCT_DESCRIPTION_LENGTH} karakter.`,
    );
  }
  return description;
}

function validateImageData(value: unknown, label: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new DomainError(`${label} tidak valid.`);
  }
  const image = value.trim();
  if (image && !image.startsWith('data:image/')) {
    throw new DomainError(`${label} harus berupa data URL gambar yang valid.`);
  }
  return image;
}

function validateStoreBanners(
  value: unknown,
  fallback: StoreBanner[],
): StoreBanner[] {
  if (value === undefined) return fallback;
  if (!Array.isArray(value)) {
    throw new DomainError('Daftar banner toko tidak valid.');
  }
  if (value.length > MAX_STORE_BANNERS) {
    throw new DomainError(
      `Maksimal ${MAX_STORE_BANNERS} banner toko dapat disimpan.`,
    );
  }
  const seenIds = new Set<string>();
  return value.map((rawBanner, index) => {
    if (!rawBanner || typeof rawBanner !== 'object') {
      throw new DomainError(`Banner ke-${index + 1} tidak valid.`);
    }
    const image = validateImageData(
      (rawBanner as StoreBanner).image_data,
      `Gambar banner ke-${index + 1}`,
    );
    if (!image) {
      throw new DomainError(`Gambar banner ke-${index + 1} wajib diisi.`);
    }
    let id =
      typeof (rawBanner as StoreBanner).id === 'string'
        ? (rawBanner as StoreBanner).id.trim()
        : '';
    if (!id || seenIds.has(id)) {
      id = newId('bnr');
      while (seenIds.has(id)) id = newId('bnr');
    }
    seenIds.add(id);
    return { id, image_data: image };
  });
}

export function createProduct(
  db: Database,
  input: ProductCreateInput,
  now: Date,
): { db: Database; product: Product } {
  const next = cloneDatabase(db);
  const name = requireNonEmpty(input.name, 'Nama produk');
  assertValidCategory(input.category);
  const price = requirePositiveMoney(input.price, 'Harga jual');
  const description = validateProductDescription(input.description);
  const imageData = validateImageData(input.image_data, 'Gambar produk');
  if (
    next.products.some(
      (product) => product.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new DomainError(`Nama produk "${name}" sudah digunakan.`);
  }
  const iso = now.toISOString();
  const product: Product = {
    id: newId('prd'),
    name,
    category: input.category,
    unit_label: UNIT_LABELS[input.category],
    price,
    description,
    image_data: imageData,
    is_active: true,
    created_at: iso,
    updated_at: iso,
  };
  next.products.push(product);
  return { db: next, product };
}

export function updateProduct(
  db: Database,
  productId: string,
  input: ProductUpdateInput,
  now: Date,
): { db: Database; product: Product } {
  const next = cloneDatabase(db);
  const product = next.products.find((item) => item.id === productId);
  if (!product) throw new DomainError('Produk tidak ditemukan.');
  const name = requireNonEmpty(input.name, 'Nama produk');
  const price = requirePositiveMoney(input.price, 'Harga jual');
  if (typeof input.is_active !== 'boolean') {
    throw new DomainError('Status aktif produk tidak valid.');
  }
  if (
    next.products.some(
      (item) =>
        item.id !== productId &&
        item.name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new DomainError(`Nama produk "${name}" sudah digunakan.`);
  }
  const description =
    input.description !== undefined
      ? validateProductDescription(input.description)
      : product.description;
  const imageData =
    input.image_data !== undefined
      ? validateImageData(input.image_data, 'Gambar produk')
      : product.image_data;
  product.name = name;
  product.price = price;
  product.description = description;
  product.image_data = imageData;
  product.is_active = input.is_active;
  product.updated_at = now.toISOString();
  return { db: next, product };
}

export function deleteProduct(
  db: Database,
  productId: string,
): { db: Database } {
  const next = cloneDatabase(db);
  const index = next.products.findIndex((item) => item.id === productId);
  if (index < 0) throw new DomainError('Produk tidak ditemukan.');
  const referenced =
    next.stock_batches.some((batch) => batch.product_id === productId) ||
    next.order_items.some((item) => item.product_id === productId) ||
    next.frozen_conversions.some(
      (conversion) =>
        conversion.source_product_id === productId ||
        conversion.target_product_id === productId,
    ) ||
    next.waste_logs.some((waste) => waste.product_id === productId);
  if (referenced) {
    throw new DomainError(
      'Produk sudah memiliki riwayat stok/transaksi sehingga tidak dapat dihapus permanen. Nonaktifkan produk ini saja.',
    );
  }
  next.products.splice(index, 1);
  return { db: next };
}

/* -------------------------------------------------------------------------- */
/* Stok                                                                        */
/* -------------------------------------------------------------------------- */

export function addStockBatch(
  db: Database,
  input: AddStockBatchInput,
  now: Date,
  today: string,
): { db: Database; batch: StockBatch } {
  const next = cloneDatabase(normalizeDatabase(db, today).db);
  const product = next.products.find((item) => item.id === input.product_id);
  if (!product) throw new DomainError('Produk tidak ditemukan.');
  if (!product.is_active) {
    throw new DomainError(`Produk ${product.name} sedang nonaktif.`);
  }
  const qty = requirePositiveInt(input.qty, 'Jumlah stok');
  const unitCost = requireNonNegativeInt(input.unit_cost, 'Harga modal');
  if (!isValidDateString(input.received_date)) {
    throw new DomainError('Tanggal stok masuk tidak valid.');
  }
  if (!isValidDateString(input.expiry_date)) {
    throw new DomainError('Tanggal kedaluwarsa tidak valid.');
  }
  if (input.received_date > today) {
    throw new DomainError('Tanggal stok masuk tidak boleh di masa depan.');
  }
  if (input.expiry_date < input.received_date) {
    throw new DomainError(
      'Tanggal kedaluwarsa tidak boleh lebih awal dari tanggal stok masuk.',
    );
  }
  let batchCode = optionalTrimmed(input.batch_code);
  if (batchCode) {
    if (
      next.stock_batches.some(
        (batch) => batch.batch_code.toLowerCase() === batchCode.toLowerCase(),
      )
    ) {
      throw new DomainError(`Kode batch "${batchCode}" sudah digunakan.`);
    }
  } else {
    batchCode = generateBatchCode(next, product.category, today);
  }
  const batch: StockBatch = {
    id: newId('bat'),
    product_id: product.id,
    batch_code: batchCode,
    received_date: input.received_date,
    expiry_date: input.expiry_date,
    initial_qty: qty,
    remaining_qty: qty,
    unit_cost: unitCost,
    status: input.expiry_date < today ? 'EXPIRED' : 'ACTIVE',
    created_at: now.toISOString(),
  };
  next.stock_batches.push(batch);
  return { db: next, batch };
}

export function convertToFrozen(
  db: Database,
  input: ConvertToFrozenInput,
  now: Date,
  today: string,
): { db: Database; conversion: FrozenConversion; batch: StockBatch } {
  const next = cloneDatabase(normalizeDatabase(db, today).db);
  const qtyKg = requirePositiveInt(input.source_qty_kg, 'Jumlah alpukat segar');
  const packs = requirePositiveInt(input.output_qty_500g, 'Hasil pack frozen');

  const sourceBatch = next.stock_batches.find(
    (batch) => batch.id === input.source_batch_id,
  );
  if (!sourceBatch) throw new DomainError('Batch sumber tidak ditemukan.');
  const sourceProduct = next.products.find(
    (product) => product.id === sourceBatch.product_id,
  );
  if (!sourceProduct || sourceProduct.category !== 'FRESH_KG') {
    throw new DomainError('Sumber konversi harus berupa stok alpukat segar.');
  }
  if (!sourceProduct.is_active) {
    throw new DomainError('Produk sumber konversi sedang nonaktif.');
  }
  if (sourceBatch.status !== 'ACTIVE' || sourceBatch.expiry_date < today) {
    throw new DomainError(
      'Batch sumber tidak aktif atau sudah kedaluwarsa sehingga tidak dapat dikonversi.',
    );
  }
  if (qtyKg > sourceBatch.remaining_qty) {
    throw new DomainError(
      `Jumlah konversi melebihi sisa batch (${sourceBatch.remaining_qty} kg).`,
    );
  }

  const targetProduct = next.products.find(
    (product) => product.id === input.target_product_id,
  );
  if (!targetProduct || targetProduct.category !== 'FROZEN_500G') {
    throw new DomainError('Produk target harus produk Alpukat Frozen 500 g.');
  }
  if (!targetProduct.is_active) {
    throw new DomainError('Produk target sedang nonaktif.');
  }
  if (!isValidDateString(input.new_expiry_date)) {
    throw new DomainError('Tanggal kedaluwarsa baru tidak valid.');
  }
  if (input.new_expiry_date <= today) {
    throw new DomainError('Tanggal kedaluwarsa baru harus setelah hari ini.');
  }
  if (input.new_expiry_date <= sourceBatch.expiry_date) {
    throw new DomainError(
      'Tanggal kedaluwarsa baru harus lebih panjang dari tanggal kedaluwarsa batch sumber.',
    );
  }

  const costPerPack = Math.round(
    (qtyKg * sourceBatch.unit_cost) / packs,
  );
  sourceBatch.remaining_qty -= qtyKg;
  if (sourceBatch.remaining_qty === 0) {
    sourceBatch.status = 'CONVERTED';
  }

  const iso = now.toISOString();
  const batch: StockBatch = {
    id: newId('bat'),
    product_id: targetProduct.id,
    batch_code: generateBatchCode(next, targetProduct.category, today),
    received_date: today,
    expiry_date: input.new_expiry_date,
    initial_qty: packs,
    remaining_qty: packs,
    unit_cost: costPerPack,
    status: 'ACTIVE',
    created_at: iso,
  };
  next.stock_batches.push(batch);

  const conversion: FrozenConversion = {
    id: newId('cnv'),
    source_batch_id: sourceBatch.id,
    source_product_id: sourceProduct.id,
    source_qty_kg: qtyKg,
    target_product_id: targetProduct.id,
    output_qty_500g: packs,
    output_batch_id: batch.id,
    new_expiry_date: input.new_expiry_date,
    converted_at: iso,
    notes: optionalTrimmed(input.notes) || null,
  };
  next.frozen_conversions.push(conversion);

  return { db: next, conversion, batch };
}

export function logWaste(
  db: Database,
  input: LogWasteInput,
  now: Date,
  today: string,
): { db: Database; waste: WasteLog } {
  const next = cloneDatabase(normalizeDatabase(db, today).db);
  const batch = next.stock_batches.find((item) => item.id === input.batch_id);
  if (!batch) throw new DomainError('Batch tidak ditemukan.');
  const product = next.products.find((item) => item.id === batch.product_id);
  if (!product) throw new DomainError('Produk batch tidak ditemukan.');
  if (batch.remaining_qty <= 0) {
    throw new DomainError('Batch ini sudah tidak memiliki sisa stok.');
  }
  const qty = requirePositiveInt(input.qty, 'Jumlah barang busuk');
  if (qty > batch.remaining_qty) {
    throw new DomainError(
      `Jumlah susut melebihi sisa batch (${batch.remaining_qty} ${product.unit_label}).`,
    );
  }
  const reason = requireNonEmpty(input.reason, 'Alasan');
  if (!isValidDateString(input.incident_date)) {
    throw new DomainError('Tanggal kejadian tidak valid.');
  }
  if (input.incident_date > today) {
    throw new DomainError('Tanggal kejadian tidak boleh di masa depan.');
  }

  const estimatedLoss = qty * batch.unit_cost;
  // Gabungkan tanggal kejadian dengan jam pencatatan saat ini dalam WIB.
  const wibNow = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const timePart = wibNow.toISOString().slice(11, 23);
  const loggedAt =
    input.incident_date === today
      ? now.toISOString()
      : new Date(`${input.incident_date}T${timePart}+07:00`).toISOString();

  batch.remaining_qty -= qty;
  if (batch.expiry_date < today) {
    batch.status = 'EXPIRED';
  } else if (batch.remaining_qty === 0) {
    batch.status = 'DEPLETED';
  } else {
    batch.status = 'ACTIVE';
  }

  const waste: WasteLog = {
    id: newId('wst'),
    product_id: product.id,
    batch_id: batch.id,
    qty,
    unit_label: product.unit_label,
    reason,
    estimated_loss: estimatedLoss,
    logged_at: loggedAt,
  };
  next.waste_logs.push(waste);

  return { db: next, waste };
}

/* -------------------------------------------------------------------------- */
/* Pesanan                                                                     */
/* -------------------------------------------------------------------------- */

export function createOrder(
  db: Database,
  input: CreateOrderInput,
  now: Date,
  today: string,
): { db: Database; order: Order; items: OrderItem[] } {
  const next = cloneDatabase(normalizeDatabase(db, today).db);
  const customerName = requireNonEmpty(input.customer_name, 'Nama pemesan');
  const customerContact = requireNonEmpty(input.customer_contact, 'Kontak pemesan');

  if (input.fulfillment_type !== 'PICKUP' && input.fulfillment_type !== 'DELIVERY') {
    throw new DomainError('Metode pengambilan/pengiriman tidak valid.');
  }
  if (
    input.payment_method !== 'TRANSFER' &&
    input.payment_method !== 'QRIS' &&
    input.payment_method !== 'CASH_AT_STORE'
  ) {
    throw new DomainError('Metode pembayaran tidak valid.');
  }

  let proof: string | null = null;
  if (input.payment_method === 'TRANSFER' || input.payment_method === 'QRIS') {
    if (
      typeof input.payment_proof_url_or_data !== 'string' ||
      input.payment_proof_url_or_data.trim().length === 0
    ) {
      throw new DomainError(
        `Bukti pembayaran wajib diunggah untuk metode ${PAYMENT_LABELS[input.payment_method]}.`,
      );
    }
    proof = input.payment_proof_url_or_data.trim();
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new DomainError('Keranjang masih kosong.');
  }

  const orderId = newId('ord');
  const iso = now.toISOString();
  const items: OrderItem[] = [];
  const seenProducts = new Set<string>();
  let totalAmount = 0;

  for (const rawItem of input.items) {
    const qty = requirePositiveInt(rawItem.qty, 'Jumlah item');
    if (!rawItem.product_id) {
      throw new DomainError('Produk pada keranjang tidak valid.');
    }
    if (seenProducts.has(rawItem.product_id)) {
      throw new DomainError(
        'Produk yang sama tidak boleh muncul lebih dari sekali dalam satu pesanan.',
      );
    }
    seenProducts.add(rawItem.product_id);

    const product = next.products.find((item) => item.id === rawItem.product_id);
    if (!product) {
      throw new DomainError('Produk pada keranjang tidak ditemukan.');
    }
    if (!product.is_active) {
      throw new DomainError(`Produk ${product.name} sedang tidak aktif.`);
    }
    const available = getSellableQty(next, product.id, today);
    if (qty > available) {
      throw new DomainError(
        `Stok ${product.name} tidak mencukupi (tersedia ${available} ${product.unit_label}).`,
      );
    }
    const subtotal = qty * product.price;
    items.push({
      id: newId('itm'),
      order_id: orderId,
      product_id: product.id,
      product_name_snapshot: product.name,
      unit_label_snapshot: product.unit_label,
      qty,
      unit_price_snapshot: product.price,
      unit_cost_snapshot: 0,
      subtotal,
    });
    totalAmount += subtotal;
  }

  const order: Order = {
    id: orderId,
    order_code: generateOrderCode(next, now),
    customer_name: customerName,
    customer_contact: customerContact,
    fulfillment_type: input.fulfillment_type,
    notes: optionalTrimmed(input.notes) || null,
    payment_method: input.payment_method,
    payment_proof_url_or_data: proof,
    status: 'PENDING',
    total_amount: totalAmount,
    total_cost: 0,
    created_at: iso,
    confirmed_at: null,
  };

  next.orders.push(order);
  next.order_items.push(...items);

  return { db: next, order, items };
}

export function confirmOrder(
  db: Database,
  orderId: string,
  now: Date,
  today: string,
): { db: Database; order: Order } {
  const next = cloneDatabase(normalizeDatabase(db, today).db);
  const order = next.orders.find((item) => item.id === orderId);
  if (!order) throw new DomainError('Pesanan tidak ditemukan.');
  if (order.status !== 'PENDING') {
    throw new DomainError(
      'Hanya pesanan berstatus Menunggu Konfirmasi yang dapat dikonfirmasi.',
    );
  }
  const items = next.order_items.filter((item) => item.order_id === orderId);
  if (items.length === 0) {
    throw new DomainError('Pesanan tidak memiliki item.');
  }

  const simulatedRemaining = new Map<string, number>();
  for (const batch of next.stock_batches) {
    simulatedRemaining.set(batch.id, batch.remaining_qty);
  }

  const allocations: OrderItemAllocation[] = [];
  const itemCosts = new Map<string, number>();
  const changedBatchIds = new Set<string>();

  for (const item of items) {
    let needed = item.qty;
    const candidates = next.stock_batches
      .filter(
        (batch) =>
          batch.product_id === item.product_id &&
          batch.status === 'ACTIVE' &&
          batch.expiry_date >= today &&
          (simulatedRemaining.get(batch.id) ?? 0) > 0,
      )
      .sort(sortFefo);

    const available = candidates.reduce(
      (sum, batch) => sum + (simulatedRemaining.get(batch.id) ?? 0),
      0,
    );
    if (available < item.qty) {
      const unitText = item.unit_label_snapshot === 'kg' ? 'kg' : 'pack';
      throw new DomainError(
        `Stok ${item.product_name_snapshot} tidak mencukupi untuk mengonfirmasi pesanan (butuh ${item.qty} ${unitText}, tersedia ${available} ${unitText}).`,
      );
    }

    let lineCost = 0;
    for (const batch of candidates) {
      if (needed <= 0) break;
      const remaining = simulatedRemaining.get(batch.id) ?? 0;
      const take = Math.min(remaining, needed);
      if (take <= 0) continue;
      simulatedRemaining.set(batch.id, remaining - take);
      changedBatchIds.add(batch.id);
      allocations.push({
        id: newId('alc'),
        order_item_id: item.id,
        batch_id: batch.id,
        qty: take,
        unit_cost: batch.unit_cost,
      });
      lineCost += take * batch.unit_cost;
      needed -= take;
    }
    itemCosts.set(item.id, lineCost);
  }

  for (const batch of next.stock_batches) {
    if (!changedBatchIds.has(batch.id)) continue;
    batch.remaining_qty =
      simulatedRemaining.get(batch.id) ?? batch.remaining_qty;
    if (batch.remaining_qty === 0) {
      batch.status = 'DEPLETED';
    }
  }

  let totalCost = 0;
  for (const item of items) {
    const cost = itemCosts.get(item.id) ?? 0;
    item.unit_cost_snapshot = Math.round(cost / item.qty);
    totalCost += cost;
  }

  order.status = 'CONFIRMED';
  order.confirmed_at = now.toISOString();
  order.total_cost = totalCost;
  next.order_item_allocations.push(...allocations);

  return { db: next, order };
}

export function cancelOrder(
  db: Database,
  orderId: string,
  today: string,
): { db: Database; order: Order } {
  const next = cloneDatabase(normalizeDatabase(db, today).db);
  const order = next.orders.find((item) => item.id === orderId);
  if (!order) throw new DomainError('Pesanan tidak ditemukan.');
  if (order.status !== 'PENDING') {
    throw new DomainError(
      'Hanya pesanan berstatus Menunggu Konfirmasi yang dapat dibatalkan.',
    );
  }
  order.status = 'CANCELLED';
  return { db: next, order };
}

/* -------------------------------------------------------------------------- */
/* Pengaturan                                                                  */
/* -------------------------------------------------------------------------- */

export function updateSettings(
  db: Database,
  input: SettingsUpdateInput,
  now: Date,
): { db: Database; settings: StoreSettings } {
  const next = cloneDatabase(db);
  const storeName = requireNonEmpty(input.store_name, 'Nama toko');
  const qrisImage = validateImageData(input.qris_image_data, 'Gambar QRIS');
  const existingBanners = Array.isArray(next.settings?.banners)
    ? next.settings.banners
    : [];
  const banners = validateStoreBanners(input.banners, existingBanners);
  const settings: StoreSettings = {
    id: 'store',
    store_name: storeName,
    address: optionalTrimmed(input.address),
    phone: optionalTrimmed(input.phone),
    bank_name: optionalTrimmed(input.bank_name),
    bank_account_number: optionalTrimmed(input.bank_account_number),
    bank_account_holder: optionalTrimmed(input.bank_account_holder),
    qris_image_data: qrisImage,
    payment_instructions: optionalTrimmed(input.payment_instructions),
    banners,
    updated_at: now.toISOString(),
  };
  next.settings = settings;
  return { db: next, settings };
}
