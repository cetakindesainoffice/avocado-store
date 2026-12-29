import { describe, expect, it } from 'vitest';
import {
  addDays,
  currentMonthWib,
  currentYearWib,
  customPeriodValue,
  diffDays,
  formatDateId,
  formatDateLongId,
  formatDateTimeId,
  formatMonthLongId,
  getPeriodRange,
  isValidDateString,
  isValidMonthString,
  isValidYearString,
  isWithinRange,
  parseCustomPeriodValue,
  todayWib,
  wibIso,
} from '@/lib/domain/dates';
import {
  BATCH_STATUS_LABELS,
  CATEGORY_LABELS,
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_LABELS,
  UNIT_DISPLAY,
  UNIT_LABELS,
  formatNumber,
  formatQtyUnit,
  formatRupiah,
  unitDisplayLabel,
} from '@/lib/domain/format';
import {
  addStockBatch,
  allocateFefo,
  computeAvailability,
  createEmptyDatabase,
  createOrder,
  createProduct,
  deleteProduct,
  getSellableBatches,
  getSellableQty,
  normalizeDatabase,
  sortFefo,
  updateProduct,
  updateSettings,
  convertToFrozen,
} from '@/lib/domain/operations';
import type {
  Database,
  ProductCreateInput,
  StockBatch,
} from '@/lib/domain/types';
import {
  optionalTrimmed,
  parseInteger,
  parseIntegerInput,
  requireNonEmpty,
  requireNonNegativeInt,
  requirePositiveInt,
  requirePositiveMoney,
} from '@/lib/domain/validation';
import {
  NOW,
  TODAY,
  addBatch,
  createBase,
  expectDomainError,
} from './helpers';

describe('validasi bilangan bulat & uang', () => {
  it('parseInteger hanya menerima bilangan bulat aman', () => {
    expect(parseInteger(0)).toBe(0);
    expect(parseInteger(5)).toBe(5);
    expect(parseInteger(' 12 ')).toBe(12);
    expect(parseInteger('-3')).toBe(-3);
    expect(parseIntegerInput('7')).toBe(7);
    expect(parseInteger(1.5)).toBeNull();
    expect(parseInteger('1.5')).toBeNull();
    expect(parseInteger('1,5')).toBeNull();
    expect(parseInteger('')).toBeNull();
    expect(parseInteger('abc')).toBeNull();
    expect(parseInteger('1e3')).toBeNull();
    expect(parseInteger(NaN)).toBeNull();
    expect(parseInteger(Number.MAX_SAFE_INTEGER + 2)).toBeNull();
    expect(parseInteger(null)).toBeNull();
  });

  it('validator domain menolak desimal, nol, dan negatif', () => {
    expect(requirePositiveInt(3, 'Qty')).toBe(3);
    expect(requirePositiveInt('4', 'Qty')).toBe(4);
    expectDomainError(() => requirePositiveInt(0, 'Qty'), /Qty/);
    expectDomainError(() => requirePositiveInt(-1, 'Qty'), /Qty/);
    expectDomainError(() => requirePositiveInt(1.2, 'Qty'), /tanpa desimal/);
    expect(requireNonNegativeInt(0, 'Modal')).toBe(0);
    expectDomainError(() => requireNonNegativeInt(-1, 'Modal'), /Modal/);
    expectDomainError(() => requireNonNegativeInt(0.5, 'Modal'), /Modal/);
    expect(requirePositiveMoney(1, 'Harga')).toBe(1);
    expectDomainError(() => requirePositiveMoney(0, 'Harga'), /Harga/);
    expectDomainError(() => requirePositiveMoney(-500, 'Harga'), /Harga/);
    expectDomainError(() => requirePositiveMoney(1000.5, 'Harga'), /Harga/);
    expect(requireNonEmpty('  isi  ', 'Nama')).toBe('isi');
    expectDomainError(() => requireNonEmpty('   ', 'Nama'), /Nama/);
    expect(optionalTrimmed('  teks  ')).toBe('teks');
    expect(optionalTrimmed(null)).toBe('');
  });
});

describe('format Rupiah, satuan, dan label', () => {
  it('memformat Rupiah dengan id-ID', () => {
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(15_000)).toBe('Rp 15.000');
    expect(formatRupiah(1_250_000)).toBe('Rp 1.250.000');
    expect(formatRupiah(1000.4)).toBe('Rp 1.000');
    expect(formatRupiah(-5000)).toBe('-Rp 5.000');
    expect(formatNumber(12_345)).toBe('12.345');
  });

  it('label satuan dan status berbahasa Indonesia', () => {
    expect(UNIT_LABELS.FRESH_KG).toBe('kg');
    expect(UNIT_LABELS.FROZEN_500G).toBe('500g');
    expect(unitDisplayLabel('kg')).toBe('kg');
    expect(unitDisplayLabel('500g')).toBe('pack 500 g');
    expect(formatQtyUnit(3, 'kg')).toBe('3 kg');
    expect(formatQtyUnit(4, '500g')).toBe('4 pack');
    expect(CATEGORY_LABELS.FRESH_KG).toBe('Alpukat Segar');
    expect(CATEGORY_LABELS.FROZEN_500G).toBe('Alpukat Frozen');
    expect(PAYMENT_LABELS).toEqual({
      TRANSFER: 'Transfer Bank',
      QRIS: 'QRIS',
      CASH_AT_STORE: 'Bayar di Toko',
    });
    expect(ORDER_STATUS_LABELS).toEqual({
      PENDING: 'Menunggu Konfirmasi',
      CONFIRMED: 'Dikonfirmasi',
      CANCELLED: 'Dibatalkan',
    });
    expect(FULFILLMENT_LABELS).toEqual({
      PICKUP: 'Ambil di Toko',
      DELIVERY: 'Diantar',
    });
    expect(BATCH_STATUS_LABELS).toEqual({
      ACTIVE: 'Aktif',
      CONVERTED: 'Dikonversi',
      DEPLETED: 'Habis',
      EXPIRED: 'Kedaluwarsa',
    });
    expect(UNIT_DISPLAY['500g']).toBe('pack 500 g');
  });
});

describe('tanggal & periode WIB', () => {
  it('hari WIB berganti pada 17:00 UTC', () => {
    expect(todayWib(new Date('2026-12-17T16:59:59.999Z'))).toBe('2026-12-17');
    expect(todayWib(new Date('2026-12-17T17:00:00.000Z'))).toBe('2026-12-18');
    expect(currentMonthWib(new Date('2026-12-31T17:00:00.000Z'))).toBe('2027-01');
    expect(currentYearWib(new Date('2026-12-31T17:00:00.000Z'))).toBe('2027');
    expect(wibIso('2026-12-18', '00:00:00')).toBe('2026-12-17T17:00:00.000Z');
  });

  it('validasi tanggal, bulan, dan tahun', () => {
    expect(isValidDateString('2026-12-17')).toBe(true);
    expect(isValidDateString('2028-02-29')).toBe(true);
    expect(isValidDateString('2026-02-29')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('17-12-2026')).toBe(false);
    expect(isValidMonthString('2026-01')).toBe(true);
    expect(isValidMonthString('2026-13')).toBe(false);
    expect(isValidMonthString('2026-1')).toBe(false);
    expect(isValidYearString('2026')).toBe(true);
    expect(isValidYearString('1999')).toBe(false);
    expect(isValidYearString('20261')).toBe(false);
  });

  it('addDays, diffDays, dan format tanggal melintasi batas tahun', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(diffDays('2026-12-31', '2027-01-02')).toBe(2);
    expect(diffDays('2026-06-15', '2026-06-15')).toBe(0);
    expect(formatDateId('2026-06-15')).toBe('15 Jun 2026');
    expect(formatDateLongId('2026-12-17')).toBe('17 Desember 2026');
    expect(formatDateLongId('2026-01-01')).toBe('1 Januari 2026');
    expect(formatMonthLongId('2026-06')).toBe('Juni 2026');
    expect(formatDateTimeId('2026-12-17T17:30:00.000Z')).toContain('2026');
    expect(formatDateTimeId(null)).toBe('-');
  });

  it('batas harian WIB 00:00:00.000 s.d. 23:59:59.999', () => {
    const range = getPeriodRange('daily', '2026-12-17');
    expect(range.label).toBe('Harian — 17 Desember 2026');
    expect(range.file_part).toBe('harian-2026-12-17');
    expect(range.start_iso).toBe('2026-12-17T00:00:00.000+07:00');
    expect(range.end_iso).toBe('2026-12-17T23:59:59.999+07:00');
    expect(isWithinRange('2026-12-17T00:00:00.000+07:00', range)).toBe(true);
    expect(isWithinRange('2026-12-17T23:59:59.999+07:00', range)).toBe(true);
    // 16:59:59.999Z = 23:59:59.999 WIB; 17:00:00.000Z = keesokan hari WIB.
    expect(isWithinRange('2026-12-17T16:59:59.999Z', range)).toBe(true);
    expect(isWithinRange('2026-12-17T17:00:00.000Z', range)).toBe(false);
    expect(isWithinRange('2026-12-16T17:00:00.000Z', range)).toBe(true);
    expect(isWithinRange('2026-12-16T16:59:59.999Z', range)).toBe(false);
    expect(isWithinRange(null, range)).toBe(false);
  });

  it('batas bulanan & tahunan, termasuk tahun kabisat', () => {
    const febLeap = getPeriodRange('monthly', '2028-02');
    expect(febLeap.end_iso).toBe('2028-02-29T23:59:59.999+07:00');
    expect(febLeap.file_part).toBe('bulanan-2028-02');
    expect(febLeap.label).toBe('Bulanan — Februari 2028');

    const feb = getPeriodRange('monthly', '2026-02');
    expect(feb.start_iso).toBe('2026-02-01T00:00:00.000+07:00');
    expect(feb.end_iso).toBe('2026-02-28T23:59:59.999+07:00');

    const dec = getPeriodRange('monthly', '2026-12');
    expect(dec.end_iso).toBe('2026-12-31T23:59:59.999+07:00');

    const year = getPeriodRange('yearly', '2026');
    expect(year.label).toBe('Tahunan — 2026');
    expect(year.file_part).toBe('tahunan-2026');
    expect(year.start_iso).toBe('2026-01-01T00:00:00.000+07:00');
    expect(year.end_iso).toBe('2026-12-31T23:59:59.999+07:00');
    expect(isWithinRange('2025-12-31T16:59:59.999Z', year)).toBe(false); // masih 31 Des 2025 WIB
    expect(isWithinRange('2025-12-31T17:00:00.000Z', year)).toBe(true); // 1 Jan 2026 00:00 WIB
    expect(isWithinRange('2025-12-31T16:59:59.998Z', year)).toBe(false);
    expect(isWithinRange('2026-12-31T17:00:00.000Z', year)).toBe(false);
  });

  it('batas rentang tanggal (custom) memakai WIB untuk tanggal mulai s.d. akhir', () => {
    const value = customPeriodValue('2026-12-01', '2026-12-17');
    expect(value).toBe('2026-12-01..2026-12-17');
    expect(parseCustomPeriodValue(value)).toEqual({
      start: '2026-12-01',
      end: '2026-12-17',
    });
    const range = getPeriodRange('custom', value);
    expect(range.label).toBe(
      'Rentang Tanggal — 1 Desember 2026 s.d. 17 Desember 2026',
    );
    expect(range.file_part).toBe('rentang-2026-12-01-sd-2026-12-17');
    expect(range.start_iso).toBe('2026-12-01T00:00:00.000+07:00');
    expect(range.end_iso).toBe('2026-12-17T23:59:59.999+07:00');
    expect(isWithinRange('2026-11-30T16:59:59.999Z', range)).toBe(false);
    expect(isWithinRange('2026-11-30T17:00:00.000Z', range)).toBe(true);
    expect(isWithinRange('2026-12-17T16:59:59.999Z', range)).toBe(true);
    expect(isWithinRange('2026-12-17T17:00:00.000Z', range)).toBe(false);

    // Rentang satu hari sama dengan batas harian.
    const single = getPeriodRange(
      'custom',
      customPeriodValue('2026-12-17', '2026-12-17'),
    );
    expect(single.start_iso).toBe('2026-12-17T00:00:00.000+07:00');
    expect(single.end_iso).toBe('2026-12-17T23:59:59.999+07:00');
  });

  it('periode tidak valid ditolak', () => {
    expectDomainError(() => getPeriodRange('daily', '2026-02-30'));
    expectDomainError(() => getPeriodRange('monthly', '2026-13'));
    expectDomainError(() => getPeriodRange('yearly', '1999'));
    expectDomainError(() =>
      getPeriodRange('weekly' as never, '2026-06-15'),
    );
    expectDomainError(() => getPeriodRange('custom', '2026-12-01'), /valid/);
    expectDomainError(
      () => getPeriodRange('custom', '2026-12-17..2026-12-01'),
      /tidak boleh lebih awal/,
    );
    expectDomainError(
      () => getPeriodRange('custom', '2026-02-30..2026-03-01'),
      /valid/,
    );
    expectDomainError(
      () => getPeriodRange('custom', '2026-12-01..2026-12-17..2026-12-18'),
      /valid/,
    );
  });
});

describe('CRUD produk', () => {
  it('membuat produk dengan satuan turunan kategori', () => {
    const fx = createBase();
    expect(fx.fresh.unit_label).toBe('kg');
    expect(fx.fresh.is_active).toBe(true);
    expect(fx.frozen.unit_label).toBe('500g');
    expect(fx.db.products).toHaveLength(2);
    const result = createProduct(
      fx.db,
      { name: '  Alpukat Mentega  ', category: 'FRESH_KG', price: 35_000 },
      NOW,
    );
    expect(result.product.name).toBe('Alpukat Mentega');
    expect(result.product.unit_label).toBe('kg');
    expect(result.product.created_at).toBe(NOW.toISOString());
    expect(result.db.products).toHaveLength(3);
  });

  it('produk mendukung deskripsi & gambar data URL dengan validasi', () => {
    const fx = createBase();
    const created = createProduct(
      fx.db,
      {
        name: 'Alpukat Mentega',
        category: 'FRESH_KG',
        price: 25_000,
        description: '  Manis dan lembut  ',
        image_data: 'data:image/jpeg;base64,AAAA',
      },
      NOW,
    );
    expect(created.product.description).toBe('Manis dan lembut');
    expect(created.product.image_data).toBe('data:image/jpeg;base64,AAAA');

    const plain = createProduct(
      fx.db,
      { name: 'Produk Polos', category: 'FROZEN_500G', price: 10_000 },
      NOW,
    );
    expect(plain.product.description).toBe('');
    expect(plain.product.image_data).toBe('');

    // Update tanpa field deskripsi/gambar mempertahankan nilai lama.
    const preserved = updateProduct(
      created.db,
      created.product.id,
      { name: 'Alpukat Mentega', price: 26_000, is_active: false },
      NOW,
    );
    expect(preserved.product.description).toBe('Manis dan lembut');
    expect(preserved.product.image_data).toBe('data:image/jpeg;base64,AAAA');

    const updated = updateProduct(
      created.db,
      created.product.id,
      {
        name: 'Alpukat Mentega',
        price: 26_000,
        is_active: true,
        description: '  Deskripsi baru  ',
        image_data: '',
      },
      NOW,
    );
    expect(updated.product.description).toBe('Deskripsi baru');
    expect(updated.product.image_data).toBe('');

    expectDomainError(
      () =>
        createProduct(
          fx.db,
          {
            name: 'Produk Gambar Salah',
            category: 'FRESH_KG',
            price: 10_000,
            image_data: 'https://contoh.test/a.png',
          },
          NOW,
        ),
      /data URL/,
    );
    expectDomainError(
      () =>
        updateProduct(
          fx.db,
          fx.fresh.id,
          {
            name: fx.fresh.name,
            price: fx.fresh.price,
            is_active: true,
            image_data: 'bukan-gambar',
          },
          NOW,
        ),
      /data URL/,
    );
    expectDomainError(
      () =>
        updateProduct(
          fx.db,
          fx.fresh.id,
          {
            name: fx.fresh.name,
            price: fx.fresh.price,
            is_active: true,
            description: 'x'.repeat(501),
          },
          NOW,
        ),
      /500 karakter/,
    );
  });

  it('menolak nama duplikat (case-insensitive), harga tidak valid, dan kategori salah', () => {
    const fx = createBase();
    expectDomainError(
      () =>
        createProduct(
          fx.db,
          { name: '  alpukat SEGAR ', category: 'FRESH_KG', price: 10_000 },
          NOW,
        ),
      /sudah digunakan/,
    );
    expectDomainError(
      () =>
        createProduct(
          fx.db,
          { name: 'Produk Baru', category: 'FRESH_KG', price: 0 },
          NOW,
        ),
      /Harga/,
    );
    expectDomainError(
      () =>
        createProduct(
          fx.db,
          { name: 'Produk Baru', category: 'FRESH_KG', price: 1000.5 },
          NOW,
        ),
      /Harga/,
    );
    expectDomainError(
      () =>
        createProduct(
          fx.db,
          { name: 'Produk Baru', category: 'FRESH_KG', price: -1 },
          NOW,
        ),
      /Harga/,
    );
    expectDomainError(
      () =>
        createProduct(
          fx.db,
          { name: '   ', category: 'FRESH_KG', price: 10_000 },
          NOW,
        ),
      /Nama produk/,
    );
    expectDomainError(
      () =>
        createProduct(
          fx.db,
          {
            name: 'Produk Aneh',
            category: 'LAINNYA',
            price: 10_000,
          } as unknown as ProductCreateInput,
          NOW,
        ),
      /Kategori/,
    );
  });

  it('update produk: nama, harga, status aktif; kategori tidak berubah', () => {
    const fx = createBase();
    const later = new Date('2026-06-16T03:00:00.000Z');
    const updated = updateProduct(
      fx.db,
      fx.fresh.id,
      { name: 'Alpukat Segar Premium', price: 32_000, is_active: false },
      later,
    );
    expect(updated.product.name).toBe('Alpukat Segar Premium');
    expect(updated.product.price).toBe(32_000);
    expect(updated.product.is_active).toBe(false);
    expect(updated.product.category).toBe('FRESH_KG');
    expect(updated.product.unit_label).toBe('kg');
    expect(updated.product.updated_at).toBe(later.toISOString());

    // Kategori yang diselipkan secara runtime tidak boleh mengubah kategori/satuan.
    const attempted = updateProduct(
      updated.db,
      fx.frozen.id,
      {
        name: 'Alpukat Frozen 500 g',
        price: 23_000,
        is_active: true,
        category: 'FRESH_KG',
      } as never,
      later,
    );
    expect(attempted.product.category).toBe('FROZEN_500G');
    expect(attempted.product.unit_label).toBe('500g');

    expectDomainError(
      () =>
        updateProduct(
          attempted.db,
          fx.frozen.id,
          { name: 'alpukat segar PREMIUM', price: 23_000, is_active: true },
          later,
        ),
      /sudah digunakan/,
    );
    expectDomainError(
      () =>
        updateProduct(
          attempted.db,
          'tidak-ada',
          { name: 'X', price: 1000, is_active: true },
          later,
        ),
      /tidak ditemukan/,
    );
    expectDomainError(() =>
      updateProduct(
        attempted.db,
        fx.frozen.id,
        { name: 'X', price: 0, is_active: true },
        later,
      ),
    );
  });

  it('hapus permanen hanya untuk produk tanpa referensi', () => {
    const fx = createBase();
    const extra = createProduct(
      fx.db,
      { name: 'Produk Sementara', category: 'FRESH_KG', price: 10_000 },
      NOW,
    );
    const afterDelete = deleteProduct(extra.db, extra.product.id);
    expect(afterDelete.db.products).toHaveLength(2);
    expect(afterDelete.db.products.some((p) => p.id === extra.product.id)).toBe(
      false,
    );

    // Produk yang punya batch stok tidak dapat dihapus permanen.
    const withBatch = addStockBatch(
      extra.db,
      {
        product_id: extra.product.id,
        qty: 5,
        unit_cost: 8000,
        received_date: TODAY,
        expiry_date: addDays(TODAY, 3),
        batch_code: 'FR-TMP-1',
      },
      NOW,
      TODAY,
    );
    expectDomainError(
      () => deleteProduct(withBatch.db, extra.product.id),
      /tidak dapat dihapus permanen/,
    );

    // Produk yang direferensikan item pesanan (walau tanpa batch) juga ditolak.
    const manual = structuredClone(extra.db) as typeof extra.db;
    manual.order_items.push({
      id: 'itm_manual',
      order_id: 'ord_manual',
      product_id: extra.product.id,
      product_name_snapshot: 'Produk Sementara',
      unit_label_snapshot: 'kg',
      qty: 1,
      unit_price_snapshot: 10_000,
      unit_cost_snapshot: 0,
      subtotal: 10_000,
    });
    expectDomainError(
      () => deleteProduct(manual, extra.product.id),
      /tidak dapat dihapus permanen/,
    );
    expectDomainError(() => deleteProduct(extra.db, 'tidak-ada'), /tidak ditemukan/);
  });

  it('produk nonaktif tidak bisa ditambah stok, dipesan, atau dikonversi', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 5, 18_000, addDays(TODAY, 5), 'FR-ACT');
    const deactivated = updateProduct(
      fx.db,
      fx.fresh.id,
      { name: fx.fresh.name, price: fx.fresh.price, is_active: false },
      NOW,
    );
    fx.db = deactivated.db;

    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 2, 18_000, addDays(TODAY, 5), 'FR-BARU'),
      /nonaktif/,
    );
    expectDomainError(
      () =>
        createOrder(
          fx.db,
          {
            customer_name: 'Tes',
            customer_contact: '0812',
            fulfillment_type: 'PICKUP',
            notes: null,
            payment_method: 'CASH_AT_STORE',
            payment_proof_url_or_data: null,
            items: [{ product_id: fx.fresh.id, qty: 1 }],
          },
          fx.now,
          fx.today,
        ),
      /tidak aktif/,
    );
    // Sumber segar diaktifkan kembali; target frozen dinonaktifkan.
    fx.db = updateProduct(
      fx.db,
      fx.fresh.id,
      { name: fx.fresh.name, price: fx.fresh.price, is_active: true },
      NOW,
    ).db;
    fx.db = updateProduct(
      fx.db,
      fx.frozen.id,
      { name: fx.frozen.name, price: fx.frozen.price, is_active: false },
      NOW,
    ).db;
    expectDomainError(
      () =>
        convertToFrozen(
          fx.db,
          {
            source_batch_id: fx.db.stock_batches[0].id,
            target_product_id: fx.frozen.id,
            source_qty_kg: 1,
            output_qty_500g: 2,
            new_expiry_date: addDays(TODAY, 90),
          },
          NOW,
          TODAY,
        ),
      /Produk target sedang nonaktif/,
    );

    // Target diaktifkan kembali; sumber segar dinonaktifkan.
    fx.db = updateProduct(
      fx.db,
      fx.frozen.id,
      { name: fx.frozen.name, price: fx.frozen.price, is_active: true },
      NOW,
    ).db;
    fx.db = updateProduct(
      fx.db,
      fx.fresh.id,
      { name: fx.fresh.name, price: fx.fresh.price, is_active: false },
      NOW,
    ).db;
    expectDomainError(
      () =>
        convertToFrozen(
          fx.db,
          {
            source_batch_id: fx.db.stock_batches[0].id,
            target_product_id: fx.frozen.id,
            source_qty_kg: 1,
            output_qty_500g: 2,
            new_expiry_date: addDays(TODAY, 90),
          },
          NOW,
          TODAY,
        ),
      /Produk sumber konversi sedang nonaktif/,
    );
  });
});

describe('batch stok, FEFO, dan ketersediaan', () => {
  it('validasi tambah batch & status awal', () => {
    const fx = createBase();
    const normal = addBatch(fx, fx.fresh.id, 5, 18_000, addDays(TODAY, 5), 'FR-1', {
      received: addDays(TODAY, -1),
    });
    expect(normal.batch.status).toBe('ACTIVE');
    expect(normal.batch.remaining_qty).toBe(5);
    expect(normal.batch.initial_qty).toBe(5);
    expect(normal.db.stock_batches).toHaveLength(1);

    const todayExpiry = addBatch(fx, fx.fresh.id, 2, 18_000, TODAY, 'FR-2');
    expect(todayExpiry.batch.status).toBe('ACTIVE');

    const expired = addBatch(fx, fx.fresh.id, 3, 18_000, addDays(TODAY, -1), 'FR-3', {
      received: addDays(TODAY, -3),
    });
    expect(expired.batch.status).toBe('EXPIRED');

    const autoCode = addBatch(fx, fx.frozen.id, 4, 9000, addDays(TODAY, 30), '');
    expect(autoCode.batch.batch_code).toMatch(/^FZ-/);
    expect(autoCode.batch.status).toBe('ACTIVE');

    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 0, 18_000, addDays(TODAY, 2), 'X-0'),
      /Jumlah stok/,
    );
    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 1.5, 18_000, addDays(TODAY, 2), 'X-1'),
      /Jumlah stok/,
    );
    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 1, -1, addDays(TODAY, 2), 'X-2'),
      /Harga modal/,
    );
    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 1, 9000.5, addDays(TODAY, 2), 'X-3'),
      /Harga modal/,
    );
    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 1, 9000, TODAY, 'X-4', { received: addDays(TODAY, 1) }),
      /tidak boleh di masa depan/,
    );
    expectDomainError(
      () =>
        addBatch(fx, fx.fresh.id, 1, 9000, addDays(TODAY, -2), 'X-5', {
          received: addDays(TODAY, -1),
        }),
      /lebih awal/,
    );
    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 1, 9000, '2026-02-30', 'X-6'),
      /tidak valid/,
    );
    expectDomainError(
      () => addBatch(fx, fx.fresh.id, 1, 9000, addDays(TODAY, 2), 'fr-1'),
      /sudah digunakan/,
    );
    expectDomainError(
      () =>
        addStockBatch(
          fx.db,
          {
            product_id: 'tidak-ada',
            qty: 1,
            unit_cost: 1000,
            received_date: TODAY,
            expiry_date: addDays(TODAY, 2),
          },
          NOW,
          TODAY,
        ),
      /tidak ditemukan/,
    );
  });

  it('normalizeDatabase menandai batch ACTIVE kedaluwarsa sebagai EXPIRED', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 5, 18_000, addDays(TODAY, 1), 'FR-BESOK');
    // Simulasikan pembacaan sehari kemudian tanpa mutasi apa pun.
    const tomorrow = addDays(TODAY, 1);
    const normalized = normalizeDatabase(fx.db, tomorrow);
    // Pada tanggal kedaluwarsa batch masih ACTIVE (masih boleh dijual).
    expect(normalized.changed).toBe(false);
    const batch = normalized.db.stock_batches.find(
      (b) => b.batch_code === 'FR-BESOK',
    )!;
    expect(batch.status).toBe('ACTIVE');
    const dayAfter = normalizeDatabase(normalized.db, addDays(TODAY, 2));
    expect(dayAfter.changed).toBe(true);
    expect(
      dayAfter.db.stock_batches.find((b) => b.batch_code === 'FR-BESOK')!.status,
    ).toBe('EXPIRED');
    // Idempoten: pemanggilan kedua tidak mengubah apa pun.
    const again = normalizeDatabase(dayAfter.db, addDays(TODAY, 2));
    expect(again.changed).toBe(false);
  });

  it('ketersediaan hanya menghitung batch ACTIVE belum kedaluwarsa', () => {
    const fx = createBase();
    addBatch(fx, fx.fresh.id, 2, 18_000, addDays(TODAY, 2), 'FR-A');
    addBatch(fx, fx.fresh.id, 3, 18_500, addDays(TODAY, 5), 'FR-B');
    addBatch(fx, fx.fresh.id, 4, 17_000, addDays(TODAY, -1), 'FR-EXP', {
      received: addDays(TODAY, -4),
    });
    addBatch(fx, fx.frozen.id, 7, 9000, addDays(TODAY, 30), 'FZ-A');

    const avail = computeAvailability(fx.db, TODAY);
    expect(avail[fx.fresh.id]).toEqual({
      product_id: fx.fresh.id,
      sellable_qty: 5,
      nearest_expiry: addDays(TODAY, 2),
    });
    expect(avail[fx.frozen.id]).toEqual({
      product_id: fx.frozen.id,
      sellable_qty: 7,
      nearest_expiry: addDays(TODAY, 30),
    });

    // Batch yang statusnya belum dinormalisasi tapi sudah lewat tetap dikecualikan.
    const stale = structuredClone(fx.db);
    stale.stock_batches.push({
      id: 'bat_stale',
      product_id: fx.frozen.id,
      batch_code: 'FZ-STALE',
      received_date: addDays(TODAY, -5),
      expiry_date: addDays(TODAY, -1),
      initial_qty: 9,
      remaining_qty: 9,
      unit_cost: 8000,
      status: 'ACTIVE',
      created_at: NOW.toISOString(),
    });
    expect(getSellableQty(stale, fx.frozen.id, TODAY)).toBe(7);
    expect(
      getSellableBatches(fx.db, fx.fresh.id, TODAY).map((b) => b.batch_code),
    ).toEqual(['FR-A', 'FR-B']);
    expect(computeAvailability(stale, TODAY)[fx.frozen.id].sellable_qty).toBe(7);
    expect(getSellableQty(fx.db, fx.fresh.id, addDays(TODAY, 6))).toBe(0);
  });

  it('FEFO mengurutkan expiry, lalu received_date, lalu batch_code', () => {
    const base = (
      batch_code: string,
      expiry_date: string,
      received_date: string,
    ): StockBatch => ({
      id: `bat_${batch_code}`,
      product_id: 'p',
      batch_code,
      received_date,
      expiry_date,
      initial_qty: 5,
      remaining_qty: 5,
      unit_cost: 1000,
      status: 'ACTIVE',
      created_at: NOW.toISOString(),
    });
    const batches = [
      base('B', addDays(TODAY, 5), TODAY),
      base('C', addDays(TODAY, 2), addDays(TODAY, -1)),
      base('A', addDays(TODAY, 2), addDays(TODAY, -1)),
      base('D', addDays(TODAY, 2), addDays(TODAY, -2)),
      base('E', addDays(TODAY, 1), TODAY),
    ];
    expect([...batches].sort(sortFefo).map((b) => b.batch_code)).toEqual([
      'E',
      'D',
      'A',
      'C',
      'B',
    ]);

    const allocation = allocateFefo(batches, 12);
    expect(allocation).not.toBeNull();
    expect(allocation!.map((part) => [part.batch.batch_code, part.qty])).toEqual([
      ['E', 5],
      ['D', 5],
      ['A', 2],
    ]);
    expect(allocateFefo(batches, 26)).toBeNull();
    expect(allocateFefo(batches, 0)).toEqual([]);
  });
});

describe('pengaturan toko', () => {
  const baseInput = {
    store_name: '  Toko Alpukat  ',
    address: '  Jl. Contoh  ',
    phone: ' 0812 ',
    bank_name: ' Bank Contoh ',
    bank_account_number: ' 123 ',
    bank_account_holder: ' Pemilik ',
    qris_image_data: '',
    payment_instructions: '  Instruksi  ',
  };

  it('memperbarui dan merapikan pengaturan', () => {
    const db = createEmptyDatabase(NOW);
    const updated = updateSettings(
      db,
      { ...baseInput, qris_image_data: 'data:image/png;base64,AAAA' },
      NOW,
    );
    expect(updated.settings).toMatchObject({
      id: 'store',
      store_name: 'Toko Alpukat',
      address: 'Jl. Contoh',
      phone: '0812',
      bank_name: 'Bank Contoh',
      bank_account_number: '123',
      bank_account_holder: 'Pemilik',
      qris_image_data: 'data:image/png;base64,AAAA',
      payment_instructions: 'Instruksi',
      updated_at: NOW.toISOString(),
    });
    // Input asli tidak dimutasi.
    expect(db.settings.store_name).toBe('Apokat-Apoket');
  });

  it('menolak nama toko kosong dan QRIS bukan data URL gambar', () => {
    const db = createEmptyDatabase(NOW);
    expectDomainError(
      () => updateSettings(db, { ...baseInput, store_name: '   ' }, NOW),
      /Nama toko/,
    );
    expectDomainError(
      () =>
        updateSettings(
          db,
          { ...baseInput, qris_image_data: 'https://contoh.test/qris.png' },
          NOW,
        ),
      /data URL/,
    );
  });

  it('menyimpan banyak banner toko dengan validasi data URL dan batas maksimal', () => {
    const db = createEmptyDatabase(NOW);
    expect(db.settings.banners).toEqual([]);
    const banners = Array.from({ length: 6 }, (_, index) => ({
      id: `bnr_${index + 1}`,
      image_data: `data:image/jpeg;base64,AAAA${index}`,
    }));
    const saved = updateSettings(
      db,
      { ...baseInput, banners },
      NOW,
    );
    expect(saved.settings.banners).toEqual(banners);
    expect(db.settings.banners).toEqual([]);

    // Update berikutnya tanpa field banners mempertahankan banner yang ada.
    const kept = updateSettings(saved.db, { ...baseInput }, NOW);
    expect(kept.settings.banners).toEqual(banners);

    expectDomainError(
      () =>
        updateSettings(
          db,
          {
            ...baseInput,
            banners: [
              ...banners,
              { id: 'bnr_7', image_data: 'data:image/jpeg;base64,AAAA' },
            ],
          },
          NOW,
        ),
      /Maksimal 6 banner/,
    );
    expectDomainError(
      () =>
        updateSettings(
          db,
          {
            ...baseInput,
            banners: [{ id: 'bnr_x', image_data: 'https://contoh.test/a.png' }],
          },
          NOW,
        ),
      /data URL/,
    );
    expectDomainError(
      () =>
        updateSettings(
          db,
          {
            ...baseInput,
            banners: [{ id: 'bnr_x', image_data: '   ' }],
          },
          NOW,
        ),
      /wajib diisi/,
    );
  });

  it('normalizeDatabase mengisi field baru untuk data lokal lama', () => {
    const fx = createBase();
    const clone = JSON.parse(JSON.stringify(fx.db)) as Record<string, unknown>;
    const products = (clone.products as Array<Record<string, unknown>>).map(
      (product) => {
        const copy = { ...product };
        delete copy.description;
        delete copy.image_data;
        return copy;
      },
    );
    const settings = { ...(clone.settings as Record<string, unknown>) };
    delete settings.banners;
    const legacy = { ...clone, products, settings } as unknown as Database;

    const normalized = normalizeDatabase(legacy, TODAY);
    expect(normalized.changed).toBe(true);
    expect(
      normalized.db.products.every(
        (product) =>
          product.description === '' && product.image_data === '',
      ),
    ).toBe(true);
    expect(normalized.db.settings.banners).toEqual([]);

    const sanitizedBanners = normalizeDatabase(
      {
        ...fx.db,
        settings: {
          ...fx.db.settings,
          banners: [
            { id: 'ok', image_data: 'data:image/jpeg;base64,AAAA' },
            { id: '', image_data: 'data:image/jpeg;base64,AAAA' },
            { id: 'salah', image_data: 'https://contoh.test/a.png' },
          ],
        },
      },
      TODAY,
    );
    expect(sanitizedBanners.changed).toBe(true);
    expect(sanitizedBanners.db.settings.banners).toEqual([
      { id: 'ok', image_data: 'data:image/jpeg;base64,AAAA' },
    ]);

    // Data yang sudah lengkap tidak dianggap berubah.
    const clean = normalizeDatabase(fx.db, TODAY);
    expect(clean.changed).toBe(false);
  });

  it('normalizeDatabase memigrasikan default branding lama tanpa menimpa nama kustom', () => {
    const fx = createBase();
    const legacyDefaults = normalizeDatabase(
      {
        ...fx.db,
        settings: {
          ...fx.db.settings,
          store_name: 'Avocadoid',
          bank_account_holder: 'Avocadoid Demo',
        },
      },
      TODAY,
    );
    expect(legacyDefaults.changed).toBe(true);
    expect(legacyDefaults.db.settings.store_name).toBe('Apokat-Apoket');
    expect(legacyDefaults.db.settings.bank_account_holder).toBe(
      'Apokat-Apoket Demo',
    );

    const customName = normalizeDatabase(
      {
        ...fx.db,
        settings: {
          ...fx.db.settings,
          store_name: 'Toko Alpukat Bu Sari',
          bank_account_holder: 'Sari Lestari',
        },
      },
      TODAY,
    );
    expect(customName.changed).toBe(false);
    expect(customName.db.settings.store_name).toBe('Toko Alpukat Bu Sari');
    expect(customName.db.settings.bank_account_holder).toBe('Sari Lestari');
  });
});
