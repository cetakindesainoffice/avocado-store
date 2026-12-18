import { DomainError } from '@/lib/domain/errors';
import { LocalRepository } from './local-repository';
import { SupabaseRepository } from './supabase-repository';
import type { AvocadoidRepository } from './repository';

export const DATA_MODE =
  process.env.NEXT_PUBLIC_DATA_MODE === 'supabase' ? 'supabase' : 'local';

let instance: AvocadoidRepository | null = null;

export function getRepository(): AvocadoidRepository {
  if (!instance) {
    instance =
      DATA_MODE === 'supabase' ? new SupabaseRepository() : new LocalRepository();
  }
  return instance;
}

export type { AvocadoidRepository } from './repository';
