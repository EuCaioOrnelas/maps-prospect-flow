// Edge function: audit-mrr
// Retorna a lista detalhada de cada assinatura (Stripe + Asaas) da Wiize com a decisão
// de inclusão/exclusão no MRR, junto do motivo. Usado pelo painel admin
// "Auditoria de MRR" para diagnosticar rapidamente por que o MRR mudou.

import Stripe from "https://esm.sh/stripe@14.21.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Mesma lista de price IDs que get-stripe-mrr usa para identificar produtos Wiize
const WIIZE_PRICE_IDS = [
  "price_1UNCkyK8CM0R6xMM8QSYPOT8", // Atendimento - R$89/mês (atual)
  "price_1UNCieK8CM0R6xMMjgjVONVA", // Growth IA - R$129/mês (atual)
  "price_1TYl5KK8CM0R6xMMeHUhKt7s",
  "price_1UBNs5K8CM0R6xMMJAnZEQdm",
  "price_1TYl6iK8CM0R6xMMd23UBpIz",
  "price_1TLZi1K8CM0R6xMMDOg3MSTp",
  "price_1TLZkSK8CM0R6xMMwr1Ke1IX",
  "price_1TLZlSK8CM0R6xMMFtvROCby",
  "price_1TLZn8K8CM0R6xMMaEz5JuVW",
  "price_1SlylcK8CM0R6xMMyHRWAd8G",
  "price_1SlykAK8CM0R6xMMOCM684rz",
  "price_1SlykkK8CM0R6xMMZu7WJesV",
  "price_1SXrv7K8CM0R6xMMo4FlSVIk",
  "price_1SXruNK8CM0R6xMMVD8Gksi4",
  "price_1SZj5bK8CM0R6xMMFocrHWkj",
  "price_1Sc1ehK8CM0R6xMMg1Z0kqCk",
  "price_1SZj4hK8CM0R6xMMSZjjoEkN",
  "price_1SkEsEK8CM0R6xMM9Y1ip21w",
  "price_1SkEsoK8CM0R6xMMF72J3hAi",
];

// Preços das expansões (atuais e antigas) — contam no MRR como adicionais, nunca como plano.
const ADDON_PRICE_IDS = new Set<string>([
  "price_1UNClcK8CM0R6xMM0uMtVjvX", "price_1UNClwK8CM0R6xMMWVap9ge2", "price_1UNCmEK8CM0R6xMMfGhL369a",
  "price_1TYdiXK8CM0R6xMMqnhxGM1V", "price_1TYdkPK8CM0R6xMMXHTfihdw", "price_1TYdknK8CM0R6xMM9TXjGFf5",
]);
// Item do plano: o primeiro item que é um plano Wiize conhecido (a ordem dos itens na Stripe não é garantida).
function planItemOf(sub: any) {
  const items = sub.items.data;
  return items.find((it: any) => WIIZE_PRICE_IDS.includes(it.price?.id))
    ?? items.find((it: any) => !ADDON_PRICE_IDS.has(it.price?.id))
    ?? items[0];
}


const PRICE_TO_PLAN: Record<string, string> = {
  "price_1UNCkyK8CM0R6xMM8QSYPOT8": "start",
  "price_1UNCieK8CM0R6xMMjgjVONVA": "growth",
  price_1TYl5KK8CM0R6xMMeHUhKt7s: "start",
  "price_1UBNs5K8CM0R6xMMJAnZEQdm": "growth",
  price_1TYl6iK8CM0R6xMMd23UBpIz: "growth",
  price_1TLZi1K8CM0R6xMMDOg3MSTp: "start",
  price_1TLZkSK8CM0R6xMMwr1Ke1IX: "start",
  price_1TLZlSK8CM0R6xMMFtvROCby: "growth",
  price_1TLZn8K8CM0R6xMMaEz5JuVW: "growth",
  price_1SlylcK8CM0R6xMMyHRWAd8G: "scale",
  price_1SlykAK8CM0R6xMMOCM684rz: "start",
  price_1SlykkK8CM0R6xMMZu7WJesV: "growth",
};

const ADMIN_EMAILS = ["caiowiize@gmail.com"];

async function fetchAllPages<T>(
  fetchFn: (params: { limit: number; starting_after?: string }) => Promise<Stripe.ApiList<T>>,
  maxPages = 10,
): Promise<T[]> {
  const items: T[] = [];
  let hasMore = true;
  let startingAfter: string | undefined;
  let page = 0;
  while (hasMore && page < maxPages) {
    const params: { limit: number; starting_after?: string } = { limit: 100 };
    if (startingAfter) params.starting_after = startingAfter;
    const r = await fetchFn(params);
    items.push(...r.data);
    hasMore = r.has_more;
    if (r.data.length > 0) startingAfter = (r.data[r.data.length - 1] as any).id;
    page++;
  }
  return items;
}

function getCustomerEmail(c: Stripe.Customer | string | null): string {
  if (!c || typeof c === "string") return "";
  return (c as Stripe.Customer).email || "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData.user) throw new Error("Unauthorized");

    const { data: role } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("role", "admin")
      .single();
    if (!role) throw new Error("Admin access required");

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not configured");
    const stripe = new Stripe(stripeKey, { apiVersion: "2023-10-16" });

    const allSubs = await fetchAllPages<Stripe.Subscription>(
      (params) =>
        stripe.subscriptions.list({
          ...params,
          status: "all",
          expand: ["data.customer", "data.latest_invoice", "data.discount"],
        }),
      10,
    );

    // Identifica produtos Wiize (igual ao get-stripe-mrr)
    const wiizeProductIds = new Set<string>();
    for (const sub of allSubs) {
      const price = planItemOf(sub)?.price;
      if (price && WIIZE_PRICE_IDS.includes(price.id)) {
        const pid = typeof price.product === "string" ? price.product : (price.product as any)?.id;
        if (pid) wiizeProductIds.add(pid);
      }
    }
    const wiizeSubs = allSubs.filter((sub) => {
      const price = planItemOf(sub)?.price;
      if (!price) return false;
      if (WIIZE_PRICE_IDS.includes(price.id)) return true;
      const pid = typeof price.product === "string" ? price.product : (price.product as any)?.id;
      return pid && wiizeProductIds.has(pid);
    });

    // Busca trial_will_charge_at e plano local da tabela profiles
    const emails = Array.from(
      new Set(wiizeSubs.map((s) => getCustomerEmail(s.customer as any).toLowerCase()).filter(Boolean)),
    );
    const profilesByEmail = new Map<string, any>();
    if (emails.length > 0) {
      const { data: profs } = await admin
        .from("profiles")
        .select("id,email,plan,trial_will_charge_at,subscription_current_period_end,payment_provider")
        .in("email", emails);
      for (const p of profs ?? []) {
        if (p.email) profilesByEmail.set(p.email.toLowerCase(), p);
      }
    }

    type Row = {
      provider: "stripe" | "asaas";
      subscription_id: string;
      customer_email: string;
      stripe_status: string;
      plan: string;
      price_id: string;
      interval: string;
      monthly_mrr: number;
      cancel_at_period_end: boolean;
      trial_end: string | null;
      current_period_end: string | null;
      canceled_at: string | null;
      trial_will_charge_at: string | null;
      profile_plan: string | null;
      counted_in_mrr: boolean;
      counted_as_trial: boolean;
      reason: string;
    };

    const rows: Row[] = [];
    let totalActiveMrr = 0;
    let totalTrialingMrr = 0;
    let activeCount = 0;
    let trialingCount = 0;

    for (const sub of wiizeSubs) {
      const email = getCustomerEmail(sub.customer as any);
      const isAdmin = ADMIN_EMAILS.includes(email.toLowerCase());

      const priceObj = planItemOf(sub)?.price;
      const priceId = priceObj?.id ?? "";
      const interval = priceObj?.recurring?.interval ?? "month";
      const intervalCount = priceObj?.recurring?.interval_count ?? 1;
      // Soma plano + expansões (cada item normalizado para mensal, com quantidade).
      const toMonthly = (cents: number, p: any) => {
        const itv = p?.recurring?.interval ?? "month";
        const n = p?.recurring?.interval_count ?? 1;
        if (itv === "year") return cents / (12 * n);
        if (itv === "week") return (cents * 52) / (12 * n);
        if (itv === "day") return (cents * 365) / (12 * n);
        return cents / n;
      };
      let amountCents = 0;
      for (const it of sub.items.data) {
        if (!it.price?.recurring) continue;
        amountCents += toMonthly((it.price.unit_amount ?? 0) * (it.quantity ?? 1), it.price);
      }
      void interval; void intervalCount;

      // Mesmo tratamento de cupom recorrente do get-stripe-mrr
      const discount = (sub as any).discount;
      if (discount?.coupon?.duration === "forever") {
        const c = discount.coupon;
        if (c.percent_off) amountCents = Math.round(amountCents * (1 - c.percent_off / 100));
        else if (c.amount_off) amountCents = Math.max(0, amountCents - c.amount_off);
      }

      const monthlyCents = Math.round(amountCents);

      const monthlyMrr = Math.round(monthlyCents) / 100;
      const planName = PRICE_TO_PLAN[priceId] || "unknown";

      const profile = profilesByEmail.get(email.toLowerCase());
      const isTrialing = sub.status === "trialing";
      const latestInvoice = typeof sub.latest_invoice === "object" ? sub.latest_invoice as Stripe.Invoice : null;
      const hasReceivedPayment = !!latestInvoice && latestInvoice.status === "paid" && (latestInvoice.amount_paid || 0) > 0;
      const countsForMrr = sub.status === "active" && !sub.cancel_at_period_end && hasReceivedPayment;

      let countedInMrr = false;
      let countedAsTrial = false;
      let reason = "";

      if (isAdmin) {
        reason = "Excluído: e-mail admin (caiowiize@gmail.com)";
      } else if (monthlyMrr <= 0) {
        reason = "Excluído: valor mensal = R$ 0 (cupom 100% ou plano grátis)";
      } else if (isTrialing) {
        if (sub.cancel_at_period_end) {
          reason = "Excluído: trial com cancelamento agendado (não vai cobrar)";
        } else {
          countedAsTrial = true;
          trialingCount++;
          totalTrialingMrr += monthlyMrr;
          reason = "Trial ativo: NÃO conta no MRR, contabilizado em 'Trial MRR' até a primeira cobrança";
        }
      } else if (sub.status === "canceled") {
        reason = `Excluído: assinatura cancelada${
          sub.canceled_at ? " em " + new Date(sub.canceled_at * 1000).toLocaleDateString("pt-BR") : ""
        }`;
      } else if (sub.status === "incomplete" || sub.status === "incomplete_expired") {
        reason = `Excluído: status Stripe = ${sub.status} (pagamento inicial não confirmado)`;
      } else if (sub.status === "unpaid") {
        reason = "Excluído: status Stripe = unpaid (faturas vencidas em aberto)";
      } else if (sub.status === "past_due") {
        reason = "Excluído: cobrança em atraso; não é cancelamento confirmado";
      } else if (sub.cancel_at_period_end) {
        reason = "Excluído: cancel_at_period_end = true (não renovará)";
      } else if (["active", "past_due"].includes(sub.status) && !hasReceivedPayment) {
        reason = "Excluído: nenhuma fatura paga comprovada na assinatura";
      } else if (countsForMrr) {
        countedInMrr = true;
        activeCount++;
        totalActiveMrr += monthlyMrr;
        reason = `Incluído: status Stripe = ${sub.status}, renovará normalmente`;
      } else {
        reason = `Excluído: status Stripe = ${sub.status}`;
      }

      rows.push({
        provider: "stripe",
        subscription_id: sub.id,
        customer_email: email,
        stripe_status: sub.status,
        plan: planName,
        price_id: priceId,
        interval,
        monthly_mrr: monthlyMrr,
        cancel_at_period_end: !!sub.cancel_at_period_end,
        trial_end: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
        current_period_end: sub.current_period_end
          ? new Date(sub.current_period_end * 1000).toISOString()
          : null,
        canceled_at: sub.canceled_at ? new Date(sub.canceled_at * 1000).toISOString() : null,
        trial_will_charge_at: profile?.trial_will_charge_at ?? null,
        profile_plan: profile?.plan ?? null,
        counted_in_mrr: countedInMrr,
        counted_as_trial: countedAsTrial,
        reason,
      });
    }

    // ============ ASAAS ============
    const asaasKey = Deno.env.get("ASAAS_API_KEY");
    if (asaasKey) {
      try {
        const ASAAS_BASE = "https://api.asaas.com/v3";
        const fetchAsaas = async (path: string) => {
          const all: any[] = [];
          let offset = 0;
          const limit = 100;
          while (true) {
            const u = new URL(`${ASAAS_BASE}${path}`);
            u.searchParams.set("limit", String(limit));
            u.searchParams.set("offset", String(offset));
            const r = await fetch(u.toString(), {
              headers: { access_token: asaasKey, "Content-Type": "application/json" },
            });
            if (!r.ok) break;
            const j = await r.json();
            const data = j.data || [];
            all.push(...data);
            if (data.length < limit) break;
            offset += limit;
            if (all.length >= 1000) break;
          }
          return all;
        };

        const [asaasSubs, asaasPixAuths, receivedPayments, confirmedPayments] = await Promise.all([
          fetchAsaas("/subscriptions"),
          fetchAsaas("/pix/automatic/authorizations").catch(() => []),
          fetchAsaas("/payments?status=RECEIVED").catch(() => []),
          fetchAsaas("/payments?status=CONFIRMED").catch(() => []),
        ]);
        const paidAsaas = [...receivedPayments, ...confirmedPayments];

        // Mapa de customers Asaas -> email (via profiles)
        const asaasCustomerIds = new Set<string>([
          ...asaasSubs.map((s: any) => s.customer).filter(Boolean),
          ...asaasPixAuths.map((s: any) => s.customer).filter(Boolean),
        ]);
        const customerEmail = new Map<string, string>();
        const customerProfile = new Map<string, any>();
        if (asaasCustomerIds.size > 0) {
          const ids = Array.from(asaasCustomerIds);
          const { data: aProfs } = await admin
            .from("profiles")
            .select("id,email,plan,trial_will_charge_at,asaas_customer_id,trial_asaas_customer_id,asaas_subscription_id,trial_asaas_subscription_id")
            .or(
              `asaas_customer_id.in.(${ids.join(",")}),trial_asaas_customer_id.in.(${ids.join(",")})`,
            );
          for (const p of aProfs ?? []) {
            if (p.asaas_customer_id) {
              customerEmail.set(p.asaas_customer_id, p.email);
              customerProfile.set(p.asaas_customer_id, p);
            }
            if (p.trial_asaas_customer_id) {
              customerEmail.set(p.trial_asaas_customer_id, p.email);
              customerProfile.set(p.trial_asaas_customer_id, p);
            }
          }
        }

        const buildAsaasRow = (
          s: any,
          kind: "subscription" | "pix_auth",
        ): Row | null => {
          const email = (customerEmail.get(s.customer) || "").toLowerCase();
          const profile = customerProfile.get(s.customer);
          const isAdminEmail = ADMIN_EMAILS.includes(email);

          const cycle = (s.cycle || s.frequency || "MONTHLY").toUpperCase();
          const value = Number(s.value) || 0;
          const monthlyMrr =
            cycle === "YEARLY" ? Math.round((value / 12) * 100) / 100 : Math.round(value * 100) / 100;

          const status = (s.status || "").toUpperCase();
          const isActive = status === "ACTIVE";
          const lastPaid = paidAsaas
            .filter((payment: any) => payment.subscription === s.id || payment.pixAutomaticAuthorization === s.id)
            .sort((a: any, b: any) => new Date(b.paymentDate || b.confirmedDate || b.clientPaymentDate || 0).getTime() - new Date(a.paymentDate || a.confirmedDate || a.clientPaymentDate || 0).getTime())[0];
          const paidAt = lastPaid ? new Date(lastPaid.paymentDate || lastPaid.confirmedDate || lastPaid.clientPaymentDate || 0).getTime() : 0;
          const cycleDays = cycle === "YEARLY" ? 372 : 38;
          const hasReceivedPayment = Number.isFinite(paidAt) && paidAt > Date.now() - cycleDays * 86400000;
          const planGuess =
            (s.description || "").toLowerCase().includes("growth") ? "growth" :
            (s.description || "").toLowerCase().includes("start") ? "start" :
            (profile?.plan || "unknown");

          // Trial: profile tem trial_will_charge_at futuro = ainda não pagou
          const trialChargeAt = profile?.trial_will_charge_at
            ? new Date(profile.trial_will_charge_at)
            : null;
          const isTrial = trialChargeAt && trialChargeAt.getTime() > Date.now();

          let countedInMrr = false;
          let countedAsTrial = false;
          let reason = "";

          if (isAdminEmail) {
            reason = "Excluído: e-mail admin";
          } else if (monthlyMrr <= 0) {
            reason = "Excluído: valor R$ 0";
          } else if (!isActive) {
            reason = `Excluído: status Asaas = ${status}`;
          } else if (isTrial) {
            countedAsTrial = true;
            trialingCount++;
            totalTrialingMrr += monthlyMrr;
            reason = "Trial Asaas: cartão cadastrado mas ainda não cobrou (não conta no MRR)";
          } else if (!hasReceivedPayment) {
            reason = "Excluído: sem pagamento recebido na vigência atual";
          } else {
            countedInMrr = true;
            activeCount++;
            totalActiveMrr += monthlyMrr;
            reason = `Incluído: assinatura Asaas ativa (${kind === "pix_auth" ? "PIX automático" : s.billingType || "cartão"})`;
          }

          return {
            provider: "asaas",
            subscription_id: s.id,
            customer_email: email,
            stripe_status: status.toLowerCase(),
            plan: planGuess,
            price_id: s.billingType || (kind === "pix_auth" ? "PIX" : ""),
            interval: cycle === "YEARLY" ? "year" : "month",
            monthly_mrr: monthlyMrr,
            cancel_at_period_end: false,
            trial_end: null,
            current_period_end: s.nextDueDate || s.nextScheduledDate || null,
            canceled_at: null,
            trial_will_charge_at: profile?.trial_will_charge_at ?? null,
            profile_plan: profile?.plan ?? null,
            counted_in_mrr: countedInMrr,
            counted_as_trial: countedAsTrial,
            reason,
          };
        };

        for (const s of asaasSubs) {
          const r = buildAsaasRow(s, "subscription");
          if (r) rows.push(r);
        }
        for (const s of asaasPixAuths) {
          const r = buildAsaasRow(s, "pix_auth");
          if (r) rows.push(r);
        }
      } catch (e) {
        console.error("[AUDIT-MRR] Asaas fetch error:", e);
      }
    }

    // Ordenação: incluídos primeiro, depois trials, depois excluídos. Dentro de cada grupo, MRR desc.
    rows.sort((a, b) => {
      const rank = (r: Row) => (r.counted_in_mrr ? 0 : r.counted_as_trial ? 1 : 2);
      const d = rank(a) - rank(b);
      if (d !== 0) return d;
      return b.monthly_mrr - a.monthly_mrr;
    });

    // Quebra do MRR ATIVO (trials nunca entram) por provedor, meio e plano.
    const counted = rows.filter((r) => r.counted_in_mrr);
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const groupBy = (keyFn: (r: Row) => string) => {
      const m = new Map<string, { key: string; mrr: number; count: number }>();
      for (const r of counted) {
        const key = keyFn(r) || "outro";
        const cur = m.get(key) || { key, mrr: 0, count: 0 };
        cur.mrr += r.monthly_mrr;
        cur.count += 1;
        m.set(key, cur);
      }
      return Array.from(m.values())
        .map((v) => ({ ...v, mrr: round2(v.mrr) }))
        .sort((a, b) => b.mrr - a.mrr);
    };

    const byProvider = groupBy((r) =>
      (r.provider ?? "stripe") === "asaas"
        ? (r.price_id || "").toUpperCase().includes("PIX")
          ? "Asaas (PIX)"
          : "Asaas (cartão)"
        : "Stripe (cartão)",
    );
    const byPlan = groupBy((r) => r.plan || "desconhecido");
    const byInterval = groupBy((r) => (r.interval === "year" ? "Anual" : "Mensal"));
    const cancelingCount = counted.filter((r) => r.cancel_at_period_end).length;
    const cancelingMrr = round2(
      counted.filter((r) => r.cancel_at_period_end).reduce((a, b) => a + b.monthly_mrr, 0),
    );

    return new Response(
      JSON.stringify({
        summary: {
          total_subscriptions: rows.length,
          stripe_count: wiizeSubs.length,
          asaas_count: rows.length - wiizeSubs.length,
          active_count: activeCount,
          active_mrr: round2(totalActiveMrr),
          trialing_count: trialingCount,
          trialing_mrr: round2(totalTrialingMrr),
          excluded_count: rows.length - activeCount - trialingCount,
          average_ticket: activeCount > 0 ? round2(totalActiveMrr / activeCount) : 0,
          arr: round2(totalActiveMrr * 12),
          canceling_count: cancelingCount,
          canceling_mrr: cancelingMrr,
          by_provider: byProvider,
          by_plan: byPlan,
          by_interval: byInterval,
        },
        rows,
        generated_at: new Date().toISOString(),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    console.error("[AUDIT-MRR] error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
