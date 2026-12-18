'use client';

import {
  useCallback,
  useEffect,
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
  Modal,
  PageLoading,
  inputClass,
  labelClass,
} from '@/components/ui';
import { DATA_MODE, getRepository } from '@/lib/data';
import { formatDateTimeId } from '@/lib/domain/dates';
import { getErrorMessage } from '@/lib/domain/errors';
import { MAX_STORE_BANNERS, newId } from '@/lib/domain/operations';
import type {
  SettingsUpdateInput,
  StoreBanner,
  StoreSettings,
} from '@/lib/domain/types';
import { compressImageFile } from '@/lib/image';

type SettingsForm = Omit<SettingsUpdateInput, 'qris_image_data' | 'banners'>;

const EMPTY_FORM: SettingsForm = {
  store_name: '',
  address: '',
  phone: '',
  bank_name: '',
  bank_account_number: '',
  bank_account_holder: '',
  payment_instructions: '',
};

export default function AdminSettingsPage() {
  const repo = getRepository();
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [form, setForm] = useState<SettingsForm>(EMPTY_FORM);
  const [qrisImage, setQrisImage] = useState('');
  const [banners, setBanners] = useState<StoreBanner[]>([]);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [qrisBusy, setQrisBusy] = useState(false);
  const [qrisError, setQrisError] = useState<string | null>(null);
  const qrisInputRef = useRef<HTMLInputElement>(null);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const applySettings = useCallback((data: StoreSettings) => {
    setSettings(data);
    setForm({
      store_name: data.store_name,
      address: data.address,
      phone: data.phone,
      bank_name: data.bank_name,
      bank_account_number: data.bank_account_number,
      bank_account_holder: data.bank_account_holder,
      payment_instructions: data.payment_instructions,
    });
    setQrisImage(data.qris_image_data ?? '');
    setBanners(Array.isArray(data.banners) ? data.banners : []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await repo.settings.get();
      applySettings(data);
    } catch (err) {
      setLoadError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [repo, applySettings]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleQrisChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setQrisError(null);
    setQrisBusy(true);
    try {
      const dataUrl = await compressImageFile(file);
      setQrisImage(dataUrl);
    } catch (err) {
      setQrisError(getErrorMessage(err));
      if (qrisInputRef.current) qrisInputRef.current.value = '';
    } finally {
      setQrisBusy(false);
    }
  };

  const removeQris = () => {
    setQrisImage('');
    setQrisError(null);
    if (qrisInputRef.current) qrisInputRef.current.value = '';
  };

  const handleBannerChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    setBannerError(null);
    const remaining = MAX_STORE_BANNERS - banners.length;
    if (remaining <= 0) {
      setBannerError(
        `Maksimal ${MAX_STORE_BANNERS} banner toko. Hapus banner lain sebelum menambah.`,
      );
      if (bannerInputRef.current) bannerInputRef.current.value = '';
      return;
    }
    const selected = files.slice(0, remaining);
    const skipped = files.length - selected.length;
    setBannerBusy(true);
    try {
      const added: StoreBanner[] = [];
      for (const file of selected) {
        const dataUrl = await compressImageFile(file);
        added.push({ id: newId('bnr'), image_data: dataUrl });
      }
      setBanners((previous) =>
        [...previous, ...added].slice(0, MAX_STORE_BANNERS),
      );
      if (skipped > 0) {
        setBannerError(
          `Hanya ${selected.length} banner yang diproses karena batas maksimal ${MAX_STORE_BANNERS} banner.`,
        );
      }
    } catch (err) {
      setBannerError(getErrorMessage(err));
    } finally {
      setBannerBusy(false);
      if (bannerInputRef.current) bannerInputRef.current.value = '';
    }
  };

  const removeBanner = (bannerId: string) => {
    setBanners((previous) => previous.filter((banner) => banner.id !== bannerId));
    setBannerError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);
    if (!form.store_name.trim()) {
      setFormError('Nama toko wajib diisi.');
      return;
    }
    if (qrisBusy) {
      setFormError('Tunggu proses kompresi gambar QRIS selesai.');
      return;
    }
    if (bannerBusy) {
      setFormError('Tunggu proses kompresi gambar banner selesai.');
      return;
    }
    setSaving(true);
    try {
      const updated = await repo.settings.update({
        store_name: form.store_name,
        address: form.address,
        phone: form.phone,
        bank_name: form.bank_name,
        bank_account_number: form.bank_account_number,
        bank_account_holder: form.bank_account_holder,
        qris_image_data: qrisImage,
        payment_instructions: form.payment_instructions,
        banners,
      });
      applySettings(updated);
      setFeedback(
        'Pengaturan toko berhasil disimpan. Informasi terbaru langsung dipakai di halaman checkout, banner pelanggan, dan laporan.',
      );
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openReset = () => {
    setResetError(null);
    setResetOpen(true);
  };

  const closeReset = () => {
    if (resetting) return;
    setResetOpen(false);
    setResetError(null);
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setResetError(null);
    try {
      await repo.resetDemo();
      setResetOpen(false);
      setFeedback(
        'Data demo berhasil di-reset. Seluruh data lokal dihapus lalu diisi ulang dengan tanggal relatif terhadap hari ini. Sesi admin tetap dipertahankan dan keranjang pelanggan dikosongkan.',
      );
      await load();
    } catch (err) {
      setResetError(getErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  const updateField = <K extends keyof SettingsForm>(
    key: K,
    value: SettingsForm[K],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  if (loading && !settings) {
    return <PageLoading label="Memuat pengaturan toko..." />;
  }

  if (loadError && !settings) {
    return (
      <div className="space-y-4">
        <Alert tone="error">{loadError}</Alert>
        <Button variant="outline" onClick={() => void load()}>
          Coba Muat Ulang
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Pengaturan
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Pengaturan Toko &amp; Data Demo
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Atur identitas toko, rekening transfer, gambar QRIS, dan instruksi
            pembayaran. Informasi ini tampil di halaman checkout pelanggan dan kop
            laporan.
          </p>
        </div>
        {settings ? (
          <p className="text-xs text-slate-500">
            Terakhir diperbarui:{' '}
            <span className="font-medium text-slate-700">
              {formatDateTimeId(settings.updated_at)}
            </span>
          </p>
        ) : null}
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

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {formError ? <Alert tone="error">{formError}</Alert> : null}

        {/* Identitas toko */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                1. Identitas Toko
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Nama toko dipakai sebagai judul laporan dan halaman pelanggan.
              </p>
            </div>
            <Badge tone="green">Wajib: nama toko</Badge>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="store-name" className={labelClass}>
                Nama toko <span className="text-rose-500">*</span>
              </label>
              <input
                id="store-name"
                type="text"
                className={inputClass}
                placeholder="Contoh: Avocadoid"
                value={form.store_name}
                onChange={(event) => updateField('store_name', event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="store-phone" className={labelClass}>
                Nomor telepon / WhatsApp
              </label>
              <input
                id="store-phone"
                type="text"
                className={inputClass}
                placeholder="Contoh: 0812-3456-7890"
                value={form.phone}
                onChange={(event) => updateField('phone', event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="store-address" className={labelClass}>
                Alamat toko
              </label>
              <textarea
                id="store-address"
                rows={2}
                className={inputClass}
                placeholder="Contoh: Jl. Alpukat No. 1, Yogyakarta"
                value={form.address}
                onChange={(event) => updateField('address', event.target.value)}
              />
            </div>
          </div>
        </Card>

        {/* Pembayaran transfer */}
        <Card className="p-5 sm:p-6">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              2. Rekening Transfer Bank
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ditampilkan ke pelanggan yang memilih metode Transfer Bank.
            </p>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="bank-name" className={labelClass}>
                Nama bank
              </label>
              <input
                id="bank-name"
                type="text"
                className={inputClass}
                placeholder="Contoh: Bank Contoh Nusantara"
                value={form.bank_name}
                onChange={(event) => updateField('bank_name', event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="bank-account-number" className={labelClass}>
                Nomor rekening
              </label>
              <input
                id="bank-account-number"
                type="text"
                inputMode="numeric"
                className={`${inputClass} font-mono`}
                placeholder="Contoh: 1234567890"
                value={form.bank_account_number}
                onChange={(event) =>
                  updateField('bank_account_number', event.target.value)
                }
              />
            </div>
            <div>
              <label htmlFor="bank-account-holder" className={labelClass}>
                Nama pemilik rekening
              </label>
              <input
                id="bank-account-holder"
                type="text"
                className={inputClass}
                placeholder="Contoh: Avocadoid Demo"
                value={form.bank_account_holder}
                onChange={(event) =>
                  updateField('bank_account_holder', event.target.value)
                }
              />
            </div>
          </div>
        </Card>

        {/* QRIS & instruksi */}
        <Card className="p-5 sm:p-6">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              3. Gambar QRIS &amp; Instruksi Pembayaran
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Gambar QRIS dan banner promo ditampilkan di halaman pelanggan.
              Diunggah sebagai JPG/PNG/WebP maks. 2 MB dan dikompresi otomatis
              menjadi JPEG (maks. 1280 px, target ≤ 500 KB).
            </p>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
            <div>
              <p className={labelClass}>Pratinjau gambar QRIS</p>
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
                {qrisImage ? (
                  <div className="space-y-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrisImage}
                      alt="Pratinjau gambar QRIS toko"
                      className="mx-auto h-auto max-h-64 w-full max-w-[220px] rounded-xl border border-slate-200 bg-white object-contain p-2"
                    />
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => qrisInputRef.current?.click()}
                        disabled={qrisBusy}
                      >
                        Ganti gambar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={removeQris}
                        disabled={qrisBusy}
                      >
                        Hapus
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center">
                    <span className="text-2xl" aria-hidden="true">
                      📱
                    </span>
                    <p className="text-xs text-slate-500">
                      Belum ada gambar QRIS. Pelanggan akan melihat pesan bahwa
                      gambar QRIS belum diatur.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => qrisInputRef.current?.click()}
                      disabled={qrisBusy}
                    >
                      {qrisBusy ? 'Memproses...' : 'Unggah Gambar QRIS'}
                    </Button>
                  </div>
                )}
                <input
                  ref={qrisInputRef}
                  id="qris-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleQrisChange}
                  disabled={qrisBusy}
                  className="sr-only"
                />
                {qrisBusy ? (
                  <p className="mt-3 text-center text-xs font-medium text-emerald-700">
                    Mengompres gambar...
                  </p>
                ) : null}
                {qrisError ? (
                  <p className="mt-3 text-center text-xs font-semibold text-rose-600">
                    {qrisError}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="payment-instructions" className={labelClass}>
                  Teks instruksi pembayaran
                </label>
                <textarea
                  id="payment-instructions"
                  rows={7}
                  className={inputClass}
                  placeholder="Contoh: Transfer sesuai total tagihan lalu unggah bukti. Pesanan diproses setelah admin memverifikasi bukti pembayaran."
                  value={form.payment_instructions}
                  onChange={(event) =>
                    updateField('payment_instructions', event.target.value)
                  }
                />
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  Tampil di checkout pada metode Transfer, QRIS, dan Bayar di Toko.
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-50/60 px-4 py-3 text-xs leading-relaxed text-emerald-900/80 ring-1 ring-inset ring-emerald-100">
                <strong>Tips:</strong> gunakan gambar QRIS statis milik toko Anda.
                Mode local hanya untuk demo/presentasi — bukan untuk memproses
                pembayaran nyata.
              </div>
            </div>
          </div>
        </Card>

        {/* Banner promo */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                4. Banner Promo Toko
              </h2>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-500">
                Unggah satu atau beberapa gambar banner untuk promo, diskon, atau
                pemberitahuan di bagian atas halaman pelanggan. Banner berganti
                otomatis setiap ±5 detik, ukurannya menyesuaikan layar, dan
                tombol navigasi tersedia bila lebih dari satu.
              </p>
            </div>
            <Badge tone={banners.length >= MAX_STORE_BANNERS ? 'amber' : 'green'}>
              {banners.length}/{MAX_STORE_BANNERS} banner
            </Badge>
          </div>

          <div className="mt-5">
            {banners.length === 0 ? (
              <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-5 text-center">
                <span className="text-2xl" aria-hidden="true">
                  🖼️
                </span>
                <p className="text-xs leading-relaxed text-slate-500">
                  Belum ada banner. Halaman pelanggan memakai hero hijau bawaan
                  sampai banner diunggah dan disimpan.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={bannerBusy || saving}
                >
                  {bannerBusy ? 'Memproses...' : 'Unggah Banner'}
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {banners.map((banner, index) => (
                    <div
                      key={banner.id}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/60"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={banner.image_data}
                        alt={`Pratinjau banner ${index + 1}`}
                        className="aspect-[16/7] w-full bg-white object-cover"
                      />
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="text-xs font-semibold text-slate-600">
                          Banner {index + 1}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeBanner(banner.id)}
                          disabled={bannerBusy || saving}
                        >
                          Hapus
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => bannerInputRef.current?.click()}
                    disabled={
                      bannerBusy || saving || banners.length >= MAX_STORE_BANNERS
                    }
                  >
                    {bannerBusy ? 'Memproses...' : '+ Tambah Banner'}
                  </Button>
                  {banners.length >= MAX_STORE_BANNERS ? (
                    <span className="text-xs text-slate-500">
                      Batas maksimal {MAX_STORE_BANNERS} banner tercapai.
                    </span>
                  ) : null}
                </div>
              </div>
            )}
            <input
              ref={bannerInputRef}
              id="banner-files"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleBannerChange}
              disabled={bannerBusy || saving}
              className="sr-only"
            />
            {bannerBusy ? (
              <p className="mt-3 text-xs font-medium text-emerald-700">
                Mengompres gambar banner...
              </p>
            ) : null}
            {bannerError ? (
              <p className="mt-3 text-xs font-semibold text-rose-600">
                {bannerError}
              </p>
            ) : null}
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Tips: gunakan gambar lanskap (mis. 1200 × 500 px) agar tampilan
              banner rapi di layar besar maupun kecil. Perubahan banner baru
              tampil di halaman pelanggan setelah tombol Simpan Pengaturan ditekan.
            </p>
          </div>
        </Card>

        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg shadow-slate-900/5 backdrop-blur">
          <p className="text-xs text-slate-500">
            Perubahan tersimpan di penyimpanan lokal browser perangkat ini.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (settings) applySettings(settings);
                setFormError(null);
                setQrisError(null);
                setBannerError(null);
                if (bannerInputRef.current) bannerInputRef.current.value = '';
              }}
              disabled={saving || bannerBusy}
            >
              Batalkan Perubahan
            </Button>
            <Button type="submit" loading={saving} disabled={qrisBusy || bannerBusy}>
              Simpan Pengaturan
            </Button>
          </div>
        </div>
      </form>

      {/* Zona reset demo */}
      <Card className="overflow-hidden border-rose-200/80">
        <div className="border-b border-rose-100 bg-rose-50/50 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-rose-950">
              Zona Reset Data Demo
            </h2>
            <Badge tone="red">Mode {DATA_MODE}</Badge>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-rose-900/75">
            Menghapus seluruh data lokal (produk, stok, pesanan, konversi, susut,
            pengaturan) lalu menjalankan seed ulang dengan tanggal relatif terhadap
            hari ini. Sesi login admin Anda tetap dipertahankan.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
          <ul className="list-inside list-disc space-y-1 text-xs leading-relaxed text-slate-500">
            <li>Semua transaksi dan riwayat yang Anda buat akan hilang.</li>
            <li>Keranjang pelanggan di browser ini akan dikosongkan.</li>
            <li>Gunakan sebelum presentasi/demo agar data selalu segar.</li>
          </ul>
          <Button
            type="button"
            variant="danger"
            onClick={openReset}
            disabled={DATA_MODE !== 'local'}
          >
            Reset Data Demo
          </Button>
        </div>
      </Card>

      <div className="rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 text-[11px] leading-relaxed text-slate-500">
        <strong className="text-slate-700">Catatan keamanan:</strong> login admin
        mode local memakai kredensial dari environment variable{' '}
        <code className="font-mono">NEXT_PUBLIC_ADMIN_USERNAME</code> dan{' '}
        <code className="font-mono">NEXT_PUBLIC_ADMIN_PASSWORD</code> (default{' '}
        <code className="font-mono">admin</code> /{' '}
        <code className="font-mono">avocadoid123</code>). Mekanisme ini hanya untuk
        presentasi Tahap 1; produksi Tahap 2 akan memakai Supabase Auth.
      </div>

      {/* Modal konfirmasi reset */}
      <Modal
        open={resetOpen}
        onClose={closeReset}
        title="Reset Data Demo?"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-xl">
              ⚠️
            </span>
            <div>
              <p className="text-sm font-bold text-rose-950">
                Seluruh data lokal akan dihapus dan diganti data seed baru.
              </p>
              <p className="mt-1 text-xs leading-relaxed text-rose-900/80">
                Produk, batch stok, pesanan, konversi, catatan susut, dan
                pengaturan toko akan kembali ke kondisi awal demo dengan tanggal
                relatif terhadap hari ini. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-600">
            <li>• Sesi login admin Anda tidak akan terhapus.</li>
            <li>
              • Keranjang pelanggan di browser ini akan dikosongkan; keranjang di
              tab lain akan mendeteksi perubahan penyimpanan.
            </li>
            <li>
              • Gunakan fitur ini untuk menyegarkan data presentasi kapan saja.
            </li>
          </ul>
          {resetError ? <Alert tone="error">{resetError}</Alert> : null}
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={closeReset}
              disabled={resetting}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={resetting}
              onClick={() => void handleResetDemo()}
            >
              Ya, Hapus &amp; Reset Data Demo
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
