import React from 'react';
import {
  LayoutDashboard, Users, Columns3, Calculator, Calendar, Briefcase,
  FileText, FileSignature, ShieldAlert, DollarSign, BarChart3, History,
  Megaphone, Send, Link2, BookOpen, CalendarCheck, Settings, Search, Lock
} from 'lucide-react';
import { User } from '../api';
import { can, type Role } from '../logic/permissions';

/**
 * Single source of truth for nav-group visibility, shared by App.tsx
 * (sidebar + render guards) and this dock. Ops/finance/compliance/
 * reports/audit/settings derive from the permission matrix in
 * logic/permissions (can/scopeOf); sales/marketing groups are not ops
 * modules, so their role sets live here once instead of being duplicated
 * in both files. Group labels, order and layout are unchanged.
 *
 * Visibility vs. the previous hardcoded lists is identical except:
 * compliance_officer now sees the Migration Operations group (Clients &
 * Cases view, per matrix cases:view/all). Administrator/sales_head keep
 * their existing nav reach (legacy exceptions below) even though the
 * matrix scopes administrator to system and sales_head away from
 * settings — narrowing those is a separate, deliberate change.
 */
export interface NavAccess {
  sales: boolean;
  marketing: boolean;
  ops: boolean;
  finance: boolean;
  compliance: boolean;
  reports: boolean;
  audit: boolean;
  settings: boolean;
}

const SALES_NAV_ROLES: readonly string[] = [
  'sales_executive', 'sales_manager', 'sales_head', 'administrator',
  'reception', 'telecaller', 'senior_counsellor',
];
const MARKETING_NAV_ROLES: readonly string[] = [
  'marketing', 'sales_manager', 'sales_head', 'administrator',
];

export function navAccessForRole(role: Role | (string & {})): NavAccess {
  const isAdmin = role === 'administrator';
  return {
    sales: SALES_NAV_ROLES.includes(role),
    marketing: MARKETING_NAV_ROLES.includes(role),
    // documents:view = ops trio + senior_counsellor + sales_head +
    // compliance_officer (new). Administrator: legacy exception.
    ops: can(role, 'documents', 'view') || isAdmin,
    // finance:view also grants compliance_officer (read-all audit);
    // the Finance group itself stays with finance/ops/head/admin.
    finance: (can(role, 'finance', 'view') && role !== 'compliance_officer') || isAdmin,
    // escalations:view = ops manager + compliance + sales_head
    // (+ case_officer, who raises escalations but has no Compliance nav).
    compliance: (can(role, 'escalations', 'view') && role !== 'case_officer') || isAdmin,
    // reports:view also grants operations_manager in the matrix;
    // excluded here to keep current nav reach until that is switched on.
    reports: can(role, 'reports', 'view') && role !== 'operations_manager',
    audit:
      role === 'sales_manager' || isAdmin ||
      (can(role, 'escalations', 'view') && role !== 'case_officer'),
    // system:view = administrator; sales_head: legacy exception.
    settings: can(role, 'system', 'view') || role === 'sales_head',
  };
}

export interface DockAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  tab?: string;
  onClick?: () => void;
  accent?: boolean;
}

interface QuickAccessDockProps {
  activeTab: string;
  user: User;
  onNavigate: (tab: string) => void;
  onOpenSearch: () => void;
}

export const QuickAccessDock: React.FC<QuickAccessDockProps> = ({
  activeTab,
  user,
  onNavigate,
  onOpenSearch,
}) => {
  const navAccess = navAccessForRole(user.role);
  const canSales = navAccess.sales;
  const canOps = navAccess.ops;
  const canMkt = navAccess.marketing;
  const canFin = navAccess.finance;
  const canComp = navAccess.compliance;
  const canRep = navAccess.reports;
  const canAudit = navAccess.audit;

  let contextLabel = 'Quick Access';
  let actions: DockAction[] = [];

  if (activeTab === 'dashboard') {
    contextLabel = 'Command Dock';
    if (canSales) {
      actions.push(
        { id: 'leads', label: 'Leads', icon: <Users className="w-3.5 h-3.5" />, tab: 'leads' },
        { id: 'pipeline', label: 'Kanban', icon: <Columns3 className="w-3.5 h-3.5" />, tab: 'pipeline' },
        { id: 'calculator', label: 'CRS Calc', icon: <Calculator className="w-3.5 h-3.5" />, tab: 'calculator' },
        { id: 'appointments', label: 'Appts', icon: <Calendar className="w-3.5 h-3.5" />, tab: 'appointments' }
      );
    }
    if (canOps) {
      actions.push(
        { id: 'cases', label: 'Cases TMS', icon: <Briefcase className="w-3.5 h-3.5" />, tab: 'cases' },
        { id: 'documents', label: 'Doc Vault', icon: <FileText className="w-3.5 h-3.5" />, tab: 'documents' }
      );
    }
    if (canFin) actions.push({ id: 'finance', label: 'Finance', icon: <DollarSign className="w-3.5 h-3.5" />, tab: 'finance' });
    if (canRep) actions.push({ id: 'reports', label: 'Reports', icon: <BarChart3 className="w-3.5 h-3.5" />, tab: 'reports' });
    if (canMkt && !canSales) actions.push({ id: 'marketing-hub', label: 'Campaigns', icon: <Megaphone className="w-3.5 h-3.5" />, tab: 'marketing-hub' });
    if (user.role === 'hr') actions.push({ id: 'hrms', label: 'HRMS', icon: <CalendarCheck className="w-3.5 h-3.5" />, tab: 'hrms' });
    if (canComp && !canOps) actions.push({ id: 'compliance', label: 'Compliance', icon: <ShieldAlert className="w-3.5 h-3.5" />, tab: 'compliance' });
  } else if (['leads', 'pipeline', 'calculator', 'appointments'].includes(activeTab)) {
    contextLabel = 'Sales & Intake';
    actions = [
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" />, tab: 'dashboard' },
      { id: 'leads', label: 'Leads List', icon: <Users className="w-3.5 h-3.5" />, tab: 'leads' },
      { id: 'pipeline', label: 'Kanban Board', icon: <Columns3 className="w-3.5 h-3.5" />, tab: 'pipeline' },
      { id: 'calculator', label: 'Points Calc', icon: <Calculator className="w-3.5 h-3.5" />, tab: 'calculator' },
      { id: 'appointments', label: 'Appointments', icon: <Calendar className="w-3.5 h-3.5" />, tab: 'appointments' },
      { id: 'search', label: 'Find Lead', icon: <Search className="w-3.5 h-3.5" />, onClick: onOpenSearch, accent: true },
    ];
  } else if (['marketing-hub', 'campaigns', 'broadcasts', 'collaterals', 'utms'].includes(activeTab)) {
    contextLabel = 'Marketing & Growth';
    actions = [
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" />, tab: 'dashboard' },
      { id: 'marketing-hub', label: 'Hub', icon: <Megaphone className="w-3.5 h-3.5" />, tab: 'marketing-hub' },
      { id: 'campaigns', label: 'Campaigns', icon: <BarChart3 className="w-3.5 h-3.5" />, tab: 'campaigns' },
      { id: 'utms', label: 'UTM Builder', icon: <Link2 className="w-3.5 h-3.5" />, tab: 'utms' },
      { id: 'broadcasts', label: 'Broadcasts', icon: <Send className="w-3.5 h-3.5" />, tab: 'broadcasts' },
      { id: 'collaterals', label: 'Collaterals', icon: <BookOpen className="w-3.5 h-3.5" />, tab: 'collaterals' },
    ];
  } else if (['cases', 'documents', 'agreements', 'custody', 'escalations'].includes(activeTab)) {
    contextLabel = 'Operations & TMS';
    actions = [
      { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" />, tab: 'dashboard' },
      { id: 'cases', label: 'Cases TMS', icon: <Briefcase className="w-3.5 h-3.5" />, tab: 'cases' },
      { id: 'documents', label: 'Doc Vault', icon: <FileText className="w-3.5 h-3.5" />, tab: 'documents' },
      { id: 'agreements', label: 'Agreements', icon: <FileSignature className="w-3.5 h-3.5" />, tab: 'agreements' },
      { id: 'custody', label: 'Passport Safe', icon: <Lock className="w-3.5 h-3.5" />, tab: 'custody' },
      { id: 'escalations', label: 'Escalations', icon: <ShieldAlert className="w-3.5 h-3.5" />, tab: 'escalations', accent: true },
    ];
  } else {
    contextLabel = 'Governance & Tools';
    actions.push({ id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" />, tab: 'dashboard' });
    if (canFin) actions.push({ id: 'finance', label: 'Finance & VAT', icon: <DollarSign className="w-3.5 h-3.5" />, tab: 'finance' });
    if (canComp) actions.push({ id: 'compliance', label: 'Compliance', icon: <ShieldAlert className="w-3.5 h-3.5" />, tab: 'compliance' });
    if (canRep) actions.push({ id: 'reports', label: 'Reports', icon: <BarChart3 className="w-3.5 h-3.5" />, tab: 'reports' });
    if (canAudit) actions.push({ id: 'audit', label: 'Audit Logs', icon: <History className="w-3.5 h-3.5" />, tab: 'audit' });
    actions.push({ id: 'hrms', label: 'HRMS', icon: <CalendarCheck className="w-3.5 h-3.5" />, tab: 'hrms' });
    if (navAccess.settings) {
      actions.push({ id: 'settings', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" />, tab: 'settings' });
    }
  }

  return (
    <div className="tga-liquid-nav inline-flex flex-wrap items-center gap-1 rounded-full px-3 py-1.5 text-xs text-slate-200">
        {/* Left Context Badge matching navi.jpeg */}
        <div className="flex items-center gap-2 pr-3 pl-1 border-r border-white/15">
          <span className="w-5 h-5 rounded-full bg-white/15 text-amber-300 text-[10px] font-bold flex items-center justify-center border border-white/20">
            {actions.length}
          </span>
          <span className="text-[11px] font-semibold text-slate-200">{contextLabel}</span>
        </div>

        {/* Liquid Transparent Action Pills */}
        <div className="flex flex-wrap items-center gap-1 pl-1">
          {actions.map((act) => {
            const isActive = act.tab === activeTab;
            return (
              <button
                key={act.id}
                onClick={() => (act.onClick ? act.onClick() : act.tab && onNavigate(act.tab))}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full transition-all duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-white/20 text-white font-bold border border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_12px_rgba(0,0,0,0.2)]'
                    : act.accent
                    ? 'text-cyan-300 hover:bg-white/10 font-medium border border-transparent'
                    : 'text-slate-200/90 hover:bg-white/10 hover:text-white font-medium border border-transparent'
                }`}
              >
                {act.icon}
                <span className="whitespace-nowrap">{act.label}</span>
              </button>
            );
          })}
        </div>
      </div>
  );
};
