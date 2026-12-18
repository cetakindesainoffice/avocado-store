import { DomainError } from '@/lib/domain/errors';
import { LocalRepository } from './local-repository';
import type { AvocadoidRepository } from './repository';

export const DATA_MODE =
  process.env.NEXT_PUBLIC_DATA_MODE === 'supabase' ? 'supabase' : 'local';

export const SUPABASE_UNAVAILABLE_MESSAGE =
  'Mode data "supabase" belum diimplementasikan pada Tahap 1. Gunakan NEXT_PUBLIC_DATA_MODE=local untuk menjalankan aplikasi.';

function unsupportedRepository(): AvocadoidRepository {
  const fail = async (..._args: unknown[]): Promise<never> => {
    throw new DomainError(SUPABASE_UNAVAILABLE_MESSAGE);
  };
  return {
    auth: { login: fail, logout: fail, getSession: fail },
    products: { list: fail, create: fail, update: fail, remove: fail },
    stock: {
      listBatches: fail,
      availability: fail,
      addBatch: fail,
      convertToFrozen: fail,
      logWaste: fail,
    },
    orders: {
      list: fail,
      getDetail: fail,
      findByCode: fail,
      create: fail,
      confirm: fail,
      cancel: fail,
    },
    reports: { get: fail, getDashboard: fail },
    settings: { get: fail, update: fail },
    resetDemo: fail,
  };
}

let instance: AvocadoidRepository | null = null;

export function getRepository(): AvocadoidRepository {
  if (!instance) {
    instance = DATA_MODE === 'supabase' ? unsupportedRepository() : new LocalRepository();
  }
  return instance;
}

export type { AvocadoidRepository } from './repository';
