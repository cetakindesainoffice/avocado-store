import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalRepository, STORAGE_KEYS } from '@/lib/data/local-repository';
import { addDays, todayWib } from '@/lib/domain/dates';
import { DomainError } from '@/lib/domain/errors';
import { MAX_UPLOAD_BYTES, compressImageFile, isImageDataUrl } from '@/lib/image';
import type { Database } from '@/lib/domain/types';

class MemoryStorage {
  private data = new Map<string, string>();
  failOnSet: Error | null = null;

  get length(): number {
    return this.data.size;
  }

  clear(): void {
    this.data.clear();
  }

  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failOnSet) throw this.failOnSet;
    this.data.set(key, String(value));
  }
}

let storage: MemoryStorage;
let repo: LocalRepository;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('window', { localStorage: storage });
  repo = new LocalRepository();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function readDb(): Database {
  const raw = storage.getItem(STORAGE_KEYS.DB);
  if (!raw) throw new Error('DB lokal belum dibuat.');
  return JSON.parse(raw) as Database;
}

async function expectDomainReject(
  promise: Promise<unknown>,
  pattern?: RegExp,
): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    if (pattern) expect((error as Error).message).toMatch(pattern);
    return error as DomainError;
  }
  throw new Error('Promise seharusnya ditolak dengan DomainError.');
}

describe('LocalRepository: seed, sesi, dan reset demo', () => {
  it('mengisi localStorage otomatis dengan seed relatif saat pertama dibaca', async () => {
    expect(storage.getItem(STORAGE_KEYS.DB)).toBeNull();
    const products = await repo.products.list();
    expect(products.map((p) => [p.name, p.unit_label, p.price])).toEqual([
      ['Alpukat Segar', 'kg', 30_000],
      ['Alpukat Frozen 500 g', '500g', 22_000],
    ]);
    const db = readDb();
    expect(db.schema_version).toBe(1);
    expect(typeof db.seeded_at).toBe('string');
    expect(db.orders.filter((o) => o.status === 'PENDING')).toHaveLength(3);
    expect(db.orders.filter((o) => o.status === 'CONFIRMED')).toHaveLength(6);
    expect(db.orders.filter((o) => o.status === 'CANCELLED')).toHaveLength(1);
    expect(db.frozen_conversions).toHaveLength(2);
    expect(db.waste_logs).toHaveLength(1);
    // Seed dibaca ulang tidak menimpa data yang sudah ada.
    const seededAt = db.seeded_at;
    await repo.products.list();
    expect(readDb().seeded_at).toBe(seededAt);
  });

  it('login, getSession, logout, dan kredensial dari env', async () => {
    expect(await repo.auth.getSession()).toBeNull();
    await expectDomainReject(repo.auth.login('admin', 'salah'), /salah/);
    await expectDomainReject(repo.auth.login('', 'avocadoid123'), /salah/);
    expect(storage.getItem(STORAGE_KEYS.SESSION)).toBeNull();

    const session = await repo.auth.login('  admin  ', 'avocadoid123');
    expect(session.username).toBe('admin');
    expect(Number.isNaN(Date.parse(session.logged_in_at))).toBe(false);
    expect(await repo.auth.getSession()).toEqual(session);

    await repo.auth.logout();
    expect(await repo.auth.getSession()).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.SESSION)).toBeNull();

    const prevUser = process.env.NEXT_PUBLIC_ADMIN_USERNAME;
    const prevPass = process.env.NEXT_PUBLIC_ADMIN_PASSWORD;
    try {
      process.env.NEXT_PUBLIC_ADMIN_USERNAME = 'pemilik';
      process.env.NEXT_PUBLIC_ADMIN_PASSWORD = 'rahasia-toko';
      await expectDomainReject(repo.auth.login('admin', 'avocadoid123'));
      await expectDomainReject(repo.auth.login('pemilik', 'avocadoid123'));
      const custom = await repo.auth.login('pemilik', 'rahasia-toko');
      expect(custom.username).toBe('pemilik');
    } finally {
      if (prevUser === undefined) delete process.env.NEXT_PUBLIC_ADMIN_USERNAME;
      else process.env.NEXT_PUBLIC_ADMIN_USERNAME = prevUser;
      if (prevPass === undefined) delete process.env.NEXT_PUBLIC_ADMIN_PASSWORD;
      else process.env.NEXT_PUBLIC_ADMIN_PASSWORD = prevPass;
    }
  });

  it('sesi rusak di localStorage dibersihkan dan dianggap belum login', async () => {
    storage.setItem(STORAGE_KEYS.SESSION, '{rusak');
    expect(await repo.auth.getSession()).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.SESSION)).toBeNull();

    storage.setItem(STORAGE_KEYS.SESSION, JSON.stringify({ username: '' }));
    expect(await repo.auth.getSession()).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.SESSION)).toBeNull();
  });

  it('Reset Data Demo: seed ulang, hapus keranjang, sesi admin tetap', async () => {
    await repo.orders.list(); // pastikan DB terisi
    await repo.auth.login('admin', 'avocadoid123');
    storage.setItem(STORAGE_KEYS.CART, JSON.stringify([{ product_id: 'prod-fresh', qty: 2 }]));

    await repo.resetDemo();

    expect(storage.getItem(STORAGE_KEYS.CART)).toBeNull();
    expect(await repo.auth.getSession()).not.toBeNull();
    const db = readDb();
    expect(db.orders.filter((o) => o.status === 'PENDING')).toHaveLength(3);
    expect(db.products).toHaveLength(2);
    expect(db.stock_batches).toHaveLength(11);
    expect(db.stock_batches.every((b) => b.remaining_qty >= 0)).toBe(true);
    expect(storage.getItem(STORAGE_KEYS.SESSION)).not.toBeNull();
  });

  it('data lokal rusak / format tidak dikenali memberi pesan jelas', async () => {
    storage.setItem(STORAGE_KEYS.DB, '{tidak valid');
    await expectDomainReject(repo.products.list(), /rusak/);
    storage.setItem(STORAGE_KEYS.DB, JSON.stringify({ foo: 'bar' }));
    await expectDomainReject(repo.products.list(), /tidak dikenali/);
  });

  it('kuota penuh saat menyimpan menghasilkan DomainError yang jelas', async () => {
    await repo.products.list();
    storage.failOnSet = new Error('QuotaExceededError');
    await expectDomainReject(
      repo.products.create({ name: 'Produk Baru', category: 'FRESH_KG', price: 10_000 }),
      /Gagal menyimpan data/,
    );
  });

  it('localStorage tidak tersedia menghasilkan pesan yang jelas', async () => {
    vi.stubGlobal('window', undefined);
    await expectDomainReject(repo.products.list(), /tidak tersedia/);
    await expectDomainReject(repo.auth.login('admin', 'avocadoid123'), /tidak tersedia/);
  });
});

describe('LocalRepository: alur pesanan & laporan', () => {
  it('checkout PENDING tidak memotong stok; konfirmasi memotong FEFO; batal tidak memotong', async () => {
    const today = todayWib();
    const dashBefore = await repo.reports.getDashboard();
    expect(dashBefore.pending_orders).toBe(3);
    expect(dashBefore.fresh_stock_kg).toBe(41);
    expect(dashBefore.frozen_stock_packs).toBe(17);
    expect(dashBefore.today_omzet).toBe(104_000);
    expect(dashBefore.today_waste_loss).toBe(34_000);

    // --- Konfirmasi pesanan demo Siti (2 kg segar + 1 pack frozen, TRANSFER) ---
    const orders = await repo.orders.list();
    const siti = orders.find((o) => o.customer_name === 'Siti Rahma');
    expect(siti).toBeDefined();
    expect(siti!.status).toBe('PENDING');
    expect(siti!.items).toHaveLength(2);

    const confirmed = await repo.orders.confirm(siti!.id);
    expect(confirmed.status).toBe('CONFIRMED');
    expect(confirmed.confirmed_at).not.toBeNull();
    expect(confirmed.total_cost).toBe(2 * 18_000 + 1 * 9_000);
    expect(confirmed.allocations).toHaveLength(2);
    const freshAllocation = confirmed.allocations.find(
      (a) => a.batch_code === 'FR-NEAR',
    )!;
    expect(freshAllocation).toMatchObject({ qty: 2, unit_cost: 18_000 });
    const frozenAllocation = confirmed.allocations.find(
      (a) => a.batch_code === 'FZ-HIST-1',
    )!;
    expect(frozenAllocation).toMatchObject({ qty: 1, unit_cost: 9_000 });

    const dashAfter = await repo.reports.getDashboard();
    expect(dashAfter.fresh_stock_kg).toBe(39);
    expect(dashAfter.frozen_stock_packs).toBe(16);
    expect(dashAfter.today_omzet).toBe(104_000 + 82_000);
    expect(dashAfter.today_transactions).toBe(2);
    expect(dashAfter.pending_orders).toBe(2);
    // Nilai Susut tidak berubah karena penjualan dan tetap terpisah dari omzet.
    expect(dashAfter.today_waste_loss).toBe(34_000);

    // Finalitas pesanan terkonfirmasi.
    await expectDomainReject(repo.orders.confirm(siti!.id), /Menunggu Konfirmasi/);
    await expectDomainReject(repo.orders.cancel(siti!.id), /Menunggu Konfirmasi/);

    // --- Checkout baru: PENDING, stok tetap, lalu dibatalkan ---
    const created = await repo.orders.create({
      customer_name: 'Pelanggan Baru',
      customer_contact: '0812-9999',
      fulfillment_type: 'DELIVERY',
      notes: 'Antar sore',
      payment_method: 'TRANSFER',
      payment_proof_url_or_data: 'data:image/jpeg;base64,AAAA',
      items: [{ product_id: 'prod-fresh', qty: 3 }],
    });
    expect(created.status).toBe('PENDING');
    expect(created.total_amount).toBe(90_000);
    expect(created.total_cost).toBe(0);
    expect(created.allocations).toHaveLength(0);
    expect(created.order_code).toMatch(/^AVC-\d{6}-[A-Z0-9]{4}$/);
    expect(await repo.reports.getDashboard()).toMatchObject({
      fresh_stock_kg: 39,
      today_omzet: 186_000,
      pending_orders: 3,
    });

    const byCode = await repo.orders.findByCode(
      `  ${created.order_code.toLowerCase()}  `,
    );
    expect(byCode?.id).toBe(created.id);
    expect(await repo.orders.findByCode('AVC-000000-XXXX')).toBeNull();
    expect(await repo.orders.findByCode('   ')).toBeNull();

    const cancelled = await repo.orders.cancel(created.id);
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.confirmed_at).toBeNull();
    const dashCancelled = await repo.reports.getDashboard();
    expect(dashCancelled.fresh_stock_kg).toBe(39);
    expect(dashCancelled.today_omzet).toBe(186_000);
    await expectDomainReject(repo.orders.confirm(created.id), /Menunggu Konfirmasi/);
    await expectDomainReject(repo.orders.cancel(created.id), /Menunggu Konfirmasi/);

    // --- Validasi bukti via repository ---
    await expectDomainReject(
      repo.orders.create({
        customer_name: 'Tanpa Bukti',
        customer_contact: '0812',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'QRIS',
        payment_proof_url_or_data: null,
        items: [{ product_id: 'prod-fresh', qty: 1 }],
      }),
      /Bukti pembayaran wajib/,
    );

    // --- Laporan harian & bulanan lewat repository ---
    const daily = await repo.reports.get('daily', today);
    expect(daily.summary.omzet).toBe(186_000);
    expect(daily.summary.transaction_count).toBe(2);
    expect(daily.summary.hpp).toBe(54_000 + 45_000);
    expect(daily.summary.gross_profit).toBe(186_000 - 99_000);
    expect(daily.summary.waste_loss).toBe(34_000);
    const monthly = await repo.reports.get('monthly', today.slice(0, 7));
    expect(monthly.summary.omzet).toBeGreaterThanOrEqual(186_000);
    expect(monthly.summary.waste_loss).toBeGreaterThanOrEqual(34_000);
  });

  it('konfirmasi gagal karena stok kurang tidak mengubah data apa pun', async () => {
    const today = todayWib();
    const freshTmp = await repo.products.create({
      name: 'Alpukat Uji Gagal',
      category: 'FRESH_KG',
      price: 10_000,
    });
    await repo.stock.addBatch({
      product_id: freshTmp.id,
      qty: 1,
      unit_cost: 5_000,
      received_date: today,
      expiry_date: addDays(today, 3),
      batch_code: 'FR-UJI-1',
    });
    const makeOrder = (name: string, items: Array<{ product_id: string; qty: number }>) =>
      repo.orders.create({
        customer_name: name,
        customer_contact: '0812',
        fulfillment_type: 'PICKUP',
        notes: null,
        payment_method: 'CASH_AT_STORE',
        payment_proof_url_or_data: null,
        items,
      });
    // Kedua pesanan dibuat saat stok masih cukup (checkout tidak mereservasi stok).
    const orderA = await makeOrder('Pertama', [{ product_id: freshTmp.id, qty: 1 }]);
    const orderMulti = await makeOrder('Kedua', [
      { product_id: 'prod-frozen', qty: 1 },
      { product_id: freshTmp.id, qty: 1 },
    ]);

    const ok = await repo.orders.confirm(orderA.id);
    expect(ok.status).toBe('CONFIRMED');
    expect(ok.total_cost).toBe(5_000);

    // orderMulti gagal karena stok segar habis; item frozen tidak boleh ikut terpotong.
    const storageBefore = storage.getItem(STORAGE_KEYS.DB)!;
    await expectDomainReject(
      repo.orders.confirm(orderMulti.id),
      /tidak mencukupi/,
    );
    // DB tidak berubah sama sekali setelah kegagalan.
    expect(storage.getItem(STORAGE_KEYS.DB)).toBe(storageBefore);
    const orderAfter = await repo.orders.getDetail(orderMulti.id);
    expect(orderAfter?.status).toBe('PENDING');
    expect(orderAfter?.total_cost).toBe(0);
    expect(orderAfter?.confirmed_at).toBeNull();
    expect(orderAfter?.allocations).toHaveLength(0);
    const availability = await repo.stock.availability();
    expect(availability['prod-frozen'].sellable_qty).toBe(17);
    expect(availability[freshTmp.id].sellable_qty).toBe(0);
  });
});

describe('LocalRepository: produk, stok, konversi, susut, pengaturan', () => {
  it('CRUD produk & larangan hapus produk tereferensi', async () => {
    const created = await repo.products.create({
      name: '  Alpukat Mentega  ',
      category: 'FRESH_KG',
      price: 35_000,
    });
    expect(created.name).toBe('Alpukat Mentega');
    expect(created.unit_label).toBe('kg');
    await expectDomainReject(
      repo.products.create({
        name: 'alpukat mentega',
        category: 'FRESH_KG',
        price: 10_000,
      }),
      /sudah digunakan/,
    );
    const updated = await repo.products.update(created.id, {
      name: 'Alpukat Mentega Premium',
      price: 36_000,
      is_active: false,
    });
    expect(updated).toMatchObject({
      name: 'Alpukat Mentega Premium',
      price: 36_000,
      is_active: false,
      category: 'FRESH_KG',
      unit_label: 'kg',
    });
    await repo.products.remove(created.id);
    const remaining = await repo.products.list();
    expect(remaining.some((p) => p.id === created.id)).toBe(false);
    await expectDomainReject(
      repo.products.remove('prod-fresh'),
      /tidak dapat dihapus permanen/,
    );
  });

  it('stok masuk, ketersediaan, konversi, dan susut melalui repository', async () => {
    const today = todayWib();
    const added = await repo.stock.addBatch({
      product_id: 'prod-frozen',
      qty: 5,
      unit_cost: 9_500,
      received_date: today,
      expiry_date: addDays(today, 25),
      batch_code: 'FZ-TEST',
    });
    expect(added).toMatchObject({
      batch_code: 'FZ-TEST',
      remaining_qty: 5,
      status: 'ACTIVE',
    });
    let availability = await repo.stock.availability();
    expect(availability['prod-frozen'].sellable_qty).toBe(17 + 5);
    expect(availability['prod-frozen'].nearest_expiry).toBe(addDays(today, 25));
    expect(availability['prod-fresh'].sellable_qty).toBe(41);
    expect(availability['prod-fresh'].nearest_expiry).toBe(addDays(today, 1));

    const batches = await repo.stock.listBatches();
    const nearFresh = batches.find((b) => b.batch_code === 'FR-NEAR')!;
    const converted = await repo.stock.convertToFrozen({
      source_batch_id: nearFresh.id,
      target_product_id: 'prod-frozen',
      source_qty_kg: 1,
      output_qty_500g: 3,
      new_expiry_date: addDays(today, 120),
      notes: '  Uji konversi  ',
    });
    expect(converted.batch).toMatchObject({
      product_id: 'prod-frozen',
      initial_qty: 3,
      remaining_qty: 3,
      unit_cost: Math.round((1 * 18_000) / 3), // 6000
      status: 'ACTIVE',
      received_date: today,
      expiry_date: addDays(today, 120),
    });
    expect(converted.conversion).toMatchObject({
      source_batch_id: nearFresh.id,
      source_qty_kg: 1,
      output_qty_500g: 3,
      output_batch_id: converted.batch.id,
      notes: 'Uji konversi',
    });
    availability = await repo.stock.availability();
    expect(availability['prod-fresh'].sellable_qty).toBe(40);
    expect(availability['prod-frozen'].sellable_qty).toBe(17 + 5 + 3);

    const waste = await repo.stock.logWaste({
      batch_id: converted.batch.id,
      qty: 1,
      reason: '  Kemasan rusak  ',
      incident_date: today,
    });
    expect(waste).toMatchObject({
      product_id: 'prod-frozen',
      batch_id: converted.batch.id,
      qty: 1,
      unit_label: '500g',
      reason: 'Kemasan rusak',
      estimated_loss: 6_000,
    });
    const afterWaste = await repo.stock.listBatches();
    expect(
      afterWaste.find((b) => b.id === converted.batch.id),
    ).toMatchObject({ remaining_qty: 2, status: 'ACTIVE' });
    expect(await repo.reports.getDashboard()).toMatchObject({
      today_waste_loss: 34_000 + 6_000,
      month_waste_loss: 34_000 + 6_000,
    });
  });

  it('pengaturan toko: baca, ubah, validasi QRIS', async () => {
    const initial = await repo.settings.get();
    expect(initial.store_name).toBe('Apokat-Apoket');
    expect(isImageDataUrl(initial.qris_image_data)).toBe(true);

    const updated = await repo.settings.update({
      store_name: '  Toko Buah Segar  ',
      address: 'Jl. Baru No. 2',
      phone: '0812-3456-7890',
      bank_name: 'Bank Baru',
      bank_account_number: '999',
      bank_account_holder: 'Pemilik Toko',
      qris_image_data: 'data:image/png;base64,AAAA',
      payment_instructions: 'Transfer lalu unggah bukti.',
    });
    expect(updated).toMatchObject({
      store_name: 'Toko Buah Segar',
      address: 'Jl. Baru No. 2',
      bank_name: 'Bank Baru',
      bank_account_number: '999',
      qris_image_data: 'data:image/png;base64,AAAA',
    });
    expect((await repo.settings.get()).store_name).toBe('Toko Buah Segar');
    await expectDomainReject(
      repo.settings.update({
        store_name: 'Toko',
        address: '',
        phone: '',
        bank_name: '',
        bank_account_number: '',
        bank_account_holder: '',
        qris_image_data: 'bukan-data-url',
        payment_instructions: '',
      }),
      /data URL/,
    );
  });
});

describe('LocalRepository: gambar/deskripsi produk & banner toko', () => {
  it('menyimpan deskripsi, gambar produk, dan multi-banner lalu memuatnya kembali', async () => {
    const created = await repo.products.create({
      name: 'Alpukat Mentega',
      category: 'FRESH_KG',
      price: 25_000,
      description: 'Manis dan lembut',
      image_data: 'data:image/jpeg;base64,AAAA',
    });
    expect(created).toMatchObject({
      description: 'Manis dan lembut',
      image_data: 'data:image/jpeg;base64,AAAA',
    });

    const updated = await repo.products.update(created.id, {
      name: 'Alpukat Mentega',
      price: 26_000,
      is_active: true,
      description: 'Manis, lembut, dan pulen',
      image_data: 'data:image/jpeg;base64,BBBB',
    });
    expect(updated).toMatchObject({
      price: 26_000,
      description: 'Manis, lembut, dan pulen',
      image_data: 'data:image/jpeg;base64,BBBB',
    });

    const reloaded = new LocalRepository();
    const productAfterReload = (await reloaded.products.list()).find(
      (product) => product.id === created.id,
    );
    expect(productAfterReload).toMatchObject({
      description: 'Manis, lembut, dan pulen',
      image_data: 'data:image/jpeg;base64,BBBB',
    });

    const initialSettings = await reloaded.settings.get();
    expect(initialSettings.banners).toEqual([]);
    const banners = [
      { id: 'bnr_1', image_data: 'data:image/jpeg;base64,AAAA' },
      { id: 'bnr_2', image_data: 'data:image/jpeg;base64,BBBB' },
    ];
    const savedSettings = await reloaded.settings.update({
      store_name: initialSettings.store_name,
      address: initialSettings.address,
      phone: initialSettings.phone,
      bank_name: initialSettings.bank_name,
      bank_account_number: initialSettings.bank_account_number,
      bank_account_holder: initialSettings.bank_account_holder,
      qris_image_data: initialSettings.qris_image_data,
      payment_instructions: initialSettings.payment_instructions,
      banners,
    });
    expect(savedSettings.banners).toEqual(banners);
    expect((await new LocalRepository().settings.get()).banners).toEqual(
      banners,
    );

    await expectDomainReject(
      reloaded.settings.update({
        store_name: initialSettings.store_name,
        address: '',
        phone: '',
        bank_name: '',
        bank_account_number: '',
        bank_account_holder: '',
        qris_image_data: '',
        payment_instructions: '',
        banners: [{ id: 'x', image_data: 'bukan-data-url' }],
      }),
      /data URL/,
    );
  });

  it('data lokal lama tanpa description/image_data/banners dinormalisasi saat dibaca', async () => {
    await repo.products.list();
    const raw = readDb();
    const legacy = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
    const legacyProducts = (
      legacy.products as Array<Record<string, unknown>>
    ).map((product) => {
      const copy = { ...product };
      delete copy.description;
      delete copy.image_data;
      return copy;
    });
    const legacySettings = {
      ...(legacy.settings as Record<string, unknown>),
    };
    delete legacySettings.banners;
    storage.setItem(
      STORAGE_KEYS.DB,
      JSON.stringify({
        ...legacy,
        products: legacyProducts,
        settings: legacySettings,
      }),
    );

    const migratedRepo = new LocalRepository();
    const products = await migratedRepo.products.list();
    expect(products).toHaveLength(2);
    expect(
      products.every(
        (product) => product.description === '' && product.image_data === '',
      ),
    ).toBe(true);
    expect((await migratedRepo.settings.get()).banners).toEqual([]);

    const persisted = readDb();
    expect(
      persisted.products.every(
        (product) => product.description === '' && product.image_data === '',
      ),
    ).toBe(true);
    expect(persisted.settings.banners).toEqual([]);
  });
});

describe('Validasi gambar bukti bayar', () => {
  it('hanya menerima JPG/PNG/WebP maksimal 2 MB sebelum kompresi', async () => {
    expect(MAX_UPLOAD_BYTES).toBe(2 * 1024 * 1024);
    await expectDomainReject(
      compressImageFile({ type: 'image/gif', size: 100 } as File),
      /JPG, PNG, atau WebP/,
    );
    await expectDomainReject(
      compressImageFile({ type: 'application/pdf', size: 100 } as File),
      /JPG, PNG, atau WebP/,
    );
    await expectDomainReject(
      compressImageFile({
        type: 'image/png',
        size: MAX_UPLOAD_BYTES + 1,
      } as File),
      /maksimum 2 MB/,
    );
    expect(isImageDataUrl('data:image/jpeg;base64,AAA')).toBe(true);
    expect(isImageDataUrl('data:image/svg+xml;charset=utf-8,AAA')).toBe(true);
    expect(isImageDataUrl('https://contoh.test/a.png')).toBe(false);
    expect(isImageDataUrl(null)).toBe(false);
  });
});
