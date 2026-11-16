import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

// Na API Stripe 2025 ("basil") a data de fim do período saiu da assinatura e
// foi para o item. Ler só subscription.current_period_end gravava vigência vazia.
const periodEndOf = (sub: any): number | null => {
  const v = sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end;
  return typeof v === "number" ? v : null;
};


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : '';
  console.log(`[CHECK-SUBSCRIPTION] ${step}${detailsStr}`);
};

// Map price IDs to plan names - includes all historical price IDs
const PRICE_TO_PLAN: Record<string, string> = {
  // Preços atuais (2026-10): Atendimento R$89 e Growth IA R$129
  "price_1UNCkyK8CM0R6xMM8QSYPOT8": "start",   // Wiize Atendimento R$89/mês
  "price_1UNCieK8CM0R6xMMjgjVONVA": "growth",  // Wiize Growth IA R$129/mês
  // Preços anteriores (2026-05)
  "price_1TYl5KK8CM0R6xMMeHUhKt7s": "start",   // R$196/month (legado)
  "price_1UBNs5K8CM0R6xMMJAnZEQdm": "growth",  // R$396/month (legado, 1.000 oportunidades)
  "price_1TYl6iK8CM0R6xMMd23UBpIz": "growth",  // R$696/month (atual)
  // Previous monthly prices - mantidos para reconhecer assinaturas legadas
  "price_1TLZi1K8CM0R6xMMDOg3MSTp": "start",   // R$296/month (legado)
  "price_1TLZkSK8CM0R6xMMwr1Ke1IX": "start",   // R$246/month (annual)
  "price_1TLZlSK8CM0R6xMMFtvROCby": "growth",  // R$696/month (legado)
  "price_1TLZn8K8CM0R6xMMaEz5JuVW": "growth",  // R$596/month (annual)
  "price_1SlylcK8CM0R6xMMyHRWAd8G": "scale",   // R$897/month
  // Legacy prices - must be mapped for existing subscriptions
  "price_1SlykAK8CM0R6xMMOCM684rz": "start",   // R$197/month (legacy)
  "price_1SlykkK8CM0R6xMMZu7WJesV": "growth",  // R$497/month (legacy)
  "price_1SXrv7K8CM0R6xMMo4FlSVIk": "start",   // R$67/year (legacy)
  "price_1SXruNK8CM0R6xMMVD8Gksi4": "start",   // R$9.90/month (legacy)
  "price_1SZj5bK8CM0R6xMMFocrHWkj": "start",   // R$29.90/month (legacy)
  "price_1Sc1ehK8CM0R6xMMg1Z0kqCk": "start",   // R$39.90/month (legacy)
  "price_1SZj4hK8CM0R6xMMSZjjoEkN": "growth",  // R$249.90/year (legacy)
  "price_1SkEsEK8CM0R6xMM9Y1ip21w": "start",   // R$97/month (legacy)
  "price_1SkEsoK8CM0R6xMMF72J3hAi": "growth",  // R$497/month (legacy)
};

// Item do plano: o primeiro item com preço de plano conhecido (expansões nunca definem o plano).
function planPriceOf(sub: any) {
  const items = sub?.items?.data ?? [];
  return (items.find((it: any) => PRICE_TO_PLAN[it.price?.id]) ?? items[0])?.price;
}

// Map plan names to opportunity limits (each lead = 1 opportunity)
const PLAN_LIMITS: Record<string, number> = {
  "free": 10,
  "start": 1000,
  "growth": 3000,
  "scale": 10000,
};

// Padrão anterior (v3, a partir de 2026-09-03): Growth IA R$396 com 1.000 oportunidades.
// Preços antigos continuam com os limites legados (grandfathering).
const PRICE_LIMIT_OVERRIDE: Record<string, number> = {
  "price_1UBNs5K8CM0R6xMMJAnZEQdm": 1000, // Growth IA R$396/mês (legado v3)
};

// Limites do novo padrão (v3) para novas assinaturas sem price ID em contexto.
const PLAN_LIMITS_V3: Record<string, number> = { free: 10, start: 1000, growth: 1000, scale: 10000 };

// Grandfathering v3 (corte 2026-09-03): novos = 1.000 oportunidades no Growth,
// legados mantêm 3.000.
const V3_CUTOFF_MS = Date.parse("2026-09-03T00:00:00Z");
function isV3User(createdAt?: string | null): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  return !Number.isNaN(t) && t >= V3_CUTOFF_MS;
}
function limitForPlanByUser(planKey: string, createdAt?: string | null): number {
  const table = isV3User(createdAt) ? PLAN_LIMITS_V3 : PLAN_LIMITS;
  return table[planKey] ?? PLAN_LIMITS.free;
}

function limitForPlan(plan: string, priceId?: string | null, createdAt?: string | null): number {
  if (priceId && PRICE_LIMIT_OVERRIDE[priceId] !== undefined) return PRICE_LIMIT_OVERRIDE[priceId];
  if (isV3User(createdAt)) return PLAN_LIMITS_V3[plan] ?? PLAN_LIMITS_V3["free"];
  return PLAN_LIMITS[plan] ?? PLAN_LIMITS["free"];
}

const PLAN_NAME_TO_KEY: Record<string, string> = {
  "Wiize Start": "start",
  "Wiize Growth": "growth",
  "Wiize Scale": "scale",
};

interface BillingProfileState {
  plan?: string;
  searches_limit?: number;
  searches_used?: number;
  admin_assigned_plan?: boolean;
  payment_provider?: string | null;
  is_custom_subscription?: boolean | null;
  subscription_current_period_end?: string | null;
  trial_will_charge_at?: string | null;
  trial_auto_charge_cancelled?: boolean | null;
  trial_plan_chosen?: string | null;
  created_at?: string | null;
}

interface CheckoutLeadState {
  id: string;
  user_id?: string | null;
  plan_attempted: string;
  checkout_completed?: boolean;
  checkout_completed_at?: string | null;
  stripe_session_id?: string | null;
}

const getActiveTrialAccess = (profile?: BillingProfileState | null) => {
  if (!profile?.trial_will_charge_at) return null;

  const trialPlan = profile.trial_plan_chosen;
  if (!trialPlan || !(trialPlan in PLAN_LIMITS) || trialPlan === "free") return null;

  const endsAt = new Date(profile.trial_will_charge_at);
  if (Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= Date.now()) return null;

  return {
    plan: trialPlan,
    searchesLimit: limitForPlanByUser(trialPlan, profile.created_at),
    subscriptionEnd: endsAt.toISOString(),
  };
};

const hasFuturePaidWindow = (profile?: BillingProfileState | null) => {
  if (!profile?.subscription_current_period_end) return false;

  const endsAt = new Date(profile.subscription_current_period_end);
  const graceEndsAt = endsAt.getTime() + 7 * 24 * 60 * 60 * 1000;
  return !Number.isNaN(endsAt.getTime()) && graceEndsAt > Date.now();
};

// Teste grátis que terminou sem virar assinatura paga (cancelado ou não cobrado).
// Nunca deve manter acesso nem herdar a "carência" de 7 dias de quem paga PIX.
const isEndedTrialOnly = (profile?: BillingProfileState | null) => {
  if (!profile?.trial_will_charge_at) return false;
  if (profile.admin_assigned_plan || profile.is_custom_subscription) return false;
  const endsAt = new Date(profile.trial_will_charge_at).getTime();
  if (Number.isNaN(endsAt) || endsAt > Date.now()) return false;
  // Se o período pago vai além do fim do teste, houve cobrança real depois.
  const periodEnd = profile.subscription_current_period_end
    ? new Date(profile.subscription_current_period_end).getTime()
    : 0;
  if (periodEnd > endsAt + 24 * 60 * 60 * 1000) return false;
  return true;
};

const shouldPreservePaidAccess = (profile?: BillingProfileState | null) => {
  if (!profile?.plan || profile.plan === "free") return false;
  if (profile.admin_assigned_plan || profile.is_custom_subscription) return true;
  if (isEndedTrialOnly(profile)) return false;

  const provider = profile.payment_provider;
  if (!provider || provider === "stripe") return false;

  return hasFuturePaidWindow(profile);
};

class TransientBackendError extends Error {}
class AuthenticationError extends Error {}

const isTransientDbError = (error: any) =>
  !!error &&
  (error.code === "PGRST002" ||
    error.code === "PGRST001" ||
    error.code === "57P03" ||
    String(error.message || "").toLowerCase().includes("schema cache"));

async function ensureProfileAndApplyPendingCheckout(
  supabaseClient: any,
  userId: string,
  userEmail: string,
) {
  const profileColumns =
    "id, email, searches_used, searches_limit, plan, admin_assigned_plan, payment_provider, is_custom_subscription, subscription_current_period_end, trial_will_charge_at, trial_auto_charge_cancelled, trial_plan_chosen, created_at";

  let existingProfile: any = null;
  let lastProfileError: any = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabaseClient
      .from("profiles")
      .select(profileColumns)
      .eq("id", userId)
      .maybeSingle();

    if (!error) {
      existingProfile = data;
      lastProfileError = null;
      break;
    }

    lastProfileError = error;
    if (!isTransientDbError(error)) break;
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }

  if (existingProfile) {
    return existingProfile as BillingProfileState;
  }

  // Nunca recriar o profile quando o banco está apenas indisponível/instável:
  // isso mascarava o erro real e estourava em "Failed to load auth user".
  if (lastProfileError) {
    logStep("Profile read failed, backend unavailable", {
      code: lastProfileError.code,
      message: lastProfileError.message,
    });
    throw new TransientBackendError(
      "Backend temporariamente indisponível ao ler o perfil. Tente novamente em instantes.",
    );
  }

  logStep("Profile missing, recreating from auth user", { userId, email: userEmail });

  const { data: authUserData, error: authUserError } = await supabaseClient.auth.admin.getUserById(userId);
  if (authUserError || !authUserData?.user) {
    throw new TransientBackendError(
      `Failed to load auth user: ${authUserError?.message || authUserError?.name || "unknown error"}`,
    );
  }


  const metadata = authUserData.user?.user_metadata ?? {};
  const nowIso = new Date().toISOString();

  const { error: insertError } = await supabaseClient.from("profiles").insert({
    id: userId,
    email: userEmail,
    name: typeof metadata.name === "string" && metadata.name.trim() ? metadata.name.trim() : userEmail,
    signup_ip: typeof metadata.signup_ip === "string" ? metadata.signup_ip : null,
    device_fingerprint: typeof metadata.device_fingerprint === "string" ? metadata.device_fingerprint : null,
    terms_accepted_at: metadata.terms_accepted === "true" ? nowIso : null,
  });

  if (insertError && !insertError.message.toLowerCase().includes("duplicate")) {
    throw new Error(`Failed to recreate profile: ${insertError.message}`);
  }

  const { data: checkoutLeads } = await supabaseClient
    .from("checkout_leads")
    .select("id, user_id, plan_attempted, checkout_completed, checkout_completed_at")
    .eq("email", userEmail)
    .order("checkout_completed_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  const normalizedCheckoutLeads = ((checkoutLeads || []) as CheckoutLeadState[]);

  const completedLead = normalizedCheckoutLeads.find(
    (lead) => lead.checkout_completed && (!lead.user_id || lead.user_id === userId),
  );

  if (completedLead) {
    const planKey = PLAN_NAME_TO_KEY[completedLead.plan_attempted] || "start";
    const subscriptionEnd = new Date();
    subscriptionEnd.setDate(subscriptionEnd.getDate() + 30);

    logStep("Applying pending completed checkout to recreated profile", {
      userId,
      planKey,
      checkoutLeadId: completedLead.id,
    });

    const { error: profileUpdateError } = await supabaseClient
      .from("profiles")
      .update({
        plan: planKey,
        searches_limit: limitForPlanByUser(planKey, nowIso),
        searches_used: 0,
        subscription_current_period_end: subscriptionEnd.toISOString(),
        updated_at: nowIso,
      })
      .eq("id", userId);

    if (profileUpdateError) {
      throw new Error(`Failed to apply pending checkout: ${profileUpdateError.message}`);
    }

    await supabaseClient
      .from("checkout_leads")
      .update({ user_id: userId, updated_at: nowIso })
      .eq("id", completedLead.id);
  }

  const { data: profileAfterRecovery } = await supabaseClient
    .from("profiles")
    .select("id, email, searches_used, searches_limit, plan, admin_assigned_plan, payment_provider, is_custom_subscription, subscription_current_period_end, trial_will_charge_at, trial_auto_charge_cancelled, trial_plan_chosen, created_at")
    .eq("id", userId)
    .maybeSingle();

  return (profileAfterRecovery as BillingProfileState | null) ?? null;
}

async function reconcileCompletedPixCheckout(
  supabaseClient: any,
  userId: string,
  userEmail: string,
  currentProfile: BillingProfileState,
) {
  const { data: checkoutLeads } = await supabaseClient
    .from("checkout_leads")
    .select("id, user_id, plan_attempted, checkout_completed_at, stripe_session_id")
    .eq("email", userEmail)
    .eq("checkout_completed", true)
    .order("checkout_completed_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  const normalizedCheckoutLeads = ((checkoutLeads || []) as CheckoutLeadState[]);

  const completedPixLead = normalizedCheckoutLeads.find((lead) => {
    const checkoutId = lead.stripe_session_id || "";
    const isPixCheckout = checkoutId.startsWith("abacate_sub_") || checkoutId.startsWith("abacate_pix_") || checkoutId.startsWith("abacate_renewal_") || checkoutId.startsWith("asaas_sub_");
    return isPixCheckout && !lead.user_id;
  });

  if (!completedPixLead) {
    return currentProfile;
  }

  const trialAccess = getActiveTrialAccess(currentProfile);
  if (trialAccess) {
    return {
      ...currentProfile,
      plan: trialAccess.plan,
      searches_limit: trialAccess.searchesLimit,
      subscription_current_period_end: trialAccess.subscriptionEnd,
    };
  }

  const currentPeriodEnd = currentProfile.subscription_current_period_end
    ? new Date(currentProfile.subscription_current_period_end)
    : null;

  if (currentProfile.plan && currentProfile.plan !== "free" && currentPeriodEnd && currentPeriodEnd > new Date()) {
    return currentProfile;
  }

  const planKey = PLAN_NAME_TO_KEY[completedPixLead.plan_attempted] || "start";
  const subscriptionEnd = new Date();
  subscriptionEnd.setDate(subscriptionEnd.getDate() + 30);

  logStep("Reconciling completed PIX checkout with profile", {
    userId,
    email: userEmail,
    checkoutLeadId: completedPixLead.id,
    planKey,
  });

  const { error: updateError } = await supabaseClient
    .from("profiles")
    .update({
      plan: planKey,
      searches_limit: limitForPlanByUser(planKey, (currentProfile as any)?.created_at ?? null),
      searches_used: 0,
      subscription_current_period_end: subscriptionEnd.toISOString(),
      payment_provider: "asaas",
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (updateError) {
    throw new Error(`Failed to reconcile PIX checkout: ${updateError.message}`);
  }

  await supabaseClient
    .from("checkout_leads")
    .update({ user_id: userId, updated_at: new Date().toISOString() })
    .eq("id", completedPixLead.id);

  const { data: updatedProfile } = await supabaseClient
    .from("profiles")
    .select("searches_used, searches_limit, plan, admin_assigned_plan, payment_provider, is_custom_subscription, subscription_current_period_end, trial_will_charge_at, trial_auto_charge_cancelled, trial_plan_chosen, created_at")
    .eq("id", userId)
    .maybeSingle();

  return (updatedProfile as BillingProfileState | null) || currentProfile;
}

// Calculate new searches limit considering remaining searches from previous plan
const calculateNewSearchesLimit = (
  currentSearchesUsed: number,
  currentSearchesLimit: number,
  newPlanLimit: number
): { newLimit: number; carryOver: number } => {
  // Calculate remaining searches from current plan
  const remainingSearches = Math.max(0, currentSearchesLimit - currentSearchesUsed);
  
  // If upgrading and has remaining searches, add them to new plan
  if (remainingSearches > 0 && newPlanLimit > currentSearchesLimit) {
    const carryOver = remainingSearches;
    const newLimit = newPlanLimit + carryOver;
    return { newLimit, carryOver };
  }
  
  return { newLimit: newPlanLimit, carryOver: 0 };
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    logStep("Function started");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");
    logStep("Stripe key verified");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new Error("No authorization header provided");
    }
    logStep("Authorization header found");

    const token = authHeader.replace("Bearer ", "");
    const jwtPayload = token.split(".")[1];
    if (!jwtPayload) {
      throw new AuthenticationError("Sessão inválida ou expirada");
    }
    
    // Try getClaims first (faster, doesn't require network call)
    let userId: string;
    let userEmail: string;
    
    const { data: claimsData, error: claimsError } = await supabaseClient.auth.getClaims(token);
    
    if (claimsError || !claimsData?.claims?.sub || !claimsData?.claims?.email) {
      // Fallback to getUser if getClaims fails
      logStep("getClaims failed, falling back to getUser", { error: claimsError?.message });
      const { data: userData, error: userError } = await supabaseClient.auth.getUser(token);
      if (userError) throw new AuthenticationError("Sessão inválida ou expirada");
      if (!userData.user?.email) throw new AuthenticationError("Usuário não autenticado");
      
      userId = userData.user.id;
      userEmail = userData.user.email;
      logStep("User authenticated via getUser", { userId, email: userEmail });
    } else {
      userId = claimsData.claims.sub as string;
      userEmail = claimsData.claims.email as string;
      logStep("User authenticated via getClaims", { userId, email: userEmail });
    }

    // Sub-usuários herdam a assinatura do owner. Não tocar Stripe com o email deles.
    const { data: subUserCheck } = await supabaseClient
      .from('profiles')
      .select('parent_owner_id')
      .eq('id', userId)
      .maybeSingle();
    const parentOwnerId = (subUserCheck as any)?.parent_owner_id as string | null | undefined;
    if (parentOwnerId) {
      logStep("Sub-user detected, returning owner's subscription state", { userId, parentOwnerId });
      const { data: ownerProfile } = await supabaseClient
        .from('profiles')
        .select('plan, searches_limit, subscription_current_period_end, subscription_status, is_blocked, trial_end_at, trial_will_charge_at')
        .eq('id', parentOwnerId)
        .maybeSingle();
      const ownerPlan = (ownerProfile as any)?.plan || 'free';
      return new Response(JSON.stringify({
        subscribed: ownerPlan !== 'free',
        plan: ownerPlan,
        searches_limit: (ownerProfile as any)?.searches_limit ?? PLAN_LIMITS[ownerPlan] ?? PLAN_LIMITS['free'],
        subscription_current_period_end: (ownerProfile as any)?.subscription_current_period_end ?? null,
        subscription_status: (ownerProfile as any)?.subscription_status ?? null,
        is_sub_user: true,
        owner_user_id: parentOwnerId,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const { data: existingProfile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('searches_used, searches_limit, plan, admin_assigned_plan, payment_provider, is_custom_subscription, subscription_current_period_end, trial_will_charge_at, trial_auto_charge_cancelled, trial_plan_chosen, created_at')
      .eq('id', userId)
      .maybeSingle();


    let currentProfile = (existingProfile as BillingProfileState | null) ?? null;

    if (profileError) {
      logStep("Error loading profile, attempting recovery", { error: profileError.message });
    }

    if (!currentProfile) {
      currentProfile = await ensureProfileAndApplyPendingCheckout(supabaseClient, userId, userEmail);
    }

    if (currentProfile) {
      const profileState = currentProfile;
      currentProfile = await reconcileCompletedPixCheckout(supabaseClient, userId, userEmail, profileState);
    }

    if (!currentProfile) {
      logStep("Profile recovery failed, creating minimal response");
      return new Response(JSON.stringify({ 
        subscribed: false, 
        plan: "free",
        searches_limit: PLAN_LIMITS["free"]
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    // Teste cancelado já encerrado: tira o acesso na hora e limpa a etiqueta de pagamento.
    if (
      currentProfile.trial_auto_charge_cancelled &&
      isEndedTrialOnly(currentProfile) &&
      (currentProfile.plan !== "free" || currentProfile.payment_provider)
    ) {
      logStep("Cancelled trial ended - removing access", { previousPlan: currentProfile.plan });
      await supabaseClient
        .from('profiles')
        .update({
          plan: "free",
          searches_limit: PLAN_LIMITS["free"],
          searches_used: 0,
          subscription_current_period_end: null,
          payment_provider: null,
        })
        .eq('id', userId);
      return new Response(JSON.stringify({
        subscribed: false,
        plan: "free",
        searches_limit: PLAN_LIMITS["free"],
        trial_cancelled: true,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    const activeTrialAccess = getActiveTrialAccess(currentProfile);

    if (activeTrialAccess) {
      const needsTrialRestore =
        currentProfile.plan !== activeTrialAccess.plan ||
        currentProfile.searches_limit !== activeTrialAccess.searchesLimit ||
        currentProfile.subscription_current_period_end !== activeTrialAccess.subscriptionEnd;

      if (needsTrialRestore) {
        const { error: trialRestoreError } = await supabaseClient
          .from('profiles')
          .update({
            plan: activeTrialAccess.plan,
            searches_limit: activeTrialAccess.searchesLimit,
            subscription_current_period_end: activeTrialAccess.subscriptionEnd,
          })
          .eq('id', userId);

        if (trialRestoreError) {
          logStep("Error restoring active trial access", { error: trialRestoreError.message });
        } else {
          logStep("Restored active trial access", activeTrialAccess);
          currentProfile = {
            ...currentProfile,
            plan: activeTrialAccess.plan,
            searches_limit: activeTrialAccess.searchesLimit,
            subscription_current_period_end: activeTrialAccess.subscriptionEnd,
          };
        }
      }
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    // Um mesmo e-mail pode ter mais de um cliente na Stripe (teste cancelado,
    // novo pagamento, troca de e-mail). Olhar só o primeiro rebaixava contas pagas.
    const customers = await stripe.customers.list({ email: userEmail, limit: 10 });
    const customerIds: string[] = customers.data.map((c: Stripe.Customer) => c.id);
    const listSubsForAllCustomers = async (status?: "active") => {
      const all: Stripe.Subscription[] = [];
      for (const id of customerIds) {
        const res = await stripe.subscriptions.list({ customer: id, limit: 10, ...(status ? { status } : {}) });
        all.push(...res.data);
      }
      return { data: all };
    };
    
    if (customers.data.length === 0) {
      logStep("No customer found in Stripe");

      if (activeTrialAccess) {
        logStep("Keeping active trial without Stripe customer", activeTrialAccess);
        return new Response(JSON.stringify({ 
          subscribed: false,
          plan: activeTrialAccess.plan,
          searches_limit: activeTrialAccess.searchesLimit,
          subscription_end: activeTrialAccess.subscriptionEnd,
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        });
      }
      
      // If user has a paid plan but no Stripe customer, check if they're on Asaas/PIX
      if (currentProfile.plan && currentProfile.plan !== "free") {
        if (currentProfile.admin_assigned_plan) {
          logStep("Skipping downgrade - admin assigned plan", { 
            plan: currentProfile.plan 
          });
          
          return new Response(JSON.stringify({ 
            subscribed: true, 
            plan: currentProfile.plan,
            searches_limit: currentProfile.searches_limit
          }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
          });
        }
        
        const subEnd = currentProfile.subscription_current_period_end 
          ? new Date(currentProfile.subscription_current_period_end) 
          : null;
        
        const graceEnd = subEnd
          ? new Date(subEnd.getTime() + 7 * 24 * 60 * 60 * 1000)
          : null;

        if (graceEnd && graceEnd > new Date()) {
          logStep("Subscription valid or within 7-day grace period", {
            plan: currentProfile.plan,
            expiresAt: subEnd?.toISOString(),
            graceEndsAt: graceEnd.toISOString(),
          });
          
          return new Response(JSON.stringify({ 
            subscribed: true, 
            plan: currentProfile.plan,
            searches_limit: currentProfile.searches_limit,
            subscription_end: subEnd.toISOString()
          }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
          });
        }
        
        logStep("Downgrading user with no Stripe customer and expired subscription", { 
          previousPlan: currentProfile.plan 
        });
        
        await supabaseClient
          .from('profiles')
          .update({
            plan: "free",
            searches_limit: PLAN_LIMITS["free"],
            searches_used: 0,
            subscription_current_period_end: null,
          })
          .eq('id', userId);
      }
      
      return new Response(JSON.stringify({ 
        subscribed: false, 
        plan: "free",
        searches_limit: PLAN_LIMITS["free"]
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      });
    }

    logStep("Found Stripe customer(s)", { customerIds });

    const subscriptions = await listSubsForAllCustomers("active");

    const getPlanOrder = (planName: string) => {
      const order: Record<string, number> = {
        free: 0,
        start: 1,
        growth: 2,
        scale: 3,
      };
      return order[planName] ?? 0;
    };

    const candidateSubs = subscriptions.data
      .map((sub: Stripe.Subscription) => {
        const priceId = planPriceOf(sub)?.id;
        const mappedPlan = priceId ? PRICE_TO_PLAN[priceId] : undefined;
        return { sub, priceId, mappedPlan };
      })
      .filter((x: { sub: Stripe.Subscription; priceId: string | undefined; mappedPlan: string | undefined }) => !!x.mappedPlan);

    // Status active não basta: exige ao menos uma fatura realmente paga.
    const paidCandidates: typeof candidateSubs = [];
    for (const candidate of candidateSubs) {
      const invoices = await stripe.invoices.list({
        subscription: candidate.sub.id,
        status: "paid",
        limit: 1,
      });
      const invoice = invoices.data[0];
      if (invoice && (invoice.amount_paid || 0) > 0) paidCandidates.push(candidate);
    }
    const hasActiveSub = paidCandidates.length > 0;
    let plan = activeTrialAccess?.plan ?? "free";
    let subscriptionEnd: string | null = activeTrialAccess?.subscriptionEnd ?? null;
    let searchesLimit = activeTrialAccess?.searchesLimit ?? PLAN_LIMITS["free"];

    if (hasActiveSub) {
      let best = paidCandidates[0];
      for (const c of paidCandidates) {
        const cOrder = getPlanOrder(c.mappedPlan as string);
        const bestOrder = getPlanOrder(best.mappedPlan as string);

        if (cOrder > bestOrder) {
          best = c;
          continue;
        }

        if (cOrder === bestOrder) {
          const cEnd = typeof periodEndOf(c.sub) === 'number' ? periodEndOf(c.sub) : 0;
          const bEnd = typeof periodEndOf(best.sub) === 'number' ? periodEndOf(best.sub) : 0;
          if (cEnd > bEnd) best = c;
        }
      }

      const subscription = best.sub;
      const priceId = best.priceId as string;
      plan = best.mappedPlan as string;
      const basePlanLimit = limitForPlan(plan, priceId, (currentProfile as any)?.created_at ?? null);

      try {
        if (periodEndOf(subscription) && typeof periodEndOf(subscription) === 'number') {
          subscriptionEnd = new Date(periodEndOf(subscription) * 1000).toISOString();
        }
      } catch (dateError) {
        logStep("Warning: Could not parse subscription end date", {
          current_period_end: periodEndOf(subscription),
        });
      }

      logStep("Active subscription(s) found", {
        activeCount: paidCandidates.length,
        chosenSubscriptionId: subscription.id,
        priceId,
        plan,
        endDate: subscriptionEnd,
      });

      if (currentProfile) {
        if (currentProfile.plan !== plan || (currentProfile.searches_limit ?? 0) < basePlanLimit) {
          const { newLimit, carryOver } = calculateNewSearchesLimit(
            currentProfile.searches_used ?? 0,
            currentProfile.searches_limit ?? PLAN_LIMITS["free"],
            basePlanLimit
          );
          searchesLimit = newLimit;

          logStep("Calculated new searches limit with carry-over", {
            currentSearchesUsed: currentProfile.searches_used,
            currentSearchesLimit: currentProfile.searches_limit,
            basePlanLimit,
            carryOver,
            newLimit: searchesLimit,
          });
        } else {
          searchesLimit = currentProfile.searches_limit ?? basePlanLimit;
        }
      } else {
        searchesLimit = basePlanLimit;
      }

      if (!subscriptionEnd) subscriptionEnd = currentProfile?.subscription_current_period_end ?? null;
      const { error: updateError } = await supabaseClient
        .from('profiles')
        .update({
          plan: plan,
          searches_limit: searchesLimit,
          subscription_current_period_end: subscriptionEnd,
        })
        .eq('id', userId);

      if (updateError) {
        logStep("Error updating profile", { error: updateError.message });
      } else {
        logStep("Profile updated", { plan, searchesLimit, subscriptionEnd });
      }
    } else {
      logStep("No active subscription found in Stripe");
      
      if (activeTrialAccess) {
        plan = activeTrialAccess.plan;
        searchesLimit = activeTrialAccess.searchesLimit;
        subscriptionEnd = activeTrialAccess.subscriptionEnd;
        logStep("Keeping plan - active trial window still valid", activeTrialAccess);
      } else if (currentProfile?.plan && currentProfile.plan !== "free") {
        if (shouldPreservePaidAccess(currentProfile)) {
          logStep("Skipping downgrade - preserving paid access from profile", {
            plan: currentProfile.plan,
            provider: currentProfile.payment_provider ?? null,
            subscriptionEnd: currentProfile.subscription_current_period_end ?? null,
            adminAssigned: currentProfile.admin_assigned_plan ?? false,
            isCustomSubscription: currentProfile.is_custom_subscription ?? false,
          });

          plan = currentProfile.plan;
          searchesLimit = currentProfile.searches_limit ?? PLAN_LIMITS[currentProfile.plan] ?? PLAN_LIMITS.free;
          subscriptionEnd = currentProfile.subscription_current_period_end ?? null;

          return new Response(JSON.stringify({
            subscribed: true,
            plan,
            searches_limit: searchesLimit,
            subscription_end: subscriptionEnd,
          }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 200,
          });
        } else {
          const allSubs = await listSubsForAllCustomers();
          
          const hasAnySub = allSubs.data.some((s: Stripe.Subscription) => 
            ["active", "trialing", "incomplete", "past_due"].includes(s.status)
          );
          
          if (!hasAnySub) {
            // Extra safety: re-check admin_assigned_plan right before downgrading.
            // Protects users who pay via PIX/Asaas but happen to have a Stripe customer.
            const { data: freshProfile } = await supabaseClient
              .from('profiles')
              .select('admin_assigned_plan, is_custom_subscription, payment_provider, plan, searches_limit, subscription_current_period_end')
              .eq('id', userId)
              .maybeSingle();

            if (freshProfile && shouldPreservePaidAccess(freshProfile as BillingProfileState)) {
              logStep("Skipping downgrade - preserving paid access after fresh profile check", {
                plan: freshProfile.plan,
                provider: freshProfile.payment_provider ?? null,
                subscriptionEnd: freshProfile.subscription_current_period_end ?? null,
                adminAssigned: freshProfile.admin_assigned_plan ?? false,
                isCustomSubscription: freshProfile.is_custom_subscription ?? false,
              });
              plan = freshProfile.plan ?? currentProfile.plan;
              searchesLimit = freshProfile.searches_limit ?? currentProfile.searches_limit ?? PLAN_LIMITS.free;
              subscriptionEnd = freshProfile.subscription_current_period_end ?? currentProfile.subscription_current_period_end ?? null;

              return new Response(JSON.stringify({
                subscribed: true,
                plan,
                searches_limit: searchesLimit,
                subscription_end: subscriptionEnd,
              }), {
                headers: { ...corsHeaders, "Content-Type": "application/json" },
                status: 200,
              });
            }

            plan = "free";
            searchesLimit = PLAN_LIMITS["free"];

            const { error: downgradeError } = await supabaseClient
              .from('profiles')
              .update({
                plan: "free",
                searches_limit: PLAN_LIMITS["free"],
                searches_used: 0,
                subscription_current_period_end: null,
              })
              .eq('id', userId);

            if (downgradeError) {
              logStep("Error downgrading profile", { error: downgradeError.message });
            } else {
              logStep("Profile downgraded to free - no active subscription in Stripe", {
                previousPlan: currentProfile.plan,
                previousLimit: currentProfile.searches_limit,
              });
            }
          } else {
            plan = currentProfile.plan;
            searchesLimit = currentProfile.searches_limit ?? PLAN_LIMITS[currentProfile.plan] ?? PLAN_LIMITS.free;
            subscriptionEnd = currentProfile.subscription_current_period_end ?? null;
            logStep("Keeping current plan - found non-canceled subscription", {
              plan,
              statuses: allSubs.data.map((s: Stripe.Subscription) => s.status),
            });
          }
        }
      } else {
        plan = "free";
        searchesLimit = PLAN_LIMITS["free"];
        logStep("User is already on free plan");
      }
    }

    return new Response(JSON.stringify({
      subscribed: hasActiveSub,
      plan: plan,
      searches_limit: searchesLimit,
      subscription_end: subscriptionEnd
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const transient = error instanceof TransientBackendError;
    const authentication = error instanceof AuthenticationError;
    logStep("ERROR in check-subscription", { message: errorMessage, transient });
    return new Response(JSON.stringify({ error: errorMessage, retryable: transient }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: authentication ? 401 : transient ? 503 : 500,
    });
  }
});
