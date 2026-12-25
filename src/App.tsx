import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard, Users, Columns3, Calculator, Briefcase, FileText,
  FileSignature, BarChart3, History, CalendarCheck, Settings, Search,
  Bell, LogOut, ChevronDown, ChevronRight, Globe, Menu, X, Calendar,
  Megaphone, DollarSign, ShieldAlert, Link2, Send, BookOpen, ChevronsLeft, ChevronsRight, Sun, Moon
} from 'lucide-react';
import { apiFetch, getToken, setToken, User } from './api';
import { LoginPage } from './components/LoginPage';
import { DashboardView } from './components/DashboardView';
import { LeadsPipelineView } from './components/LeadsPipelineView';
import { LeadRecordModal } from './components/LeadRecordModal';
import { OperationsView } from './components/OperationsView';
import { ReportsScoringView } from './components/ReportsScoringView';
import {
  PointsCalculatorView,
  HrmsView,
  AuditHistoryView,
  SettingsView,
} from './components/GovernanceAndToolsView';
import { AutomationCenterView } from './components/AutomationCenterView';
import {
  AppointmentsView,
  MarketingHubView,
  FinanceView,
  ComplianceView,
  PassportCustodyView,
  EscalationDeskView,
} from './components/DepartmentModulesView';
import { QuickAccessDock, navAccessForRole } from './components/QuickAccessDock';
import { can, scopeOf, type Scope } from './logic/permissions';
import { AttendanceDockTile } from './components/AttendanceDockTile';
import { useAttendanceAndPresence } from './hooks/useAttendanceAndPresence';

function useLiveDateTime() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formattedDate = now.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Dubai',
  });

  const formattedTime = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Dubai',
  });

  return `${formattedDate} • ${formattedTime} GST`;
}

/**
 * Role-scope filtering for global search + alerts (logic only; the
 * search modal and alerts dropdown UI are unchanged). Module access
 * comes from navAccessForRole (single source, see QuickAccessDock);
 * row scope from logic/permissions scopeOf. Roles without the module
 * (e.g. hr/marketing for leads & cases) receive no records at all, so
 * search/alerts cannot leak client PII beyond a role's modules.
 * Server-side enforcement remains the real boundary; this keeps the
 * shell honest against unscoped endpoints.
 */
function recordMatchesScope(record: any, scope: Scope | null, user: User): boolean {
  if (!scope || scope === 'all') return true;
  if (scope === 'own' || scope === 'assigned') {
    const ownerIds = [
      record.assigned_to, record.owner_id, record.assigned_user_id,
      record.case_officer_id, record.documentation_officer_id,
    ].filter((v) => v !== undefined && v !== null);
    if (ownerIds.length > 0) return ownerIds.some((v) => Number(v) === user.id);
    const ownerTitles = [record.assigned_ops_role, record.owner_role, record.sales_owner_role]
      .filter((v) => typeof v === 'string' && v.length > 0);
    if (ownerTitles.length > 0) return ownerTitles.includes(user.role_title);
    return false; // fail closed: no ownership evidence on the record
  }
  if (scope === 'team') {
    const teams = [record.team, record.owner_team, record.assigned_team]
      .filter((v) => typeof v === 'string' && v.length > 0);
    return teams.length === 0 || teams.includes(user.team);
  }
  // scope === 'branch'
  const branches = [record.branch, record.owner_branch]
    .filter((v) => typeof v === 'string' && v.length > 0);
  return branches.length === 0 || branches.includes(user.branch);
}

/** Lead row scope per role (leads are not an ops-matrix module). */
function leadScopeForRole(role: User['role']): Scope | null {
  switch (role) {
    case 'sales_executive':
    case 'telecaller':
    case 'senior_counsellor':
      return 'own';
    case 'sales_manager':
      return 'team';
    case 'reception':
      return 'branch';
    case 'sales_head':
    case 'administrator':
      return 'all';
    default:
      return null;
  }
}

function filterSearchResultsForRole(
  results: { leads: any[]; cases: any[] },
  user: User,
): { leads: any[]; cases: any[] } {
  const access = navAccessForRole(user.role);
  const leadScope = leadScopeForRole(user.role);
  const leads = access.sales && leadScope
    ? (results.leads || []).filter((l) => recordMatchesScope(l, leadScope, user))
    : [];
  const caseScope = scopeOf(user.role, 'cases') ?? 'all'; // administrator: legacy nav reach
  const cases = access.ops && (can(user.role, 'cases', 'view') || user.role === 'administrator')
    ? (results.cases || []).filter((c) => recordMatchesScope(c, caseScope, user))
    : [];
  return { leads, cases };
}

function filterAlertsForRole(alerts: any[], user: User): any[] {
  const access = navAccessForRole(user.role);
  return (alerts || []).filter((a) => {
    if (a.audience_role && a.audience_role !== user.role) return false;
    if (a.leadId || a.lead_id) return access.sales;
    if (a.caseId || a.case_id) return access.ops;
    return true;
  });
}

export function App() {
  const dateTimeLabel = useLiveDateTime();
  const attendance = useAttendanceAndPresence();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('tga-theme') as 'light' | 'dark') || 'light');
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('tga-theme', theme);
  }, [theme]);
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Collapsible sidebar groups
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    sales: true,
    marketing: true,
    ops: true,
    finance: true,
    compliance: true,
    analytics: true,
    system: true,
  });
  const [auditFeedOpen, setAuditFeedOpen] = useState(false);

  // Alerts & Search
  const [alerts, setAlerts] = useState<any[]>([]);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ leads: any[]; cases: any[] }>({ leads: [], cases: [] });

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setToken(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ alerts: any[] }>('/api/alerts')
      .then((r) => setAlerts(filterAlertsForRole(r.alerts || [], user)))
      .catch(() => {});
  }, [user, refreshKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setAlertsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!searchQuery.trim() || !user) {
      setSearchResults({ leads: [], cases: [] });
      return;
    }
    const access = navAccessForRole(user.role);
    if (!access.sales && !access.ops) {
      // No lead/case module for this role (e.g. hr, marketing, finance):
      // do not even query the unscoped search endpoint.
      setSearchResults({ leads: [], cases: [] });
      return;
    }
    const t = setTimeout(() => {
      apiFetch(`/api/search?q=${encodeURIComponent(searchQuery)}`)
        .then((r) => setSearchResults(filterSearchResultsForRole(r, user)))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [searchQuery, user]);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setUser(null);
    setActiveTab('dashboard');
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f172a] text-white text-sm font-medium">
        Loading TGA CRM...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLogin={(u) => { setUser(u); setActiveTab('dashboard'); }} />;
  }

  const isExec = user.role === 'sales_executive';
  const isOps = ['operations_manager', 'documentation_officer', 'case_officer'].includes(user.role);
  // Nav-group visibility: single source (logic/permissions via
  // navAccessForRole), shared with QuickAccessDock. Labels/order/layout
  // unchanged; compliance_officer gains the Migration Operations group
  // (Clients & Cases view) per the permission matrix.
  const navAccess = navAccessForRole(user.role);
  const canViewSales = navAccess.sales;
  const canViewMarketing = navAccess.marketing;
  const canViewOps = navAccess.ops;
  const canViewFinance = navAccess.finance;
  const canViewCompliance = navAccess.compliance;
  const canViewReports = navAccess.reports;
  const canViewAudit = navAccess.audit;
  const canViewSettings = navAccess.settings;

  const toggleGroup = (g: string) => setOpenGroups((prev) => ({ ...prev, [g]: !prev[g] }));

  const tabTitles: Record<string, string> = {
    dashboard: isExec ? 'Personal Sales Desk' : isOps ? 'Operations Console' : `${user.role_title}`,
    leads: 'Leads Directory',
    pipeline: 'Pipeline Kanban',
    calculator: 'Points & Eligibility Calculator',
    appointments: 'Appointments & Calendar',
    'marketing-hub': 'Marketing Hub',
    campaigns: 'Campaigns & Ads',
    broadcasts: 'WhatsApp & Email Broadcasts',
    collaterals: 'Success Stories & Collaterals',
    utms: 'Lead Inflow & UTMs',
    cases: 'Clients & Cases (TMS)',
    documents: 'Document Vault',
    agreements: 'Agreements & E-Sign',
    custody: 'Physical Passport Safe Custody',
    escalations: 'Escalation Desk',
    finance: 'Finance & UAE VAT Invoices',
    compliance: 'Compliance, Licenses & AML',
    reports: 'Reports & Scoring',
    automations: 'Workflow Automations & SLA',
    audit: 'Audit History',
    hrms: 'HRMS, Recruitment & Attendance',
    settings: 'CRM Settings',
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex tga-app-bg text-slate-900">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" />
      )}

      {/* Liquid Glass Sidebar (Full or Mini Pill Rail matching SIDEBARSMALL.jpeg) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 tga-sidebar-glass text-slate-300 flex flex-col shrink-0 transition-all duration-300 ${
          sidebarCollapsed ? 'lg:w-[76px] lg:my-3 lg:ml-3 lg:rounded-[38px] lg:h-[calc(100vh-24px)]' : 'w-64 lg:my-3 lg:ml-3 lg:rounded-[24px] lg:h-[calc(100vh-24px)]'
        } ${sidebarOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand + Collapse Toggle */}
        <div className={`h-16 flex items-center border-b border-white/10 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 flex items-center justify-center text-slate-950 font-extrabold text-sm shadow shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white leading-tight truncate">The Global Axis</div>
                <div className="text-[10px] text-amber-300 font-semibold tracking-wider uppercase truncate">TGA CRM</div>
              </div>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse to Mini Rail'}
            className="hidden lg:flex w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 items-center justify-center text-slate-200 transition cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
          </button>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation: Mini Pill Rail vs Full Sidebar */}
        {sidebarCollapsed ? (
          <nav className="flex-1 overflow-y-auto py-4 flex flex-col items-center gap-2.5">
            <RailIcon active={activeTab === 'dashboard'} icon={<LayoutDashboard className="w-4 h-4" />} title="Dashboard" onClick={() => setActiveTab('dashboard')} />
            {canViewSales && (
              <>
                <RailIcon active={activeTab === 'leads'} icon={<Users className="w-4 h-4" />} title="Leads" onClick={() => setActiveTab('leads')} />
                <RailIcon active={activeTab === 'pipeline'} icon={<Columns3 className="w-4 h-4" />} title="Pipeline Kanban" onClick={() => setActiveTab('pipeline')} />
                <RailIcon active={activeTab === 'calculator'} icon={<Calculator className="w-4 h-4" />} title="Points Calculator" onClick={() => setActiveTab('calculator')} />
                <RailIcon active={activeTab === 'appointments'} icon={<Calendar className="w-4 h-4" />} title="Appointments" onClick={() => setActiveTab('appointments')} />
              </>
            )}
            {canViewMarketing && (
              <RailIcon active={activeTab === 'marketing-hub'} icon={<Megaphone className="w-4 h-4" />} title="Marketing Hub" onClick={() => setActiveTab('marketing-hub')} />
            )}
            {canViewOps && (
              <>
                <RailIcon active={activeTab === 'cases'} icon={<Briefcase className="w-4 h-4" />} title="Cases & TMS" onClick={() => setActiveTab('cases')} />
                <RailIcon active={activeTab === 'documents'} icon={<FileText className="w-4 h-4" />} title="Document Vault" onClick={() => setActiveTab('documents')} />
                <RailIcon active={activeTab === 'custody'} icon={<ShieldAlert className="w-4 h-4" />} title="Passport Custody" onClick={() => setActiveTab('custody')} />
              </>
            )}
            {canViewFinance && (
              <RailIcon active={activeTab === 'finance'} icon={<DollarSign className="w-4 h-4" />} title="Finance & VAT" onClick={() => setActiveTab('finance')} />
            )}
            {canViewReports && (
              <RailIcon active={activeTab === 'reports'} icon={<BarChart3 className="w-4 h-4" />} title="Reports & Scoring" onClick={() => setActiveTab('reports')} />
            )}
            <RailIcon active={activeTab === 'hrms'} icon={<CalendarCheck className="w-4 h-4" />} title="HRMS" onClick={() => setActiveTab('hrms')} />
          </nav>
        ) : (
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4 text-xs">
          <NavItem
            active={activeTab === 'dashboard'}
            icon={<LayoutDashboard className="w-4 h-4" />}
            label="Dashboard"
            onClick={() => { setActiveTab('dashboard'); setSidebarOpen(false); }}
          />

          {/* VISA SALES & INGESTION */}
          {canViewSales && (
            <div>
              <GroupHeader label="VISA SALES & INGESTION" open={openGroups.sales} onClick={() => toggleGroup('sales')} />
              {openGroups.sales && (
                <div className="space-y-1 mt-1">
                  <NavItem active={activeTab === 'leads'} icon={<Users className="w-4 h-4" />} label="Leads" onClick={() => { setActiveTab('leads'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'pipeline'} icon={<Columns3 className="w-4 h-4" />} label="Pipeline Kanban" onClick={() => { setActiveTab('pipeline'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'calculator'} icon={<Calculator className="w-4 h-4" />} label="Points Calculator" onClick={() => { setActiveTab('calculator'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'appointments'} icon={<Calendar className="w-4 h-4" />} label="Appointments" onClick={() => { setActiveTab('appointments'); setSidebarOpen(false); }} />
                </div>
              )}
            </div>
          )}

          {/* MARKETING & GROWTH */}
          {canViewMarketing && (
            <div>
              <GroupHeader label="MARKETING & GROWTH" open={openGroups.marketing} onClick={() => toggleGroup('marketing')} />
              {openGroups.marketing && (
                <div className="space-y-1 mt-1">
                  <NavItem active={activeTab === 'marketing-hub'} icon={<Megaphone className="w-4 h-4" />} label="Marketing Hub" onClick={() => { setActiveTab('marketing-hub'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'campaigns'} icon={<BarChart3 className="w-4 h-4" />} label="Campaigns & Ads" onClick={() => { setActiveTab('campaigns'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'broadcasts'} icon={<Send className="w-4 h-4" />} label="Broadcasts" onClick={() => { setActiveTab('broadcasts'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'collaterals'} icon={<BookOpen className="w-4 h-4" />} label="Collaterals & Guides" onClick={() => { setActiveTab('collaterals'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'utms'} icon={<Link2 className="w-4 h-4" />} label="Lead Inflow & UTMs" onClick={() => { setActiveTab('utms'); setSidebarOpen(false); }} />
                </div>
              )}
            </div>
          )}

          {/* MIGRATION OPERATIONS */}
          {canViewOps && (
            <div>
              <GroupHeader label="MIGRATION OPERATIONS" open={openGroups.ops} onClick={() => toggleGroup('ops')} />
              {openGroups.ops && (
                <div className="space-y-1 mt-1">
                  <NavItem active={activeTab === 'cases'} icon={<Briefcase className="w-4 h-4" />} label="Clients & Cases (TMS)" onClick={() => { setActiveTab('cases'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'documents'} icon={<FileText className="w-4 h-4" />} label="Document Vault" onClick={() => { setActiveTab('documents'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'agreements'} icon={<FileSignature className="w-4 h-4" />} label="Agreements" onClick={() => { setActiveTab('agreements'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'custody'} icon={<ShieldAlert className="w-4 h-4" />} label="Passport Safe Custody" onClick={() => { setActiveTab('custody'); setSidebarOpen(false); }} />
                  <NavItem active={activeTab === 'escalations'} icon={<ShieldAlert className="w-4 h-4" />} label="Escalation Desk" onClick={() => { setActiveTab('escalations'); setSidebarOpen(false); }} />
                </div>
              )}
            </div>
          )}

          {/* FINANCE & INVOICES */}
          {canViewFinance && (
            <div>
              <GroupHeader label="FINANCE & INVOICES" open={openGroups.finance} onClick={() => toggleGroup('finance')} />
              {openGroups.finance && (
                <div className="space-y-1 mt-1">
                  <NavItem active={activeTab === 'finance'} icon={<DollarSign className="w-4 h-4" />} label="Finance & VAT Invoices" onClick={() => { setActiveTab('finance'); setSidebarOpen(false); }} />
                </div>
              )}
            </div>
          )}

          {/* COMPLIANCE & LEGAL */}
          {canViewCompliance && (
            <div>
              <GroupHeader label="COMPLIANCE & LEGAL" open={openGroups.compliance} onClick={() => toggleGroup('compliance')} />
              {openGroups.compliance && (
                <div className="space-y-1 mt-1">
                  <NavItem active={activeTab === 'compliance'} icon={<ShieldAlert className="w-4 h-4" />} label="Licenses, AML & PDPL" onClick={() => { setActiveTab('compliance'); setSidebarOpen(false); }} />
                </div>
              )}
            </div>
          )}

          {/* ANALYTICS & GOVERNANCE */}
          {(canViewReports || canViewAudit) && (
            <div>
              <GroupHeader label="ANALYTICS & AUDIT" open={openGroups.analytics} onClick={() => toggleGroup('analytics')} />
              {openGroups.analytics && (
                <div className="space-y-1 mt-1">
                  {canViewReports && (
                    <NavItem active={activeTab === 'reports'} icon={<BarChart3 className="w-4 h-4" />} label="Reports & Scoring" onClick={() => { setActiveTab('reports'); setSidebarOpen(false); }} />
                  )}
                  {canViewAudit && (
                    <NavItem active={activeTab === 'automations'} icon={<Settings className="w-4 h-4" />} label="Automations & SLA" onClick={() => { setActiveTab('automations'); setSidebarOpen(false); }} />
                  )}
                  {canViewAudit && (
                    <NavItem active={activeTab === 'audit'} icon={<History className="w-4 h-4" />} label="Audit History" onClick={() => { setActiveTab('audit'); setSidebarOpen(false); }} />
                  )}
                </div>
              )}
            </div>
          )}

          {/* WORKFORCE & SYSTEM */}
          <div>
            <GroupHeader label="WORKFORCE & SYSTEM" open={openGroups.system} onClick={() => toggleGroup('system')} />
            {openGroups.system && (
              <div className="space-y-1 mt-1">
                <NavItem active={activeTab === 'hrms'} icon={<CalendarCheck className="w-4 h-4" />} label="HRMS & Attendance" onClick={() => { setActiveTab('hrms'); setSidebarOpen(false); }} />
                {canViewSettings && (
                  <NavItem active={activeTab === 'settings'} icon={<Settings className="w-4 h-4" />} label="CRM Settings" onClick={() => { setActiveTab('settings'); setSidebarOpen(false); }} />
                )}
              </div>
            )}
          </div>
        </nav>
        )}

        {/* Bottom Role Card (No personal names!) */}
        <div className={`p-3 border-t border-white/10 bg-slate-950/30 ${sidebarCollapsed ? 'rounded-b-[38px] flex justify-center' : 'rounded-b-[24px]'}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0 shadow">
                {user.avatar_code}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{user.role_title}</div>
                  <div className="text-[10px] text-slate-400 truncate">{user.team} • {user.branch}</div>
                </div>
              )}
            </div>
            {!sidebarCollapsed && (
              <button
                onClick={handleLogout}
                title="Sign Out"
                className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Right Column: Pinned Top Bar + Smoothly Scrolling Middle Body */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar (Frosted Glass, 3-Slot Grid) */}
        <header className="tga-topbar-unified shrink-0 bg-white/75 backdrop-blur-xl border-b border-white/60 shadow-sm px-4 sm:px-6 py-2.5 flex flex-wrap md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3 z-20">
          <div className="flex items-center gap-2.5 justify-self-start">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-1.5 rounded-full hover:bg-slate-100">
              <Menu className="w-5 h-5 text-slate-700" />
            </button>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-[#14294b]">
              TGA CRM Dashboard
            </h1>
          </div>

          <div className="justify-self-center order-last md:order-none w-full md:w-auto flex justify-center" aria-live="polite">
            <span className="inline-flex items-center rounded-full bg-white/90 border border-slate-200/80 shadow-sm px-4 py-1.5 text-xs font-semibold text-slate-800 tabular-nums whitespace-nowrap">
              {dateTimeLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5 justify-self-end">
            {/* Global Search Trigger (Liquid Glass Pill) */}
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden sm:flex items-center gap-2 rounded-full border border-white/80 bg-white/75 backdrop-blur-md hover:bg-white px-3.5 py-1.5 text-xs text-slate-600 w-56 justify-between shadow-sm transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5"><Search className="w-3.5 h-3.5" /> Search CRM...</span>
              <kbd className="rounded-full bg-slate-100/80 border border-slate-200 px-2 py-0.5 text-[10px] font-mono">Ctrl+K</kbd>
            </button>

            {/* Alerts Bell */}
            <div className="relative">
              <button
                onClick={() => setAlertsOpen((v) => !v)}
                className="relative rounded-full border border-slate-200/80 bg-white/90 hover:bg-white p-2 text-slate-600 shadow-sm transition cursor-pointer"
                aria-label="CRM Alerts"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {alerts.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 shadow-xl p-3 z-40">
                  <div className="text-xs font-bold text-slate-900 mb-2">CRM Alerts & Reminders ({alerts.length})</div>
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {alerts.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">All caught up!</p>
                    ) : (
                      alerts.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => {
                            if (a.leadId && canViewSales) setSelectedLeadId(a.leadId);
                            setAlertsOpen(false);
                          }}
                          className="w-full text-left rounded-xl border border-slate-100 hover:bg-slate-50 p-2.5 text-xs"
                        >
                          <div className={`font-bold ${a.severity === 'critical' ? 'text-rose-700' : a.severity === 'warning' ? 'text-amber-700' : 'text-blue-700'}`}>
                            {a.title}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{a.detail}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Light / Dark Mode Switch */}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title="Toggle Light / Dark Mode"
              aria-label="Toggle Light and Dark Mode"
              className="rounded-full border border-slate-200/80 bg-white/90 hover:bg-white p-2 text-slate-700 shadow-sm transition cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-500" />}
            </button>

            {/* Profile Avatar Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 hover:bg-white pl-1 pr-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm transition cursor-pointer"
              >
                <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center text-[10px] font-extrabold">
                  {user.avatar_code}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-slate-200 shadow-xl p-2 z-40 text-xs">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <div className="font-bold text-slate-900">{user.role_title}</div>
                    <div className="text-[11px] text-slate-500">{user.team} • {user.branch}</div>
                    <div className="text-[10px] font-mono text-amber-700 mt-0.5">{dateTimeLabel}</div>
                  </div>
                  <button
                    onClick={() => { setActiveTab('hrms'); setProfileOpen(false); }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-medium text-slate-700"
                  >
                    Attendance &amp; Shift ({attendance.currentShiftState})
                  </button>
                  {canViewSettings && (
                    <button
                      onClick={() => { setActiveTab('settings'); setProfileOpen(false); }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 font-medium text-slate-700"
                    >
                      CRM Settings
                    </button>
                  )}
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-rose-50 font-semibold text-rose-600 flex items-center justify-between"
                  >
                    <span>Sign Out</span>
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Pinned Command Dock + Compact Attendance & 15m Idle Strip */}
        <div className="shrink-0 px-4 sm:px-6 pt-3 pb-1 flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 flex justify-start min-w-0">
            <QuickAccessDock
              activeTab={activeTab}
              user={user}
              onNavigate={(t) => setActiveTab(t)}
              onOpenSearch={() => setSearchOpen(true)}
            />
          </div>
          <AttendanceDockTile
            presence={attendance.presence}
            currentShiftState={attendance.currentShiftState}
            lastActiveAt={attendance.lastActiveAt}
            onAction={attendance.recordAttendance}
            onResumePresence={attendance.markActivity}
          />
        </div>

        {/* Independent Smooth-Scrolling Middle Body */}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden scroll-smooth p-4 sm:p-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              user={user}
              onNavigate={(t) => setActiveTab(t)}
              onSelectLead={(id) => setSelectedLeadId(id)}
            />
          )}
          {(activeTab === 'leads' || activeTab === 'pipeline') && canViewSales && (
            <LeadsPipelineView
              user={user}
              initialMode={activeTab === 'leads' ? 'list' : 'kanban'}
              onSelectLead={(id) => setSelectedLeadId(id)}
              refreshKey={refreshKey}
            />
          )}
          {activeTab === 'calculator' && canViewSales && <PointsCalculatorView />}
          {activeTab === 'appointments' && canViewSales && <AppointmentsView />}
          {activeTab === 'marketing-hub' && canViewMarketing && <MarketingHubView initialSub="hub" />}
          {activeTab === 'campaigns' && canViewMarketing && <MarketingHubView initialSub="campaigns" />}
          {activeTab === 'broadcasts' && canViewMarketing && <MarketingHubView initialSub="broadcasts" />}
          {activeTab === 'collaterals' && canViewMarketing && <MarketingHubView initialSub="collaterals" />}
          {activeTab === 'utms' && canViewMarketing && <MarketingHubView initialSub="utms" />}
          {(activeTab === 'cases' || activeTab === 'documents' || activeTab === 'agreements') && canViewOps && (
            <OperationsView initialTab={activeTab} user={user} />
          )}
          {activeTab === 'custody' && canViewOps && <PassportCustodyView />}
          {activeTab === 'escalations' && canViewOps && <EscalationDeskView />}
          {activeTab === 'finance' && canViewFinance && <FinanceView />}
          {activeTab === 'compliance' && canViewCompliance && <ComplianceView />}
          {activeTab === 'reports' && canViewReports && <ReportsScoringView />}
          {activeTab === 'automations' && canViewAudit && <AutomationCenterView />}
          {activeTab === 'audit' && canViewAudit && <AuditHistoryView />}
          {activeTab === 'hrms' && <HrmsView />}
          {activeTab === 'settings' && canViewSettings && <SettingsView user={user} />}
        </main>

        {/* Bottom Passive View Audit Feed Bar */}
        <footer className="bg-white/80 backdrop-blur-xl border-t border-white/60 px-6 py-2 text-[11px] text-slate-500">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="font-semibold text-slate-700">Passive View Audit Feed</span>
              <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 font-semibold">{alerts.length} active alerts</span>
            </div>
            {canViewAudit ? (
              <button onClick={() => setAuditFeedOpen((v) => !v)} className="text-slate-600 hover:text-slate-900 font-semibold">
                {auditFeedOpen ? 'Click to collapse ▼' : 'Click to expand activity timeline ▲'}
              </button>
            ) : (
              <div>The Global Axis 247 Immigration Services</div>
            )}
          </div>
          {auditFeedOpen && canViewAudit && (
            <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="rounded-lg bg-slate-50 p-2"><strong>{user.role_title}</strong> • Active session in {activeTab}</div>
              <div className="rounded-lg bg-slate-50 p-2">RBAC & Audit logging active • 12 Job Roles enabled</div>
              <button onClick={() => { setActiveTab('audit'); setAuditFeedOpen(false); }} className="rounded-lg bg-blue-50 text-blue-700 font-semibold p-2 text-left hover:bg-blue-100">
                Open Full Audit History →
              </button>
            </div>
          )}
        </footer>
      </div>

      {/* 3-Zone Lead Record Modal */}
      {selectedLeadId !== null && (
        <LeadRecordModal
          leadId={selectedLeadId}
          user={user}
          onClose={() => setSelectedLeadId(null)}
          onUpdated={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {/* Global Command Search Modal (Ctrl+K) */}
      {searchOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 backdrop-blur-sm pt-20 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search leads, cases, destinations, emails..."
                className="flex-1 text-sm focus:outline-none"
              />
              <button onClick={() => setSearchOpen(false)} className="text-xs text-slate-400 hover:text-slate-700">Esc</button>
            </div>
            <div className="max-h-80 overflow-y-auto p-3 space-y-2 text-xs">
              {searchResults.leads.map((l) => (
                <button
                  key={`l-${l.id}`}
                  onClick={() => { setSelectedLeadId(l.id); setSearchOpen(false); }}
                  className="w-full text-left flex items-center justify-between rounded-xl hover:bg-blue-50 p-2.5"
                >
                  <div>
                    <div className="font-bold text-slate-900">{l.applicant_name} ({l.lead_code})</div>
                    <div className="text-[11px] text-slate-500">{l.intended_destination || 'TBD'} • {l.email || l.phone}</div>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold">{l.pipeline_stage}</span>
                </button>
              ))}
              {searchResults.cases.map((c) => (
                <button
                  key={`c-${c.id}`}
                  onClick={() => { setActiveTab('cases'); setSearchOpen(false); }}
                  className="w-full text-left flex items-center justify-between rounded-xl hover:bg-indigo-50 p-2.5"
                >
                  <div>
                    <div className="font-bold text-slate-900">{c.client_name} ({c.case_code})</div>
                    <div className="text-[11px] text-slate-500">{c.visa_category} • {c.destination}</div>
                  </div>
                  <span className="rounded-full bg-indigo-100 text-indigo-700 px-2 py-0.5 text-[10px] font-semibold">{c.status}</span>
                </button>
              ))}
              {searchQuery && searchResults.leads.length === 0 && searchResults.cases.length === 0 && (
                <p className="text-center text-slate-400 py-6">No matching records found.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const RailIcon: React.FC<{ active: boolean; icon: React.ReactNode; title: string; onClick: () => void }> = ({
  active, icon, title, onClick
}) => (
  <button
    onClick={onClick}
    title={title}
    className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer ${
      active
        ? 'bg-white text-slate-900 shadow-[0_8px_20px_rgba(255,255,255,0.35)] scale-105'
        : 'text-slate-300 hover:bg-white/15 hover:text-white'
    }`}
  >
    {icon}
  </button>
);

const NavItem: React.FC<{ active: boolean; icon: React.ReactNode; label: string; onClick: () => void }> = ({
  active, icon, label, onClick
}) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 font-medium transition-all duration-150 cursor-pointer ${
      active
        ? 'bg-gradient-to-r from-[#d4af37] to-[#f1d279] text-[#0f172a] font-bold shadow-md'
        : 'text-slate-300 hover:bg-white/10 hover:text-white'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
  </button>
);

const GroupHeader: React.FC<{ label: string; open: boolean; onClick: () => void }> = ({ label, open, onClick }) => (
  <button
    onClick={onClick}
    className="w-full flex items-center justify-between px-3 py-1 text-[10px] font-bold tracking-wider text-slate-400 hover:text-slate-200 uppercase"
  >
    <span>{label}</span>
    {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
  </button>
);

export default App;
