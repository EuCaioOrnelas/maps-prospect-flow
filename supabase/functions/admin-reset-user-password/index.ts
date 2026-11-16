import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function translate(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("pwned") || m.includes("weak") || m.includes("leaked") || m.includes("known to be"))
    return "Essa senha é fraca ou já apareceu em vazamentos. Escolha outra.";
  if (m.includes("rate") || m.includes("too many")) return "Muitos envios em pouco tempo. Aguarde alguns minutos.";
  return "Não foi possível concluir. Tente novamente.";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    if (!token) return json({ error: "Não autenticado" }, 401);

    const pub = createClient(url, anon, { auth: { persistSession: false } });
    const { data: caller, error: callerErr } = await pub.auth.getUser(token);
    if (callerErr || !caller?.user) return json({ error: "Não autenticado" }, 401);

    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: role } = await admin.from("user_roles").select("role")
      .eq("user_id", caller.user.id).eq("role", "admin").maybeSingle();
    if (!role) return json({ error: "Apenas administradores podem fazer isso." }, 403);

    const body = await req.json().catch(() => null) as
      { user_id?: unknown; mode?: unknown; password?: unknown; redirect_origin?: unknown } | null;
    const userId = typeof body?.user_id === "string" ? body.user_id : "";
    const mode = body?.mode;
    if (!UUID.test(userId) || (mode !== "set" && mode !== "email")) return json({ error: "Dados inválidos" }, 400);

    const { data: target, error: targetErr } = await admin.auth.admin.getUserById(userId);
    if (targetErr || !target?.user?.email) return json({ error: "Usuário não encontrado." }, 404);
    const email = target.user.email;

    if (mode === "set") {
      const password = typeof body?.password === "string" ? body.password : "";
      if (password.length < 8 || password.length > 72) return json({ error: "A senha precisa ter entre 8 e 72 caracteres." }, 400);
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) { console.error("[admin-reset-user-password] set", error.message); return json({ error: translate(error.message) }, 400); }
      console.log("[admin-reset-user-password] senha redefinida", { admin: caller.user.id, user: userId });
      return json({ success: true, email });
    }

    let origin = "";
    try {
      const o = new URL(String(body?.redirect_origin || ""));
      if (o.protocol === "https:" || o.hostname === "localhost") origin = o.origin;
    } catch { /* inválido */ }
    if (!origin) return json({ error: "Endereço do site inválido." }, 400);
    const { error } = await pub.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` });
    if (error) { console.error("[admin-reset-user-password] email", error.message); return json({ error: translate(error.message) }, 400); }
    console.log("[admin-reset-user-password] e-mail enviado", { admin: caller.user.id, user: userId });
    return json({ success: true, email });
  } catch (e) {
    console.error("[admin-reset-user-password]", e);
    return json({ error: "Erro inesperado. Tente novamente." }, 500);
  }
});
