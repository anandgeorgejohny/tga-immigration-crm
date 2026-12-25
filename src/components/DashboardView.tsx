import React, { useEffect, useState } from 'react';
import {
  Users, Briefcase, DollarSign, Clock, CheckCircle2, AlertTriangle,
  ArrowUpRight, PhoneCall, MessageSquare, FileText, TrendingUp, ShieldCheck
} from 'lucide-react';
import { apiFetch, User } from '../api';
import { Tile3D } from './Tile3D';
import { Pipeline3DStage } from './Pipeline3DStage';
import { PROGRAMS, programForCase, stageCoverage } from '../logic/programs';
import { completeness, expiryRadar } from '../logic/documents';
import type { DocumentSlot } from '../logic/documents';
import { escalationLevel, queues as taskQueues, slaStatus } from '../logic/tasks';
import type { CaseTask, TaskStatus } from '../logic/tasks';
import { evaluateHandover } from '../logic/handover';

interface DashboardViewProps {
  user: User;
  onNavigate: (tab: string) => void;
  onSelectLead: (leadId: number) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ user, onNavigate, onSelectLead }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [opsCases, setOpsCases] = useState<any[]>([]);
  const [opsDocuments, setOpsDocuments] = useState<any[]>([]);

  useEffect(() => {
    setLoading(true);
    apiFetch('/api/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
    // Best-effort parallel fetches: these feed the operations queues
    // (verification backlog, expiry radar, SLA/blocked tasks, handover)
    // until the dashboard API returns them itself. Each defaults to []
    // on failure so the dashboard never breaks if they are unavailable.
    apiFetch('/api/cases')
      .then((r: any) => setOpsCases(Array.isArray(r) ? r : (r?.cases ?? [])))
      .catch(() => setOpsCases([]));
    apiFetch('/api/documents')
      .then((r: any) => setOpsDocuments(Array.isArray(r) ? r : (r?.documents ?? [])))
      .catch(() => setOpsDocuments([]));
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

  // ---------- COMPUTED OPERATIONS QUEUES (logic modules, not hardcoded) ----------
  const hasOpsCases = opsCases.length > 0;
  const hasOpsDocuments = opsDocuments.length > 0;

  const normaliseTaskStatus = (raw: any): TaskStatus => {
    const v = String(raw ?? 'Open').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (v === 'in_progress') return 'in_progress';
    if (v === 'on_hold' || v === 'waiting_client') return 'waiting_client';
    if (v === 'waiting_authority') return 'waiting_authority';
    if (v === 'waiting_payment') return 'waiting_payment';
    if (v === 'completed' || v === 'complete' || v === 'done') return 'completed';
    if (v === 'cancelled' || v === 'canceled') return 'cancelled';
    return 'open';
  };
  const allTasks: CaseTask[] = opsCases.flatMap((c: any) =>
    (Array.isArray(c.tasks) ? c.tasks : []).map((t: any) => {
      const assignee = t.assigned_to ?? t.assignee ?? t.owner ?? t.assigneeId ?? t.assigned_user_id;
      return {
        ...t,
        id: String(t.id ?? `${c.id ?? c.case_code}-${t.title ?? t.task_type ?? 'task'}`),
        caseId: String(c.id ?? c.case_code ?? ''),
        case_code: c.case_code,
        client_name: c.client_name,
        title: t.title ?? t.task_type ?? 'Task',
        dueAt: t.due_date ?? t.dueAt ?? null,
        status: normaliseTaskStatus(t.status),
        assigneeId: assignee != null && assignee !== '' ? String(assignee) : null,
      } as CaseTask;
    }),
  );
  const opsTaskQueues = taskQueues(allTasks, String(user.id));
  const pendingTaskCount = allTasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'cancelled',
  ).length;
  const escalatedTaskCount = opsTaskQueues.overdue.filter(
    (t) => escalationLevel(t) !== 'none',
  ).length;

  const isDocVerified = (d: any): boolean =>
    d.verified === true || String(d.status ?? '').trim().toLowerCase() === 'verified';
  const isDocArchived = (d: any): boolean =>
    String(d.status ?? '').trim().toLowerCase() === 'archived';
  const adaptedDocuments = opsDocuments.map((d: any) => {
    const rawStatus = String(d.status ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const known = ['requested', 'uploaded', 'under_review', 'verified', 'rejected', 'expired', 'archived'];
    const expiryDate = d.expiry_date || d.expiryDate || null;
    return {
      ...d,
      expiryDate: expiryDate && !Number.isNaN(Date.parse(expiryDate)) ? expiryDate : null,
      status: isDocVerified(d) ? 'verified' : known.includes(rawStatus) ? rawStatus : 'uploaded',
      mandatory: d.mandatory ?? d.is_mandatory ?? true,
      label: d.doc_name ?? d.label ?? d.file_name ?? 'Document',
    } as unknown as DocumentSlot;
  });
  const verificationBacklog = opsDocuments.filter((d: any) => !isDocVerified(d) && !isDocArchived(d));
  const verifiedDocumentCount = opsDocuments.filter((d: any) => isDocVerified(d) && !isDocArchived(d)).length;
  const activeDocumentCount = opsDocuments.filter((d: any) => !isDocArchived(d)).length;
  let expiry = { expired: [] as any[], within30: [] as any[] };
  try {
    const radar = expiryRadar(adaptedDocuments);
    expiry = { expired: radar.expired, within30: radar.within30 };
  } catch {
    expiry = { expired: [], within30: [] };
  }
  const expiringDocumentCount = expiry.expired.length + expiry.within30.length;

  const caseCompleteness = (c: any) => {
    const docs = adaptedDocuments.filter((d: any) =>
      ((d.case_id ?? d.caseId) != null && c.id != null &&
        String(d.case_id ?? d.caseId) === String(c.id)) ||
      (d.case_code != null && c.case_code != null && d.case_code === c.case_code));
    return docs.length > 0 ? completeness(docs) : null;
  };
  const missingMandatoryCount = (c: any): number => caseCompleteness(c)?.blocking.length ?? 0;
  const readyCaseCount = (() => {
    if (!hasOpsCases || !hasOpsDocuments) return null;
    const scored = opsCases.map((c: any) => caseCompleteness(c)).filter(Boolean) as any[];
    return scored.length > 0 ? scored.filter((x: any) => x.percent >= 65).length : null;
  })();

  const handoverCases = opsCases.filter((c: any) =>
    String(c.status ?? '').toLowerCase().includes('handover') ||
    c.process_stage === 'Getting Started');
  const handoverEvaluations = handoverCases.map((c: any) => {
    let evaluation: any = null;
    try {
      evaluation = evaluateHandover({
        ...c,
        agreement_signed: c.agreement_signed ?? c.agreementSigned,
        payment_cleared_or_plan: c.payment_cleared_or_plan ?? c.paymentClearedOrPlan,
        kyc_complete: c.kyc_complete ?? c.kycComplete,
        documents_received: c.documents_received ?? c.documentsReceived ??
          (caseCompleteness(c)?.mandatoryVerified ? true : undefined),
        client_brief: c.client_brief ?? c.clientBrief ??
          (c.client_brief_text || c.sales_notes || c.brief ? true : undefined),
      });
    } catch {
      evaluation = null;
    }
    return { caseRecord: c, evaluation };
  });
  const handoverMissingGateCount = handoverEvaluations.reduce(
    (sum: number, h: any) => sum + (h.evaluation?.missing?.length ?? 0), 0);
  const handoverReadyCount = handoverEvaluations.filter((h: any) => h.evaluation?.ready).length;

  let programCoverage: ReturnType<typeof stageCoverage> | null = null;
  try {
    programCoverage = hasOpsCases ? stageCoverage(opsCases) : null;
  } catch {
    programCoverage = null;
  }
  const programsCoveredCount = programCoverage?.programs.filter((pr) => pr.totalClients > 0).length ?? 0;
  const programCoverageLabel = `${programsCoveredCount}/${PROGRAMS.length}`;

  // ---------- SALES EXECUTIVE PERSONAL DASHBOARD ----------
  if (data.roleView === 'sales_executive') {
    const r = data.myResults;
    return (
      <div className="space-y-6">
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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Pending Documents" value={hasOpsDocuments ? verificationBacklog.length : k.pendingDocuments} sub="Awaiting verification" icon={<Clock className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Verified Documents" value={hasOpsDocuments ? verifiedDocumentCount : k.verifiedDocuments} sub="Cleared for filing" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Expiring Documents" value={hasOpsDocuments ? expiringDocumentCount : k.expiringDocuments} sub="Renewal alert" icon={<AlertTriangle className="w-4 h-4 text-rose-600" />} />
          <StatCard label="Ready for Submission" value={readyCaseCount ?? k.casesReadyForSubmission} sub="Cases >= 65%" icon={<Briefcase className="w-4 h-4 text-blue-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Document Verification Queue</h3>
            <button onClick={() => onNavigate('documents')} className="text-xs font-semibold text-blue-600 hover:underline">Open Document Vault →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.documents.map((d: any) => {
              const expiryRaw = d.expiry_date || d.expiryDate;
              const expiryDays = expiryRaw && !Number.isNaN(Date.parse(expiryRaw))
                ? Math.round((new Date(expiryRaw).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000)
                : null;
              const uploader = d.uploaded_by ?? d.uploadedBy;
              const makerChecker = uploader != null && uploader !== '' &&
                (String(uploader) === String(user.role_title) || String(uploader) === String(user.username));
              return (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{d.doc_name}</div><div className="text-slate-500">{d.file_name} • {d.doc_category}</div></div>
                <div className="text-right">
                  {expiryDays !== null && (
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${expiryDays < 0 ? 'bg-rose-100 text-rose-700' : expiryDays <= 30 ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'}`}>
                      {expiryDays < 0 ? `Expired ${Math.abs(expiryDays)}d ago` : `Expires in ${expiryDays}d`}
                    </span>
                  )}{' '}
                  {makerChecker && (
                    <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">Maker-checker</span>
                  )}{' '}
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${d.verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{d.verified ? 'Verified' : 'Pending Review'}</span>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ---------- CASE PROCESSING OFFICER DASHBOARD ----------
  if (data.roleView === 'case_officer') {
    const k = data.kpis;
    const caseStageText = (c: any) => `${c.status ?? ''} ${c.process_stage ?? ''}`.toLowerCase();
    const computedInProgress = opsCases.filter((c: any) => !/lodged|submitted|granted|decision|completed|closed/.test(caseStageText(c))).length;
    const computedSubmitted = opsCases.filter((c: any) => /lodged|submitted/.test(caseStageText(c))).length;
    const computedGranted = opsCases.filter((c: any) => /granted/.test(caseStageText(c))).length;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <StatCard label="Cases in Progress" value={hasOpsCases ? computedInProgress : k.casesInProgress} sub="Active preparation" icon={<Briefcase className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Submitted Cases" value={hasOpsCases ? computedSubmitted : k.submittedCases} sub="Lodged with authority" icon={<Clock className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Awaiting Action" value={allTasks.length > 0 ? opsTaskQueues.blocked.length : k.awaitingClientAction} sub="Pending approval/hold" icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Visa Decisions" value={hasOpsCases ? computedGranted : k.visaDecisionUpdates} sub="Granted" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Active Casework & TMS Queue</h3>
            <button onClick={() => onNavigate('cases')} className="text-xs font-semibold text-blue-600 hover:underline">Manage Cases →</button>
          </div>
          <div className="space-y-2 text-xs">
            {data.cases.map((c: any) => {
              const program = programForCase(c);
              const forCase = (t: CaseTask) => String(t.caseId ?? '') === String(c.id ?? '') ||
                ((t as any).case_code != null && (t as any).case_code === c.case_code);
              const overdueTask = opsTaskQueues.overdue.find(forCase);
              const blockedTask = opsTaskQueues.blocked.find(forCase);
              const dueTodayTask = opsTaskQueues.dueToday.find(forCase);
              const nextTask = overdueTask ?? blockedTask ?? dueTodayTask ??
                opsTaskQueues.myTasks.find(forCase);
              const nextAction = c.next_action || nextTask?.title;
              return (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                <div><div className="font-bold">{c.client_name} ({c.case_code})</div><div className="text-slate-500">{c.visa_category} • {c.destination}</div></div>
                <div className="text-right">
                  {program && (
                    <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-[11px] font-semibold">{program.name}</span>
                  )}{' '}
                  {overdueTask ? (
                    <span className="rounded-full bg-rose-100 text-rose-700 px-2.5 py-0.5 text-[11px] font-semibold">SLA breached</span>
                  ) : blockedTask ? (
                    <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">Blocked</span>
                  ) : dueTodayTask ? (
                    <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">Due today</span>
                  ) : nextAction ? (
                    <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-[11px] font-semibold">{nextAction}</span>
                  ) : null}{' '}
                  <span className="rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 font-semibold">{c.process_stage} ({c.progress_percent}%)</span>
                </div>
              </div>
              );
            })}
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
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <StatCard label="Active Cases" value={k.activeCases} sub="In processing" icon={<Briefcase className="w-4 h-4 text-blue-600" />} />
          <StatCard label="Lodged" value={k.lodgedCases} sub="With authorities" icon={<Clock className="w-4 h-4 text-indigo-600" />} />
          <StatCard label="Visas Granted" value={k.grantedCases} sub="Approved" icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />} />
          <StatCard label="Pending Tasks" value={allTasks.length > 0 ? pendingTaskCount : k.pendingTasks} sub="TMS queue" icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
          <StatCard label="Unverified Docs" value={hasOpsDocuments ? verificationBacklog.length : k.unverifiedDocs} sub="Needs review" icon={<FileText className="w-4 h-4 text-rose-600" />} />
          <StatCard label="Handover Queue" value={hasOpsCases ? handoverCases.length : k.pendingHandovers} sub="From Won sales" icon={<Users className="w-4 h-4 text-slate-700" />} />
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
              {data.cases.map((c: any) => {
                const program = programForCase(c);
                const missingMandatory = missingMandatoryCount(c);
                return (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{c.client_name}</div>
                    <div className="text-xs text-slate-500">
                      {c.case_code} • {c.visa_category} • {c.destination}
                    </div>
                  </div>
                  <div className="text-right">
                    {program && (
                      <span className="inline-block rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-[11px] font-semibold">
                        {program.name}
                      </span>
                    )}{' '}
                    {missingMandatory > 0 && (
                      <span className="inline-block rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">
                        {missingMandatory} missing mandatory
                      </span>
                    )}{' '}
                    <span className="inline-block rounded-full bg-blue-50 text-blue-700 px-2.5 py-0.5 text-[11px] font-semibold">
                      {c.process_stage} ({c.progress_percent}%)
                    </span>
                  </div>
                </div>
                );
              })}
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Verification Backlog</h3>
                <p className="text-xs text-slate-500">
                  {hasOpsDocuments ? verificationBacklog.length : k.unverifiedDocs} unverified • Programs covered {hasOpsCases ? programCoverageLabel : '—'}
                </p>
              </div>
              <button onClick={() => onNavigate('documents')} className="text-xs font-semibold text-blue-600 hover:underline">
                View All →
              </button>
            </div>
            <div className="space-y-2.5">
              {verificationBacklog.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No documents awaiting verification.</p>
              ) : (
                verificationBacklog.slice(0, 5).map((d: any) => (
                  <div key={d.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{d.doc_name || d.label || d.file_name}</div>
                      <div className="text-xs text-slate-500">{d.file_name} • {d.doc_category}</div>
                    </div>
                    <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[11px] font-semibold">
                      Pending Review
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Expiry Radar</h3>
                <p className="text-xs text-slate-500">
                  {expiry.expired.length} expired • {expiry.within30.length} within 30 days
                </p>
              </div>
              <button onClick={() => onNavigate('documents')} className="text-xs font-semibold text-blue-600 hover:underline">
                View All →
              </button>
            </div>
            <div className="space-y-2.5">
              {expiry.expired.length + expiry.within30.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No documents expiring within 30 days.</p>
              ) : (
                [...expiry.expired, ...expiry.within30].slice(0, 5).map((entry: any, entryIdx: number) => (
                  <div key={entry.document.id ?? entryIdx} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{entry.document.doc_name || entry.document.label || entry.document.file_name}</div>
                      <div className="text-xs text-slate-500">{entry.document.file_name} • {entry.expiryDate}</div>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${entry.daysLeft < 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                      {entry.daysLeft < 0 ? `Expired ${Math.abs(entry.daysLeft)}d ago` : `Expires in ${entry.daysLeft}d`}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">SLA &amp; Blocked Tasks</h3>
                <p className="text-xs text-slate-500">
                  {opsTaskQueues.overdue.length} overdue ({escalatedTaskCount} escalated) • {opsTaskQueues.blocked.length} blocked • {opsTaskQueues.dueToday.length} due today
                  {hasOpsCases ? ` • ${handoverCases.length} handovers (${handoverReadyCount} ready, ${handoverMissingGateCount} missing gates)` : ''}
                </p>
              </div>
              <button onClick={() => onNavigate('cases')} className="text-xs font-semibold text-blue-600 hover:underline">
                View All →
              </button>
            </div>
            <div className="space-y-2.5">
              {opsTaskQueues.overdue.length + opsTaskQueues.blocked.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No overdue or blocked tasks.</p>
              ) : (
                [...opsTaskQueues.overdue, ...opsTaskQueues.blocked.filter((t) => !opsTaskQueues.overdue.includes(t))]
                  .slice(0, 5)
                  .map((t: CaseTask) => {
                    const sla = slaStatus(t);
                    const escalation = escalationLevel(t);
                    return (
                      <div key={t.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{t.title}</div>
                          <div className="text-xs text-slate-500">
                            {(t as any).case_code} • {(t as any).client_name} • Due {t.dueAt || 'TBD'}
                          </div>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sla.status === 'breached' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                          {sla.status === 'breached' ? `Overdue • ${escalation}` : 'Blocked'}
                        </span>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- EXECUTIVE / SALES MANAGER / SALES HEAD / ADMIN DASHBOARD ----------
  const k = data.kpis;
  const maxStage = Math.max(1, ...data.stageDistribution.map((s: any) => s.count));
  // Computed quality scores (fall back to the previous fixed values when
  // the underlying ops data has not loaded / is unavailable).
  const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  const scoreOf = (pct: number) => `${Math.round(pct / 10)}/10`;
  const documentReadinessPct = hasOpsDocuments && activeDocumentCount > 0
    ? clampPct((verifiedDocumentCount / activeDocumentCount) * 100) : 82;
  const lodgedCaseCount = hasOpsCases
    ? opsCases.filter((c: any) => /lodged|submitted/i.test(`${c.status ?? ''} ${c.process_stage ?? ''}`)).length
    : k.lodgedCases;
  const activeCaseCount = hasOpsCases
    ? opsCases.filter((c: any) => !/granted|completed|closed/i.test(`${c.status ?? ''} ${c.process_stage ?? ''}`)).length
    : k.activeCases;
  const authorityClearancePct = activeCaseCount > 0
    ? clampPct((lodgedCaseCount / activeCaseCount) * 100) : 74;
  const compliancePct = hasOpsDocuments || allTasks.length > 0
    ? clampPct(100 - ((verificationBacklog.length + opsTaskQueues.overdue.length) /
        Math.max(1, activeDocumentCount + pendingTaskCount)) * 100)
    : 92;
  const salesConversionPct = k.winRate != null ? clampPct(Number(k.winRate)) : 80;
  const approvalQualityPct = k.discountApprovalsPending != null
    ? clampPct(100 - Math.min(40, Number(k.discountApprovalsPending) * 5)) : 96;
  const stageTotal = data.stageDistribution.reduce((sum: number, x: any) => sum + (x.count || 0), 0);
  const donutFirst = stageTotal > 0
    ? Math.round(((data.stageDistribution[0]?.count || 0) / stageTotal) * 240) : 165;
  const donutSecond = stageTotal > 0
    ? Math.round(((data.stageDistribution[1]?.count || 0) / stageTotal) * 240) : 75;
  const pipelineCaseA = (hasOpsCases ? opsCases[0] : undefined) ?? data.cases?.[0];
  const pipelineCaseB = (hasOpsCases ? opsCases[1] : undefined) ?? data.cases?.[1];
  const heightFromProgress = (c: any, fallback: number) =>
    c?.progress_percent != null ? Math.max(0.2, Math.min(0.95, Number(c.progress_percent) / 100)) : fallback;

  return (
    <div className="space-y-6">
      {/* 5-Channel Telemetry Strip with 3D Interactive Tilt & Annotations */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Tile3D
          annotation={{
            title: 'Sales Ingestion & SLA',
            badge: `${k.leadsToday} today`,
            detail: `${k.totalLeads} total leads • ${k.notContacted} awaiting first contact (30m SLA target).`,
          }}
          onSelect={() => onNavigate('leads')}
        >
          <ChannelCard
            channel="CHANNEL 1 • SALES"
            value={k.totalLeads}
            unit="Total Leads"
            footerLeft={`Today: ${k.leadsToday}`}
            footerRight={`Not contacted: ${k.notContacted}`}
            sparkColor="#3b82f6"
          />
        </Tile3D>
        <Tile3D
          annotation={{
            title: 'Operations Caseload',
            badge: `${k.activeCases} active`,
            detail: `${k.lodgedCases} lodged with authorities • ${k.grantedCases} visas granted.` +
              (hasOpsDocuments || hasOpsCases
                ? ` ${verificationBacklog.length} docs awaiting verification • ${expiringDocumentCount} expiring • ${hasOpsCases ? handoverCases.length : k.pendingHandovers} handovers pending • Programs covered ${hasOpsCases ? programCoverageLabel : '—'}.`
                : ''),
          }}
          onSelect={() => onNavigate('cases')}
        >
          <ChannelCard
            channel="CHANNEL 2 • OPS"
            value={k.activeCases}
            unit="Active Cases"
            footerLeft={`Lodged: ${k.lodgedCases}`}
            footerRight={`Granted: ${k.grantedCases}`}
            sparkColor="#6366f1"
          />
        </Tile3D>
        <Tile3D
          annotation={{
            title: 'Finance & Retainer Ledger',
            badge: `${k.winRate}% Win`,
            detail: `AED ${Number(k.revenueCollected).toLocaleString()} collected • AED ${Number(k.pendingReceivables).toLocaleString()} pending receivables.`,
          }}
          onSelect={() => onNavigate('finance')}
        >
          <ChannelCard
            channel="CHANNEL 3 • FINANCE"
            value={`AED ${Number(k.revenueCollected).toLocaleString()}`}
            unit="Collected"
            footerLeft={`Receivables: AED ${Number(k.pendingReceivables).toLocaleString()}`}
            footerRight={`Win Rate: ${k.winRate}%`}
            sparkColor="#10b981"
          />
        </Tile3D>
        <Tile3D
          annotation={{
            title: 'Workforce Attendance',
            badge: `${k.staffOnDuty} On Duty`,
            detail: `${k.pendingLeaves} pending leave requests across Dubai HQ & Abu Dhabi desks.`,
          }}
          onSelect={() => onNavigate('hrms')}
        >
          <ChannelCard
            channel="CHANNEL 4 • WORKFORCE"
            value={`${k.staffOnDuty} / 16`}
            unit="On Duty"
            footerLeft={`Pending Leaves: ${k.pendingLeaves}`}
            footerRight="Dubai & Abu Dhabi"
            sparkColor="#f59e0b"
          />
        </Tile3D>
        <Tile3D
          annotation={{
            title: 'Governance & Approvals',
            badge: `${k.discountApprovalsPending} pending`,
            detail: `${k.overdueFollowUps} overdue follow-ups • ${k.unassignedLeads} unassigned leads.`,
          }}
          onSelect={() => onNavigate('reports')}
        >
          <ChannelCard
            channel="CHANNEL 5 • GOVERNANCE"
            value={k.discountApprovalsPending}
            unit="Approvals Needed"
            footerLeft={`Overdue F/U: ${k.overdueFollowUps}`}
            footerRight={`Unassigned: ${k.unassignedLeads}`}
            sparkColor="#ec4899"
          />
        </Tile3D>
      </div>

      {/* Quality Telemetry Gauges (3D Tilt) + Three.js 3D Trajectory Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Tile3D
          className="lg:col-span-5"
          maxTilt={5}
          annotation={{
            title: 'Quality & Compliance Telemetry',
            badge: 'Audit: Passed',
            detail: `Document Readiness ${scoreOf(documentReadinessPct)}, Authority Clearance ${scoreOf(authorityClearancePct)}, AML & PDPL Screening ${scoreOf(compliancePct)}.`,
          }}
        >
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between pr-8">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quality Telemetry</div>
                <h3 className="text-sm font-bold text-slate-900">Operational Gauges & Metrics</h3>
              </div>
              <span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold">Audit: Passed</span>
            </div>
            <div className="grid grid-cols-2 gap-4 py-1">
              <SemiGauge label="Sales Conversion" score={scoreOf(salesConversionPct)} status="Optimal" pct={salesConversionPct} color="#d97706" />
              <SemiGauge label="Approval Quality" score={scoreOf(approvalQualityPct)} status="Good" pct={approvalQualityPct} color="#10b981" />
            </div>
            <div className="space-y-2.5 pt-1 text-xs">
              <MetricBar label="Document Readiness & Vault" score={scoreOf(documentReadinessPct)} pct={documentReadinessPct} color="from-amber-400 to-emerald-500" />
              <MetricBar label="Authority Clearance & SLA" score={scoreOf(authorityClearancePct)} pct={authorityClearancePct} color="from-amber-400 to-blue-500" />
              <MetricBar label="Compliance & AML Screening" score={scoreOf(compliancePct)} pct={compliancePct} color="from-emerald-400 to-emerald-600" />
            </div>
          </div>
        </Tile3D>

        <div className="tga-panel lg:col-span-7 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Interactive 3D Trajectory • Drag to Orbit</div>
              <h3 className="text-sm font-bold text-slate-900">Pipeline Revenue &amp; Caseload 3D Stage</h3>
            </div>
            <span className="rounded-full bg-[#0f172a] text-amber-300 px-3 py-1 text-[10px] font-bold">
              {k.activeCases} Active Cases • AED {Number(k.revenueCollected).toLocaleString()}
            </span>
          </div>
          <Pipeline3DStage
            nodes={[
              {
                id: 'w1',
                label: 'W1',
                valueText: 'Baseline Intake',
                heightScore: k.totalLeads > 0
                  ? Math.max(0.2, Math.min(0.6, 0.25 + (k.leadsToday / k.totalLeads) * 0.5)) : 0.34,
                annotation: 'Initial weekly lead & consultation baseline across Dubai & Abu Dhabi desks.',
                accentHex: 0x263f68,
              },
              {
                id: 'w2',
                label: 'W2',
                valueText: pipelineCaseA
                  ? `${pipelineCaseA.case_code} • ${pipelineCaseA.destination}` : 'TGA-CS-2002 • Canada PR',
                heightScore: heightFromProgress(pipelineCaseA, 0.48),
                annotation: pipelineCaseA
                  ? `${pipelineCaseA.client_name} — ${pipelineCaseA.visa_category} (${pipelineCaseA.process_stage}, ${pipelineCaseA.progress_percent}% complete).`
                  : 'Maya Al Marri — Canada Express Entry (WES ECA submitted, 68% complete).',
                accentHex: 0x263f68,
              },
              {
                id: 'w3',
                label: 'W3',
                valueText: pipelineCaseB
                  ? `${pipelineCaseB.case_code} • ${pipelineCaseB.destination}` : 'TGA-CS-2003 • Australia',
                heightScore: heightFromProgress(pipelineCaseB, 0.62),
                annotation: pipelineCaseB
                  ? `${pipelineCaseB.client_name} — ${pipelineCaseB.visa_category} (${pipelineCaseB.process_stage}, ${pipelineCaseB.progress_percent}% complete).`
                  : 'Omar Al Nuaimi — Australia Student Visa (CoE received, lodged, 88% complete).',
                accentHex: 0x263f68,
              },
              {
                id: 'w4',
                label: 'W4 (Current)',
                valueText: `AED ${Number(k.revenueCollected).toLocaleString()} Collected`,
                heightScore: Number(k.revenueCollected) + Number(k.pendingReceivables) > 0
                  ? Math.max(0.5, Math.min(0.98,
                      Number(k.revenueCollected) / (Number(k.revenueCollected) + Number(k.pendingReceivables))))
                  : 0.94,
                annotation: `Active Peak Caseload: ${k.activeCases} Active Cases • TGA-CS-2001 UAE Golden Visa • Receivables AED ${Number(k.pendingReceivables).toLocaleString()}.`,
                accentHex: 0xd5ad65,
              },
              {
                id: 'proj',
                label: 'Projection',
                valueText: 'Target Trajectory',
                heightScore: k.winRate != null
                  ? Math.max(0.4, Math.min(0.95, Number(k.winRate) / 100)) : 0.78,
                annotation: 'Projected next-period retainer inflow across Dubai HQ & Abu Dhabi desks.',
                accentHex: 0x14294b,
              },
            ]}
          />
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
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#d4af37" strokeWidth="12" strokeDasharray={`${donutFirst} 240`} strokeLinecap="round" />
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#1e3a8a" strokeWidth="12" strokeDasharray={`${donutSecond} 240`} strokeDashoffset={`${-(donutFirst + 5)}`} strokeLinecap="round" />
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
      <div className="tga-panel p-5">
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
      <div className="tga-panel p-5">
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
  <div className="tga-panel rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
    <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
      <span>{label}</span>
      {icon}
    </div>
    <div className="text-xl font-bold text-slate-900 tabular-nums">{value}</div>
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
}> = ({ channel, value, unit, footerLeft, footerRight, sparkColor = '#3b82f6' }) => (
  <div className="p-4">
    <div className="flex items-center justify-between text-[10px] font-bold tracking-wider text-slate-500 uppercase pr-7">
      <span>{channel}</span>
      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
    </div>
    <div className="mt-2 flex items-baseline gap-2">
      <span className="text-xl font-bold text-slate-900 tabular-nums">{value}</span>
      <span className="text-xs text-slate-500">{unit}</span>
    </div>
    <svg viewBox="0 0 120 22" className="w-full h-5 mt-1 opacity-75">
      <path d="M 0 18 Q 20 12, 40 15 T 80 8 T 120 12" fill="none" stroke={sparkColor} strokeWidth="2" />
    </svg>
    <div className="mt-1 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
      <span>{footerLeft}</span>
      <span className="font-medium text-slate-700">{footerRight}</span>
    </div>
  </div>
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
