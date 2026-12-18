export type ProductCategory = 'FRESH_KG' | 'FROZEN_500G';
export type UnitLabel = 'kg' | '500g';
export type BatchStatus = 'ACTIVE' | 'CONVERTED' | 'DEPLETED' | 'EXPIRED';
export type PaymentMethod = 'TRANSFER' | 'QRIS' | 'CASH_AT_STORE';
export type FulfillmentType = 'PICKUP' | 'DELIVERY';
export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';
export type PeriodType = 'daily' | 'monthly' | 'yearly' | 'custom';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  unit_label: UnitLabel;
  price: number;
  description: string;
  image_data: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockBatch {
  id: string;
  product_id: string;
  batch_code: string;
  received_date: string;
  expiry_date: string;
  initial_qty: number;
  remaining_qty: number;
  unit_cost: number;
  status: BatchStatus;
  created_at: string;
}

export interface FrozenConversion {
  id: string;
  source_batch_id: string;
  source_product_id: string;
  source_qty_kg: number;
  target_product_id: string;
  output_qty_500g: number;
  output_batch_id: string;
  new_expiry_date: string;
  converted_at: string;
  notes: string | null;
}

export interface Order {
  id: string;
  order_code: string;
  customer_name: string;
  customer_contact: string;
  fulfillment_type: FulfillmentType;
  notes: string | null;
  payment_method: PaymentMethod;
  payment_proof_url_or_data: string | null;
  status: OrderStatus;
  total_amount: number;
  total_cost: number;
  created_at: string;
  confirmed_at: string | null;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  product_name_snapshot: string;
  unit_label_snapshot: UnitLabel;
  qty: number;
  unit_price_snapshot: number;
  unit_cost_snapshot: number;
  subtotal: number;
}

export interface OrderItemAllocation {
  id: string;
  order_item_id: string;
  batch_id: string;
  qty: number;
  unit_cost: number;
}

export interface OrderAllocationView extends OrderItemAllocation {
  batch_code: string;
}

export interface OrderDetail extends Order {
  items: OrderItem[];
  allocations: OrderAllocationView[];
}

export interface WasteLog {
  id: string;
  product_id: string;
  batch_id: string;
  qty: number;
  unit_label: UnitLabel;
  reason: string;
  estimated_loss: number;
  logged_at: string;
}

export interface StoreBanner {
  id: string;
  image_data: string;
}

export interface StoreSettings {
  id: 'store';
  store_name: string;
  address: string;
  phone: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  qris_image_data: string;
  payment_instructions: string;
  banners: StoreBanner[];
  updated_at: string;
}

export interface Database {
  schema_version: number;
  seeded_at: string;
  products: Product[];
  stock_batches: StockBatch[];
  frozen_conversions: FrozenConversion[];
  orders: Order[];
  order_items: OrderItem[];
  order_item_allocations: OrderItemAllocation[];
  waste_logs: WasteLog[];
  settings: StoreSettings;
}

export interface ProductAvailability {
  product_id: string;
  sellable_qty: number;
  nearest_expiry: string | null;
}

export interface CreateOrderItemInput {
  product_id: string;
  qty: number;
}

export interface CreateOrderInput {
  customer_name: string;
  customer_contact: string;
  fulfillment_type: FulfillmentType;
  notes?: string | null;
  payment_method: PaymentMethod;
  payment_proof_url_or_data?: string | null;
  items: CreateOrderItemInput[];
}

export interface AddStockBatchInput {
  product_id: string;
  qty: number;
  unit_cost: number;
  received_date: string;
  expiry_date: string;
  batch_code?: string | null;
}

export interface ConvertToFrozenInput {
  source_batch_id: string;
  target_product_id: string;
  source_qty_kg: number;
  output_qty_500g: number;
  new_expiry_date: string;
  notes?: string | null;
}

export interface LogWasteInput {
  batch_id: string;
  qty: number;
  reason: string;
  incident_date: string;
}

export interface ProductCreateInput {
  name: string;
  category: ProductCategory;
  price: number;
  description?: string;
  image_data?: string;
}

export interface ProductUpdateInput {
  name: string;
  price: number;
  is_active: boolean;
  description?: string;
  image_data?: string;
}

export interface SettingsUpdateInput {
  store_name: string;
  address: string;
  phone: string;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
  qris_image_data: string;
  payment_instructions: string;
  banners?: StoreBanner[];
}

export interface ReportTransactionItem {
  product_name: string;
  unit_label: UnitLabel;
  qty: number;
  unit_price: number;
  subtotal: number;
  allocations: Array<{ batch_code: string; qty: number; unit_cost: number }>;
}

export interface ReportTransaction {
  order: Order;
  items: ReportTransactionItem[];
  hpp: number;
  gross_profit: number;
}

export interface ReportWasteRow extends WasteLog {
  product_name: string;
  batch_code: string;
}

export interface ReportConversionRow extends FrozenConversion {
  source_product_name: string;
  source_batch_code: string;
  target_product_name: string;
  output_batch_code: string;
}

export interface ReportStockRow {
  batch: StockBatch;
  product_name: string;
  unit_label: UnitLabel;
}

export interface ReportSummary {
  omzet: number;
  transaction_count: number;
  fresh_kg_sold: number;
  frozen_packs_sold: number;
  conversion_kg: number;
  conversion_packs: number;
  hpp: number;
  gross_profit: number;
  waste_loss: number;
}

export interface Report {
  period_type: PeriodType;
  period_value: string;
  label: string;
  file_part: string;
  start_iso: string;
  end_iso: string;
  generated_at: string;
  store_name: string;
  summary: ReportSummary;
  transactions: ReportTransaction[];
  wastes: ReportWasteRow[];
  conversions: ReportConversionRow[];
  stock: ReportStockRow[];
}

export interface DashboardBatch {
  batch: StockBatch;
  product_name: string;
  unit_label: UnitLabel;
  days_left: number;
}

export interface DashboardData {
  today_date: string;
  today_omzet: number;
  today_transactions: number;
  today_waste_loss: number;
  month_omzet: number;
  month_transactions: number;
  month_waste_loss: number;
  pending_orders: number;
  fresh_stock_kg: number;
  frozen_stock_packs: number;
  near_expiry: DashboardBatch[];
  expired: DashboardBatch[];
  pending_order_preview: Order[];
}
