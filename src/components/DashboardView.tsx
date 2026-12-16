import React, { useEffect, useState } from 'react';
import {
  Users, Briefcase, DollarSign, Clock, CheckCircle2, AlertTriangle,
  ArrowUpRight, PhoneCall, MessageSquare, FileText, TrendingUp, ShieldCheck
} from 'lucide-react';
import { apiFetch, User } from '../api';

interface DashboardViewProps {
  user: User;
  onNavigate: (tab: string) => void;
  onSelectLead: (leadId: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ user, onNavigate, onSelectLead }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [gstTime, setGstTime] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setGstTime(
        now.toLocaleString('en-GB', {
          timeZone: 'Asia/Dubai',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      );
    };
    updateClock();
    const t = setInterval(updateClock, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setLoading(true);
    apiFetch('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, [user.id]);

  if (loading || !data) {
    return (
      <div className="p-8 space-y-4">
        <div className="h-32 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  // ---------- SALES EXECUTIVE PERSONAL DASHBOARD ----------
  if (data.roleView === 'sales_executive') {
    const r = data.myResults;
    return (
      <div className="space-y-6">
        {/* Hero Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-[#0f172a] via-[#172554] to-[#1e293b] p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 border border-amber-400/30 px-3 py-1 text-[11px] font-semibold text-amber-300 mb-2">
              THE GLOBAL AXIS • {user.team.toUpperCase()} • {user.branch.toUpperCase()}
            </div>
            <h2 className="text-2xl font-bold tracking-tight">
              {user.role_title} <span className="text-amber-400">Personal Desk</span>
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Your assigned leads, daily follow-ups, personal pipeline, and conversion summary.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-slate-300">Local Time (GST)</div>
            <div className="text-sm font-mono font-semibold text-white">{gstTime}</div>
          </div>
        </div>

        {/* My Results KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <StatCard label="My Assigned Leads" value={r.totalAssigned} sub={`${data.notYetContactedCount} not contacted`} icon={<Users className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Qualified Leads" value={r.qualified} sub={`${r.consultationsBooked} consultations`} icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Proposals Sent" value={r.proposalsSent} sub={`${r.paidClients} paid clients`} icon={<FileText className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="My Conversion" value={`${r.conversionRate}%`} sub={`${r.overdueFollowUps} overdue follow-ups`} icon={<TrendingUp className="w-4 h-4 text-amber-600" />} />
          <StatCard label="My Revenue" value={`AED ${Number(r.revenueCollected).toLocaleString()}`} sub="Personal collected" icon={<DollarSign className="w-4 h-4 text-emerald-600" />} />
        </div>

        {/* My New Leads + My Follow-Ups */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">My New Leads & First-Action SLA</h3>
                <p className="text-xs text-slate-500">Assigned leads awaiting outreach</p>
              </div>
              <button onClick={() => onNavigate('leads')} className="text-xs font-semibold text-blue-600 hover:underline">
                View All →
              </button>
            </div>
            <div className="space-y-2.5">
              {data.myNewLeads.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No new leads assigned today.</p>
              ) : (
                data.myNewLeads.map((l: any) => (
                  <button
                    key={l.id}
                    onClick={() => onSelectLead(l.id)}
                    className="w-full text-left flex items-center justify-between rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50/40 p-3 transition"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{l.applicant_name}</div>
                      <div className="text-xs text-slate-500">
                        {l.lead_code} • {l.lead_source} • {l.intended_destination || 'Destination TBD'}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${l.slaRemainingMinutes <= 5 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                        {l.first_contact_at ? l.pipeline_stage : `${l.slaRemainingMinutes}m SLA left`}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">My Follow-Ups</h3>
                <p className="text-xs text-slate-500">
                  {data.followUps.overdue.length} overdue • {data.followUps.dueToday.length} due today • {data.followUps.upcoming.length} upcoming
                </p>
              </div>
              <button onClick={() => onNavigate('pipeline')} className="text-xs font-semibold text-blue-600 hover:underline">
                Open Pipeline →
              </button>
            </div>
            <div className="space-y-2.5">
              {[...data.followUps.overdue, ...data.followUps.dueToday, ...data.followUps.upcoming.slice(0, 3)].map((l: any) => {
                const isOverdue = data.followUps.overdue.some((o: any) => o.id === l.id);
                return (
                  <button
                    key={l.id}
                    onClick={() => onSelectLead(l.id)}
                    className="w-full text-left flex items-center justify-between rounded-xl border border-slate-100 hover:border-blue-200 p-3 transition"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{l.applicant_name}</div>
                      <div className="text-xs text-slate-500">
                        {l.intended_destination || 'General'} • {l.visa_category || 'Advisory'} — {l.next_action || 'Follow up'}
                      </div>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${isOverdue ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                      {l.next_follow_up_date}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* My Pipeline + My Activities */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4">My Pipeline Breakdown</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(data.myPipelineCounts).map(([stage, count]) => (
                <div key={stage} className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <div className="text-[11px] font-medium text-slate-500">{stage}</div>
                  <div className="text-xl font-bold text-slate-900 mt-1">{String(count)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4">My Activities Summary</h3>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-blue-50/60 p-3">
                <div className="text-[11px] text-slate-600 flex items-center gap-1"><PhoneCall className="w-3 h-3" /> Attempts</div>
                <div className="text-lg font-bold text-slate-900 mt-1">{data.myActivitiesSummary.contactAttempts}</div>
              </div>
              <div className="rounded-xl bg-emerald-50/60 p-3">
                <div className="text-[11px] text-slate-600 flex items-center gap-1"><MessageSquare className="w-3 h-3" /> WhatsApp</div>
                <div className="text-lg font-bold text-slate-900 mt-1">{data.myActivitiesSummary.whatsappLogged}</div>
              </div>
              <div className="rounded-xl bg-amber-50/60 p-3">
                <div className="text-[11px] text-slate-600 flex items-center gap-1"><Clock className="w-3 h-3" /> Consultations</div>
                <div className="text-lg font-bold text-slate-900 mt-1">{data.myActivitiesSummary.consultations}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- RECEPTION DASHBOARD ----------
  if (data.roleView === 'reception') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Front Desk / Reception" subtitle="Walk-in intake, incoming calls, counsellor appointments & callbacks." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Today's Appointments" value={k.todaysAppointments} sub="Scheduled today" icon={<Clock className="w-4 h-4 text-blue-600" />} />
          <StatCard label="New Leads Added" value={k.newLeadsAdded} sub="Registered today" icon={<Users className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Pending Follow-Ups" value={k.pendingFollowUps} sub="Due today" icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Missed / Callbacks" value={k.callbacksPending} sub="Awaiting return call" icon={<PhoneCall className="w-4 h-4 text-rose-600" />} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Appointment Calendar</h3>
              <button onClick={() => onNavigate('appointments')} className="text-xs font-semibold text-blue-600 hover:underline">Book Appointment →</button>
            </div>
            <div className="space-y-2 text-xs">
              {data.appointments.map((a: any) => (
                <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                  <div><div className="font-bold">{a.applicant_name}</div><div className="text-slate-500">{a.appointment_type} • {a.assigned_role}</div></div>
                  <span className="font-mono font-semibold text-blue-700">{a.appt_date} {a.appt_time}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Recent Lead Registrations</h3>
              <button onClick={() => onNavigate('leads')} className="text-xs font-semibold text-blue-600 hover:underline">All Leads →</button>
            </div>
            <div className="space-y-2 text-xs">
              {data.recentLeads.map((l: any) => (
                <button key={l.id} onClick={() => onSelectLead(l.id)} className="w-full text-left flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-blue-50/40">
                  <div><div className="font-bold">{l.applicant_name}</div><div className="text-slate-500">{l.lead_source} • {l.phone}</div></div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold">{l.pipeline_stage}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- TELECALLER DASHBOARD ----------
  if (data.roleView === 'telecaller') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Telecaller / Lead Gen Desk" subtitle="Cold outreach, initial lead qualification & appointment booking." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <StatCard label="Calls Made Today" value={k.callsMadeToday} sub="Outbound log" icon={<PhoneCall className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Connected Calls" value={k.connectedCalls} sub="Successful reach" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Qualified Leads" value={k.qualifiedLeads} sub="Ready for consult" icon={<Users className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Follow-Up Reminders" value={k.followUpReminders} sub="Due / overdue" icon={<Clock className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Qualification Rate" value={`${k.conversionPct}%`} sub="Lead to qualified" icon={<TrendingUp className="w-4 h-4 text-emerald-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Active Call & Qualification Queue</h3>
            <button onClick={() => onNavigate('leads')} className="text-xs font-semibold text-blue-600 hover:underline">Open Leads →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.callQueue.map((l: any) => (
              <button key={l.id} onClick={() => onSelectLead(l.id)} className="w-full text-left flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-blue-50/40">
                <div><div className="font-bold text-slate-900">{l.applicant_name} ({l.phone})</div><div className="text-slate-500">{l.lead_source} • {l.intended_destination || 'TBD'} • {l.next_action || 'Call & qualify'}</div></div>
                <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 font-semibold">{l.pipeline_stage}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- SENIOR COUNSELLOR DASHBOARD ----------
  if (data.roleView === 'senior_counsellor') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Senior Counsellor / Immigration Consultant" subtitle="Consultations, pathway advisory, CRS eligibility & client conversion." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <StatCard label="Today's Consultations" value={k.todaysConsultations} sub="Scheduled" icon={<Clock className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Hot Leads" value={k.hotLeads} sub="High intent" icon={<TrendingUp className="w-4 h-4 text-rose-600" />} />
          <StatCard label="Conversion Rate" value={`${k.conversionRate}%`} sub="Won ratio" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Pending Assessments" value={k.pendingAssessments} sub="Needs CRS/pathway" icon={<FileText className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Needs Attention" value={k.casesNeedingAttention} sub="Overdue follow-up" icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Hot Leads & Active Consultations</h3>
            <button onClick={() => onNavigate('calculator')} className="text-xs font-semibold text-blue-600 hover:underline">Points Calculator →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.hotLeadsList.map((l: any) => (
              <button key={l.id} onClick={() => onSelectLead(l.id)} className="w-full text-left flex items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-blue-50/40">
                <div><div className="font-bold text-slate-900">{l.applicant_name}</div><div className="text-slate-500">{l.visa_category} • {l.intended_destination} • Budget: {l.approx_budget || 'TBD'}</div></div>
                <span className="rounded-full bg-rose-100 text-rose-700 px-2.5 py-0.5 font-semibold">{l.pipeline_stage}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- DOCUMENTATION OFFICER DASHBOARD ----------
  if (data.roleView === 'documentation_officer') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Documentation Officer" subtitle="Document collection, verification checklists & passport/IELTS expiry alerts." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Pending Documents" value={k.pendingDocuments} sub="Awaiting verification" icon={<Clock className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Verified Documents" value={k.verifiedDocuments} sub="Cleared for filing" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Expiring Documents" value={k.expiringDocuments} sub="Renewal alert" icon={<AlertTriangle className="w-4 h-4 text-rose-600" />} />
          <StatCard label="Ready for Submission" value={k.casesReadyForSubmission} sub="Cases >= 65%" icon={<Briefcase className="w-4 h-4 text-blue-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Document Verification Queue</h3>
            <button onClick={() => onNavigate('documents')} className="text-xs font-semibold text-blue-600 hover:underline">Open Document Vault →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.documents.map((d: any) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{d.doc_name}</div><div className="text-slate-500">{d.file_name} • {d.doc_category}</div></div>
                <span className={`rounded-full px-2.5 py-0.5 font-semibold ${d.verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{d.verified ? 'Verified' : 'Pending Review'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- CASE PROCESSING OFFICER DASHBOARD ----------
  if (data.roleView === 'case_officer') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Case Processing Officer" subtitle="Application preparation, portal lodgement & visa decision tracking." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Cases in Progress" value={k.casesInProgress} sub="Active preparation" icon={<Briefcase className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Submitted Cases" value={k.submittedCases} sub="Lodged with authority" icon={<Clock className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Awaiting Action" value={k.awaitingClientAction} sub="Pending approval/hold" icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Visa Decisions" value={k.visaDecisionUpdates} sub="Granted" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Active Casework & TMS Queue</h3>
            <button onClick={() => onNavigate('cases')} className="text-xs font-semibold text-blue-600 hover:underline">Manage Cases →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.cases.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{c.client_name} ({c.case_code})</div><div className="text-slate-500">{c.visa_category} • {c.destination}</div></div>
                <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 font-semibold">{c.process_stage} ({c.progress_percent}%)</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- COMPLIANCE OFFICER DASHBOARD ----------
  if (data.roleView === 'compliance_officer') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Compliance Officer" subtitle="Legal compliance, ICCRC/MARA licenses, fraud alerts & case file audits." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Compliance Alerts" value={k.complianceAlerts} sub="Requires review" icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Cases Flagged" value={k.casesFlagged} sub="Fraud / verification hold" icon={<ShieldCheck className="w-4 h-4 text-rose-600" />} />
          <StatCard label="Licenses Expiring" value={k.contractsExpiring} sub="Renewal due" icon={<Clock className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Audit Completion" value={`${k.auditCompletionRate}%`} sub="File audit rate" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Compliance & Fraud Watchlist</h3>
            <button onClick={() => onNavigate('compliance')} className="text-xs font-semibold text-blue-600 hover:underline">Open Compliance Center →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.items.map((it: any) => (
              <div key={it.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{it.title}</div><div className="text-slate-500">{it.category} • {it.reference_code}</div></div>
                <span className={`rounded-full px-2.5 py-0.5 font-bold ${it.severity === 'Critical' ? 'bg-rose-100 text-rose-700' : it.severity === 'Warning' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{it.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- FINANCE / ACCOUNTS DASHBOARD ----------
  if (data.roleView === 'finance') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Finance & Accounts" subtitle="Retainer payments, instalment tracking, 5% UAE VAT invoices & refunds." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Payments Received" value={`AED ${Number(k.paymentsReceived).toLocaleString()}`} sub="Cleared funds" icon={<DollarSign className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Pending Instalments" value={`AED ${Number(k.pendingInstalments).toLocaleString()}`} sub="Scheduled" icon={<Clock className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Overdue Payments" value={`AED ${Number(k.overduePayments).toLocaleString()}`} sub="Escalation needed" icon={<AlertTriangle className="w-4 h-4 text-rose-600" />} />
          <StatCard label="Monthly Billing" value={`AED ${Number(k.monthlyRevenue).toLocaleString()}`} sub="Total invoiced" icon={<TrendingUp className="w-4 h-4 text-blue-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Invoices</h3>
            <button onClick={() => onNavigate('finance')} className="text-xs font-semibold text-blue-600 hover:underline">Open Finance & Invoices →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.invoices.map((i: any) => (
              <div key={i.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{i.invoice_no} — {i.client_name}</div><div className="text-slate-500">{i.service_name}</div></div>
                <span className="font-bold text-slate-900">AED {Number(i.total_amount).toLocaleString()} ({i.status})</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- HR DASHBOARD ----------
  if (data.roleView === 'hr') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Human Resources (HR)" subtitle="Attendance, leave approvals, recruitment pipeline, training & compliance." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <StatCard label="Total Roles Active" value={k.totalEmployees} sub="Org chart seats" icon={<Users className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Present Today" value={k.presentToday} sub="Clocked in (GST)" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Pending Leaves" value={k.pendingLeaves} sub="Awaiting approval" icon={<Clock className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Open Positions" value={k.openRoles} sub="Recruitment" icon={<Briefcase className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Training Scheduled" value={k.scheduledTraining} sub="Upcoming sessions" icon={<FileText className="w-4 h-4 text-slate-700" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recruitment Pipeline</h3>
            <button onClick={() => onNavigate('hrms')} className="text-xs font-semibold text-blue-600 hover:underline">Open Full HRMS →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.recruitment.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{r.role_opening}</div><div className="text-slate-500">{r.department} • {r.applicants_count} applicants • {r.interviews_scheduled} interviews</div></div>
                <span className="rounded-full bg-blue-100 text-blue-700 px-2.5 py-0.5 font-semibold">{r.stage}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- MARKETING TEAM DASHBOARD ----------
  if (data.roleView === 'marketing') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <RoleHero title="Marketing & Growth Command Center" subtitle="Campaign ROI, CPL tracking, social/search ads & UTM attribution." gstTime={gstTime} />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <StatCard label="Active Campaigns" value={k.activeCampaigns} sub="Live channels" icon={<TrendingUp className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Total Inquiries" value={k.totalInquiries} sub="Campaign volume" icon={<Users className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Blended CPL" value={`AED ${k.blendedCpl}`} sub="Cost per lead" icon={<DollarSign className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Monthly Ad Spend" value={`AED ${Number(k.monthlySpend).toLocaleString()}`} sub="Total spend" icon={<Briefcase className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="CRM Leads Tracked" value={k.leadsInCrm} sub="Attributed" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Top Performing Campaigns</h3>
            <button onClick={() => onNavigate('marketing-hub')} className="text-xs font-semibold text-blue-600 hover:underline">Open Marketing Hub →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.campaigns.slice(0, 5).map((c: any) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{c.name}</div><div className="text-slate-500">{c.channel} • {c.inquiries} inquiries • Qual. {c.qualified_rate}%</div></div>
                <span className="font-bold text-amber-700">CPL: AED {c.cpl}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- OPERATIONS MANAGER DASHBOARD ----------
  if (data.roleView === 'operations_manager') {
    const k = data.kpis;
    return (
      <div className="space-y-6">
        <div className="rounded-2xl bg-gradient-to-r from-[#0f172a] via-[#172554] to-[#1e293b] p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-400/15 border border-emerald-400/30 px-3 py-1 text-[11px] font-semibold text-emerald-300 mb-2">
              TGA MIGRATION OPERATIONS • DUBAI HQ
            </div>
            <h2 className="text-2xl font-bold tracking-tight">
              Operations Manager <span className="text-amber-400">Case & TMS Console</span>
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              Multi-country visa processing, mandatory document checklists, agreements, and sales handovers.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-slate-300">Local Time (GST)</div>
            <div className="text-sm font-mono font-semibold text-white">{gstTime}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <StatCard label="Active Cases" value={k.activeCases} sub="In processing" icon={<Briefcase className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Lodged" value={k.lodgedCases} sub="With authorities" icon={<Clock className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Visas Granted" value={k.grantedCases} sub="Approved" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Pending Tasks" value={k.pendingTasks} sub="TMS queue" icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Unverified Docs" value={k.unverifiedDocs} sub="Needs review" icon={<FileText className="w-4 h-4 text-rose-600" />} />
          <StatCard label="Handover Queue" value={k.pendingHandovers} sub="From Won sales" icon={<Users className="w-4 h-4 text-slate-700" />} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">Active Case Milestones</h3>
              <button onClick={() => onNavigate('cases')} className="text-xs font-semibold text-blue-600 hover:underline">
                All Cases →
              </button>
            </div>
            <div className="space-y-3">
              {data.cases.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{c.client_name}</div>
                    <div className="text-xs text-slate-500">
                      {c.case_code} • {c.visa_category} • {c.destination}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-[11px] font-semibold">
                      {c.process_stage} ({c.progress_percent}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">Urgent TMS Tasks</h3>
              <button onClick={() => onNavigate('cases')} className="text-xs font-semibold text-blue-600 hover:underline">
                Manage Tasks →
              </button>
            </div>
            <div className="space-y-2.5">
              {data.urgentTasks.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{t.title}</div>
                    <div className="text-xs text-slate-500">{t.task_type} • Due {t.due_date || 'TBD'}</div>
                  </div>
                  <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- EXECUTIVE / SALES MANAGER / SALES HEAD / ADMIN DASHBOARD ----------
  const k = data.kpis;
  const maxStage = Math.max(1, ...data.stageDistribution.map((s: any) => s.count));

  return (
    <div className="space-y-6">
      {/* Luxury Executive Hero Banner matching TGA_Go Abroad Executive Dashboard.png */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#091224] via-[#11244a] to-[#1a3365] p-6 sm:p-7 text-white shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <svg className="pointer-events-none absolute right-0 top-0 h-full w-2/3 opacity-25" viewBox="0 0 600 180" fill="none">
          <path d="M40 150 Q 260 15 520 65" stroke="url(#goldArc)" strokeWidth="2" strokeDasharray="5 5" />
          <circle cx="520" cy="65" r="4" fill="#fbbf24" />
          <defs>
            <linearGradient id="goldArc" x1="40" y1="150" x2="520" y2="65" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fbbf24" stopOpacity="0.1" />
              <stop offset="1" stopColor="#fbbf24" stopOpacity="0.9" />
            </linearGradient>
          </defs>
        </svg>
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 border border-amber-400/35 px-3 py-1 text-[11px] font-semibold text-amber-300 mb-2.5">
            THE GLOBAL AXIS • DUBAI HQ • OPERATING STATUS: ACTIVE
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            The Global Axis <span className="text-amber-400">Executive Dashboard</span>
          </h2>
          <p className="text-xs text-slate-300 mt-1.5">
            Your complete operational overview at a glance • Live telemetry across Sales, Operations, Finance, Workforce & Marketing ({user.role_title}).
          </p>
        </div>
        <div className="relative z-10 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 px-4 py-2.5 text-right shrink-0">
          <div className="text-[10px] uppercase tracking-wider text-amber-200/80">Local Time (GST)</div>
          <div className="text-sm font-mono font-semibold text-white">{gstTime}</div>
        </div>
      </div>

      {/* 5-Channel Telemetry Strip with SVG Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <ChannelCard
          channel="CHANNEL 1 • SALES"
          value={k.totalLeads}
          unit="Total Leads"
          footerLeft={`Today: ${k.leadsToday}`}
          footerRight={`Not contacted: ${k.notContacted}`}
          sparkColor="#3b82f6"
          onClick={() => onNavigate('leads')}
        />
        <ChannelCard
          channel="CHANNEL 2 • OPS"
          value={k.activeCases}
          unit="Active Cases"
          footerLeft={`Lodged: ${k.lodgedCases}`}
          footerRight={`Granted: ${k.grantedCases}`}
          sparkColor="#6366f1"
          onClick={() => onNavigate('cases')}
        />
        <ChannelCard
          channel="CHANNEL 3 • FINANCE"
          value={`AED ${Number(k.revenueCollected).toLocaleString()}`}
          unit="Collected"
          footerLeft={`Receivables: AED ${Number(k.pendingReceivables).toLocaleString()}`}
          footerRight={`Win Rate: ${k.winRate}%`}
          sparkColor="#10b981"
          onClick={() => onNavigate('finance')}
        />
        <ChannelCard
          channel="CHANNEL 4 • WORKFORCE"
          value={`${k.staffOnDuty} / 16`}
          unit="On Duty"
          footerLeft={`Pending Leaves: ${k.pendingLeaves}`}
          footerRight="Dubai & Abu Dhabi"
          sparkColor="#f59e0b"
          onClick={() => onNavigate('hrms')}
        />
        <ChannelCard
          channel="CHANNEL 5 • GOVERNANCE"
          value={k.discountApprovalsPending}
          unit="Approvals Needed"
          footerLeft={`Overdue F/U: ${k.overdueFollowUps}`}
          footerRight={`Unassigned: ${k.unassignedLeads}`}
          sparkColor="#ec4899"
          onClick={() => onNavigate('reports')}
        />
      </div>

      {/* Quality Telemetry Gauges + Pipeline Revenue Area Chart (from screencapture-10-255-254-84-8000) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quality Telemetry</div>
              <h3 className="text-sm font-bold text-slate-900">Operational Gauges & Metrics</h3>
            </div>
            <span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold">Audit: Passed</span>
          </div>
          <div className="grid grid-cols-2 gap-4 py-1">
            <SemiGauge label="Sales Conversion" score="8/10" status="Optimal" pct={80} color="#d97706" />
            <SemiGauge label="Approval Quality" score="10/10" status="Good" pct={96} color="#10b981" />
          </div>
          <div className="space-y-2.5 pt-1 text-xs">
            <MetricBar label="Document Readiness & Vault" score="8/10" pct={82} color="from-amber-400 to-emerald-500" />
            <MetricBar label="Authority Clearance & SLA" score="7/10" pct={74} color="from-amber-400 to-blue-500" />
            <MetricBar label="Compliance & AML Screening" score="9/10" pct={92} color="from-emerald-400 to-emerald-600" />
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Financial & Intake Trajectory</div>
              <h3 className="text-sm font-bold text-slate-900">Pipeline Revenue & Retainer Inflow</h3>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              <span className="rounded bg-[#0f172a] text-white px-2.5 py-0.5">Month</span>
              <span className="px-2.5 py-0.5 text-slate-500">Quarter</span>
              <span className="px-2.5 py-0.5 text-slate-500">Year</span>
            </div>
          </div>
          <div className="relative h-48 w-full">
            <svg viewBox="0 0 500 160" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d4af37" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#d4af37" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path d="M 10 130 C 90 120, 140 85, 220 95 C 290 105, 330 40, 385 42 C 425 44, 460 95, 490 115 L 490 150 L 10 150 Z" fill="url(#revFill)" />
              <path d="M 10 130 C 90 120, 140 85, 220 95 C 290 105, 330 40, 385 42 C 425 44, 460 95, 490 115" fill="none" stroke="#0f172a" strokeWidth="2.5" />
              <circle cx="385" cy="42" r="5" fill="#d97706" stroke="#fff" strokeWidth="2" />
              <line x1="385" y1="47" x2="385" y2="150" stroke="#94a3b8" strokeDasharray="3 3" />
            </svg>
            <div className="absolute top-1 right-12 rounded-lg bg-[#0f172a] text-white px-3 py-1.5 text-[10px] shadow-lg">
              <div className="text-amber-300 font-bold uppercase">Active Peak Caseload</div>
              <div className="font-semibold">{k.activeCases} Active Cases • AED {Number(k.revenueCollected).toLocaleString()} collected</div>
            </div>
          </div>
          <div className="flex justify-between text-[10px] font-medium text-slate-400 px-2">
            <span>W1</span><span>W2</span><span>W3</span><span className="font-bold text-slate-700">W4 (Current)</span><span>Projection</span>
          </div>
        </div>
      </div>

      {/* Sales Channel Donut + Operations Milestones with Dark Luxury Headers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-[#0f172a] to-[#1e293b] px-5 py-3 flex items-center justify-between text-white">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span>SALES CHANNEL • VISA INGESTION & PIPELINE</span>
            </div>
            <button onClick={() => onNavigate('pipeline')} className="text-xs font-semibold text-amber-300 hover:underline">
              Kanban Pipeline →
            </button>
          </div>
          <div className="p-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 flex items-center justify-center">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#e2e8f0" strokeWidth="12" />
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#d4af37" strokeWidth="12" strokeDasharray="165 240" strokeLinecap="round" />
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#1e3a8a" strokeWidth="12" strokeDasharray="75 240" strokeDashoffset="-170" strokeLinecap="round" />
                </svg>
                <div className="absolute text-center">
                  <div className="text-2xl font-extrabold text-slate-900">{k.totalLeads}</div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Total Leads</div>
                </div>
              </div>
            </div>
            <div className="sm:col-span-7 space-y-2.5">
              {data.stageDistribution.slice(0, 5).map((item: any) => (
                <div key={item.stage} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-700">{item.stage}</span>
                    <span className="text-slate-900 font-bold">{item.count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#172554] to-amber-500"
                      style={{ width: `${Math.max(8, (item.count / maxStage) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-[#0f172a] to-[#1e293b] px-5 py-3 flex items-center justify-between text-white">
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span>OPERATIONS CHANNEL • CASE PROCESSING & MILESTONES</span>
            </div>
            <button onClick={() => onNavigate('cases')} className="text-xs font-semibold text-amber-300 hover:underline">
              All Cases →
            </button>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="rounded-xl bg-blue-50/80 border border-blue-100 p-3 text-center">
                <div className="text-lg font-bold text-blue-900">{k.activeCases}</div>
                <div className="text-[11px] font-semibold text-blue-700">In Progress</div>
              </div>
              <div className="rounded-xl bg-indigo-50/80 border border-indigo-100 p-3 text-center">
                <div className="text-lg font-bold text-indigo-900">{k.lodgedCases}</div>
                <div className="text-[11px] font-semibold text-indigo-700">Lodged</div>
              </div>
              <div className="rounded-xl bg-emerald-50/80 border border-emerald-100 p-3 text-center">
                <div className="text-lg font-bold text-emerald-900">{k.grantedCases}</div>
                <div className="text-[11px] font-semibold text-emerald-700">Visas Granted</div>
              </div>
            </div>
            <div className="space-y-2">
              {data.cases.slice(0, 3).map((c: any) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 hover:border-blue-200 px-3 py-2.5 transition">
                  <div>
                    <div className="text-xs font-bold text-slate-900">{c.client_name}</div>
                    <div className="text-[11px] text-slate-500">{c.visa_category} • {c.destination} • {c.case_code}</div>
                  </div>
                  <span className="rounded-full bg-slate-100 text-slate-800 px-2.5 py-0.5 text-[11px] font-semibold">
                    {c.process_stage}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Counsellor Performance & Scoring (Manager / Sales Head / Admin ONLY) */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">Counsellor Performance & Management Scoring</h3>
              <p className="text-xs text-slate-500">Visible exclusively to Sales Managers, Sales Heads & Administrators</p>
            </div>
          </div>
          <button onClick={() => onNavigate('reports')} className="text-xs font-semibold text-blue-600 hover:underline">
            Full Score Reports →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-2.5 pr-4">Role / Desk</th>
                <th className="py-2.5 pr-4">Team</th>
                <th className="py-2.5 pr-4">Assigned</th>
                <th className="py-2.5 pr-4">Won</th>
                <th className="py-2.5 pr-4">Overdue F/U</th>
                <th className="py-2.5 pr-4">Revenue</th>
                <th className="py-2.5">Management Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.counsellorPerformance.map((cp: any) => (
                <tr key={cp.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-semibold text-slate-900">{cp.role_title}</td>
                  <td className="py-3 pr-4 text-slate-600">{cp.team} ({cp.branch})</td>
                  <td className="py-3 pr-4 font-medium">{cp.totalLeads}</td>
                  <td className="py-3 pr-4 font-medium text-emerald-700">{cp.wonCount}</td>
                  <td className="py-3 pr-4">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cp.overdueFollowUps > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {cp.overdueFollowUps}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-semibold">AED {Number(cp.revenue).toLocaleString()}</td>
                  <td className="py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-amber-500 rounded-full" style={{ width: `${cp.score}%` }} />
                      </div>
                      <span className="font-bold text-slate-900">{cp.score}/100</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Client Intake & Transactions Flow */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900">Live Client Intake & Pipeline Flow</h3>
          <button onClick={() => onNavigate('leads')} className="text-xs font-semibold text-blue-600 hover:underline">
            All Leads →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-2.5 pr-4">Lead #</th>
                <th className="py-2.5 pr-4">Applicant</th>
                <th className="py-2.5 pr-4">Destination / Visa</th>
                <th className="py-2.5 pr-4">Assigned Role</th>
                <th className="py-2.5 pr-4">Source</th>
                <th className="py-2.5">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.recentLeads.map((l: any) => (
                <tr key={l.id} onClick={() => onSelectLead(l.id)} className="hover:bg-blue-50/40 cursor-pointer">
                  <td className="py-3 pr-4 font-mono font-semibold text-blue-700">{l.lead_code}</td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">{l.applicant_name}</td>
                  <td className="py-3 pr-4 text-slate-600">{l.intended_destination || 'TBD'} • {l.visa_category || 'General'}</td>
                  <td className="py-3 pr-4 text-slate-700">{l.owner_role || 'Unassigned'}</td>
                  <td className="py-3 pr-4 text-slate-600">{l.lead_source}</td>
                  <td className="py-3">
                    <span className="rounded-full bg-slate-100 text-slate-800 px-2.5 py-0.5 text-[11px] font-semibold">
                      {l.pipeline_stage}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const StatCard: React.FC<{ label: string; value: string | number; sub: string; icon: React.ReactNode }> = ({
  label,
  value,
  sub,
  icon,
}) => (
  <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-4">
    <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
      <span>{label}</span>
      {icon}
    </div>
    <div className="text-xl font-bold text-slate-900">{value}</div>
    <div className="text-[11px] text-slate-500 mt-1">{sub}</div>
  </div>
);

const ChannelCard: React.FC<{
  channel: string;
  value: string | number;
  unit: string;
  footerLeft: string;
  footerRight: string;
  sparkColor?: string;
  onClick: () => void;
}> = ({ channel, value, unit, footerLeft, footerRight, sparkColor = '#3b82f6', onClick }) => (
  <button
    onClick={onClick}
    className="relative overflow-hidden text-left rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-amber-400/70 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 p-4 cursor-pointer"
  >
    <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-500 uppercase">
      <span>{channel}</span>
      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
    </div>
    <div className="mt-2 flex items-baseline gap-2">
      <span className="text-xl font-bold text-slate-900">{value}</span>
      <span className="text-xs text-slate-500">{unit}</span>
    </div>
    <svg viewBox="0 0 120 22" className="w-full h-5 mt-1 opacity-75">
      <path d="M 0 18 Q 20 12, 40 15 T 80 8 T 120 12" fill="none" stroke={sparkColor} strokeWidth="2" />
    </svg>
    <div className="mt-1 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
      <span>{footerLeft}</span>
      <span className="font-medium text-slate-700">{footerRight}</span>
    </div>
  </button>
);

const SemiGauge: React.FC<{ label: string; score: string; status: string; pct: number; color: string }> = ({
  label, score, status, pct, color
}) => (
  <div className="flex flex-col items-center text-center">
    <div className="text-xs font-bold text-slate-900 mb-1">
      {score} <span className="rounded bg-emerald-100 text-emerald-700 px-1.5 py-0.5 text-[10px] font-bold">{status}</span>
    </div>
    <svg viewBox="0 0 100 55" className="w-28 h-14">
      <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#e2e8f0" strokeWidth="8" strokeLinecap="round" />
      <path
        d="M 10 50 A 40 40 0 0 1 90 50"
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * 126} 126`}
      />
    </svg>
    <div className="text-[11px] font-semibold text-slate-600 -mt-1">{label}</div>
  </div>
);

const MetricBar: React.FC<{ label: string; score: string; pct: number; color: string }> = ({
  label, score, pct, color
}) => (
  <div>
    <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
      <span>{label}</span>
      <span>{score}</span>
    </div>
    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
      <div className={`h-full rounded-full bg-gradient-to-r ${color}`} style={{ width: `${pct}%` }} />
    </div>
  </div>
);

const RoleHero: React.FC<{ title: string; subtitle: string; gstTime: string }> = ({ title, subtitle, gstTime }) => (
  <div className="rounded-2xl bg-gradient-to-r from-[#0f172a] via-[#172554] to-[#1e293b] p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
    <div>
      <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 border border-amber-400/30 px-3 py-1 text-[11px] font-semibold text-amber-300 mb-2">
        THE GLOBAL AXIS • DUBAI HQ • ACTIVE
      </div>
      <h2 className="text-2xl font-bold tracking-tight">
        {title} <span className="text-amber-400">Portal</span>
      </h2>
      <p className="text-xs text-slate-300 mt-1">{subtitle}</p>
    </div>
    <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-2.5 text-right shrink-0">
      <div className="text-[10px] uppercase tracking-wider text-slate-300">Local Time (GST)</div>
      <div className="text-sm font-mono font-semibold text-white">{gstTime}</div>
    </div>
  </div>
);
