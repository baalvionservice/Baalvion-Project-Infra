import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, StaticRouter, Routes, Route, Navigate } from "react-router";
import { ThemeProvider } from "@/components/ThemeProvider";
import { EnterpriseProvider } from "@/contexts/EnterpriseContext";
import { OrgProvider } from "@/contexts/OrgContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { HelmetProvider } from "react-helmet-async";

// Layouts
import { PublicLayout } from "@/components/layout/PublicLayout";
import { AppLayout } from "@/components/layout/AppLayout";
import AdminLayout from "@/pages/admin/AdminLayout";

// Public Pages
import HomePage from "@/pages/HomePage";
import PricingPage from "@/pages/public/PricingPage";
import StatusPage from "@/pages/public/StatusPage";
import AuthPage from "@/pages/public/AuthPage";
import SsoCallback from "@/pages/public/SsoCallback";
import AcceptInvitePage from "@/pages/public/AcceptInvitePage";
import ForgotPasswordPage from "@/pages/public/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/public/ResetPasswordPage";
import CaseStudiesPage from "@/pages/public/CaseStudiesPage";
import CalculatorPage from "@/pages/public/CalculatorPage";
import DocsPage from "@/pages/public/DocsPage";
import ResidentialProxiesPage from "@/pages/public/ResidentialProxiesPage";
import MobileProxiesPage from "@/pages/public/MobileProxiesPage";
import DatacenterProxiesPage from "@/pages/public/DatacenterProxiesPage";
import AboutPage from "@/pages/public/AboutPage";
import PrivacyPolicyPage from "@/pages/public/PrivacyPolicyPage";
import AcceptableUsePolicyPage from "@/pages/public/AcceptableUsePolicyPage";
import RefundPolicyPage from "@/pages/public/RefundPolicyPage";
import ShippingPolicyPage from "@/pages/public/ShippingPolicyPage";
import GrievancePage from "@/pages/public/GrievancePage";
import PaymentsPage from "@/pages/public/PaymentsPage";
import TermsOfServicePage from "@/pages/public/TermsOfServicePage";
import ContactPage from "@/pages/public/ContactPage";
import SecurityPage from "@/pages/public/SecurityPage";
import SLAPage from "@/pages/public/SLAPage";
import CompliancePage from "@/pages/public/CompliancePage";
import TransparencyPage from "@/pages/public/TransparencyPage";
import EnterprisePage from "@/pages/public/EnterprisePage";
import BookDemoPage from "@/pages/public/BookDemoPage";
import IntegrationsPage from "@/pages/public/IntegrationsPage";
import ProxyComparisonPage from "@/pages/public/ProxyComparisonPage";
import InfrastructurePage from "@/pages/public/InfrastructurePage";

// App Pages
import Dashboard from "@/pages/app/Dashboard";
import ProxyManagement from "@/pages/app/ProxyManagement";
import PresetsProfiles from "@/pages/app/PresetsProfiles";
import SubUsers from "@/pages/app/SubUsers";
import Billing from "@/pages/app/Billing";
import BillingCheckout from "@/pages/app/BillingCheckout";
import BillingMethods from "@/pages/app/BillingMethods";
import BillingHistory from "@/pages/app/BillingHistory";
import BillingSubscription from "@/pages/app/BillingSubscription";
import ApiKeys from "@/pages/app/ApiKeys";
import Analytics from "@/pages/app/Analytics";
import Settings from "@/pages/app/Settings";
import AuditLogs from "@/pages/app/AuditLogs";
import Compliance from "@/pages/app/Compliance";
import SecurityCenter from "@/pages/app/SecurityCenter";
import ContractManagement from "@/pages/app/ContractManagement";
import SystemAudit from "@/pages/app/SystemAudit";
import AccountSuspended from "@/pages/app/AccountSuspended";
import PaymentRequired from "@/pages/app/PaymentRequired";
import OrganizationOverview from "@/pages/app/OrganizationOverview";
import OrganizationMembers from "@/pages/app/OrganizationMembers";
import OrganizationRoles from "@/pages/app/OrganizationRoles";
import OrganizationBilling from "@/pages/app/OrganizationBilling";
import SupportCenter from "@/pages/app/SupportCenter";
import ProxyTester from "@/pages/app/ProxyTester";
import ProxyAccess from "@/pages/app/ProxyAccess";
import PrivacyCenter from "@/pages/app/PrivacyCenter";
import Enterprise from "@/pages/app/Enterprise";
import DataCenter from "@/pages/app/DataCenter";
import NotificationsPage from "@/pages/app/NotificationsPage";
import NetworkAnalytics from "@/pages/app/NetworkAnalytics";
import Partner from "@/pages/app/Partner";
import Marketplace from "@/pages/app/Marketplace";


// Admin Pages
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminSales from "@/pages/admin/AdminSales";
import AdminCustomers from "@/pages/admin/AdminCustomers";
import AdminAuditLogs from "@/pages/admin/AdminAuditLogs";

// Public extra pages
import CookiePolicyPage from "@/pages/public/CookiePolicyPage";
import ChangelogPage from "@/pages/public/ChangelogPage";
import FAQPage from "@/pages/public/FAQPage";
import BlogPage from "@/pages/public/BlogPage";
import EnterpriseSMBComparisonPage from "@/pages/public/EnterpriseSMBComparisonPage";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import NotFound from "./pages/NotFound";
import ServerError from "./pages/ServerError";
import { useReferralCapture } from "@/hooks/useReferralCapture";

const queryClient = new QueryClient();

// Captures `?ref=` affiliate codes on first load; renders nothing.
const ReferralCapture = () => { useReferralCapture(); return null; };

interface AppProps {
  /** Set only by the build-time renderer, which has no browser history. */
  url?: string;
  helmetContext?: object;
}

const Router = ({ url, children }: { url?: string; children: React.ReactNode }) =>
  url === undefined ? <BrowserRouter>{children}</BrowserRouter> : <StaticRouter location={url}>{children}</StaticRouter>;

const App = ({ url, helmetContext }: AppProps) => (
  <HelmetProvider context={helmetContext}>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark" storageKey="baalvion-ui-theme">
        <AuthProvider>
        <EnterpriseProvider>
          <OrgProvider>
          <TooltipProvider>
            <ErrorBoundary>
            <Toaster />
            <Sonner />
            <Router url={url}>
              <Routes>
                {/* Public Routes */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/status" element={<StatusPage />} />
                  <Route path="/case-studies" element={<CaseStudiesPage />} />
                  <Route path="/calculator" element={<CalculatorPage />} />
                  <Route path="/docs" element={<DocsPage />} />
                  <Route path="/residential" element={<ResidentialProxiesPage />} />
                  <Route path="/mobile" element={<MobileProxiesPage />} />
                  <Route path="/datacenter" element={<DatacenterProxiesPage />} />
                  <Route path="/enterprise" element={<EnterprisePage />} />
                  <Route path="/book-demo" element={<BookDemoPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/privacy" element={<PrivacyPolicyPage />} />
                  <Route path="/aup" element={<AcceptableUsePolicyPage />} />
                  <Route path="/refund" element={<RefundPolicyPage />} />
                  <Route path="/refund-policy" element={<RefundPolicyPage />} />
                  <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
                  <Route path="/grievance" element={<GrievancePage />} />
                  <Route path="/payments" element={<PaymentsPage />} />
                  <Route path="/terms" element={<TermsOfServicePage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/security" element={<SecurityPage />} />
                  <Route path="/sla" element={<SLAPage />} />
                  <Route path="/compliance-info" element={<CompliancePage />} />
                  <Route path="/transparency" element={<TransparencyPage />} />
                  <Route path="/integrations" element={<IntegrationsPage />} />
                  <Route path="/proxy-comparison" element={<ProxyComparisonPage />} />
                  <Route path="/infrastructure" element={<InfrastructurePage />} />
                  <Route path="/cookies" element={<CookiePolicyPage />} />
                  <Route path="/changelog" element={<ChangelogPage />} />
                  <Route path="/faq" element={<FAQPage />} />
                  <Route path="/blog" element={<BlogPage />} />
                  <Route path="/enterprise-vs-smb" element={<EnterpriseSMBComparisonPage />} />
                  <Route path="/login" element={<AuthPage />} />
                  <Route path="/signup" element={<AuthPage />} />
                  <Route path="/accept-invite" element={<AcceptInvitePage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />

                </Route>

                {/* App Routes */}
                <Route path="/app" element={<AppLayout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="dashboard" element={<Dashboard />} />
                  <Route path="proxies" element={<ProxyManagement />} />
                  <Route path="proxy-access" element={<ProxyAccess />} />
                  <Route path="privacy" element={<PrivacyCenter />} />
                  <Route path="enterprise" element={<Enterprise />} />
                  <Route path="presets" element={<PresetsProfiles />} />
                  <Route path="sub-users" element={<SubUsers />} />
                  <Route path="analytics" element={<Analytics />} />
                  <Route path="network-analytics" element={<NetworkAnalytics />} />
                  <Route path="partner" element={<Partner />} />
                  <Route path="marketplace" element={<Marketplace />} />
                  <Route path="billing" element={<Billing />} />
                  <Route path="billing/checkout" element={<BillingCheckout />} />
                  <Route path="billing/methods" element={<BillingMethods />} />
                  <Route path="billing/history" element={<BillingHistory />} />
                  <Route path="billing/subscription" element={<BillingSubscription />} />
                  <Route path="api-keys" element={<ApiKeys />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="audit-logs" element={<AuditLogs />} />
                  <Route path="compliance" element={<Compliance />} />
                  <Route path="security" element={<SecurityCenter />} />
                  <Route path="contract" element={<ContractManagement />} />
                  <Route path="audit" element={<SystemAudit />} />
                  <Route path="account-suspended" element={<AccountSuspended />} />
                  <Route path="payment-required" element={<PaymentRequired />} />
                  <Route path="organization" element={<OrganizationOverview />} />
                  <Route path="organization/members" element={<OrganizationMembers />} />
                  <Route path="organization/roles" element={<OrganizationRoles />} />
                  <Route path="organization/billing" element={<OrganizationBilling />} />
                  <Route path="support" element={<SupportCenter />} />
                  <Route path="tester" element={<ProxyTester />} />
                  <Route path="data" element={<DataCenter />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                </Route>


                {/* Admin Routes */}
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboard />} />
                  <Route path="dashboard" element={<AdminDashboard />} />
                  <Route path="sales" element={<AdminSales />} />
                  <Route path="customers" element={<AdminCustomers />} />
                  <Route path="audit-logs" element={<AdminAuditLogs />} />
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Route>

                <Route path="/auth/sso-callback" element={<SsoCallback />} />
                <Route path="/500" element={<ServerError />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              <ReferralCapture />
            </Router>
            </ErrorBoundary>
          </TooltipProvider>
          </OrgProvider>
        </EnterpriseProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
