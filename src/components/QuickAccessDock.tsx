import React from 'react';
import {
  LayoutDashboard, Users, Columns3, Calculator, Calendar, Briefcase,
  FileText, FileSignature, ShieldAlert, DollarSign, BarChart3, History,
  Megaphone, Send, Link2, BookOpen, CalendarCheck, Settings, Search, Lock
} from 'lucide-react';
import { User } from '../api';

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
  const canSales = ['sales_executive', 'sales_manager', 'sales_head', 'administrator', 'reception', 'telecaller', 'senior_counsellor'].includes(user.role);
  const canOps = ['operations_manager', 'documentation_officer', 'case_officer', 'sales_head', 'administrator', 'senior_counsellor'].includes(user.role);
  const canMkt = ['marketing', 'sales_manager', 'sales_head', 'administrator'].includes(user.role);
  const canFin = ['finance', 'sales_head', 'administrator', 'operations_manager'].includes(user.role);
  const canComp = ['compliance_officer', 'operations_manager', 'sales_head', 'administrator'].includes(user.role);
  const canRep = ['sales_manager', 'sales_head', 'administrator'].includes(user.role);
  const canAudit = ['sales_manager', 'sales_head', 'administrator', 'operations_manager', 'compliance_officer'].includes(user.role);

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
    if (['sales_head', 'administrator'].includes(user.role)) {
      actions.push({ id: 'settings', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" />, tab: 'settings' });
    }
  }

  return (
    <div className="px-4 sm:px-6 pt-4 pb-1 flex justify-center">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[#0f172a]/92 backdrop-blur-xl border border-white/15 shadow-lg shadow-slate-950/15 px-2.5 py-1.5 text-xs text-slate-200">
        {/* Left Context Badge matching WhatsApp Image 2026-12-16 at 6.46.31 PM (3).jpeg */}
        <div className="flex items-center gap-2 pr-3 pl-1.5 border-r border-white/15">
          <span className="w-5 h-5 rounded-full bg-white/15 text-amber-300 text-[10px] font-bold flex items-center justify-center">
            {actions.length}
          </span>
          <span className="text-[11px] font-semibold text-slate-300">{contextLabel}</span>
        </div>

        {/* Quick-Access Action Pills with Icons */}
        <div className="flex flex-wrap items-center divide-x divide-white/10">
          {actions.map((act) => {
            const isActive = act.tab === activeTab;
            return (
              <button
                key={act.id}
                onClick={() => (act.onClick ? act.onClick() : act.tab && onNavigate(act.tab))}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full transition-all duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#d4af37] to-[#f1d279] text-[#0f172a] font-bold shadow-sm'
                    : act.accent
                    ? 'text-amber-300 hover:bg-white/10 font-medium'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white font-medium'
                }`}
              >
                {act.icon}
                <span className="whitespace-nowrap">{act.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
