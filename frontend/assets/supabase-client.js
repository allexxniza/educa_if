// Cliente Supabase carregado sob demanda. A chave publishable é pública; a segurança
// dos dados deve ser aplicada pelas políticas RLS do banco.
let clientPromise;

export function isSupabaseConfigured() {
  const config = window.EDUCAIF_SUPABASE_CONFIG;
  const publicKey = config?.publishableKey || config?.anonKey;
  return Boolean(config?.url && publicKey && !config.url.includes('SEU_PROJECT_REF') && !publicKey.includes('SUBSTITUA_'));
}

export function getSupabase() {
  if (!isSupabaseConfigured()) return Promise.resolve(null);
  if (!clientPromise) clientPromise = (async () => {
    const config = window.EDUCAIF_SUPABASE_CONFIG;
    const publicKey = config.publishableKey || config.anonKey;
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    return createClient(config.url, publicKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  })();
  return clientPromise;
}
