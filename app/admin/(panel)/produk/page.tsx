'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  PageLoading,
  cn,
  inputClass,
  labelClass,
  tableClass,
  tableWrapClass,
  tdClass,
  thClass,
} from '@/components/ui';
import { getRepository } from '@/lib/data';
import { formatDateTimeId } from '@/lib/domain/dates';
import { getErrorMessage } from '@/lib/domain/errors';
import {
  CATEGORY_LABELS,
  UNIT_DISPLAY,
  formatQtyUnit,
  formatRupiah,
} from '@/lib/domain/format';
import type {
  Product,
  ProductAvailability,
  ProductCategory,
  ProductCreateInput,
} from '@/lib/domain/types';
import { parseIntegerInput } from '@/lib/domain/validation';
import { compressImageFile } from '@/lib/image';
import { MAX_PRODUCT_DESCRIPTION_LENGTH } from '@/lib/domain/operations';

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

interface ProductFormState {
  name: string;
  category: ProductCategory;
  price: string;
  description: string;
  image_data: string;
  is_active: boolean;
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  category: 'FRESH_KG',
  price: '',
  description: '',
  image_data: '',
  is_active: true,
};

export default function AdminProductsPage() {
  const repo = getRepository();
  const [products, setProducts] = useState<Product[]>([]);
  const [availability, setAvailability] = useState<
    Record<string, ProductAvailability>
  >({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [list, availabilityMap] = await Promise.all([
        repo.products.list(),
        repo.stock.availability(),
      ]);
      setProducts(list);
      setAvailability(availabilityMap);
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    return {
      ALL: products.length,
      ACTIVE: products.filter((p) => p.is_active).length,
      INACTIVE: products.filter((p) => !p.is_active).length,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return products.filter((product) => {
      if (filter === 'ACTIVE' && !product.is_active) return false;
      if (filter === 'INACTIVE' && product.is_active) return false;
      if (!keyword) return true;
      return (
        product.name.toLowerCase().includes(keyword) ||
        CATEGORY_LABELS[product.category].toLowerCase().includes(keyword)
      );
    });
  }, [products, filter, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setImageError(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    setFormOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm({
      name: product.name,
      category: product.category,
      price: String(product.price),
      description: product.description ?? '',
      image_data: product.image_data ?? '',
      is_active: product.is_active,
    });
    setFormError(null);
    setImageError(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setFormError(null);
    setImageError(null);
  };

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageError(null);
    setImageBusy(true);
    try {
      const dataUrl = await compressImageFile(file);
      setForm((previous) => ({ ...previous, image_data: dataUrl }));
    } catch (err) {
      setImageError(getErrorMessage(err));
      if (imageInputRef.current) imageInputRef.current.value = '';
    } finally {
      setImageBusy(false);
    }
  };

  const removeImage = () => {
    setForm((previous) => ({ ...previous, image_data: '' }));
    setImageError(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const name = form.name.trim();
    if (!name) {
      setFormError('Nama produk wajib diisi.');
      return;
    }
    if (form.description.trim().length > MAX_PRODUCT_DESCRIPTION_LENGTH) {
      setFormError(
        `Deskripsi produk maksimal ${MAX_PRODUCT_DESCRIPTION_LENGTH} karakter.`,
      );
      return;
    }
    if (imageBusy) {
      setFormError('Tunggu proses kompresi gambar produk selesai.');
      return;
    }
    const price = parseIntegerInput(form.price);
    if (price === null || price < 1) {
      setFormError('Harga harus berupa Rupiah bulat lebih dari 0 (tanpa desimal, tanpa titik).');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const updated = await repo.products.update(editing.id, {
          name,
          price,
          is_active: form.is_active,
          description: form.description,
          image_data: form.image_data,
        });
        setFeedback(
          `Produk "${updated.name}" berhasil diperbarui (${updated.is_active ? 'aktif' : 'nonaktif'}).`,
        );
      } else {
        const input: ProductCreateInput = {
          name,
          category: form.category,
          price,
          description: form.description,
          image_data: form.image_data,
        };
        const created = await repo.products.create(input);
        setFeedback(
          `Produk "${created.name}" (${CATEGORY_LABELS[created.category]}) berhasil ditambahkan. Satuan: ${UNIT_DISPLAY[created.unit_label]}.`,
        );
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (product: Product) => {
    setFeedback(null);
    setTogglingId(product.id);
    try {
      const updated = await repo.products.update(product.id, {
        name: product.name,
        price: product.price,
        is_active: !product.is_active,
        description: product.description,
        image_data: product.image_data,
      });
      setProducts((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
      setFeedback(
        `Produk "${updated.name}" sekarang ${updated.is_active ? 'aktif dan tampil di katalog' : 'nonaktif dan disembunyikan dari katalog'}.`,
      );
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const openDelete = (product: Product) => {
    setDeleteTarget(product);
    setDeleteError(null);
  };

  const closeDelete = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await repo.products.remove(deleteTarget.id);
      setFeedback(
        `Produk "${deleteTarget.name}" dihapus permanen karena belum pernah dipakai transaksi, stok, atau konversi.`,
      );
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setDeleteError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const FILTERS: Array<{ value: StatusFilter; label: string }> = [
    { value: 'ALL', label: 'Semua' },
    { value: 'ACTIVE', label: 'Aktif' },
    { value: 'INACTIVE', label: 'Nonaktif' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Produk
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Kelola Produk Toko
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Tambah, ubah harga, nonaktifkan, atau hapus produk. Kategori menentukan
            satuan jual (kg untuk segar, 500 g untuk frozen) dan tidak dapat diubah
            setelah produk dibuat.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} loading={loading}>
            Muat Ulang
          </Button>
          <Button size="sm" onClick={openCreate}>
            + Tambah Produk
          </Button>
        </div>
      </div>

      {feedback ? (
        <Alert tone="success">
          <div className="flex items-start justify-between gap-3">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="shrink-0 text-xs font-bold underline-offset-2 hover:underline"
            >
              Tutup
            </button>
          </div>
        </Alert>
      ) : null}

      {loadError ? <Alert tone="error">{loadError}</Alert> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Total produk
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">{counts.ALL}</p>
        </Card>
        <Card className="px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Produk aktif (tampil di katalog)
          </p>
          <p className="mt-1 text-xl font-extrabold text-emerald-800">{counts.ACTIVE}</p>
        </Card>
        <Card className="px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Produk nonaktif
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-600">{counts.INACTIVE}</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => {
              const active = filter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setFilter(item.value)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition',
                    active
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-100',
                  )}
                >
                  {item.label}
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200',
                    )}
                  >
                    {counts[item.value]}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="w-full lg:w-72">
            <input
              type="search"
              className={inputClass}
              placeholder="Cari nama atau kategori produk..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Cari produk"
            />
          </div>
        </div>

        <div className="px-5 py-5 sm:px-6">
          {loading && products.length === 0 ? (
            <PageLoading label="Memuat daftar produk..." />
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              title={
                products.length === 0
                  ? 'Belum ada produk'
                  : 'Tidak ada produk sesuai filter'
              }
              description={
                products.length === 0
                  ? 'Tambahkan produk pertama Anda: alpukat segar per kg atau alpukat frozen 500 g.'
                  : 'Ubah filter status atau kata kunci pencarian.'
              }
              action={
                products.length === 0 ? (
                  <Button size="sm" onClick={openCreate}>
                    + Tambah Produk
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className={tableWrapClass}>
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>Nama Produk</th>
                    <th className={thClass}>Kategori</th>
                    <th className={thClass}>Satuan</th>
                    <th className={thClass}>Harga</th>
                    <th className={thClass}>Stok Tersedia</th>
                    <th className={thClass}>Status</th>
                    <th className={thClass}>Diperbarui</th>
                    <th className={`${thClass} text-right`}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr
                      key={product.id}
                      className={product.is_active ? undefined : 'bg-slate-50/60'}
                    >
                      <td className={tdClass}>
                        <div className="flex items-center gap-2.5">
                          {product.image_data ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={product.image_data}
                              alt={`Gambar ${product.name}`}
                              className={cn(
                                'h-9 w-9 shrink-0 rounded-xl border border-slate-200 object-cover',
                                !product.is_active && 'opacity-50 grayscale',
                              )}
                            />
                          ) : (
                            <span
                              className={cn(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg',
                                product.category === 'FRESH_KG'
                                  ? 'bg-lime-50'
                                  : 'bg-sky-50',
                                !product.is_active && 'opacity-50 grayscale',
                              )}
                            >
                              {product.category === 'FRESH_KG' ? '🥑' : '🧊'}
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-900">
                              {product.name}
                            </span>
                            {product.description ? (
                              <span className="mt-0.5 line-clamp-2 block max-w-60 text-[11px] leading-snug text-slate-500">
                                {product.description}
                              </span>
                            ) : null}
                          </span>
                        </div>
                      </td>
                      <td className={tdClass}>
                        <Badge
                          tone={product.category === 'FRESH_KG' ? 'green' : 'blue'}
                        >
                          {CATEGORY_LABELS[product.category]}
                        </Badge>
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-xs text-slate-600`}>
                        {UNIT_DISPLAY[product.unit_label]}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap font-bold tabular-nums text-slate-900`}>
                        {formatRupiah(product.price)}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-xs`}>
                        {(() => {
                          const sellable = availability[product.id]?.sellable_qty ?? 0;
                          return (
                            <span
                              className={
                                sellable > 0
                                  ? 'font-semibold text-slate-800'
                                  : 'font-semibold text-rose-600'
                              }
                            >
                              {sellable > 0
                                ? formatQtyUnit(sellable, product.unit_label)
                                : 'Habis'}
                            </span>
                          );
                        })()}
                      </td>
                      <td className={tdClass}>
                        <Badge tone={product.is_active ? 'green' : 'slate'}>
                          {product.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-xs text-slate-500`}>
                        {formatDateTimeId(product.updated_at)}
                      </td>
                      <td className={`${tdClass} whitespace-nowrap text-right`}>
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(product)}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(product)}
                            disabled={togglingId === product.id}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50 disabled:opacity-50"
                          >
                            {togglingId === product.id
                              ? 'Menyimpan...'
                              : product.is_active
                                ? 'Nonaktifkan'
                                : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openDelete(product)}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-600 ring-1 ring-inset ring-rose-200 transition hover:bg-rose-50"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 text-xs leading-relaxed text-slate-500">
        <span className="font-semibold text-slate-700">Aturan produk:</span> Nama
        unik (tidak peka huruf besar/kecil). Kategori{' '}
        <strong>tidak dapat diubah</strong> setelah produk dibuat. Harga harus
        Rupiah bulat lebih dari 0. Produk yang sudah direferensikan stok, pesanan,
        atau konversi tidak dapat dihapus permanen — gunakan{' '}
        <strong>Nonaktifkan</strong> agar tidak tampil di katalog.
      </div>

      {/* Modal tambah/edit */}
      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editing ? `Edit Produk: ${editing.name}` : 'Tambah Produk Baru'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError ? <Alert tone="error">{formError}</Alert> : null}

          <div>
            <label htmlFor="product-name" className={labelClass}>
              Nama produk <span className="text-rose-500">*</span>
            </label>
            <input
              id="product-name"
              type="text"
              className={inputClass}
              placeholder="Contoh: Alpukat Mentega Segar"
              value={form.name}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, name: event.target.value }))
              }
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Nama harus unik dan tidak boleh sama dengan produk lain (tanpa
              membedakan huruf besar/kecil).
            </p>
          </div>

          <div>
            <label htmlFor="product-category" className={labelClass}>
              Kategori &amp; satuan
            </label>
            {editing ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <p className="text-sm font-semibold text-slate-800">
                  {CATEGORY_LABELS[editing.category]}{' '}
                  <span className="font-normal text-slate-500">
                    · dijual per {UNIT_DISPLAY[editing.unit_label]}
                  </span>
                </p>
                <p className="mt-1 text-xs text-amber-700">
                  Kategori dan satuan terkunci karena produk sudah dibuat.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {(['FRESH_KG', 'FROZEN_500G'] as ProductCategory[]).map(
                  (category) => {
                    const active = form.category === category;
                    return (
                      <label
                        key={category}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition',
                          active
                            ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/10'
                            : 'border-slate-200 bg-white hover:border-emerald-300',
                        )}
                      >
                        <input
                          type="radio"
                          name="product-category"
                          value={category}
                          checked={active}
                          onChange={() =>
                            setForm((previous) => ({ ...previous, category }))
                          }
                          className="mt-1 h-4 w-4 accent-emerald-700"
                        />
                        <span>
                          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                            <span aria-hidden="true">
                              {category === 'FRESH_KG' ? '🥑' : '🧊'}
                            </span>
                            {CATEGORY_LABELS[category]}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            Satuan stok &amp; jual:{' '}
                            {category === 'FRESH_KG'
                              ? 'kg (kilogram)'
                              : 'pack 500 g'}
                          </span>
                        </span>
                      </label>
                    );
                  },
                )}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="product-price" className={labelClass}>
              Harga jual (Rupiah) <span className="text-rose-500">*</span>
            </label>
            <input
              id="product-price"
              type="number"
              inputMode="numeric"
              step={1}
              min={1}
              className={inputClass}
              placeholder="Contoh: 32000"
              value={form.price}
              onChange={(event) =>
                setForm((previous) => ({ ...previous, price: event.target.value }))
              }
            />
            <p className="mt-1.5 text-xs text-slate-500">
              Bilangan bulat Rupiah lebih dari 0, tanpa desimal. Per{' '}
              {form.category === 'FRESH_KG' ? 'kg' : 'pack 500 g'}.
            </p>
          </div>

          <div>
            <label htmlFor="product-description" className={labelClass}>
              Deskripsi produk
            </label>
            <textarea
              id="product-description"
              rows={3}
              maxLength={MAX_PRODUCT_DESCRIPTION_LENGTH}
              className={inputClass}
              placeholder="Contoh: Alpukat mentega matang pohon, cocok untuk jus dan roti bakar."
              value={form.description}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  description: event.target.value,
                }))
              }
            />
            <p className="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>Tampil di kartu katalog pelanggan (opsional).</span>
              <span className="tabular-nums">
                {form.description.length}/{MAX_PRODUCT_DESCRIPTION_LENGTH}
              </span>
            </p>
          </div>

          <div>
            <p className={labelClass}>Gambar produk</p>
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
              {form.image_data ? (
                <div className="space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.image_data}
                    alt="Pratinjau gambar produk"
                    className="mx-auto h-auto max-h-56 w-full max-w-xs rounded-xl border border-slate-200 bg-white object-contain p-1"
                  />
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={imageBusy || saving}
                    >
                      Ganti gambar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={removeImage}
                      disabled={imageBusy || saving}
                    >
                      Hapus gambar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-28 flex-col items-center justify-center gap-2 text-center">
                  <span className="text-2xl" aria-hidden="true">
                    🖼️
                  </span>
                  <p className="text-xs text-slate-500">
                    Belum ada gambar produk. Katalog memakai ikon bawaan bila
                    gambar kosong.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={imageBusy || saving}
                  >
                    {imageBusy ? 'Memproses...' : 'Unggah Gambar Produk'}
                  </Button>
                </div>
              )}
              <input
                ref={imageInputRef}
                id="product-image-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                disabled={imageBusy || saving}
                className="sr-only"
              />
              {imageBusy ? (
                <p className="mt-3 text-center text-xs font-medium text-emerald-700">
                  Mengompres gambar...
                </p>
              ) : null}
              {imageError ? (
                <p className="mt-3 text-center text-xs font-semibold text-rose-600">
                  {imageError}
                </p>
              ) : null}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              JPG/PNG/WebP maks. 2 MB, dikompresi otomatis menjadi JPEG (maks.
              1280 px, target ≤ 500 KB).
            </p>
          </div>

          {editing ? (
            <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    is_active: event.target.checked,
                  }))
                }
                className="mt-0.5 h-4 w-4 accent-emerald-700"
              />
              <span>
                <span className="block text-sm font-semibold text-slate-900">
                  Produk aktif
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Produk aktif tampil di katalog pelanggan. Nonaktifkan untuk
                  menyembunyikannya tanpa menghapus data.
                </span>
              </span>
            </label>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={closeForm}
              disabled={saving}
            >
              Batal
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={imageBusy}
            >
              {editing ? 'Simpan Perubahan' : 'Tambah Produk'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal hapus permanen */}
      <Modal
        open={deleteTarget !== null}
        onClose={closeDelete}
        title="Hapus Produk Permanen"
        maxWidth="max-w-lg"
      >
        {deleteTarget ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-700">
              Anda akan menghapus permanen produk{' '}
              <strong className="text-slate-900">{deleteTarget.name}</strong> (
              {CATEGORY_LABELS[deleteTarget.category]}). Tindakan ini tidak dapat
              dibatalkan.
            </p>
            <Alert tone="warning">
              Penghapusan permanen hanya diizinkan bila produk belum pernah
              direferensikan oleh stok, pesanan, atau konversi. Jika sudah
              digunakan, gunakan <strong>Nonaktifkan</strong>.
            </Alert>
            {deleteError ? <Alert tone="error">{deleteError}</Alert> : null}
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={closeDelete}
                disabled={deleting}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={deleting}
                onClick={() => void handleDelete()}
              >
                Ya, Hapus Permanen
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
