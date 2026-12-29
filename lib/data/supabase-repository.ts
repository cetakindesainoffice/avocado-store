import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createSeedDatabase } from '@/lib/seed';
import { todayWib } from '@/lib/domain/dates';
import { DomainError } from '@/lib/domain/errors';
import {
  addStockBatch,
  cancelOrder,
  computeAvailability,
  confirmOrder,
  convertToFrozen,
  createOrder,
  createProduct,
  deleteProduct,
  logWaste,
  migrateLegacyStoreBranding,
  normalizeDatabase,
  updateProduct,
  updateSettings,
} from '@/lib/domain/operations';
import { buildDashboard, buildReport } from '@/lib/domain/reports';
import type {
  AddStockBatchInput,
  ConvertToFrozenInput,
  CreateOrderInput,
  DashboardData,
  Database,
  FrozenConversion,
  LogWasteInput,
  Order,
  OrderDetail,
  PeriodType,
  Product,
  ProductAvailability,
  ProductCreateInput,
  ProductUpdateInput,
  Report,
  SettingsUpdateInput,
  StockBatch,
  StoreSettings,
  WasteLog,
} from '@/lib/domain/types';
import type {
  AuthRepository,
  AuthSession,
  AvocadoidRepository,
  OrderRepository,
  ProductRepository,
  ReportRepository,
  SettingsRepository,
  StockRepository,
  StorefrontRepository,
  StorefrontSnapshot,
} from './repository';

const CART_KEY = 'avocadoid:v1:cart';

interface AdminSnapshot {
  db: Database;
  version: number;
}

interface SupabaseRpcError {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function toOrderDetail(db: Database, order: Order): OrderDetail {
  const items = db.order_items.filter((item) => item.order_id === order.id);
  const itemIds = new Set(items.map((item) => item.id));
  const batchCodeById = new Map(
    db.stock_batches.map((batch) => [batch.id, batch.batch_code]),
  );
  const allocations = db.order_item_allocations
    .filter((allocation) => itemIds.has(allocation.order_item_id))
    .map((allocation) => ({
      ...allocation,
      batch_code: batchCodeById.get(allocation.batch_id) ?? '-',
    }));
  return { ...order, items, allocations };
}

function extractMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as SupabaseRpcError).message;
    if (typeof message === 'string' && message.trim()) {
      return message.replace(/^P0001:\s*/, '').trim();
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function mapAuthError(error: unknown): DomainError {
  const message = extractMessage(error, 'Gagal masuk ke akun admin.');
  if (/invalid login credentials/i.test(message)) {
    return new DomainError('Email atau password admin salah.');
  }
  if (/email not confirmed/i.test(message)) {
    return new DomainError('Email admin belum dikonfirmasi.');
  }
  if (/rate limit|too many/i.test(message)) {
    return new DomainError(
      'Terlalu banyak percobaan login. Coba lagi beberapa saat lagi.',
    );
  }
  return new DomainError(message);
}

function isVersionConflict(error: SupabaseRpcError | null): boolean {
  if (!error) return false;
  return (
    error.code === '40001' ||
    (error.code === 'P0001' &&
      /telah berubah|versi data|diperbarui pengguna lain/i.test(
        error.message ?? '',
      ))
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Repository mode `supabase`.
 *
 * Seluruh aturan domain tetap dijalankan di client atas salinan database
 * lengkap, lalu disimpan atomik lewat RPC `avocadoid_admin_apply` dengan
 * penguncian versi (optimistic locking). Pelanggan publik tidak pernah
 * menerima database lengkap: katalog publik, pelacakan kode pesanan, dan
 * pembuatan pesanan dilayani RPC terbatas (SECURITY DEFINER) di Supabase.
 */
export class SupabaseRepository implements AvocadoidRepository {
  auth: AuthRepository;
  storefront: StorefrontRepository;
  products: ProductRepository;
  stock: StockRepository;
  orders: OrderRepository;
  reports: ReportRepository;
  settings: SettingsRepository;

  private client: SupabaseClient | null = null;
  private seedingPromise: Promise<void> | null = null;

  constructor() {
    this.auth = {
      login: async (username, password) => {
        const client = this.getClient();
        const email = username.trim();
        if (!email || !password) {
          throw new DomainError('Email dan password wajib diisi.');
        }
        const { data, error } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (error || !data.user) {
          throw mapAuthError(error);
        }
        const { data: isAdmin, error: adminError } = await client.rpc(
          'avocadoid_is_admin',
        );
        if (adminError) {
          await client.auth.signOut();
          throw new DomainError(extractMessage(adminError, 'Gagal memeriksa akses admin.'));
        }
        if (!isAdmin) {
          await client.auth.signOut();
          throw new DomainError(
            'Akun ini bukan admin toko. Tambahkan akun ke tabel avocadoid_admins terlebih dahulu.',
          );
        }
        const session: AuthSession = {
          username: data.user.email ?? email,
          logged_in_at: nowIso(),
        };
        return session;
      },
      logout: async () => {
        const { error } = await this.getClient().auth.signOut();
        if (error) {
          throw new DomainError(extractMessage(error, 'Gagal keluar dari akun admin.'));
        }
      },
      getSession: async () => {
        const client = this.getClient();
        const { data, error } = await client.auth.getSession();
        if (error) {
          throw new DomainError(extractMessage(error, 'Gagal memeriksa sesi admin.'));
        }
        const session = data.session;
        if (!session?.user) return null;
        const { data: isAdmin, error: adminError } = await client.rpc(
          'avocadoid_is_admin',
        );
        if (adminError) {
          throw new DomainError(extractMessage(adminError, 'Gagal memeriksa akses admin.'));
        }
        if (!isAdmin) {
          await client.auth.signOut();
          return null;
        }
        return {
          username: session.user.email ?? 'admin',
          logged_in_at: session.user.last_sign_in_at ?? nowIso(),
        };
      },
    };

    this.storefront = {
      get: async (): Promise<StorefrontSnapshot> => {
        const { products, stock_batches, settings } =
          await this.fetchPublicCatalog();
        const partialDb = {
          products,
          stock_batches,
        } as Database;
        return {
          products: products.filter((product) => product.is_active),
          availability: computeAvailability(partialDb, todayWib()),
          settings,
        };
      },
    };

    this.products = {
      list: async () => {
        const db = await this.readAdminDb();
        return [...db.products].sort((a, b) =>
          a.created_at.localeCompare(b.created_at),
        );
      },
      create: async (input: ProductCreateInput) => {
        return this.mutateAdmin((db) => {
          const result = createProduct(db, input, new Date());
          return { db: result.db, value: result.product };
        });
      },
      update: async (productId: string, input: ProductUpdateInput) => {
        return this.mutateAdmin((db) => {
          const result = updateProduct(db, productId, input, new Date());
          return { db: result.db, value: result.product };
        });
      },
      remove: async (productId: string) => {
        await this.mutateAdmin((db) => {
          const result = deleteProduct(db, productId);
          return { db: result.db, value: undefined };
        });
      },
    };

    this.stock = {
      listBatches: async () => {
        const db = await this.readAdminDb();
        return [...db.stock_batches];
      },
      availability: async (): Promise<Record<string, ProductAvailability>> => {
        const { products, stock_batches } = await this.fetchPublicCatalog();
        const partialDb = {
          products,
          stock_batches,
        } as Database;
        return computeAvailability(partialDb, todayWib());
      },
      addBatch: async (input: AddStockBatchInput) => {
        return this.mutateAdmin((db) => {
          const now = new Date();
          const result = addStockBatch(db, input, now, todayWib(now));
          return { db: result.db, value: result.batch };
        });
      },
      convertToFrozen: async (
        input: ConvertToFrozenInput,
      ): Promise<{ conversion: FrozenConversion; batch: StockBatch }> => {
        return this.mutateAdmin((db) => {
          const now = new Date();
          const result = convertToFrozen(db, input, now, todayWib(now));
          return {
            db: result.db,
            value: { conversion: result.conversion, batch: result.batch },
          };
        });
      },
      logWaste: async (input: LogWasteInput): Promise<WasteLog> => {
        return this.mutateAdmin((db) => {
          const now = new Date();
          const result = logWaste(db, input, now, todayWib(now));
          return { db: result.db, value: result.waste };
        });
      },
    };

    this.orders = {
      list: async () => {
        const db = await this.readAdminDb();
        return [...db.orders]
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .map((order) => toOrderDetail(db, order));
      },
      getDetail: async (orderId: string) => {
        const db = await this.readAdminDb();
        const order = db.orders.find((item) => item.id === orderId);
        return order ? toOrderDetail(db, order) : null;
      },
      findByCode: async (orderCode: string) => {
        const normalized = orderCode.trim().toUpperCase();
        if (!normalized) return null;
        const client = this.getClient();
        const { data, error } = await client.rpc('avocadoid_public_order', {
          p_code: normalized,
        });
        if (error) {
          throw new DomainError(extractMessage(error, 'Gagal mencari pesanan.'));
        }
        return (data as OrderDetail | null) ?? null;
      },
      create: async (input: CreateOrderInput) => {
        const client = this.getClient();
        const { data, error } = await client.rpc('avocadoid_create_order', {
          p_input: input,
        });
        if (error) {
          throw new DomainError(extractMessage(error, 'Gagal membuat pesanan.'));
        }
        if (!data) {
          throw new DomainError('Pesanan tidak berhasil dibuat.');
        }
        return data as OrderDetail;
      },
      confirm: async (orderId: string) => {
        return this.mutateAdmin((db) => {
          const now = new Date();
          const result = confirmOrder(db, orderId, now, todayWib(now));
          return { db: result.db, value: toOrderDetail(result.db, result.order) };
        });
      },
      cancel: async (orderId: string) => {
        return this.mutateAdmin((db) => {
          const now = new Date();
          const result = cancelOrder(db, orderId, todayWib(now));
          return { db: result.db, value: toOrderDetail(result.db, result.order) };
        });
      },
    };

    this.reports = {
      get: async (
        periodType: PeriodType,
        periodValue: string,
      ): Promise<Report> => {
        const db = await this.readAdminDb();
        return buildReport(db, periodType, periodValue, new Date());
      },
      getDashboard: async (): Promise<DashboardData> => {
        const db = await this.readAdminDb();
        return buildDashboard(db, new Date());
      },
    };

    this.settings = {
      get: async (): Promise<StoreSettings> => {
        const db = await this.readAdminDb();
        return { ...db.settings };
      },
      update: async (input: SettingsUpdateInput): Promise<StoreSettings> => {
        return this.mutateAdmin((db) => {
          const result = updateSettings(db, input, new Date());
          return { db: result.db, value: result.settings };
        });
      },
    };
  }

  async resetDemo(): Promise<void> {
    await this.mutateAdmin(() => ({
      db: createSeedDatabase(new Date()),
      value: undefined,
    }));
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(CART_KEY);
      }
    } catch {
      // Pengosongan keranjang lokal bersifat best-effort.
    }
  }

  private getClient(): SupabaseClient {
    if (this.client) return this.client;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
    if (!url || !anonKey) {
      throw new DomainError(
        'Mode Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY (atau NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) pada .env.local.',
      );
    }
    this.client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    return this.client;
  }

  private async seedIfMissing(): Promise<void> {
    if (!this.seedingPromise) {
      this.seedingPromise = (async () => {
        const seed = createSeedDatabase(new Date());
        const { error } = await this.getClient().rpc('avocadoid_bootstrap', {
          p_seed: seed,
        });
        if (error) {
          throw new DomainError(
            extractMessage(
              error,
              'Gagal menginisialisasi database Supabase. Pastikan migrasi SQL sudah diterapkan.',
            ),
          );
        }
      })().finally(() => {
        this.seedingPromise = null;
      });
    }
    return this.seedingPromise;
  }

  private async fetchPublicCatalog(): Promise<{
    products: Product[];
    stock_batches: StockBatch[];
    settings: StoreSettings;
  }> {
    const client = this.getClient();
    let { data, error } = await client.rpc('avocadoid_public_catalog');
    if (error) {
      throw new DomainError(
        extractMessage(
          error,
          'Gagal memuat katalog dari Supabase. Pastikan migrasi SQL sudah diterapkan.',
        ),
      );
    }
    if (data == null) {
      throw new DomainError(
        'Toko belum diinisialisasi. Minta admin login ke panel admin terlebih dahulu untuk membuat data awal.',
      );
    }
    if (!data || typeof data !== 'object') {
      throw new DomainError('Katalog toko belum tersedia di Supabase.');
    }
    const payload = data as {
      products?: Product[];
      stock_batches?: StockBatch[];
      settings?: StoreSettings;
    };
    if (!payload.settings) {
      throw new DomainError('Pengaturan toko belum tersedia di Supabase.');
    }
    return {
      products: Array.isArray(payload.products) ? payload.products : [],
      stock_batches: Array.isArray(payload.stock_batches)
        ? payload.stock_batches
        : [],
      settings: migrateLegacyStoreBranding(payload.settings).settings,
    };
  }

  private async fetchAdminState(): Promise<AdminSnapshot> {
    const client = this.getClient();
    let result = await client.rpc('avocadoid_admin_state');
    if (result.error) {
      throw new DomainError(
        extractMessage(
          result.error,
          'Gagal memuat data admin dari Supabase.',
        ),
      );
    }
    if (result.data == null) {
      await this.seedIfMissing();
      result = await client.rpc('avocadoid_admin_state');
      if (result.error) {
        throw new DomainError(
          extractMessage(result.error, 'Gagal memuat data admin dari Supabase.'),
        );
      }
    }
    if (!result.data || typeof result.data !== 'object') {
      throw new DomainError('Data toko di Supabase belum tersedia.');
    }
    const snapshot = result.data as {
      version?: number | string;
      data?: Database;
    };
    if (!snapshot.data || typeof snapshot.data !== 'object') {
      throw new DomainError('Format data toko di Supabase tidak dikenali.');
    }
    return {
      db: normalizeDatabase(snapshot.data, todayWib()).db,
      version: Number(snapshot.version ?? 1),
    };
  }

  private async readAdminDb(): Promise<Database> {
    const snapshot = await this.fetchAdminState();
    return snapshot.db;
  }

  private async mutateAdmin<T>(
    mutator: (db: Database) => { db: Database; value: T },
  ): Promise<T> {
    const client = this.getClient();
    const maxAttempts = 6;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const snapshot = await this.fetchAdminState();
      const result = mutator(snapshot.db);
      const { error } = await client.rpc('avocadoid_admin_apply', {
        p_expected_version: snapshot.version,
        p_data: result.db,
      });
      if (!error) return result.value;
      if (isVersionConflict(error) && attempt < maxAttempts - 1) {
        await sleep(150 * (attempt + 1));
        continue;
      }
      throw new DomainError(
        extractMessage(error, 'Gagal menyimpan perubahan ke Supabase.'),
      );
    }
    throw new DomainError(
      'Data toko sedang diperbarui pengguna lain. Silakan coba lagi.',
    );
  }
}
