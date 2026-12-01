// Cliente Supabase carregado sob demanda. A chave anon é pública; a segurança
// dos dados deve ser aplicada pelas políticas RLS do banco.
export async function getSupabase() {
  let config = window.EDUCAIF_SUPABASE_CONFIG;
  if (!config) {
    await new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'assets/supabase-config.js';
      script.onload = resolve;
      script.onerror = resolve;
      document.head.append(script);
    });
    config = window.EDUCAIF_SUPABASE_CONFIG;
  }
  const publicKey = config?.publishableKey || config?.anonKey;
  if (!config?.url || !publicKey || config.url.includes('SEU_PROJECT_REF')) {
    return null;
  }

  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  return createClient(config.url, publicKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });
}
