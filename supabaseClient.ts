import { createClient } from '@supabase/supabase-js';
import { safeStorage } from './lib/safeStorage';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabaseConfig';


export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: safeStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    // iOS Safari & iOS Chrome (WebKit) navigator.locks kilitlenmesini önler
    lock: async (_name: string, _acquireTimeout: number, fn: () => Promise<any>) => {
      return await fn();
    },
  },
});
