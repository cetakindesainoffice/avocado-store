import {
  currentMonthWib,
  diffDays,
  getPeriodRange,
  isWithinRange,
  todayWib,
} from './dates';
import {
  getSellableQty,
  normalizeDatabase,
  sortFefo,
} from './operations';
import type {
  DashboardBatch,
  DashboardData,
  Report,
  ReportConversionRow,
  ReportStockRow,
  ReportTransaction,
  ReportTransactionItem,
  ReportWasteRow,
} from './types';
import type { Database, PeriodType } from './types';

export function buildReport(
  db: Database,
  periodType: PeriodType,
  periodValue: string,
  now: Date = new Date(),
): Report {
  const range = getPeriodRange(periodType, periodValue);
  const today = todayWib(now);
  const normalized = normalizeDatabase(db, today).db;

  const batchCodeById = new Map(
    normalized.stock_batches.map((batch) => [batch.id, batch.batch_code]),
  );
  const productNameById = new Map(
    normalized.products.map((product) => [product.id, product.name]),
  );

  const confirmedOrders = normalized.orders
    .filter(
      (order) =>
        order.status === 'CONFIRMED' &&
        isWithinRange(order.confirmed_at, range),
    )
    .sort(
      (a, b) => Date.parse(a.confirmed_at ?? '') - Date.parse(b.confirmed_at ?? ''),
    );

  const transactions: ReportTransaction[] = [];
  let freshKgSold = 0;
  let frozenPacksSold = 0;
  let totalHpp = 0;

  for (const order of confirmedOrders) {
    const items: ReportTransactionItem[] = normalized.order_items
      .filter((item) => item.order_id === order.id)
      .map((item) => {
        const allocations = normalized.order_item_allocations
          .filter((allocation) => allocation.order_item_id === item.id)
          .map((allocation) => ({
            batch_code: batchCodeById.get(allocation.batch_id) ?? '-',
            qty: allocation.qty,
            unit_cost: allocation.unit_cost,
          }));
        return {
          product_name: item.product_name_snapshot,
          unit_label: item.unit_label_snapshot,
          qty: item.qty,
          unit_price: item.unit_price_snapshot,
          subtotal: item.subtotal,
          allocations,
        };
      });
    for (const item of items) {
      if (item.unit_label === 'kg') freshKgSold += item.qty;
      else frozenPacksSold += item.qty;
    }
    totalHpp += order.total_cost;
    transactions.push({
      order,
      items,
      hpp: order.total_cost,
      gross_profit: order.total_amount - order.total_cost,
    });
  }

  const wastes: ReportWasteRow[] = normalized.waste_logs
    .filter((waste) => isWithinRange(waste.logged_at, range))
    .sort((a, b) => Date.parse(a.logged_at) - Date.parse(b.logged_at))
    .map((waste) => ({
      ...waste,
      product_name: productNameById.get(waste.product_id) ?? 'Produk',
      batch_code: batchCodeById.get(waste.batch_id) ?? '-',
    }));

  const conversions: ReportConversionRow[] = normalized.frozen_conversions
    .filter((conversion) => isWithinRange(conversion.converted_at, range))
    .sort((a, b) => Date.parse(a.converted_at) - Date.parse(b.converted_at))
    .map((conversion) => ({
      ...conversion,
      source_product_name:
        productNameById.get(conversion.source_product_id) ?? 'Produk',
      source_batch_code:
        batchCodeById.get(conversion.source_batch_id) ?? '-',
      target_product_name:
        productNameById.get(conversion.target_product_id) ?? 'Produk',
      output_batch_code:
        batchCodeById.get(conversion.output_batch_id) ?? '-',
    }));

  const stock: ReportStockRow[] = normalized.stock_batches
    .filter((batch) => batch.remaining_qty > 0)
    .map((batch) => {
      const product = normalized.products.find(
        (item) => item.id === batch.product_id,
      );
      return {
        batch,
        product_name: product?.name ?? 'Produk',
        unit_label: product?.unit_label ?? 'kg',
      };
    })
    .sort(
      (a, b) =>
        a.product_name.localeCompare(b.product_name) || sortFefo(a.batch, b.batch),
    );

  const omzet = confirmedOrders.reduce(
    (sum, order) => sum + order.total_amount,
    0,
  );
  const wasteLoss = wastes.reduce((sum, waste) => sum + waste.estimated_loss, 0);
  const conversionKg = conversions.reduce(
    (sum, conversion) => sum + conversion.source_qty_kg,
    0,
  );
  const conversionPacks = conversions.reduce(
    (sum, conversion) => sum + conversion.output_qty_500g,
    0,
  );

  return {
    period_type: periodType,
    period_value: periodValue,
    label: range.label,
    file_part: range.file_part,
    start_iso: range.start_iso,
    end_iso: range.end_iso,
    generated_at: now.toISOString(),
    store_name: normalized.settings.store_name,
    summary: {
      omzet,
      transaction_count: transactions.length,
      fresh_kg_sold: freshKgSold,
      frozen_packs_sold: frozenPacksSold,
      conversion_kg: conversionKg,
      conversion_packs: conversionPacks,
      hpp: totalHpp,
      gross_profit: omzet - totalHpp,
      waste_loss: wasteLoss,
    },
    transactions,
    wastes,
    conversions,
    stock,
  };
}

export function buildDashboard(
  db: Database,
  now: Date = new Date(),
): DashboardData {
  const today = todayWib(now);
  const month = currentMonthWib(now);
  const normalized = normalizeDatabase(db, today).db;

  const todayReport = buildReport(normalized, 'daily', today, now);
  const monthReport = buildReport(normalized, 'monthly', month, now);

  const visibleProducts = normalized.products.filter(
    (product) => product.is_active,
  );
  const freshStockKg = visibleProducts
    .filter((product) => product.category === 'FRESH_KG')
    .reduce((sum, product) => sum + getSellableQty(normalized, product.id, today), 0);
  const frozenStockPacks = visibleProducts
    .filter((product) => product.category === 'FROZEN_500G')
    .reduce((sum, product) => sum + getSellableQty(normalized, product.id, today), 0);

  const nearExpiry: DashboardBatch[] = [];
  const expired: DashboardBatch[] = [];

  for (const batch of normalized.stock_batches) {
    if (batch.remaining_qty <= 0) continue;
    if (batch.status === 'CONVERTED' || batch.status === 'DEPLETED') continue;
    const product = normalized.products.find(
      (item) => item.id === batch.product_id,
    );
    if (!product) continue;
    const daysLeft = diffDays(today, batch.expiry_date);
    const row: DashboardBatch = {
      batch,
      product_name: product.name,
      unit_label: product.unit_label,
      days_left: daysLeft,
    };
    if (daysLeft < 0 || batch.status === 'EXPIRED') {
      expired.push(row);
    } else if (batch.status === 'ACTIVE' && daysLeft <= 2) {
      nearExpiry.push(row);
    }
  }

  nearExpiry.sort(
    (a, b) =>
      a.batch.expiry_date.localeCompare(b.batch.expiry_date) ||
      a.batch.batch_code.localeCompare(b.batch.batch_code),
  );
  expired.sort(
    (a, b) =>
      a.batch.expiry_date.localeCompare(b.batch.expiry_date) ||
      a.batch.batch_code.localeCompare(b.batch.batch_code),
  );

  const pendingOrders = normalized.orders
    .filter((order) => order.status === 'PENDING')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  return {
    today_date: today,
    today_omzet: todayReport.summary.omzet,
    today_transactions: todayReport.summary.transaction_count,
    today_waste_loss: todayReport.summary.waste_loss,
    month_omzet: monthReport.summary.omzet,
    month_transactions: monthReport.summary.transaction_count,
    month_waste_loss: monthReport.summary.waste_loss,
    pending_orders: pendingOrders.length,
    fresh_stock_kg: freshStockKg,
    frozen_stock_packs: frozenStockPacks,
    near_expiry: nearExpiry,
    expired,
    pending_order_preview: pendingOrders.slice(0, 5),
  };
}
