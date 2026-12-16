import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Protección: en desarrollo (npm run dev) la app SOLO puede apuntar a Supabase local.
// En producción (build de Vercel) import.meta.env.DEV es false y esta validación no se aplica.
if (import.meta.env.DEV) {
  let host = ''
  try {
    host = new URL(supabaseUrl).hostname
  } catch {
    host = ''
  }
  const esLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1'
  if (!esLocal) {
    throw new Error(
      `[UGEL] En desarrollo la app debe apuntar a Supabase local (http://127.0.0.1:54321), ` +
      `pero VITE_SUPABASE_URL apunta a "${supabaseUrl || '(vacío)'}". ` +
      `Revisa client/.env.development.local. No uses credenciales de producción en desarrollo.`
    )
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)