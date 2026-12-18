'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Suspense,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import {
  Alert,
  Button,
  inputClass,
  labelClass,
} from '@/components/ui';
import { DATA_MODE, getRepository } from '@/lib/data';
import { getErrorMessage } from '@/lib/domain/errors';

function LoginContent() {
  const repo = getRepository();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const safeNext =
    nextParam && nextParam.startsWith('/admin') && !nextParam.startsWith('/admin/login')
      ? nextParam
      : '/admin';

  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    repo.auth
      .getSession()
      .then((session) => {
        if (!active) return;
        if (session) {
          router.replace(safeNext);
        } else {
          setChecking(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err));
        setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [repo, router, safeNext]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError(
        DATA_MODE === 'supabase'
          ? 'Email dan password admin wajib diisi.'
          : 'Username dan password wajib diisi.',
      );
      return;
    }
    setSubmitting(true);
    try {
      await repo.auth.login(username, password);
      router.replace(safeNext);
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7f1] px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
          <p className="text-sm">Memeriksa sesi admin...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-lime-900 px-4 py-10">
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-lime-300/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-emerald-300/10 blur-3xl" />

      <div className="relative w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-2xl ring-1 ring-inset ring-white/20">
              🥑
            </span>
            <span className="text-left leading-tight">
              <span className="block text-xl font-extrabold tracking-tight">
                Avocadoid
              </span>
              <span className="block text-xs text-emerald-100/75">
                Panel Admin Toko
              </span>
            </span>
          </Link>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight">
            Masuk ke Panel Admin
          </h1>
          <p className="mt-1.5 text-sm text-emerald-100/75">
            Kelola pesanan, stok, konversi frozen, dan laporan penjualan.
          </p>
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-2xl shadow-emerald-950/30 sm:p-8">
          {error ? (
            <Alert tone="error" className="mb-4">
              {error}
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="admin-username" className={labelClass}>
                {DATA_MODE === 'supabase' ? 'Email Admin' : 'Username'}
              </label>
              <input
                id="admin-username"
                type={DATA_MODE === 'supabase' ? 'email' : 'text'}
                autoComplete="username"
                className={inputClass}
                placeholder={
                  DATA_MODE === 'supabase'
                    ? 'admin@tokoanda.com'
                    : 'Masukkan username admin'
                }
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="admin-password" className={labelClass}>
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={`${inputClass} pr-16`}
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-xs font-semibold text-slate-500 hover:text-emerald-700"
                >
                  {showPassword ? 'Sembunyikan' : 'Lihat'}
                </button>
              </div>
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={submitting}
            >
              {submitting ? 'Memeriksa...' : 'Masuk ke Dashboard'}
            </Button>
          </form>
        </div>

        <div className="mt-5 text-center">
          <Link
            href="/"
            className="text-sm font-semibold text-emerald-100/80 transition hover:text-white"
          >
            ← Kembali ke toko
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f5f7f1]">
          <p className="text-sm text-slate-500">Memuat halaman login...</p>
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
