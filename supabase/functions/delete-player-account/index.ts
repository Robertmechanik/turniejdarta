import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, message: "Niedozwolona metoda." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization");
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !authorization) {
    return json({ success: false, message: "Brak konfiguracji funkcji lub sesji użytkownika." }, 500);
  }

  try {
    const token = authorization.replace(/^Bearer\s+/i, "");
    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await caller.auth.getUser(token);
    if (userError || !userData.user) return json({ success: false, message: "Sesja wygasła. Zaloguj się ponownie." }, 401);

    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let targetUserId: string | null = null;
    if (action === "self") {
      targetUserId = userData.user.id;
    } else if (action === "admin") {
      const { data: allowed, error: roleError } = await caller.rpc("has_role", { required_role: "organizer" });
      if (roleError || allowed !== true) return json({ success: false, message: "Brak uprawnień organizatora." }, 403);
      const playerId = String(body?.player_id || "");
      if (!playerId) return json({ success: false, message: "Brak identyfikatora zawodnika." }, 400);
      const { data: player, error: playerError } = await admin
        .from("players").select("id,user_id").eq("id", playerId).maybeSingle();
      if (playerError) throw playerError;
      if (!player) return json({ success: false, message: "Nie znaleziono profilu zawodnika." }, 404);
      targetUserId = player.user_id;
      if (!targetUserId) {
        const { data: anonymized, error: anonymizeError } = await caller.rpc(
          "admin_anonymize_player_profile", { p_player_id: playerId },
        );
        if (anonymizeError) throw anonymizeError;
        if (!anonymized?.success) throw new Error(anonymized?.message || "Nie udało się zanonimizować profilu.");
        return json({ success: true, account_deleted: false, profile_anonymized: true });
      }
    } else {
      return json({ success: false, message: "Nieprawidłowa operacja." }, 400);
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(targetUserId);
    if (deleteError) throw deleteError;
    return json({ success: true, account_deleted: true, profile_anonymized: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Nieoczekiwany błąd usuwania konta.";
    return json({ success: false, message }, 400);
  }
});
