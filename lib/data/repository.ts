import type {
  AddStockBatchInput,
  ConvertToFrozenInput,
  CreateOrderInput,
  DashboardData,
  FrozenConversion,
  LogWasteInput,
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

export interface AuthSession {
  username: string;
  logged_in_at: string;
}

export interface AuthRepository {
  login(username: string, password: string): Promise<AuthSession>;
  logout(): Promise<void>;
  getSession(): Promise<AuthSession | null>;
}

export interface ProductRepository {
  list(): Promise<Product[]>;
  create(input: ProductCreateInput): Promise<Product>;
  update(productId: string, input: ProductUpdateInput): Promise<Product>;
  remove(productId: string): Promise<void>;
}

export interface StockRepository {
  listBatches(): Promise<StockBatch[]>;
  availability(): Promise<Record<string, ProductAvailability>>;
  addBatch(input: AddStockBatchInput): Promise<StockBatch>;
  convertToFrozen(
    input: ConvertToFrozenInput,
  ): Promise<{ conversion: FrozenConversion; batch: StockBatch }>;
  logWaste(input: LogWasteInput): Promise<WasteLog>;
}

export interface OrderRepository {
  list(): Promise<OrderDetail[]>;
  getDetail(orderId: string): Promise<OrderDetail | null>;
  findByCode(orderCode: string): Promise<OrderDetail | null>;
  create(input: CreateOrderInput): Promise<OrderDetail>;
  confirm(orderId: string): Promise<OrderDetail>;
  cancel(orderId: string): Promise<OrderDetail>;
}

export interface ReportRepository {
  get(periodType: PeriodType, periodValue: string): Promise<Report>;
  getDashboard(): Promise<DashboardData>;
}

export interface SettingsRepository {
  get(): Promise<StoreSettings>;
  update(input: SettingsUpdateInput): Promise<StoreSettings>;
}

export interface StorefrontSnapshot {
  products: Product[];
  availability: Record<string, ProductAvailability>;
  settings: StoreSettings;
}

/** Data publik yang aman dibaca pelanggan tanpa hak admin. */
export interface StorefrontRepository {
  get(): Promise<StorefrontSnapshot>;
}

export interface AvocadoidRepository {
  auth: AuthRepository;
  storefront: StorefrontRepository;
  products: ProductRepository;
  stock: StockRepository;
  orders: OrderRepository;
  reports: ReportRepository;
  settings: SettingsRepository;
  resetDemo(): Promise<void>;
}
