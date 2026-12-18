import type {
  BatchStatus,
  FulfillmentType,
  OrderStatus,
  PaymentMethod,
  ProductCategory,
  UnitLabel,
} from './types';

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  TRANSFER: 'Transfer Bank',
  QRIS: 'QRIS',
  CASH_AT_STORE: 'Bayar di Toko',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Menunggu Konfirmasi',
  CONFIRMED: 'Dikonfirmasi',
  CANCELLED: 'Dibatalkan',
};

export const FULFILLMENT_LABELS: Record<FulfillmentType, string> = {
  PICKUP: 'Ambil di Toko',
  DELIVERY: 'Diantar',
};

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  FRESH_KG: 'Alpukat Segar',
  FROZEN_500G: 'Alpukat Frozen',
};

export const UNIT_LABELS: Record<ProductCategory, UnitLabel> = {
  FRESH_KG: 'kg',
  FROZEN_500G: '500g',
};

export const UNIT_DISPLAY: Record<UnitLabel, string> = {
  kg: 'kg',
  '500g': 'pack 500 g',
};

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  ACTIVE: 'Aktif',
  CONVERTED: 'Dikonversi',
  DEPLETED: 'Habis',
  EXPIRED: 'Kedaluwarsa',
};

export function formatRupiah(amount: number): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(rounded))}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

export function formatQtyUnit(qty: number, unit: UnitLabel): string {
  return unit === 'kg' ? `${formatNumber(qty)} kg` : `${formatNumber(qty)} pack`;
}

export function unitDisplayLabel(unit: UnitLabel): string {
  return UNIT_DISPLAY[unit];
}
