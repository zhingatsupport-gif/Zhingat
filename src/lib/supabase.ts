import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('YOUR_PROJECT_ID') &&
    !supabaseAnonKey.includes('YOUR_SUPABASE_ANON_PUBLIC_KEY')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

export const SUPABASE_KV_TABLE = 'zhingat_kv';

export type SupabaseSyncStatus = 'local' | 'connecting' | 'connected' | 'setup_needed' | 'error';

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

export async function fetchCloudState(): Promise<
  | { status: 'ok'; rows: Record<string, unknown> }
  | { status: 'setup_needed'; error: string }
  | { status: 'error'; error: string }
> {
  if (!supabase) {
    return { status: 'error', error: 'Supabase environment variables are not configured.' };
  }
  try {
    const { data, error } = await supabase.from(SUPABASE_KV_TABLE).select('key, value');
    if (error) {
      if (isMissingTableError(error)) {
        return {
          status: 'setup_needed',
          error: 'Table zhingat_kv not found. Run supabase/schema.sql in Supabase SQL Editor.',
        };
      }
      return { status: 'error', error: error.message || 'Failed to read from Supabase.' };
    }
    const rows: Record<string, unknown> = {};
    for (const row of data || []) {
      if (row && typeof row.key === 'string') {
        rows[row.key] = row.value;
      }
    }
    return { status: 'ok', rows };
  } catch (err) {
    return {
      status: 'error',
      error: err instanceof Error ? err.message : 'Network error connecting to Supabase.',
    };
  }
}

export async function upsertCloudEntries(
  entries: Record<string, unknown>
): Promise<{ ok: boolean; status?: 'setup_needed' | 'error'; error?: string }> {
  if (!supabase) return { ok: false, status: 'error', error: 'Supabase client not configured.' };
  const keys = Object.keys(entries);
  if (keys.length === 0) return { ok: true };

  const nowIso = new Date().toISOString();
  const payload = keys.map((key) => ({
    key,
    value: entries[key],
    updated_at: nowIso,
  }));

  try {
    const { error } = await supabase.from(SUPABASE_KV_TABLE).upsert(payload, { onConflict: 'key' });
    if (error) {
      if (isMissingTableError(error)) {
        return {
          ok: false,
          status: 'setup_needed',
          error: 'Table zhingat_kv not found. Run supabase/schema.sql in Supabase SQL Editor.',
        };
      }
      return { ok: false, status: 'error', error: error.message || 'Failed to save to Supabase.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Network error saving to Supabase.',
    };
  }
}

export function subscribeCloudChanges(
  onRowChange: (key: string, value: unknown) => void
): () => void {
  if (!supabase) return () => {};
  const channel = supabase
    .channel('zhingat_kv_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: SUPABASE_KV_TABLE },
      (payload) => {
        const record = payload.new as { key?: string; value?: unknown } | undefined;
        if (record && typeof record.key === 'string' && 'value' in record) {
          onRowChange(record.key, record.value);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
