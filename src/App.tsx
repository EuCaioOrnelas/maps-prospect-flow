import { Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";

function RedirectKeepQuery({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

// Endereços antigos /oportunidades/sdr continuam funcionando e levam para /oportunidades/agentes.
function SdrLegacyRedirect() {
  const { id } = useParams();
  const { search, hash } = useLocation();
  const base = id ? `/oportunidades/agentes/${id}/editar` : "/oportunidades/agentes";
  return <Navigate to={`${base}${search}${hash}`} replace />;
}
import { HelmetProvider } from "react-helmet-async";
import ScrollToTop from "@/components/ScrollToTop";

import { AuthProvider } from "@/contexts/AuthContext";
import { MetricStateCacheProvider } from "@/hooks/useMetricStateCache";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { SEO } from "./components/SEO";
const ActivationChecklist = lazyWithRetry(() => import("@/components/dashboard/ActivationChecklist").then((m) => ({ default: m.ActivationChecklist })), "ActivationChecklist");
import { GuidedTourProvider } from "@/hooks/useGuidedTour";
import { ManualChatTransitionProvider } from "@/components/opportunities/ManualChatTransition";
const GuidedTour = lazyWithRetry(() => import("@/components/onboarding/GuidedTour").then((m) => ({ default: m.GuidedTour })), "GuidedTour");
import LightThemeWrapper from "@/components/LightThemeWrapper";
import { DashboardThemeProvider } from "@/contexts/ThemeContext";
import { lazyWithRetry } from "@/lib/runtimeRecovery";
const AdminLayout = lazyWithRetry(() => import("@/components/admin/AdminLayout").then((m) => ({ default: m.AdminLayout })), "AdminLayout");
import { PartnerTrackingProvider } from "@/components/partners/PartnerTrackingProvider";
const CookieConsent = lazyWithRetry(() => import("@/components/CookieConsent").then((m) => ({ default: m.CookieConsent })), "CookieConsent");
const TrackingTags = lazyWithRetry(() => import("@/components/TrackingTags").then((m) => ({ default: m.TrackingTags })), "TrackingTags");
import { PageVisitTracker } from "@/components/tracking/PageVisitTracker";
import { AfterPaint } from "@/components/AfterPaint";
import { TabTitleManager } from "@/components/TabTitleManager";
import AdminTrialEmailFlow from "./pages/admin/AdminTrialEmailFlow";


// Eager load critical pages
import Index from "./pages/Index";
import PublicForm from "./pages/PublicForm";
const Login = lazyWithRetry(() => import("./pages/Login"), "Login");
const Signup = lazyWithRetry(() => import("./pages/Signup"), "Signup");
const SignupChoosePlan = lazyWithRetry(() => import("./pages/SignupChoosePlan"), "SignupChoosePlan");
const SignupWithCard = lazyWithRetry(() => import("./pages/SignupWithCard"), "SignupWithCard");
const NotFound = lazyWithRetry(() => import("./pages/NotFound"), "NotFound");
const Upgrade = lazyWithRetry(() => import("./pages/Upgrade"), "Upgrade");
const Users = lazyWithRetry(() => import("./pages/Users"), "Users");
const AccessDenied = lazyWithRetry(() => import("./pages/AccessDenied"), "AccessDenied");
const Demonstracao = lazyWithRetry(() => import("./pages/Demonstracao"), "Demonstracao");

// Lazy load all other pages
const Dashboard = lazyWithRetry(() => import("./pages/Dashboard"), "Dashboard");
const MainDashboard = lazyWithRetry(() => import("./pages/MainDashboard"), "MainDashboard");
const Admin = lazyWithRetry(() => import("./pages/Admin"), "Admin");
const AdminDashboard = lazyWithRetry(() => import("./pages/AdminDashboard"), "AdminDashboard");
const AdminAnnouncements = lazyWithRetry(() => import("./pages/AdminAnnouncements"), "AdminAnnouncements");
const Prospeccao = lazyWithRetry(() => import("./pages/Prospeccao"), "Prospeccao");
const ForgotPassword = lazyWithRetry(() => import("./pages/ForgotPassword"), "ForgotPassword");
const ResetPassword = lazyWithRetry(() => import("./pages/ResetPassword"), "ResetPassword");
const Reports = lazyWithRetry(() => import("./pages/Reports"), "Reports");
const CRMComingSoon = lazyWithRetry(() => import("./pages/CRMComingSoon"), "CRMComingSoon");
const SharedReport = lazyWithRetry(() => import("./pages/SharedReport"), "SharedReport");
const MetaCampaigns = lazyWithRetry(() => import("./pages/MetaCampaigns"), "MetaCampaigns");
const UserInsights = lazyWithRetry(() => import("./pages/UserInsights"), "UserInsights");
const Terms = lazyWithRetry(() => import("./pages/Terms"), "Terms");
const Privacy = lazyWithRetry(() => import("./pages/Privacy"), "Privacy");
const SupportRating = lazyWithRetry(() => import("./pages/SupportRating"), "SupportRating");
const Descadastro = lazyWithRetry(() => import("./pages/Descadastro"), "Descadastro");
const RefundPolicy = lazyWithRetry(() => import("./pages/RefundPolicy"), "RefundPolicy");
const SecurityFAQ = lazyWithRetry(() => import("./pages/SecurityFAQ"), "SecurityFAQ");
const SendingGuidelines = lazyWithRetry(() => import("./pages/SendingGuidelines"), "SendingGuidelines");
const HelpCenter = lazyWithRetry(() => import("./pages/HelpCenter"), "HelpCenter");
const HelpCenterFAQ = lazyWithRetry(() => import("./pages/HelpCenterFAQ"), "HelpCenterFAQ");
const AprendaHome = lazyWithRetry(() => import("./pages/aprendizado/AprendaHome"), "AprendaHome");
const AprendaModule = lazyWithRetry(() => import("./pages/aprendizado/AprendaModule"), "AprendaModule");
const AprendaLesson = lazyWithRetry(() => import("./pages/aprendizado/AprendaLesson"), "AprendaLesson");
const AdminAprendizado = lazyWithRetry(() => import("./pages/aprendizado/AdminAprendizado"), "AdminAprendizado");
const TourCompleto = lazyWithRetry(() => import("./pages/TourCompleto"), "TourCompleto");
const TourGuiado = lazyWithRetry(() => import("./pages/TourGuiado"), "TourGuiado");
const CheckoutSuccess = lazyWithRetry(() => import("./pages/CheckoutSuccess"), "CheckoutSuccess");
const CheckoutFailed = lazyWithRetry(() => import("./pages/CheckoutFailed"), "CheckoutFailed");
const CheckoutPix = lazyWithRetry(() => import("./pages/CheckoutPix"), "CheckoutPix");
const CheckoutCard = lazyWithRetry(() => import("./pages/CheckoutCard"), "CheckoutCard");
const RenewalSuccess = lazyWithRetry(() => import("./pages/RenewalSuccess"), "RenewalSuccess");
const Contact = lazyWithRetry(() => import("./pages/Contact"), "Contact");
const Profile = lazyWithRetry(() => import("./pages/Profile"), "Profile");
const CRM = lazyWithRetry(() => import("./pages/CRM"), "CRM");
const CRMSales = lazyWithRetry(() => import("./pages/CRMSales"), "CRMSales");
const CRMRenewalSettings = lazyWithRetry(() => import("./pages/CRMRenewalSettings"), "CRMRenewalSettings");
const AgendaEmailSettings = lazyWithRetry(() => import("./pages/AgendaEmailSettings"), "AgendaEmailSettings");
const CRMInteligencia = lazyWithRetry(() => import("./pages/CRMInteligencia"), "CRMInteligencia");
const Agenda = lazyWithRetry(() => import("./pages/Agenda"), "Agenda");
const ProjectsPage = lazyWithRetry(() => import("./pages/projects/ProjectsPage"), "ProjectsPage");
const ProjectDetail = lazyWithRetry(() => import("./pages/projects/ProjectDetail"), "ProjectDetail");
const EquipeEmBreve = lazyWithRetry(() => import("./pages/equipe-ia/EquipeEmBreve"), "EquipeEmBreve");
const Consultoria = lazyWithRetry(() => import("./pages/Consultoria"), "Consultoria");
const ThankYou = lazyWithRetry(() => import("./pages/ThankYou"), "ThankYou");

const UpgradePromo = lazyWithRetry(() => import("./pages/UpgradePromo"), "UpgradePromo");
const AdminEmailTests = lazyWithRetry(() => import("./pages/AdminEmailTests"), "AdminEmailTests");
const AdminUserScoring = lazyWithRetry(() => import("./pages/AdminUserScoring"), "AdminUserScoring");
const AdminPixBilling = lazyWithRetry(() => import("./pages/AdminPixBilling"), "AdminPixBilling");
const CancellationFeedback = lazyWithRetry(() => import("./pages/CancellationFeedback"), "CancellationFeedback");
const MetaAppDocumentation = lazyWithRetry(() => import("./pages/MetaAppDocumentation"), "MetaAppDocumentation");
const MetaApiGuide = lazyWithRetry(() => import("./pages/MetaApiGuide"), "MetaApiGuide");
const OpportunitiesManagement = lazyWithRetry(() => import("./pages/OpportunitiesManagement"), "OpportunitiesManagement");
const ProspeccaoWeb = lazyWithRetry(() => import("./pages/ProspeccaoWeb"), "ProspeccaoWeb");
const SDRInteligente = lazyWithRetry(() => import("./pages/SDRInteligente"), "SDRInteligente");
const SDRWizardPage = lazyWithRetry(() => import("./pages/SDRWizardPage"), "SDRWizardPage");
const Chat = lazyWithRetry(() => import("./pages/Chat"), "Chat");
const ChatComingSoonGate = lazyWithRetry(() => import("./components/chat/ChatComingSoonGate").then((m) => ({ default: m.ChatComingSoonGate })), "ChatComingSoonGate");
const ChatWebSettings = lazyWithRetry(() => import("./pages/ChatWebSettings"), "ChatWebSettings");
const ChatWebPublic = lazyWithRetry(() => import("./pages/ChatWebPublic"), "ChatWebPublic");
const WhatsAppAutomations = lazyWithRetry(() => import("./pages/WhatsAppAutomations"), "WhatsAppAutomations");
const WhatsAppFlowEditor = lazyWithRetry(() => import("./pages/WhatsAppFlowEditor"), "WhatsAppFlowEditor");
const CreateFlowAI = lazyWithRetry(() => import("./pages/CreateFlowAI"), "CreateFlowAI");
const ChatSettings = lazyWithRetry(() => import("./pages/ChatSettings"), "ChatSettings");
const IntegrationWiizePay = lazyWithRetry(() => import("./pages/settings/IntegrationWiizePay"), "IntegrationWiizePay");
const WiizePayCallback = lazyWithRetry(() => import("./pages/settings/WiizePayCallback"), "WiizePayCallback");
const ChatQuickReplies = lazyWithRetry(() => import("./pages/ChatQuickReplies"), "ChatQuickReplies");
const ChatAutoReply = lazyWithRetry(() => import("./pages/ChatAutoReply"), "ChatAutoReply");
const ChatPrivacy = lazyWithRetry(() => import("./pages/ChatPrivacy"), "ChatPrivacy");

// Meta Platforms module
const MetaDashboard = lazyWithRetry(() => import("./pages/meta/MetaDashboard"), "MetaDashboard");
const MetaCampanhas = lazyWithRetry(() => import("./pages/meta/MetaCampanhas"), "MetaCampanhas");
const MetaTemplates = lazyWithRetry(() => import("./pages/meta/MetaTemplates"), "MetaTemplates");
const MetaWhatsAppTemplates = lazyWithRetry(() => import("./pages/meta/MetaWhatsAppTemplates"), "MetaWhatsAppTemplates");
const Forms = lazyWithRetry(() => import("./pages/forms/Forms"), "Forms");
const FormBuilder = lazyWithRetry(() => import("./pages/forms/FormBuilder"), "FormBuilder");
const FormAnalytics = lazyWithRetry(() => import("./pages/forms/FormAnalytics"), "FormAnalytics");
const FormResponses = lazyWithRetry(() => import("./pages/forms/FormResponses"), "FormResponses");
const TrackedLinkRedirect = lazyWithRetry(() => import("./pages/TrackedLinkRedirect"), "TrackedLinkRedirect");
const MetaNumeros = lazyWithRetry(() => import("./pages/meta/MetaNumeros"), "MetaNumeros");
const NumerosComparativo = lazyWithRetry(() => import("./pages/NumerosComparativo"), "NumerosComparativo");
const MetaConnectGuide = lazyWithRetry(() => import("./pages/MetaConnectGuide"), "MetaConnectGuide");

const MetaConfiguracoes = lazyWithRetry(() => import("./pages/meta/MetaConfiguracoes"), "MetaConfiguracoes");

const EnterpriseContact = lazyWithRetry(() => import("./pages/EnterpriseContact"), "EnterpriseContact");
const ProdutoPage = lazyWithRetry(() => import("./pages/produtos/ProdutoPage"), "ProdutoPage");
const Blog = lazyWithRetry(() => import("./pages/Blog"), "Blog");
const BlogPost = lazyWithRetry(() => import("./pages/BlogPost"), "BlogPost");
const TrialExpired = lazyWithRetry(() => import("./pages/TrialExpired"), "TrialExpired");
const ManageSubscription = lazyWithRetry(() => import("./pages/ManageSubscription"), "ManageSubscription");
const Onboarding = lazyWithRetry(() => import("./pages/Onboarding"), "Onboarding");

// Admin sub-pages (lazy loaded)
const AdminKPIs = lazyWithRetry(() => import("./pages/admin/AdminKPIs"), "AdminKPIs");
const AdminAlertas = lazyWithRetry(() => import("./pages/admin/AdminAlertas"), "AdminAlertas");
const AdminOportunidadesUpgrade = lazyWithRetry(() => import("./pages/admin/AdminOportunidadesUpgrade"), "AdminOportunidadesUpgrade");
const AdminRelatorios = lazyWithRetry(() => import("./pages/admin/AdminRelatorios"), "AdminRelatorios");

const AdminAssinaturas = lazyWithRetry(() => import("./pages/admin/AdminAssinaturas"), "AdminAssinaturas");
const AdminWiizeApi = lazyWithRetry(() => import("./pages/admin/AdminWiizeApi"), "AdminWiizeApi");
const AdminMrrAudit = lazyWithRetry(() => import("./pages/admin/AdminMrrAudit"), "AdminMrrAudit");
const AdminChurn = lazyWithRetry(() => import("./pages/admin/AdminChurn"), "AdminChurn");
const AdminForecast = lazyWithRetry(() => import("./pages/admin/AdminForecast"), "AdminForecast");
const AdminUsuarios = lazyWithRetry(() => import("./pages/admin/AdminUsuarios"), "AdminUsuarios");
const AdminUserDetail = lazyWithRetry(() => import("./pages/admin/AdminUserDetail"), "AdminUserDetail");
const AdminTrials = lazyWithRetry(() => import("./pages/admin/AdminTrials"), "AdminTrials");
const AdminAtivacao = lazyWithRetry(() => import("./pages/admin/AdminAtivacao"), "AdminAtivacao");
const AdminRetencao = lazyWithRetry(() => import("./pages/admin/AdminRetencao"), "AdminRetencao");
const AdminIAAgentes = lazyWithRetry(() => import("./pages/admin/AdminIAAgentes"), "AdminIAAgentes");
const AdminIAPerformance = lazyWithRetry(() => import("./pages/admin/AdminIAPerformance"), "AdminIAPerformance");
const AdminIACustos = lazyWithRetry(() => import("./pages/admin/AdminIACustos"), "AdminIACustos");
const AdminAPIs = lazyWithRetry(() => import("./pages/admin/AdminAPIs"), "AdminAPIs");
const AdminProxies = lazyWithRetry(() => import("./pages/admin/AdminProxies"), "AdminProxies");
const AdminWebhooks = lazyWithRetry(() => import("./pages/admin/AdminWebhooks"), "AdminWebhooks");
const AdminTermos = lazyWithRetry(() => import("./pages/admin/AdminTermos"), "AdminTermos");
const AdminTracking = lazyWithRetry(() => import("./pages/admin/AdminTracking"), "AdminTracking");
const AdminAuditoria = lazyWithRetry(() => import("./pages/admin/AdminAuditoria"), "AdminAuditoria");

const AdminGrowthIntelligence = lazyWithRetry(() => import("./pages/admin/AdminGrowthIntelligence"), "AdminGrowthIntelligence");
const AdminOnboarding = lazyWithRetry(() => import("./pages/admin/AdminOnboarding"), "AdminOnboarding");
const AdminSupportTickets = lazyWithRetry(() => import("./pages/admin/AdminSupportTickets"), "AdminSupportTickets");
const AdminSupportMindIA = lazyWithRetry(() => import("./pages/admin/AdminSupportMindIA"), "AdminSupportMindIA");
const AdminSupportFAQs = lazyWithRetry(() => import("./pages/admin/AdminSupportFAQs"), "AdminSupportFAQs");
const AdminSuggestions = lazyWithRetry(() => import("./pages/admin/AdminSuggestions"), "AdminSuggestions");
const Suggestions = lazyWithRetry(() => import("./pages/Suggestions"), "Suggestions");
const AdminSupportIntelligence = lazyWithRetry(() => import("./pages/admin/AdminSupportIntelligence"), "AdminSupportIntelligence");

// Partners - Admin (Programa de Parceiros)
const AdminPartnersDashboard = lazyWithRetry(() => import("./pages/admin/AdminPartnersDashboard"), "AdminPartnersDashboard");
const AdminPartnersList = lazyWithRetry(() => import("./pages/admin/AdminPartnersList"), "AdminPartnersList");
const AdminPartnersLeads = lazyWithRetry(() => import("./pages/admin/AdminPartnersLeads"), "AdminPartnersLeads");
const AdminPartnersSales = lazyWithRetry(() => import("./pages/admin/AdminPartnersSales"), "AdminPartnersSales");
const AdminPartnersWithdrawals = lazyWithRetry(() => import("./pages/admin/AdminPartnersWithdrawals"), "AdminPartnersWithdrawals");
const AdminPartnersPayouts = lazyWithRetry(() => import("./pages/admin/AdminPartnersPayouts"), "AdminPartnersPayouts");
const AdminPartnersSettings = lazyWithRetry(() => import("./pages/admin/AdminPartnersSettings"), "AdminPartnersSettings");
const AdminPartnersRankings = lazyWithRetry(() => import("./pages/admin/AdminPartnersRankings"), "AdminPartnersRankings");
const AdminPartnerDetail = lazyWithRetry(() => import("./pages/admin/AdminPartnerDetail"), "AdminPartnerDetail");

// Partners - Portal do Parceiro
const PartnerLogin = lazyWithRetry(() => import("./pages/partners/PartnerLogin"), "PartnerLogin");
const PartnerLayout = lazyWithRetry(() => import("./pages/partners/PartnerLayout"), "PartnerLayout");
const PartnerDashboard = lazyWithRetry(() => import("./pages/partners/PartnerDashboard"), "PartnerDashboard");
const PartnerLeads = lazyWithRetry(() => import("./pages/partners/PartnerLeads"), "PartnerLeads");
const PartnerCommissions = lazyWithRetry(() => import("./pages/partners/PartnerCommissions"), "PartnerCommissions");
const PartnerWithdrawals = lazyWithRetry(() => import("./pages/partners/PartnerWithdrawals"), "PartnerWithdrawals");
const PartnerBankAccount = lazyWithRetry(() => import("./pages/partners/PartnerBankAccount"), "PartnerBankAccount");
const PartnerMaterials = lazyWithRetry(() => import("./pages/partners/PartnerMaterials"), "PartnerMaterials");
const PartnerRanking = lazyWithRetry(() => import("./pages/partners/PartnerRanking"), "PartnerRanking");
const PartnerGoals = lazyWithRetry(() => import("./pages/partners/PartnerGoals"), "PartnerGoals");
const PartnerLevels = lazyWithRetry(() => import("./pages/partners/PartnerLevels"), "PartnerLevels");
const PartnerLinks = lazyWithRetry(() => import("./pages/partners/PartnerLinks"), "PartnerLinks");

const AdminPartnersGoals = lazyWithRetry(() => import("./pages/admin/AdminPartnersGoals"), "AdminPartnersGoals");
const AdminPartnersLinks = lazyWithRetry(() => import("./pages/admin/AdminPartnersLinks"), "AdminPartnersLinks");
const AdminInfluencerProspecting = lazyWithRetry(() => import("./pages/admin/AdminInfluencerProspecting"), "AdminInfluencerProspecting");
const AdminInfluencerOutreach = lazyWithRetry(() => import("./pages/admin/AdminInfluencerOutreach"), "AdminInfluencerOutreach");
const PartnerSlugRedirect = lazyWithRetry(() => import("./pages/PartnerSlugRedirect"), "PartnerSlugRedirect");
const PartnersLanding = lazyWithRetry(() => import("./pages/PartnersLanding"), "PartnersLanding");
const PartnerVerification = lazyWithRetry(() => import("./pages/PartnerVerification"), "PartnerVerification");
const PartnersApply = lazyWithRetry(() => import("./pages/partners/PartnersApply"), "PartnersApply");
const PartnersTerms = lazyWithRetry(() => import("./pages/partners/PartnersTerms"), "PartnersTerms");

// Wiize API (produto de infraestrutura)
const ApiLanding = lazyWithRetry(() => import("./pages/wiize-api/ApiLanding"), "ApiLanding");
const ApiLogin = lazyWithRetry(() => import("./pages/wiize-api/ApiLogin"), "ApiLogin");
const WiizeApiLayout = lazyWithRetry(() => import("./pages/wiize-api/WiizeApiLayout"), "WiizeApiLayout");
const ApiDashboard = lazyWithRetry(() => import("./pages/wiize-api/ApiDashboard"), "ApiDashboard");
const ApiKeys = lazyWithRetry(() => import("./pages/wiize-api/ApiKeys"), "ApiKeys");
const ApiUsage = lazyWithRetry(() => import("./pages/wiize-api/ApiUsage"), "ApiUsage");
const ApiDocs = lazyWithRetry(() => import("./pages/wiize-api/ApiDocs"), "ApiDocs");
const ApiBilling = lazyWithRetry(() => import("./pages/wiize-api/ApiBilling"), "ApiBilling");
const ApiSettings = lazyWithRetry(() => import("./pages/wiize-api/ApiSettings"), "ApiSettings");
const AdminPartnersApplications = lazyWithRetry(() => import("./pages/admin/AdminPartnersApplications"), "AdminPartnersApplications");
const AdminPartnersMaterials = lazyWithRetry(() => import("./pages/admin/AdminPartnersMaterials"), "AdminPartnersMaterials");
const AdminBlogList = lazyWithRetry(() => import("./pages/admin/AdminBlogList"), "AdminBlogList");
const AdminBlogEditor = lazyWithRetry(() => import("./pages/admin/AdminBlogEditor"), "AdminBlogEditor");
const AdminBlogCategories = lazyWithRetry(() => import("./pages/admin/AdminBlogCategories"), "AdminBlogCategories");
const AdminBlogAnalytics = lazyWithRetry(() => import("./pages/admin/AdminBlogAnalytics"), "AdminBlogAnalytics");
const AdminBlogAnalyticsDetail = lazyWithRetry(() => import("./pages/admin/AdminBlogAnalyticsDetail"), "AdminBlogAnalyticsDetail");
const AdminBlogLogin = lazyWithRetry(() => import("./pages/admin/AdminBlogLogin"), "AdminBlogLogin");
const BlogAdminGuard = lazyWithRetry(() => import("./components/admin/BlogAdminGuard"), "BlogAdminGuard");
// Integration Layer — Developer Portal (admin only)
const IntegrationLayout = lazyWithRetry(() => import("./pages/admin/integration/IntegrationLayout"), "IntegrationLayout");
const IntegrationOverview = lazyWithRetry(() => import("./pages/admin/integration/pages/Overview"), "IntegrationOverview");
const IntegrationProviders = lazyWithRetry(() => import("./pages/admin/integration/pages/Providers"), "IntegrationProviders");
const IntegrationEndpoints = lazyWithRetry(() => import("./pages/admin/integration/pages/Endpoints"), "IntegrationEndpoints");
const IntegrationFilters = lazyWithRetry(() => import("./pages/admin/integration/pages/Filters"), "IntegrationFilters");
const IntegrationErrors = lazyWithRetry(() => import("./pages/admin/integration/pages/Errors"), "IntegrationErrors");
const IntegrationSecurity = lazyWithRetry(() => import("./pages/admin/integration/pages/Security"), "IntegrationSecurity");
const IntegrationRateLimits = lazyWithRetry(() => import("./pages/admin/integration/pages/RateLimits"), "IntegrationRateLimits");
const IntegrationAudit = lazyWithRetry(() => import("./pages/admin/integration/pages/Audit"), "IntegrationAudit");
const IntegrationPlayground = lazyWithRetry(() => import("./pages/admin/integration/pages/Playground"), "IntegrationPlayground");
const IntegrationChangelog = lazyWithRetry(() => import("./pages/admin/integration/pages/Changelog"), "IntegrationChangelog");
const IntegrationRegistry = lazyWithRetry(() => import("./pages/admin/integration/pages/Registry"), "IntegrationRegistry");
const IntegrationDeveloperCenter = lazyWithRetry(() => import("./pages/admin/integration/pages/DeveloperCenter"), "IntegrationDeveloperCenter");
const IntegrationHmacGuide = lazyWithRetry(() => import("./pages/admin/integration/pages/HmacGuide"), "IntegrationHmacGuide");
const IntegrationAiGuide = lazyWithRetry(() => import("./pages/admin/integration/pages/AiGuide"), "IntegrationAiGuide");

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const PageLoader = () => {
  // Branco por padrão; escuro apenas se o usuário escolheu tema dark explicitamente.
  let isDark = false;
  try {
    isDark = typeof window !== "undefined" && localStorage.getItem("dashboard-theme") === "dark";
  } catch {}
  const bg = isDark ? "hsl(220 18% 8%)" : "#ffffff";
  const fg = isDark ? "hsl(220 10% 70%)" : "hsl(220 10% 40%)";
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: bg }}>
      <div className="flex flex-col items-center gap-4 animate-fade-in">
        <div className="h-10 w-10 rounded-full border-[3px] border-[hsl(158,72%,38%)]/20 border-t-[hsl(158,72%,38%)] animate-spin" />
        <p className="text-sm font-medium" style={{ color: fg }}>Carregando...</p>
      </div>
    </div>
  );
};

const PasswordRecoveryRedirect = () => {
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const hashType = hash.get("type");
    const queryType = query.get("type");

    // Apenas redireciona para reset-password se for EXPLICITAMENTE link de recovery.
    // Links de confirmação de signup também trazem access_token no hash,
    // por isso não devemos redirecionar baseado apenas na presença de access_token.
    const isRecoveryLink =
      hashType === "recovery" ||
      queryType === "recovery" ||
      hash.get("error_code") === "otp_expired";

    if (window.location.pathname === "/" && isRecoveryLink) {
      window.location.replace(`/reset-password${window.location.search}${window.location.hash}`);
      return;
    }

    const isSignupConfirmation = hashType === "signup" || queryType === "signup";
    if (window.location.pathname === "/" && isSignupConfirmation) {
      window.location.replace(`/login?email_confirmed=true${window.location.hash}`);
    }
  }, []);

  return null;
};

const App = () => (
  <ErrorBoundary>
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <PasswordRecoveryRedirect />
          <TabTitleManager />

          <AuthProvider>
            <MetricStateCacheProvider>
            <GuidedTourProvider>
            <ManualChatTransitionProvider>
            <Suspense fallback={<PageLoader />}>
              <PartnerTrackingProvider>
              <SEO />
              <PageVisitTracker />
              <Routes>
                <Route path="/" element={<LightThemeWrapper><Index /></LightThemeWrapper>} />
                <Route path="/prospeccao" element={<LightThemeWrapper><Suspense fallback={<PageLoader />}><Prospeccao /></Suspense></LightThemeWrapper>} />

                <Route path="/demonstracao" element={<Suspense fallback={<PageLoader />}><Demonstracao /></Suspense>} />
                
                
                <Route path="/enterprise" element={<LightThemeWrapper><EnterpriseContact /></LightThemeWrapper>} />
                <Route path="/blog" element={<LightThemeWrapper><Suspense fallback={<PageLoader />}><Blog /></Suspense></LightThemeWrapper>} />
                <Route path="/produtos/:slug" element={<LightThemeWrapper><Suspense fallback={<PageLoader />}><ProdutoPage /></Suspense></LightThemeWrapper>} />
                <Route path="/blog/categoria/:categorySlug" element={<LightThemeWrapper><Suspense fallback={<PageLoader />}><Blog /></Suspense></LightThemeWrapper>} />
                <Route path="/blog/:slug" element={<LightThemeWrapper><Suspense fallback={<PageLoader />}><BlogPost /></Suspense></LightThemeWrapper>} />
                <Route path="/login" element={<LightThemeWrapper><Login /></LightThemeWrapper>} />
                <Route path="/signup" element={<LightThemeWrapper><Signup /></LightThemeWrapper>} />
                <Route path="/signup/escolher-plano" element={<LightThemeWrapper><SignupChoosePlan /></LightThemeWrapper>} />
                <Route path="/signup/cartao-trial" element={<LightThemeWrapper><SignupWithCard /></LightThemeWrapper>} />
                <Route path="/forgot-password" element={<LightThemeWrapper><ForgotPassword /></LightThemeWrapper>} />
                <Route path="/reset-password" element={<LightThemeWrapper><ResetPassword /></LightThemeWrapper>} />
                <Route path="/terms" element={<LightThemeWrapper><Terms /></LightThemeWrapper>} />
                <Route path="/privacy" element={<LightThemeWrapper><Privacy /></LightThemeWrapper>} />
                <Route path="/avaliacao/:token" element={<LightThemeWrapper><SupportRating /></LightThemeWrapper>} />
                <Route path="/descadastro" element={<LightThemeWrapper><Descadastro /></LightThemeWrapper>} />
                <Route path="/refund-policy" element={<LightThemeWrapper><RefundPolicy /></LightThemeWrapper>} />
                <Route path="/seguranca-faq" element={<LightThemeWrapper><SecurityFAQ /></LightThemeWrapper>} />
                <Route path="/diretrizes-de-envio" element={<LightThemeWrapper><SendingGuidelines /></LightThemeWrapper>} />
                <Route path="/c/:slug" element={<Suspense fallback={<PageLoader />}><ChatWebPublic /></Suspense>} />
                <Route path="/form/:slug" element={<LightThemeWrapper><PublicForm /></LightThemeWrapper>} />
                <Route path="/r/:slug" element={<LightThemeWrapper><Suspense fallback={<PageLoader />}><TrackedLinkRedirect /></Suspense></LightThemeWrapper>} />
                <Route path="/ajuda" element={<LightThemeWrapper><HelpCenter /></LightThemeWrapper>} />
                <Route path="/ajuda/faq" element={<LightThemeWrapper><HelpCenterFAQ /></LightThemeWrapper>} />
                <Route path="/aprenda" element={<LightThemeWrapper><AprendaHome /></LightThemeWrapper>} />
                <Route path="/aprenda/:moduleSlug" element={<LightThemeWrapper><AprendaModule /></LightThemeWrapper>} />
                <Route path="/aprenda/:moduleSlug/:lessonSlug" element={<LightThemeWrapper><AprendaLesson /></LightThemeWrapper>} />
                <Route path="/tour-completo" element={<LightThemeWrapper><TourCompleto /></LightThemeWrapper>} />
                <Route path="/tour-guiado" element={<DashboardThemeProvider><Suspense fallback={<PageLoader />}><TourGuiado /></Suspense></DashboardThemeProvider>} />
                <Route path="/upgrade" element={<LightThemeWrapper><Upgrade /></LightThemeWrapper>} />
                <Route path="/upgrade-promo" element={<LightThemeWrapper><UpgradePromo /></LightThemeWrapper>} />
                <Route path="/trial-expired" element={<ProtectedRoute><TrialExpired /></ProtectedRoute>} />
                <Route path="/checkout-success" element={<LightThemeWrapper><CheckoutSuccess /></LightThemeWrapper>} />
                <Route path="/checkout-failed" element={<LightThemeWrapper><CheckoutFailed /></LightThemeWrapper>} />
                <Route path="/checkout-pix" element={<LightThemeWrapper><CheckoutPix /></LightThemeWrapper>} />
                <Route path="/checkout-card" element={<LightThemeWrapper><CheckoutCard /></LightThemeWrapper>} />
                <Route path="/renewal-success" element={<LightThemeWrapper><RenewalSuccess /></LightThemeWrapper>} />
                <Route path="/minha-assinatura" element={<DashboardThemeProvider><Suspense fallback={<PageLoader />}><ManageSubscription /></Suspense></DashboardThemeProvider>} />
                <Route path="/contato" element={<LightThemeWrapper><Contact /></LightThemeWrapper>} />
               <Route path="/profile" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><Profile /></Suspense></ProtectedRoute>} />
               <Route path="/usuarios" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><Users /></Suspense></ProtectedRoute>} />
               <Route path="/sugestoes" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><Suggestions /></Suspense></ProtectedRoute>} />
               <Route path="/acesso-negado" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><AccessDenied /></Suspense></ProtectedRoute>} />
                <Route path="/d7x9k2m4-meta-review" element={<LightThemeWrapper><MetaAppDocumentation /></LightThemeWrapper>} />
                <Route path="/onboarding" element={<LightThemeWrapper><Suspense fallback={<PageLoader />}><Onboarding /></Suspense></LightThemeWrapper>} />
                <Route path="/dashboard" element={<ProtectedRoute><MainDashboard /></ProtectedRoute>} />
                <Route path="/reports/prospeccao" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
                <Route path="/prospeccao" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/oportunidades" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/oportunidades/web" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><ProspeccaoWeb /></Suspense></ProtectedRoute>} />
                <Route path="/oportunidades/gestao" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><OpportunitiesManagement /></Suspense></ProtectedRoute>} />
                <Route path="/oportunidades/agentes" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><SDRInteligente /></Suspense></ProtectedRoute>} />
                <Route path="/oportunidades/agentes/novo" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><SDRWizardPage /></Suspense></ProtectedRoute>} />
                <Route path="/oportunidades/agentes/:id/editar" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><SDRWizardPage /></Suspense></ProtectedRoute>} />
                <Route path="/oportunidades/sdr" element={<SdrLegacyRedirect />} />
                <Route path="/oportunidades/sdr/novo" element={<Navigate to="/oportunidades/agentes/novo" replace />} />
                <Route path="/oportunidades/sdr/:id/editar" element={<SdrLegacyRedirect />} />
                <Route path="/whatsapp" element={<Navigate to="/meta-campaigns" replace />} />
                <Route path="/whatsapp/reports" element={<Navigate to="/dashboard" replace />} />
                <Route path="/meta-campaigns" element={<ProtectedRoute><MetaCampaigns /></ProtectedRoute>} />
                <Route path="/meta-api-guide" element={<ProtectedRoute><MetaApiGuide /></ProtectedRoute>} />
                <Route path="/crm" element={<ProtectedRoute><CRM /></ProtectedRoute>} />
                <Route path="/crm/vendas" element={<ProtectedRoute><CRMSales /></ProtectedRoute>} />
                <Route path="/crm/vendas/renovacao" element={<ProtectedRoute><CRMRenewalSettings /></ProtectedRoute>} />
                <Route path="/projects" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><ProjectsPage /></Suspense></ProtectedRoute>} />
                <Route path="/projects/new" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><ProjectsPage /></Suspense></ProtectedRoute>} />
                <Route path="/projects/:id" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><ProjectDetail /></Suspense></ProtectedRoute>} />
                <Route path="/agenda" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><Agenda /></Suspense></ProtectedRoute>} />
                <Route path="/agenda/lembretes" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><AgendaEmailSettings /></Suspense></ProtectedRoute>} />
                <Route path="/crm/vendas/compromissos" element={<Navigate to="/agenda/lembretes" replace />} />
                <Route path="/crm/agenda" element={<Navigate to="/agenda" replace />} />
                {/* Página de Inteligência temporariamente desativada — usamos a aba dentro do lead */}
                <Route path="/crm/inteligencia" element={<Navigate to="/crm" replace />} />
                <Route path="/crm/score" element={<Navigate to="/crm" replace />} />
                <Route path="/crm-coming-soon" element={<ProtectedRoute><CRMComingSoon /></ProtectedRoute>} />
                <Route path="/chat" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
                <Route path="/chat/configuracoes" element={<ProtectedRoute><ChatSettings /></ProtectedRoute>} />
                <Route path="/configuracoes/integracoes/wiize-pay" element={<ProtectedRoute><IntegrationWiizePay /></ProtectedRoute>} />
                <Route path="/configuracoes/integracoes/wiize-pay/callback" element={<ProtectedRoute><WiizePayCallback /></ProtectedRoute>} />
                <Route path="/chat/configuracoes/mensagens-rapidas" element={<ProtectedRoute><ChatQuickReplies /></ProtectedRoute>} />
                <Route path="/chat/configuracoes/resposta-automatica" element={<ProtectedRoute><ChatAutoReply /></ProtectedRoute>} />
                <Route path="/chat/configuracoes/privacidade" element={<ProtectedRoute><ChatPrivacy /></ProtectedRoute>} />
                <Route path="/agents" element={<Navigate to="/dashboard" replace />} />
                <Route path="/agents/reports" element={<Navigate to="/dashboard" replace />} />
                <Route path="/equipe-ia" element={<ProtectedRoute><EquipeEmBreve /></ProtectedRoute>} />
                <Route path="/equipe-ia/*" element={<Navigate to="/equipe-ia" replace />} />
                <Route path="/ai-workforce/*" element={<Navigate to="/equipe-ia" replace />} />
                <Route path="/fluxos" element={<ProtectedRoute><WhatsAppAutomations /></ProtectedRoute>} />
                <Route path="/fluxos/novo" element={<ProtectedRoute><CreateFlowAI /></ProtectedRoute>} />
                <Route path="/fluxos/:id/chatweb" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><ChatWebSettings /></Suspense></ProtectedRoute>} />
                <Route path="/fluxos/:id" element={<ProtectedRoute><WhatsAppFlowEditor /></ProtectedRoute>} />
                <Route path="/consultoria" element={<ProtectedRoute><Consultoria /></ProtectedRoute>} />
                {/* Meta Platforms */}
                <Route path="/forms" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><Forms /></Suspense></ProtectedRoute>} />
                <Route path="/forms/novo" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><FormBuilder /></Suspense></ProtectedRoute>} />
                <Route path="/forms/:id/editar" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><FormBuilder /></Suspense></ProtectedRoute>} />
                <Route path="/forms/:id/analytics" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><FormAnalytics /></Suspense></ProtectedRoute>} />
                <Route path="/forms/:id/respostas" element={<ProtectedRoute><Suspense fallback={<PageLoader />}><FormResponses /></Suspense></ProtectedRoute>} />
                <Route path="/meta" element={<ProtectedRoute><MetaDashboard /></ProtectedRoute>} />
                <Route path="/meta/campanhas" element={<ProtectedRoute><MetaCampanhas /></ProtectedRoute>} />
                <Route path="/meta/templates" element={<ProtectedRoute><MetaWhatsAppTemplates /></ProtectedRoute>} />
                <Route path="/meta/modelos-internos" element={<ProtectedRoute><MetaTemplates /></ProtectedRoute>} />
                <Route path="/meta/numeros" element={<ProtectedRoute><MetaNumeros /></ProtectedRoute>} />
                <Route path="/meta/numeros/comparativo" element={<ProtectedRoute><NumerosComparativo /></ProtectedRoute>} />
                <Route path="/numeros" element={<RedirectKeepQuery to="/meta/numeros" />} />
                <Route path="/numeros/comparativo" element={<RedirectKeepQuery to="/meta/numeros/comparativo" />} />
                <Route path="/meta/guia-conexao" element={<MetaConnectGuide />} />
                
                <Route path="/meta/configuracoes" element={<ProtectedRoute><MetaConfiguracoes /></ProtectedRoute>} />
                <Route path="/cancellation-feedback" element={<ProtectedRoute><CancellationFeedback /></ProtectedRoute>} />
                <Route path="/thank-you" element={<LightThemeWrapper><ThankYou /></LightThemeWrapper>} />
                <Route path="/shared-report/:token" element={<LightThemeWrapper><SharedReport /></LightThemeWrapper>} />

                {/* Admin Layout with nested routes */}
                <Route
                  path="/admin"
                  element={<ProtectedRoute requireAdmin><AdminLayout /></ProtectedRoute>}
                >
                  <Route index element={<AdminDashboard />} />
                  <Route path="legacy" element={<Admin />} />
                  {/* Painel Executivo - KPIs e Alertas integrados ao dashboard */}
                  <Route path="relatorios" element={<AdminRelatorios />} />
                  {/* Receita */}
                  <Route path="pix-billing" element={<AdminPixBilling />} />
                  
                  <Route path="assinaturas" element={<AdminAssinaturas />} />
                  <Route path="wiize-api" element={<AdminWiizeApi />} />
                  <Route path="mrr-audit" element={<AdminMrrAudit />} />
                  <Route path="churn" element={<AdminChurn />} />
                  <Route path="forecast" element={<AdminForecast />} />
                  {/* Produto */}
                  <Route path="usuarios" element={<AdminUsuarios />} />
                  <Route path="usuarios/:userId" element={<AdminUserDetail />} />
                  <Route path="trials" element={<AdminTrials />} />
                  <Route path="ativacao" element={<AdminAtivacao />} />
                  <Route path="retencao" element={<AdminRetencao />} />
                  
                  {/* IA */}
                  <Route path="ia/agentes" element={<AdminIAAgentes />} />
                  <Route path="ia/performance" element={<AdminIAPerformance />} />
                  <Route path="ia/custos" element={<AdminIACustos />} />
                  {/* Operações */}
                  <Route path="operacoes/apis" element={<AdminAPIs />} />
                  <Route path="operacoes/proxies" element={<AdminProxies />} />
                  <Route path="operacoes/webhooks" element={<AdminWebhooks />} />
                  {/* Growth */}
                  <Route path="growth-intel" element={<AdminGrowthIntelligence />} />
                  <Route path="oportunidades-upgrade" element={<AdminOportunidadesUpgrade />} />
                  <Route path="email-tests" element={<AdminEmailTests />} />
                  <Route path="user-scoring" element={<AdminUserScoring />} />
                  <Route path="trial-email-flow" element={<AdminTrialEmailFlow />} />
                  
                  {/* Admin */}
                  <Route path="announcements" element={<AdminAnnouncements />} />
                  <Route path="aprendizado" element={<AdminAprendizado />} />
                  <Route path="termos" element={<AdminTermos />} />
                  <Route path="tags" element={<AdminTracking />} />
                  <Route path="auditoria" element={<AdminAuditoria />} />
                  <Route path="insights" element={<UserInsights />} />
                  <Route path="onboarding" element={<AdminOnboarding />} />
                  {/* Blog — login separado no banco externo */}
                  <Route path="blog/login" element={<AdminBlogLogin />} />
                  <Route element={<BlogAdminGuard />}>
                    <Route path="blog" element={<AdminBlogList />} />
                    <Route path="blog/analytics" element={<AdminBlogAnalytics />} />
                    <Route path="blog/analytics/:id" element={<AdminBlogAnalyticsDetail />} />
                    <Route path="blog/categorias" element={<AdminBlogCategories />} />
                    <Route path="blog/novo" element={<AdminBlogEditor />} />
                    <Route path="blog/:id" element={<AdminBlogEditor />} />
                  </Route>
                  {/* Suporte */}
                  <Route path="suporte/tickets" element={<AdminSupportTickets />} />
                  <Route path="suporte/mind-ia" element={<AdminSupportMindIA />} />
                  <Route path="suporte/faqs" element={<AdminSupportFAQs />} />
                  <Route path="sugestoes" element={<AdminSuggestions />} />
                  <Route path="suporte/inteligencia" element={<AdminSupportIntelligence />} />
                  {/* Partners */}
                  <Route path="partners" element={<AdminPartnersDashboard />} />
                  <Route path="partners/parceiros" element={<AdminPartnersList />} />
                  <Route path="partners/parceiros/:id" element={<AdminPartnerDetail />} />
                  <Route path="partners/leads" element={<AdminPartnersLeads />} />
                  <Route path="partners/vendas" element={<AdminPartnersSales />} />
                  <Route path="partners/saques" element={<AdminPartnersWithdrawals />} />
                  <Route path="partners/pagamentos" element={<AdminPartnersPayouts />} />
                  <Route path="partners/configuracoes" element={<AdminPartnersSettings />} />
                  <Route path="partners/rankings" element={<AdminPartnersRankings />} />
                  <Route path="partners/candidaturas" element={<AdminPartnersApplications />} />
                  <Route path="partners/materiais" element={<AdminPartnersMaterials />} />
                  <Route path="partners/metas" element={<AdminPartnersGoals />} />
                  <Route path="partners/links" element={<AdminPartnersLinks />} />
                  <Route path="partners/influenciadores" element={<AdminInfluencerProspecting />} />
                  <Route path="partners/abordagem" element={<AdminInfluencerOutreach />} />
                </Route>

                {/* Integration Layer — ADMIN ONLY. Rota pública /integration/* removida.
                    Duplo gate: ProtectedRoute requireAdmin (sessão + is_current_user_admin RPC). */}
                <Route
                  path="/admin/integration"
                  element={<ProtectedRoute requireAdmin><IntegrationLayout /></ProtectedRoute>}
                >
                  <Route index element={<IntegrationOverview />} />
                  <Route path="developer-center" element={<IntegrationDeveloperCenter />} />
                  <Route path="hmac" element={<IntegrationHmacGuide />} />
                  <Route path="ai-guide" element={<IntegrationAiGuide />} />
                  <Route path="providers" element={<IntegrationProviders />} />
                  <Route path="registry" element={<IntegrationRegistry />} />
                  <Route path="endpoints" element={<IntegrationEndpoints />} />
                  <Route path="filters" element={<IntegrationFilters />} />
                  <Route path="errors" element={<IntegrationErrors />} />
                  <Route path="security" element={<IntegrationSecurity />} />
                  <Route path="rate-limits" element={<IntegrationRateLimits />} />
                  <Route path="audit" element={<IntegrationAudit />} />
                  <Route path="playground" element={<IntegrationPlayground />} />
                  <Route path="changelog" element={<IntegrationChangelog />} />
                </Route>
                {/* Redirect legado /integration/* → /admin/integration/* (mantém links antigos válidos) */}
                <Route path="/integration" element={<Navigate to="/admin/integration" replace />} />
                <Route path="/integration/*" element={<Navigate to="/admin/integration" replace />} />


                {/* Portal do Parceiro */}
                <Route path="/parceiros" element={<LightThemeWrapper><PartnersLanding /></LightThemeWrapper>} />
                <Route path="/partners/apply" element={<LightThemeWrapper><PartnersApply /></LightThemeWrapper>} />
                <Route path="/wiize-partners/candidatura" element={<LightThemeWrapper><PartnersApply /></LightThemeWrapper>} />
                <Route path="/partners/terms" element={<LightThemeWrapper><PartnersTerms /></LightThemeWrapper>} />
                <Route path="/parceiros/termos" element={<LightThemeWrapper><PartnersTerms /></LightThemeWrapper>} />
                <Route path="/parceiros/verificar" element={<LightThemeWrapper><PartnerVerification /></LightThemeWrapper>} />
                <Route path="/partners/verify" element={<LightThemeWrapper><PartnerVerification /></LightThemeWrapper>} />
                <Route path="/partners/login" element={<LightThemeWrapper><PartnerLogin /></LightThemeWrapper>} />
                <Route path="/r/:slug" element={<LightThemeWrapper><PartnerSlugRedirect /></LightThemeWrapper>} />
                <Route path="/go/:slug" element={<LightThemeWrapper><PartnerSlugRedirect /></LightThemeWrapper>} />
                <Route path="/partners" element={<LightThemeWrapper><PartnerLayout /></LightThemeWrapper>}>
                  <Route index element={<PartnerDashboard />} />
                  <Route path="leads" element={<PartnerLeads />} />
                  <Route path="links" element={<PartnerLinks />} />

                  <Route path="comissoes" element={<PartnerCommissions />} />
                  <Route path="saques" element={<PartnerWithdrawals />} />
                  <Route path="materiais" element={<PartnerMaterials />} />
                  <Route path="metas" element={<PartnerGoals />} />
                  <Route path="niveis" element={<PartnerLevels />} />
                  <Route path="ranking" element={<Navigate to="/partners/metas" replace />} />
                  <Route path="dados-bancarios" element={<PartnerBankAccount />} />
                  <Route path="banco" element={<PartnerBankAccount />} />
                </Route>

                {/* Wiize API */}
                <Route path="/api" element={<LightThemeWrapper><ApiLanding /></LightThemeWrapper>} />
                <Route path="/api/login" element={<LightThemeWrapper><ApiLogin /></LightThemeWrapper>} />
                <Route path="/api" element={<WiizeApiLayout />}>
                  <Route path="dashboard" element={<ApiDashboard />} />
                  <Route path="keys" element={<ApiKeys />} />
                  <Route path="credits" element={<Navigate to="/api/billing" replace />} />
                  <Route path="apis" element={<Navigate to="/api/docs" replace />} />
                  <Route path="apis/prospecting" element={<Navigate to="/api/docs" replace />} />
                  <Route path="usage" element={<ApiUsage />} />
                  <Route path="docs" element={<ApiDocs />} />
                  <Route path="billing" element={<ApiBilling />} />
                  <Route path="settings" element={<ApiSettings />} />
                </Route>

                <Route path="/404" element={<LightThemeWrapper><NotFound /></LightThemeWrapper>} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<LightThemeWrapper><NotFound /></LightThemeWrapper>} />
              </Routes>
              </PartnerTrackingProvider>
            </Suspense>
            {/* Aviso de cookies: monta junto com o site (LGPD, sem atraso). */}
            <Suspense fallback={null}>
              <CookieConsent />
            </Suspense>
            {/* Demais overlays globais: montam depois do primeiro paint (idle) e em
                chunks próprios — não competem com o conteúdo crítico. */}
            <AfterPaint>
              <Suspense fallback={null}>
                <ActivationChecklist />
                <TrackingTags />
                <GuidedTour />
              </Suspense>
            </AfterPaint>


            </ManualChatTransitionProvider>
            </GuidedTourProvider>
            </MetricStateCacheProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
  </ErrorBoundary>
);

export default App;
