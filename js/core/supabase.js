/*
 * Wspolna inicjalizacja Supabase dla calej aplikacji.
 * Ten plik musi byc zaladowany po config.js i bibliotece Supabase,
 * ale przed modulami korzystajacymi z bazy.
 *
 * Zachowujemy window.turniejSupabaseClient jako kompatybilny punkt dostepu
 * dla istniejacego kodu panelu zawodnika i organizatora.
 */
(() => {
  let client = null;

  async function initializeSupabase() {
    try {
      const config = window.TURNIEJ_CONFIG;
      if (
        !config?.supabase?.url ||
        !config?.supabase?.key ||
        !window.supabase?.createClient
      ) {
        throw new Error('Brak konfiguracji lub biblioteki Supabase.');
      }

      client = window.supabase.createClient(
        config.supabase.url,
        config.supabase.key,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );

      window.turniejSupabaseClient = client;
      config.databaseConnected = true;
      return true;
    } catch (error) {
      if (window.TURNIEJ_CONFIG) {
        window.TURNIEJ_CONFIG.databaseConnected = false;
      }
      console.error('Inicjalizacja Supabase nie powiodla sie:', error);
      return false;
    }
  }

  // Klient tworzy sie synchronicznie przed pierwszym await, a Promise
  // pozwala pozostalym czesciom aplikacji poczekac na wynik inicjalizacji.
  window.turniejSupabaseReady = initializeSupabase();
  window.TurniejSupabase = {
    get client() {
      return client;
    },
    ready: window.turniejSupabaseReady
  };
})();
