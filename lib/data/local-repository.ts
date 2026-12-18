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
} from './repository';

const DB_KEY = 'avocadoid:v1:db';
const SESSION_KEY = 'avocadoid:v1:session';
const CART_KEY = 'avocadoid:v1:cart';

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

function getLocalStorage(): Storage {
  if (typeof window === 'undefined' || !window.localStorage) {
    throw new DomainError(
      'Penyimpanan lokal tidak tersedia. Buka aplikasi di browser pada mode local.',
    );
  }
  return window.localStorage;
}

function expectedCredentials(): { username: string; password: string } {
  return {
    username: process.env.NEXT_PUBLIC_ADMIN_USERNAME || 'admin',
    password: process.env.NEXT_PUBLIC_ADMIN_PASSWORD || 'avocadoid123',
  };
}

export class LocalRepository implements AvocadoidRepository {
  auth: AuthRepository;
  storefront: StorefrontRepository;
  products: ProductRepository;
  stock: StockRepository;
  orders: OrderRepository;
  reports: ReportRepository;
  settings: SettingsRepository;

  constructor() {
    this.auth = {
      login: async (username, password) => {
        const storage = getLocalStorage();
        const expected = expectedCredentials();
        if (
          username.trim() !== expected.username ||
          password !== expected.password
        ) {
          throw new DomainError('Username atau password salah.');
        }
        const session: AuthSession = {
          username: expected.username,
          logged_in_at: nowIso(),
        };
        storage.setItem(SESSION_KEY, JSON.stringify(session));
        return session;
      },
      logout: async () => {
        getLocalStorage().removeItem(SESSION_KEY);
      },
      getSession: async () => {
        const storage = getLocalStorage();
        const raw = storage.getItem(SESSION_KEY);
        if (!raw) return null;
        try {
          const parsed = JSON.parse(raw) as Partial<AuthSession>;
          if (typeof parsed.username !== 'string' || !parsed.username) {
            storage.removeItem(SESSION_KEY);
            return null;
          }
          return {
            username: parsed.username,
            logged_in_at:
              typeof parsed.logged_in_at === 'string'
                ? parsed.logged_in_at
                : nowIso(),
          };
        } catch {
          storage.removeItem(SESSION_KEY);
          return null;
        }
      },
    };

    this.storefront = {
      get: async () => {
        const db = this.loadDb();
        return {
          products: db.products.filter((product) => product.is_active),
          availability: computeAvailability(db, todayWib()),
          settings: { ...db.settings },
        };
      },
    };

    this.products = {
      list: async () => {
        return [...this.loadDb().products].sort((a, b) =>
          a.created_at.localeCompare(b.created_at),
        );
      },
      create: async (input: ProductCreateInput) => {
        const result = createProduct(this.loadDb(), input, new Date());
        this.writeDb(result.db);
        return result.product;
      },
      update: async (productId: string, input: ProductUpdateInput) => {
        const result = updateProduct(this.loadDb(), productId, input, new Date());
        this.writeDb(result.db);
        return result.product;
      },
      remove: async (productId: string) => {
        const result = deleteProduct(this.loadDb(), productId);
        this.writeDb(result.db);
      },
    };

    this.stock = {
      listBatches: async () => [...this.loadDb().stock_batches],
      availability: async (): Promise<Record<string, ProductAvailability>> => {
        return computeAvailability(this.loadDb(), todayWib());
      },
      addBatch: async (input: AddStockBatchInput) => {
        const now = new Date();
        const result = addStockBatch(this.loadDb(), input, now, todayWib(now));
        this.writeDb(result.db);
        return result.batch;
      },
      convertToFrozen: async (
        input: ConvertToFrozenInput,
      ): Promise<{ conversion: FrozenConversion; batch: StockBatch }> => {
        const now = new Date();
        const result = convertToFrozen(this.loadDb(), input, now, todayWib(now));
        this.writeDb(result.db);
        return { conversion: result.conversion, batch: result.batch };
      },
      logWaste: async (input: LogWasteInput): Promise<WasteLog> => {
        const now = new Date();
        const result = logWaste(this.loadDb(), input, now, todayWib(now));
        this.writeDb(result.db);
        return result.waste;
      },
    };

    this.orders = {
      list: async () => {
        const db = this.loadDb();
        return [...db.orders]
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .map((order) => toOrderDetail(db, order));
      },
      getDetail: async (orderId: string) => {
        const db = this.loadDb();
        const order = db.orders.find((item) => item.id === orderId);
        return order ? toOrderDetail(db, order) : null;
      },
      findByCode: async (orderCode: string) => {
        const normalized = orderCode.trim().toUpperCase();
        if (!normalized) return null;
        const db = this.loadDb();
        const order = db.orders.find(
          (item) => item.order_code.toUpperCase() === normalized,
        );
        return order ? toOrderDetail(db, order) : null;
      },
      create: async (input: CreateOrderInput) => {
        const now = new Date();
        const result = createOrder(this.loadDb(), input, now, todayWib(now));
        this.writeDb(result.db);
        return toOrderDetail(result.db, result.order);
      },
      confirm: async (orderId: string) => {
        const now = new Date();
        const result = confirmOrder(
          this.loadDb(),
          orderId,
          now,
          todayWib(now),
        );
        this.writeDb(result.db);
        return toOrderDetail(result.db, result.order);
      },
      cancel: async (orderId: string) => {
        const now = new Date();
        const result = cancelOrder(this.loadDb(), orderId, todayWib(now));
        this.writeDb(result.db);
        return toOrderDetail(result.db, result.order);
      },
    };

    this.reports = {
      get: async (periodType: PeriodType, periodValue: string): Promise<Report> => {
        return buildReport(this.loadDb(), periodType, periodValue, new Date());
      },
      getDashboard: async (): Promise<DashboardData> => {
        return buildDashboard(this.loadDb(), new Date());
      },
    };

    this.settings = {
      get: async (): Promise<StoreSettings> => ({ ...this.loadDb().settings }),
      update: async (input: SettingsUpdateInput): Promise<StoreSettings> => {
        const result = updateSettings(this.loadDb(), input, new Date());
        this.writeDb(result.db);
        return result.settings;
      },
    };
  }

  async resetDemo(): Promise<void> {
    const storage = getLocalStorage();
    storage.removeItem(DB_KEY);
    storage.removeItem(CART_KEY);
    this.writeDb(createSeedDatabase(new Date()));
  }

  private loadDb(): Database {
    const storage = getLocalStorage();
    const today = todayWib();
    const raw = storage.getItem(DB_KEY);
    if (!raw) {
      const seeded = createSeedDatabase(new Date());
      this.writeDb(seeded);
      return seeded;
    }
    let parsed: Database;
    try {
      parsed = JSON.parse(raw) as Database;
    } catch {
      throw new DomainError(
        'Data lokal tidak dapat dibaca karena rusak. Gunakan Reset Data Demo di halaman Pengaturan Admin.',
      );
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.products) ||
      !Array.isArray(parsed.stock_batches) ||
      !Array.isArray(parsed.orders) ||
      !parsed.settings
    ) {
      throw new DomainError(
        'Format data lokal tidak dikenali. Gunakan Reset Data Demo di halaman Pengaturan Admin.',
      );
    }
    const normalized = normalizeDatabase(parsed, today);
    if (normalized.changed) {
      this.writeDb(normalized.db);
    }
    return normalized.db;
  }

  private writeDb(db: Database): void {
    const storage = getLocalStorage();
    try {
      storage.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      throw new DomainError(
        'Gagal menyimpan data ke penyimpanan lokal. Kuota browser mungkin penuh; kurangi ukuran bukti bayar atau gunakan Reset Data Demo.',
      );
    }
  }
}

export const STORAGE_KEYS = {
  DB: DB_KEY,
  SESSION: SESSION_KEY,
  CART: CART_KEY,
};
