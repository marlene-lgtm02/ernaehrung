// Verbindung zur Datenbank. URL und Publishable Key sind für den Browser gedacht;
// geschützt werden die Daten durch Login und Row Level Security in Supabase.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://hriwlvlpbiykondbcufw.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_QWTxtQCPScc_Ijgs6KKdOg_x1e-Ql6K';

export const db = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

// Kleiner Helfer: wirft bei Fehlern, damit Aufrufer nur try/catch brauchen.
export async function q(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}
