import { PartnerCodeField } from "@/components/partners/PartnerCodeField";
import { CardVerificationNoticeDialog } from "@/components/checkout/CardVerificationNoticeDialog";
// Página combinada em 2 etapas: 1) Dados da conta  2) Cartão (estilo checkout premium).

// O usuário só chega aqui depois de escolher o plano em /signup/escolher-plano.

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Lock,
  ShieldCheck,
  CreditCard,
  Calendar,
  User,
  Sparkles,
  Eye,
  EyeOff,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { PasswordStrength, isPasswordStrong } from "@/components/ui/password-strength";
import { isPasswordAuthError, translateAuthError, PASSWORD_REJECTED_MESSAGE } from "@/lib/passwordPolicy";

class PasswordRejectedError extends Error {}
import { SEO } from "@/components/SEO";
import { supabase } from "@/integrations/supabase/client";
import { generateFingerprint, getClientIP } from "@/lib/fingerprint";
import AnimatedCreditCard from "@/components/ui/animated-credit-card";
import { EmailVerificationDialog } from "@/components/EmailVerificationDialog";
import { cn } from "@/lib/utils";
import { formatCep, cepDigits, isCepComplete, lookupCep } from "@/lib/cepLookup";
import { useStripe } from "@stripe/react-stripe-js";
import { ResilientElements } from "@/components/checkout/ResilientElements";
import { StripeCardForm, type StripeCardFormHandle } from "@/components/checkout/StripeCardForm";
import { useRef } from "react";
import { TrialBumpsPicker } from "@/components/checkout/TrialBumpsPicker";
import { emptyBumpSelection, ORDER_BUMPS, type OrderBumpSelection } from "@/config/orderBumps";
import { trialBumpItems, monthlyAfterTrial } from "@/lib/trialBumps";
import { getPartnerReferralMetadata } from "@/hooks/usePartnerTracking";
import { trackSignupStart, trackSignupComplete, trackTrialStarted } from "@/lib/analytics";

/** Rascunho dos dados (sem senha e sem cartão) para retomar após o 3DS. */
const DRAFT_KEY = "wiize_trial_draft";
/** SetupIntent 3DS em andamento — permite continuar de onde parou. */
const PENDING_KEY = "wiize_trial_3ds";

type PendingSetup = { customerId: string; setupIntentId: string; planKey: string };

/** E-mail sempre minúsculo e sem espaços: o Stripe diferencia maiúsculas. */
const normalizeEmail = (v: string) => v.trim().toLowerCase();

/** Extrai a mensagem real de uma falha da função do servidor. */
async function readFunctionError(
  error: unknown,
  data: { error?: string; message?: string } | null | undefined,
  fallback: string,
): Promise<string> {
  if (data?.message || data?.error) return String(data.message || data.error);
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.text === "function") {
    try {
      const raw = await ctx.clone().text();
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.message || parsed?.error) return String(parsed.message || parsed.error);
      } catch {
        if (raw) return raw.slice(0, 300);
      }
    } catch {
      /* corpo já lido — usa o fallback */
    }
  }
  const msg = (error as { message?: string } | null)?.message;
  if (msg && !/non-2xx/i.test(msg)) return msg;
  return fallback;
}


const PLAN_INFO: Record<string, { name: string; monthly: number }> = {
  start: { name: "Wiize Atendimento", monthly: 89 },
  growth: { name: "Wiize Growth IA", monthly: 129 },
  scale: { name: "Wiize Enterprise", monthly: 1496 },
};

function fmtCard(v: string) {
  return v.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
}
function fmtExpiry(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length >= 3 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}
function fmtTaxId(v: string) {
  const digits = v.replace(/\D/g, "").slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }

  return digits
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

function isValidCpf(cpf: string) {
  const d = cpf.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += parseInt(d[i]) * (10 - i);
  let r = (s * 10) % 11;
  if (r === 10) r = 0;
  if (r !== parseInt(d[9])) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += parseInt(d[i]) * (11 - i);
  r = (s * 10) % 11;
  if (r === 10) r = 0;
  return r === parseInt(d[10]);
}

function isValidCnpj(cnpj: string) {
  const d = cnpj.replace(/\D/g, "");
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number) => {
    const w = len === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
    let s = 0;
    for (let i = 0; i < len; i++) s += parseInt(d[i]) * w[i];
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === parseInt(d[12]) && calc(13) === parseInt(d[13]);
}

function isValidTaxId(v: string) {
  const d = v.replace(/\D/g, "");
  return d.length === 11 ? isValidCpf(d) : d.length === 14 ? isValidCnpj(d) : false;
}
const fmtCep = formatCep;
function fmtPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) return d.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3").trim();
  return d.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3").trim();
}

export default function SignupWithCardPage() {
  return (
    <ResilientElements>
      <SignupWithCardInner />
    </ResilientElements>
  );
}

function SignupWithCardInner() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const stripe = useStripe();


  const planKey = useMemo(() => sessionStorage.getItem("trial_plan_chosen") || "growth", []);
  const plan = PLAN_INFO[planKey];

  const [step, setStep] = useState<1 | 2>(1);
  const [bumps, setBumps] = useState<OrderBumpSelection>(emptyBumpSelection);

  // Account
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [passwordServerError, setPasswordServerError] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Customer billing
  const [taxId, setTaxId] = useState("");
  const [phone, setPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [address, setAddress] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [addressComplement, setAddressComplement] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState("");

  // Card (Stripe Elements handles number/exp/cvv directly)
  const [cardHolder, setCardHolder] = useState("");
  const [cardFlipped, setCardFlipped] = useState(false);
  const [cardBrand, setCardBrand] = useState("");
  const [cardNumberState, setCardNumberState] = useState<"empty" | "typing" | "complete">("empty");
  const [cardExpiryState, setCardExpiryState] = useState<"empty" | "typing" | "complete">("empty");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const cardFormRef = useRef<StripeCardFormHandle>(null);

  const [loading, setLoading] = useState(false);
  const [showEmailVerification, setShowEmailVerification] = useState(false);

  // --- 3D Secure ---------------------------------------------------------
  // authStage: idle → authenticating (desafio do banco aberto) → authenticated
  const [authStage, setAuthStage] = useState<"idle" | "authenticating" | "authenticated">("idle");
  const [pendingSetup, setPendingSetup] = useState<PendingSetup | null>(null);
  const [resumed, setResumed] = useState(false);

  useEffect(() => {
    if (!sessionStorage.getItem("trial_plan_chosen")) {
      navigate("/signup/escolher-plano", { replace: true });
      return;
    }
    // GA4: início do cadastro do trial com cartão.
    trackSignupStart("trial_cartao");
  }, [navigate]);

  // Retomada: se o usuário saiu para o app do banco (ou recarregou a página),
  // recupera os dados preenchidos e o status do 3DS para continuar do mesmo ponto.
  useEffect(() => {
    const rawDraft = localStorage.getItem(DRAFT_KEY);
    if (rawDraft) {
      try {
        const d = JSON.parse(rawDraft);
        setName(d.name || "");
        setEmail(d.email || "");
        setTaxId(d.taxId || "");
        setPhone(d.phone || "");
        setPostalCode(d.postalCode || "");
        setAddress(d.address || "");
        setAddressNumber(d.addressNumber || "");
        setAddressComplement(d.addressComplement || "");
        setNeighborhood(d.neighborhood || "");
        setCity(d.city || "");
        setState(d.state || "");
        setCardHolder(d.cardHolder || "");
        setAcceptedTerms(!!d.acceptedTerms);
        if (d.planKey === planKey && d.bumps && typeof d.bumps === "object") {
          setBumps({ ...emptyBumpSelection(), ...Object.fromEntries(trialBumpItems(planKey, d.bumps).map((item) => [item.id, item.quantity])) });
        }
      } catch {
        /* draft corrompido — ignora */
      }
    }

    const rawPending = localStorage.getItem(PENDING_KEY);
    if (!rawPending) return;
    let pending: PendingSetup;
    try {
      pending = JSON.parse(rawPending);
    } catch {
      localStorage.removeItem(PENDING_KEY);
      return;
    }

    (async () => {
      const { data, error } = await supabase.functions.invoke("create-stripe-trial", {
        body: { action: "status", setupIntentId: pending.setupIntentId },
      });
      if (error || data?.error) {
        localStorage.removeItem(PENDING_KEY);
        return;
      }
      if (data.authenticated) {
        setPendingSetup(pending);
        setAuthStage("authenticated");
        setStep(2);
        setResumed(true);
      } else if (data.requiresAction) {
        setPendingSetup(pending);
        setStep(2);
        setResumed(true);
      } else {
        localStorage.removeItem(PENDING_KEY);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  useEffect(() => {
    if (user) navigate("/dashboard", { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    if (!isCepComplete(postalCode)) {
      setCepError("");
      setCepLoading(false);
      return;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      setCepLoading(true);
      setCepError("");
      const { found, address: found_address } = await lookupCep(postalCode);
      if (cancelled) return;
      if (found && found_address) {
        if (found_address.street) setAddress(found_address.street);
        if (found_address.neighborhood) setNeighborhood(found_address.neighborhood);
        if (found_address.city) setCity(found_address.city);
        if (found_address.state) setState(found_address.state);
      } else {
        // CEP válido mas sem endereço na base: o usuário completa manualmente
        setCepError("Não encontramos este CEP. Preencha o endereço manualmente.");
      }
      setCepLoading(false);
    }, 500);

    return () => { cancelled = true; clearTimeout(timeout); };
  }, [postalCode]);

  const trialEndDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  }, []);

  const goToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast({ title: "Preencha nome e email", variant: "destructive" });
      return;
    }
    if (passwordServerError || !isPasswordStrong(password, { email, name })) {
      setPasswordTouched(true);
      toast({ title: "Ajuste sua senha para continuar", description: passwordServerError || "Veja abaixo do campo o que falta e o que evitar.", variant: "destructive" });
      passwordInputRef.current?.focus();
      return;
    }
    if (password !== confirmPassword) {
      setPasswordTouched(true);
      toast({ title: "As senhas não coincidem", variant: "destructive" });
      return;
    }
    if (!isValidTaxId(taxId)) {
      toast({
        title: "CPF ou CNPJ inválido",
        description: "Confira os dígitos — o número informado não é válido.",
        variant: "destructive",
      });
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      toast({ title: "Telefone inválido", variant: "destructive" });
      return;
    }
    if (!isCepComplete(postalCode) || !address || !addressNumber || !neighborhood || !city || !state) {
      toast({ title: "Complete o endereço", description: "Informe CEP, rua, número, bairro, cidade e estado.", variant: "destructive" });
      return;
    }
    if (!acceptedTerms) {
      toast({
        title: "Aceite os termos para continuar",
        description: "Você precisa aceitar os Termos de Uso e a Política de Reembolso para criar sua conta.",
        variant: "destructive",
      });
      return;
    }
    saveDraft();
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveDraft = () => {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          name,
          email,
          taxId,
          phone,
          postalCode,
          address,
          addressNumber,
          addressComplement,
          neighborhood,
          city,
          state,
          cardHolder,
          acceptedTerms,
          planKey,
          bumps,
        }),
      );
    } catch {
      /* storage indisponível — segue sem rascunho */
    }
  };

  const clearPersisted = () => {
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(PENDING_KEY);
  };

  /** Cria a subscription (só roda com o 3DS já autenticado) e a conta no app. */
  const finalizeTrial = async (pending: PendingSetup) => {
    const cleanTaxId = taxId.replace(/\D/g, "");
    const cleanEmail = normalizeEmail(email);

    const { data: trialRes, error: trialErr } = await supabase.functions.invoke("create-stripe-trial", {
      body: {
        action: "finalize",
        setupIntentId: pending.setupIntentId,
        planKey: pending.planKey || planKey,
        email: cleanEmail,
        bumps: trialBumpItems(pending.planKey || planKey, bumps),
      },
    });
    if (trialErr || trialRes?.error) {
      const trialMessage = await readFunctionError(
        trialErr,
        trialRes,
        "Falha ao validar o cartão. Verifique os dados e tente novamente.",
      );
      console.error("[SignupWithCard] finalize failed", trialErr || trialRes?.error);
      throw new Error(trialMessage);
    }

    // Se a conta não puder ser criada, a assinatura é desfeita para o cliente
    // nunca ser cobrado sem ter acesso ao sistema.
    const rollbackSubscription = async (reason: string) => {
      try {
        await supabase.functions.invoke("create-stripe-trial", {
          body: {
            action: "cancel",
            subscriptionId: trialRes.subscriptionId,
            setupIntentId: pending.setupIntentId,
            reason,
          },
        });
      } catch (rbErr) {
        console.error("[SignupWithCard] rollback failed", rbErr);
      }
      localStorage.removeItem(PENDING_KEY);
      setPendingSetup(null);
      setAuthStage("idle");
    };

    const [fp, ip] = await Promise.all([generateFingerprint(), getClientIP()]);

    // Cria o usuário no app com os metadados do trial já autenticado.
    const redirectUrl = `${window.location.origin}/login?email_confirmed=true`;
    const { data: signupData, error: signupErr } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          name,
          signup_ip: ip || "unknown",
          device_fingerprint: fp || "unknown",
          terms_accepted: "true",
          trial_with_card: "true",
          trial_plan_chosen: planKey,
          stripe_subscription_id: trialRes.subscriptionId,
          stripe_customer_id: trialRes.customerId,
          trial_card_last4: trialRes.cardLast4,
          trial_card_brand: trialRes.cardBrand,
          trial_will_charge_at: trialRes.nextDueDate,
          card_3ds_authenticated: "true",
          ...getPartnerReferralMetadata(),
        },
      },
    });
    if (signupErr) {
      await rollbackSubscription(`signup_error: ${signupErr.message}`);
      const m = signupErr.message || "";
      if (/already registered|already exists/i.test(m)) {
        throw new Error("Este e-mail já tem cadastro. Faça login ou use \"Esqueci minha senha\". Nenhuma cobrança foi feita.");
      }
      if (isPasswordAuthError(m)) throw new PasswordRejectedError(PASSWORD_REJECTED_MESSAGE);
      throw new Error(`Não foi possível criar sua conta. ${translateAuthError(m)} Nenhuma cobrança foi feita.`);
    }
    // Com confirmação de e-mail ligada, um e-mail já cadastrado volta "sem erro",
    // porém sem identidades — nesse caso a conta NÃO foi criada.
    const identities = signupData.user?.identities;
    if (!signupData.user?.id || (Array.isArray(identities) && identities.length === 0)) {
      await rollbackSubscription("email_already_registered");
      throw new Error("Este e-mail já tem cadastro. Faça login ou use \"Esqueci minha senha\". Nenhuma cobrança foi feita.");
    }
    const newUserId = signupData.user.id;

    // Completa a ficha (CPF, telefone, endereço, cartão) pelo servidor: o cliente
    // ainda não confirmou o e-mail, então não tem permissão para salvar sozinho.
    // Essa etapa grava o teste de 7 dias na ficha; tenta até 3 vezes.
    const completeBody = {
      action: "complete_profile",
      subscriptionId: trialRes.subscriptionId,
      setupIntentId: pending.setupIntentId,
      userId: newUserId,
      profile: {
        planKey: pending.planKey || planKey,
        cpf: cleanTaxId,
        phone: phone.replace(/\D/g, "") || null,
        postalCode: cepDigits(postalCode) || null,
        address: address || null,
        addressNumber: addressNumber || null,
        addressComplement: addressComplement.trim() || null,
        neighborhood: neighborhood || null,
        city: city || null,
        state: state || null,
      },
    };
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { data: profRes, error: profErr } = await supabase.functions.invoke("create-stripe-trial", {
        body: completeBody,
      });
      if (!profErr && !profRes?.error) break;
      console.error(`[SignupWithCard] complete_profile failed (tentativa ${attempt})`, profErr || profRes?.error);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1500 * attempt));
    }

    sessionStorage.removeItem("trial_plan_chosen");
    clearPersisted();

    // GA4: conta criada + trial iniciado (só aqui, quando o cartão foi aprovado).
    trackSignupComplete("email");
    trackTrialStarted(planKey, newUserId);

    toast({
      title: "Conta criada com sucesso!",
      description: `Cartão autenticado no banco (3D Secure). Confirme seu email para ativar o trial. Cobrança automática em ${trialEndDate}.`,
    });

    setShowEmailVerification(true);
  };

  const [verifyNoticeOpen, setVerifyNoticeOpen] = useState(false);

  /** Servidor recusou a senha: volta para a etapa 1 com o campo destacado. */
  const handlePasswordRejected = (message: string) => {
    setPasswordServerError(message);
    setPasswordTouched(true);
    setPendingSetup(null);
    setAuthStage("idle");
    setStep(1);
    toast({ title: "Escolha outra senha", description: "Nenhuma cobrança foi feita. Ajuste a senha e continue.", variant: "destructive" });
    setTimeout(() => {
      passwordInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      passwordInputRef.current?.focus();
    }, 150);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!acceptedTerms) {
      toast({ title: "Aceite os termos para continuar", variant: "destructive" });
      return;
    }
    // Explica o 3D Secure antes de acionar o banco.
    setVerifyNoticeOpen(true);
  };

  const runSubmit = async () => {
    if (loading) return;
    setVerifyNoticeOpen(false);

    if (!acceptedTerms) {
      toast({ title: "Aceite os termos para continuar", variant: "destructive" });
      return;
    }

    if (!password || !isPasswordStrong(password, { email, name })) {
      toast({
        title: "Confirme sua senha",
        description: "Volte para a etapa anterior e informe a senha da sua conta.",
        variant: "destructive",
      });
      setStep(1);
      return;
    }

    // Caminho de retomada: 3DS já autenticado, só falta criar a conta.
    if (pendingSetup && authStage === "authenticated") {
      setLoading(true);
      try {
        await finalizeTrial(pendingSetup);
      } catch (err) {
      if (err instanceof PasswordRejectedError) {
        handlePasswordRejected(err.message);
        return;
      }
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[SignupWithCard] resume error", err);
        toast({ title: "Erro ao criar conta", description: msg, variant: "destructive" });
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!cardHolder.trim()) {
      toast({ title: "Informe o nome impresso no cartão", variant: "destructive" });
      return;
    }

    const cleanTaxId = taxId.replace(/\D/g, "");
    setLoading(true);
    saveDraft();

    try {
      let pending = pendingSetup;

      // 1) Se ainda não há SetupIntent, tokeniza o cartão e cria um.
      if (!pending) {
        const cardForm = cardFormRef.current;
        if (!cardForm) throw new Error("Os campos do cartão ainda estão carregando. Aguarde um instante.");
        const paymentMethodId = await cardForm.createPaymentMethod({
          name: cardHolder,
          email: normalizeEmail(email),
          phone: phone.replace(/\D/g, ""),
          address: {
            postal_code: cepDigits(postalCode),
            line1: `${address}, ${addressNumber || "S/N"}`,
            city,
            state,
            country: "BR",
          },
        });

        const [fp, ip] = await Promise.all([generateFingerprint(), getClientIP()]);
        const { data: fraud, error: fraudErr } = await supabase.rpc("check_signup_fraud_strict", {
          p_fingerprint: fp,
          p_ip: ip,
          p_cpf: cleanTaxId,
        });
        if (fraudErr) {
          console.error("[SignupWithCard] fraud check error", fraudErr);
        } else if (fraud && (fraud as { allowed?: boolean }).allowed === false) {
          const f = fraud as { message?: string; reason?: string };
          toast({
            title: "Cadastro bloqueado",
            description: f.message || "Já existe uma conta vinculada a este IP/dispositivo/CPF.",
            variant: "destructive",
          });
          setLoading(false);
          return;
        }

        const { data: setupRes, error: setupErr } = await supabase.functions.invoke("create-stripe-trial", {
          body: {
            action: "setup",
            planKey,
            paymentMethodId,
            customerData: {
              name: name.trim(),
              email: normalizeEmail(email),
              taxId: cleanTaxId,
              phone: phone.replace(/\D/g, ""),
              postalCode: cepDigits(postalCode),
              address,
              addressNumber: addressNumber || "S/N",
              addressComplement: addressComplement.trim() || undefined,
              neighborhood,
              city: city.trim(),
              state: state.trim(),
            },
          },
        });
        if (setupErr || setupRes?.error) {
          throw new Error(await readFunctionError(setupErr, setupRes, "Falha ao validar o cartão."));
        }

        pending = {
          customerId: setupRes.customerId,
          setupIntentId: setupRes.setupIntentId,
          planKey,
        };
        setPendingSetup(pending);
        localStorage.setItem(PENDING_KEY, JSON.stringify(pending));

        if (setupRes.authenticated) setAuthStage("authenticated");
      }

      // 2) Desafio 3D Secure, se o banco pedir. O usuário pode sair para o app
      //    do banco e voltar: o SetupIntent fica salvo e a página retoma sozinha.
      if (authStage !== "authenticated") {
        const { data: statusRes, error: statusErr } = await supabase.functions.invoke("create-stripe-trial", {
          body: { action: "status", setupIntentId: pending.setupIntentId },
        });
        if (statusErr || statusRes?.error) {
          throw new Error(
            await readFunctionError(statusErr, statusRes, "Não foi possível consultar o cartão. Tente novamente."),
          );
        }

        if (statusRes?.requiresAction && statusRes?.clientSecret) {
          if (!stripe) throw new Error("Stripe ainda está carregando, tente novamente em instantes.");
          setAuthStage("authenticating");
          const { error: actionErr, setupIntent } = await stripe.handleNextAction({
            clientSecret: statusRes.clientSecret,
          });
          if (actionErr) {
            setAuthStage("idle");
            throw new Error(
              actionErr.message ||
                "Não foi possível concluir a autenticação do cartão com o seu banco. Tente novamente.",
            );
          }
          if (setupIntent?.status !== "succeeded") {
            setAuthStage("idle");
            throw new Error(
              "Autenticação do cartão não concluída. Finalize a aprovação no app do seu banco e clique novamente em ativar.",
            );
          }
        } else if (!statusRes?.authenticated) {
          throw new Error("Não foi possível validar o cartão. Tente novamente ou use outro cartão.");
        }
        setAuthStage("authenticated");
      }

      // 3) Cartão autenticado → cria a subscription com trial e a conta.
      await finalizeTrial(pending);
    } catch (e) {
      if (e instanceof PasswordRejectedError) {
        handlePasswordRejected(e.message);
        return;
      }
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[SignupWithCard] error", e);
      toast({ title: "Erro ao criar conta", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };


  const passwordInvalid = (passwordTouched || !!passwordServerError) && (!!passwordServerError || !isPasswordStrong(password, { email, name }));
  const confirmInvalid = confirmPassword.length > 0 && (passwordTouched || confirmPassword.length >= password.length) && confirmPassword !== password;

  if (!plan) return null;

  return (
    <>
      <SEO title="Comece grátis por 7 dias | Wiize" description="Crie sua conta e ative seu teste de 7 dias. R$ 0,00 hoje. Cancele quando quiser." />
      <div className="min-h-screen bg-background overflow-x-hidden">
        <div className="absolute inset-0 bg-gradient-glow opacity-30 pointer-events-none" />
        <div className="container mx-auto max-w-5xl px-4 py-8 relative z-10">
          <button
            onClick={() => (step === 2 ? setStep(1) : navigate("/signup/escolher-plano"))}
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 text-sm"
          >
            <ArrowLeft size={16} /> {step === 2 ? "Voltar para meus dados" : "Trocar plano"}
          </button>

          <div className="flex justify-center mb-6">
            <Logo size="lg" />
          </div>

          {/* Stepper */}
          <div className="max-w-md mx-auto mb-8">
            <div className="flex items-center gap-3">
              <StepDot active={step >= 1} done={step > 1} num={1} label="Seus dados" icon={<User size={14} />} />
              <div className={cn("flex-1 h-0.5 rounded-full transition-colors", step > 1 ? "bg-primary" : "bg-border")} />
              <StepDot active={step >= 2} done={false} num={2} label="Cartão" icon={<CreditCard size={14} />} />
            </div>
          </div>

          <div className="grid lg:grid-cols-[1fr_360px] gap-6">
            {/* Form */}
            <div className="glass rounded-2xl p-6 sm:p-8">
              {step === 1 ? (
                <>
                  <h1 className="font-display text-2xl font-bold mb-1">Crie sua conta</h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    Plano: <strong className="text-foreground">{plan.name}</strong> · 7 dias grátis com acesso completo
                  </p>

                  <form onSubmit={goToStep2} className="space-y-5">
                    <section className="space-y-3">
                      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                        Sua conta
                      </h2>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label>Nome completo</Label>
                          <Input value={name} onChange={(e) => setName(e.target.value)} required />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Email</Label>
                          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label>Senha</Label>
                          <div className="relative">
                            <Input
                              type={showPassword ? "text" : "password"}
                              ref={passwordInputRef}
                              value={password}
                              onChange={(e) => { setPassword(e.target.value); setPasswordServerError(null); }}
                              onBlur={() => password && setPasswordTouched(true)}
                              required
                              minLength={8}
                              aria-invalid={passwordInvalid}
                              className={cn("pr-11 transition-colors", passwordInvalid && "border-destructive/60 focus-visible:ring-destructive/30")}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((prev) => !prev)}
                              className="absolute inset-y-0 right-0 px-3 text-muted-foreground hover:text-foreground"
                              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                            >
                              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                          <PasswordStrength password={password} email={email} name={name} serverError={passwordServerError} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Confirmar senha</Label>
                          <div className="relative">
                            <Input
                              type={showConfirmPassword ? "text" : "password"}
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              required
                              minLength={8}
                              aria-invalid={confirmInvalid}
                              className={cn("pr-11 transition-colors", confirmInvalid && "border-destructive/60 focus-visible:ring-destructive/30")}
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((prev) => !prev)}
                              className="absolute inset-y-0 right-0 px-3 text-muted-foreground hover:text-foreground"
                              aria-label={showConfirmPassword ? "Ocultar confirmação" : "Mostrar confirmação"}
                            >
                              {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                          {confirmInvalid && <p className="text-xs text-destructive">As senhas ainda não coincidem.</p>}
                        </div>
                      </div>
                    </section>

                    <section className="space-y-3">
                      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                        Dados de cobrança
                      </h2>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label>CPF ou CNPJ</Label>
                          <Input value={taxId} onChange={(e) => setTaxId(fmtTaxId(e.target.value))} required placeholder="CPF ou CNPJ" inputMode="numeric" />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Telefone</Label>
                          <Input value={phone} onChange={(e) => setPhone(fmtPhone(e.target.value))} required placeholder="(11) 99999-9999" />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-[140px_1fr] gap-3">
                        <div className="space-y-1.5">
                          <Label>CEP</Label>
                          <Input
                            value={postalCode}
                            onChange={(e) => setPostalCode(fmtCep(e.target.value))}
                            onPaste={(e) => { e.preventDefault(); setPostalCode(fmtCep(e.clipboardData.getData("text"))); }}
                            inputMode="numeric"
                            maxLength={9}
                            required
                            placeholder="00000-000"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Endereço</Label>
                          <Input value={address} onChange={(e) => setAddress(e.target.value)} required disabled={cepLoading} placeholder="Rua, Avenida..." />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-[140px_1fr] gap-3">
                        <div className="space-y-1.5">
                          <Label>Número</Label>
                          <Input value={addressNumber} onChange={(e) => setAddressNumber(e.target.value)} required placeholder="Nº" />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Complemento</Label>
                          <Input value={addressComplement} onChange={(e) => setAddressComplement(e.target.value)} placeholder="Apto, sala, bloco (opcional)" />
                        </div>
                      </div>
                      <div className="grid sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                          <Label>Bairro</Label>
                          <Input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} required disabled={cepLoading} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Cidade</Label>
                          <Input value={city} onChange={(e) => setCity(e.target.value)} required disabled={cepLoading} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Estado</Label>
                          <Input value={state} onChange={(e) => setState(e.target.value)} required placeholder="Paraná" disabled={cepLoading} />
                        </div>
                      </div>
                      {(cepLoading || cepError) && (
                        <p className="text-xs text-muted-foreground">
                          {cepLoading ? "Buscando endereço pelo CEP..." : cepError}
                        </p>
                      )}
                    </section>

                    <PartnerCodeField bare className="pt-1" />

                    <div className="flex items-start gap-3 pt-2">

                      <Checkbox
                        id="terms-step1"
                        checked={acceptedTerms}
                        onCheckedChange={(c) => setAcceptedTerms(c as boolean)}
                        className="mt-0.5"
                      />
                      <Label htmlFor="terms-step1" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
                        Li e aceito os{" "}
                        <Link to="/terms" className="text-primary hover:underline" target="_blank">
                          Termos de Uso
                        </Link>
                        ,{" "}
                        <Link to="/privacy" className="text-primary hover:underline" target="_blank">
                          Política de Privacidade
                        </Link>{" "}
                        e a{" "}
                        <Link to="/refund" className="text-primary hover:underline" target="_blank">
                          Política de Reembolso
                        </Link>
                        .
                      </Label>
                    </div>

                    <Button type="submit" variant="hero" size="lg" className="w-full group" disabled={!acceptedTerms}>
                      Continuar para o cartão
                      <ArrowRight size={18} className="ml-2 transition-transform group-hover:translate-x-1" />
                    </Button>
                    <p className="text-center text-xs text-muted-foreground">
                      Já tem conta?{" "}
                      <Link to="/login" className="text-primary hover:underline">
                        Fazer login
                      </Link>
                    </p>
                  </form>
                </>
              ) : (
                <>
                  <h1 className="font-display text-2xl font-bold mb-1 flex items-center gap-2">
                    <Lock size={20} className="text-primary" /> Cartão de garantia
                  </h1>
                  <p className="text-sm text-muted-foreground mb-6">
                    R$ 0,00 hoje. Cobrança só no 8º dia, se você decidir continuar.
                  </p>

                  {/* Cartão animado em destaque (mobile-first) */}
                  <div className="lg:hidden mb-6 flex justify-center">
                    <AnimatedCreditCard
                      cardNumber=""
                      cardHolder={cardHolder}
                      expiryDate=""
                      isFlipped={cardFlipped}
                      numberState={cardNumberState}
                      expiryState={cardExpiryState}
                    />
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5">
                    {resumed && pendingSetup && (
                      <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-xs flex items-start gap-2">
                        <ShieldCheck size={14} className="text-primary shrink-0 mt-0.5" />
                        <p className="text-muted-foreground">
                          {authStage === "authenticated" ? (
                            <>
                              <strong className="text-foreground">Cartão autenticado no seu banco.</strong> Seus dados
                              foram recuperados — é só confirmar abaixo para ativar os 7 dias grátis.
                            </>
                          ) : (
                            <>
                              <strong className="text-foreground">Autenticação pendente.</strong> Retomamos seu
                              cadastro. Clique em ativar para concluir a aprovação do cartão com o seu banco.
                            </>
                          )}
                        </p>
                      </div>
                    )}

                    {authStage !== "authenticated" && (
                      <StripeCardForm
                        ref={cardFormRef}
                        cardHolder={cardHolder}
                        onCardHolderChange={setCardHolder}
                        onCardChange={(d) => {
                          setCardBrand(d.brand || "");
                          setCardNumberState(d.empty ? "empty" : d.complete ? "complete" : "typing");
                        }}
                        onExpiryChange={(d) => setCardExpiryState(d.empty ? "empty" : d.complete ? "complete" : "typing")}
                        onCvcFocus={() => setCardFlipped(true)}
                        onCvcBlur={() => setCardFlipped(false)}
                        disabled={loading || !!pendingSetup}
                      />
                    )}

                    <TrialBumpsPicker planKey={planKey} value={bumps} onChange={(next) => {
                      setBumps(next);
                      try {
                        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}");
                        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, planKey, bumps: next }));
                      } catch { /* Sem armazenamento: mantém a seleção nesta tela. */ }
                    }} />

                    <div className="rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-xs text-muted-foreground flex items-start gap-2">
                      <ShieldCheck size={14} className="text-primary shrink-0 mt-0.5" />
                      <p>
                        Pagamento processado via <strong className="text-foreground">Stripe</strong> com criptografia
                        PCI-DSS e autenticação <strong className="text-foreground">3D Secure</strong> do seu banco. Não
                        armazenamos dados do cartão. Se o seu banco pedir aprovação no app, você pode sair e voltar —
                        retomamos o cadastro do mesmo ponto.
                      </p>
                    </div>

                    <div className="flex items-start gap-3 pt-2">
                      <Checkbox
                        id="terms"
                        checked={acceptedTerms}
                        onCheckedChange={(c) => setAcceptedTerms(c as boolean)}
                      />
                      <Label htmlFor="terms" className="text-xs text-muted-foreground leading-relaxed cursor-pointer">
                        Aceito os{" "}
                        <Link to="/terms" className="text-primary hover:underline" target="_blank">
                          Termos de Uso
                        </Link>{" "}
                        e entendo que, caso eu não cancele pelo Perfil até {trialEndDate}, o valor de R$ {monthlyAfterTrial(plan.monthly, planKey, bumps).toLocaleString("pt-BR")}/mês será ativado automaticamente.
                      </Label>
                    </div>

                    <Button type="submit" variant="hero" size="lg" className="w-full" disabled={loading || !acceptedTerms}>
                      {loading ? (
                        <>
                          <Loader2 className="animate-spin mr-2" size={18} />
                          {authStage === "authenticating"
                            ? "Aguardando aprovação do seu banco..."
                            : "Ativando seu trial..."}
                        </>
                      ) : (
                        <>
                          <Sparkles size={16} className="mr-2" />
                          {authStage === "authenticated" && pendingSetup
                            ? "Concluir cadastro"
                            : "Ativar meus 7 dias grátis"}
                        </>
                      )}
                    </Button>

                    <p className="text-center text-xs text-muted-foreground inline-flex items-center gap-1.5 justify-center w-full">
                      <Lock size={11} /> R$ 0,00 hoje · Cancele quando quiser, em 1 clique
                    </p>
                  </form>
                </>
              )}
            </div>

            {/* Sidebar resumo */}
            <aside className="space-y-4">
              {/* Cartão animado destaque desktop, só na step 2 */}
              {step === 2 && (
                <div className="hidden lg:block">
                  <AnimatedCreditCard
                    cardNumber=""
                    cardHolder={cardHolder}
                    expiryDate=""
                    isFlipped={cardFlipped}
                    numberState={cardNumberState}
                    expiryState={cardExpiryState}
                  />
                </div>
              )}

              <div className="rounded-2xl border border-border bg-card p-5">
                <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                  <CreditCard size={14} className="text-primary" /> Resumo do trial
                </h3>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Plano</span>
                    <span className="font-semibold">{plan.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Hoje</span>
                    <span className="font-bold text-primary text-lg">R$ 0,00</span>
                  </div>
                  {trialBumpItems(planKey, bumps).map((item) => {
                    const def = ORDER_BUMPS.find((b) => b.id === item.id)!;
                    return (
                      <div key={item.id} className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">+ {def.title}{item.quantity > 1 ? ` (${item.quantity}x)` : ""}</span>
                        <span className="font-semibold text-primary">R$ 0,00</span>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <span className="text-muted-foreground text-xs">Após o teste grátis</span>
                    <span className="font-semibold text-sm">R$ {monthlyAfterTrial(plan.monthly, planKey, bumps).toLocaleString("pt-BR")}/mês</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground pt-1 leading-relaxed">
                    Cancele quando quiser, em 1 clique pelo Perfil. Sem cobrança se cancelar antes do 8º dia.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <Calendar size={14} className="text-primary shrink-0 mt-0.5" />
                  <p>
                    <strong>7 dias completos</strong> com acesso total à plataforma.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck size={14} className="text-primary shrink-0 mt-0.5" />
                  <p>
                    Avisamos por email <strong>2 dias antes</strong> do fim do trial.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <Check size={14} className="text-primary shrink-0 mt-0.5" />
                  <p>1 conta por CPF/IP/dispositivo, para manter a qualidade do ambiente.</p>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <CardVerificationNoticeDialog
        open={verifyNoticeOpen}
        onOpenChange={setVerifyNoticeOpen}
        onConfirm={runSubmit}
        loading={loading}
        mode="trial"
      />

      <EmailVerificationDialog
        open={showEmailVerification}
        onOpenChange={setShowEmailVerification}
        email={email}
      />

    </>
  );
}

function StepDot({
  active,
  done,
  num,
  label,
  icon,
}: {
  active: boolean;
  done: boolean;
  num: number;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <div
        className={cn(
          "w-8 h-8 rounded-[9px] flex items-center justify-center text-xs font-semibold transition-colors border-2",
          done
            ? "bg-primary border-primary text-primary-foreground"
            : active
              ? "border-primary text-primary bg-primary/10"
              : "border-border text-muted-foreground bg-card",
        )}
      >
        {done ? <Check size={14} /> : icon}
      </div>
      <span
        className={cn(
          "text-xs font-medium hidden sm:inline",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </div>
  );
}
