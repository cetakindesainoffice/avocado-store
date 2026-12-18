'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import { Alert, PageLoading } from '@/components/ui';
import { getRepository } from '@/lib/data';
import type { AuthSession } from '@/lib/data/repository';
import { getErrorMessage } from '@/lib/domain/errors';

type GuardState =
  | { status: 'loading' }
  | { status: 'authed'; session: AuthSession }
  | { status: 'guest' }
  | { status: 'error'; message: string };

export default function AdminProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [state, setState] = useState<GuardState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    const repo = getRepository();
    repo.auth
      .getSession()
      .then((session) => {
        if (!active) return;
        if (session) {
          setState({ status: 'authed', session });
        } else {
          setState({ status: 'guest' });
          const current =
            typeof window !== 'undefined'
              ? `${window.location.pathname}${window.location.search}`
              : '/admin';
          window.location.replace(
            `/admin/login?next=${encodeURIComponent(current)}`,
          );
        }
      })
      .catch((err) => {
        if (active) setState({ status: 'error', message: getErrorMessage(err) });
      });
    return () => {
      active = false;
    };
  }, []);

  if (state.status === 'loading' || state.status === 'guest') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7f1] px-4">
        <PageLoading label="Memeriksa akses admin..." />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7f1] px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">
            Panel admin tidak dapat dimuat
          </h1>
          <Alert tone="error" className="mt-4">
            {state.message}
          </Alert>
          <Link
            href="/"
            className="mt-4 inline-block text-sm font-semibold text-emerald-700 hover:underline"
          >
            ← Kembali ke toko
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AdminShell username={state.session.username}>{children}</AdminShell>
  );
}
