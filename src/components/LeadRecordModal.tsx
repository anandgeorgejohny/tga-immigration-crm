import React, { useEffect, useState } from 'react';
import {
  X, PhoneCall, Sparkles, Check, AlertCircle, Calendar, FileText,
  DollarSign, ArrowRightLeft, ShieldAlert, Clock
} from 'lucide-react';
import { apiFetch, User } from '../api';

interface LeadRecordModalProps {
  leadId: number;
  user: User;
  onClose: () => void;
  onUpdated: () => void;
}

const STAGES = [
  'New Lead', 'Assigned', 'Contact Attempted', 'Contacted', 'Qualified',
  'Consultation Booked', 'Consultation Completed', 'Proposal Sent',
  'Payment Pending', 'Won', 'Lost', 'Follow-Up Later', 'Disqualified'
];

const LOST_REASONS = [
  'No response', 'Price too high', 'Chose competitor', 'Not ready',
  'Family decision pending', 'Documents unavailable', 'Destination changed',
  'Visa category changed', 'Payment issue', 'Not suitable',
  'Incorrect contact information', 'Duplicate', 'Other'
];

export const LeadRecordModal: React.FC<LeadRecordModalProps> = ({ leadId, user, onClose, onUpdated }) => {
  const [record, setRecord] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Activity form
  const [actMethod, setActMethod] = useState('Phone');
  const [actOutcome, setActOutcome] = useState('Contacted successfully');
  const [actNotes, setActNotes] = useState('');
  const [actNextAction, setActNextAction] = useState('');
  const [actFollowUp, setActFollowUp] = useState(new Date().toISOString().slice(0, 10));

  // AI suggestion state
  const [aiDismissed, setAiDismissed] = useState(false);

  // Stage transition form
  const [targetStage, setTargetStage] = useState('');
  const [stageFields, setStageFields] = useState<any>({});

  // Reassign
  const [reassignTo, setReassignTo] = useState('');
  const [reassignReason, setReassignReason] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [res, uRes] = await Promise.all([
        apiFetch(`/api/leads/${leadId}`),
        apiFetch('/api/users'),
      ]);
      setRecord(res);
      setUsers(uRes.users || []);
      setTargetStage(res.lead.pipeline_stage);
      setStageFields({ ...res.lead });
      setActNextAction(res.lead.next_action || '');
      if (res.lead.next_follow_up_date) setActFollowUp(res.lead.next_follow_up_date);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [leadId]);

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/leads/${leadId}/activities`, {
        method: 'POST',
        body: JSON.stringify({
          activity_type: actMethod === 'WhatsApp' ? 'Contact Attempt' : 'Contact Attempt',
          contact_method: actMethod,
          outcome: actOutcome,
          notes: actNotes,
          next_action: actNextAction,
          next_follow_up_date: actFollowUp,
        }),
      });
      setActNotes('');
      setSuccess('Activity logged and follow-up updated.');
      await load();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleStageChange = async () => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/leads/${leadId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: targetStage, fields: stageFields }),
      });
      setSuccess(`Stage updated to ${targetStage}`);
      await load();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveProps = async () => {
    setError('');
    setSuccess('');
    try {
      await apiFetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify(stageFields),
      });
      setSuccess('Lead properties saved.');
      await load();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReassign = async () => {
    if (!reassignTo) return;
    setError('');
    try {
      await apiFetch(`/api/leads/${leadId}/reassign`, {
        method: 'POST',
        body: JSON.stringify({ assigned_to: Number(reassignTo), reassignment_reason: reassignReason }),
      });
      setSuccess('Lead reassigned.');
      setReassignReason('');
      await load();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDiscountDecision = async (decision: 'Approved' | 'Rejected') => {
    setError('');
    try {
      await apiFetch(`/api/leads/${leadId}/discount-approval`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setSuccess(`Discount ${decision.toLowerCase()}.`);
      await load();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading || !record) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
        <div className="bg-white rounded-2xl p-8 text-sm text-slate-600">Loading record...</div>
      </div>
    );
  }

  const lead = record.lead;
  const activities = record.activities || [];
  const canManage = ['sales_manager', 'sales_head', 'administrator'].includes(user.role);

  const aiSuggestion = !lead.first_contact_at
    ? {
        title: 'Suggested Next Step: Immediate First-Contact Call',
        basis: `Based on ${lead.lead_source} enquiry received at ${new Date(lead.received_at).toLocaleTimeString()}`,
        actionText: `Call ${lead.applicant_name} on ${lead.phone} and verify ${lead.visa_category || 'eligibility'}`,
      }
    : lead.pipeline_stage === 'Qualified'
    ? {
        title: 'Suggested Next Step: Book Consultation Slot',
        basis: `Based on completed qualification (${lead.intended_destination}, budget ${lead.approx_budget || 'confirmed'})`,
        actionText: 'Send Video/Office consultation booking link for tomorrow 14:00 GST',
      }
    : {
        title: 'Suggested Next Step: Follow-Up & Retainer Progression',
        basis: `Based on ${activities.length} logged activities in stage "${lead.pipeline_stage}"`,
        actionText: lead.next_action || 'Confirm applicant timeline and share next milestone',
      };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="w-full max-w-6xl max-h-[92vh] bg-[#f8fafc] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#0f172a] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs bg-amber-400/20 text-amber-300 px-2.5 py-0.5 rounded-full font-semibold">
                {lead.lead_code}
              </span>
              <h2 className="text-lg font-bold">{lead.applicant_name}</h2>
              <span className="text-xs bg-white/15 px-2.5 py-0.5 rounded-full">{lead.pipeline_stage}</span>
              <span className="text-[11px] bg-emerald-400/20 text-emerald-300 px-2 py-0.5 rounded-full font-semibold">
                Score: {lead.lead_score ?? 72}/100 • {lead.priority || 'P2'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              {lead.email || 'No email'} • {lead.phone} • Source: {lead.lead_source} ({lead.campaign_name || 'Direct'}) • Owner: {lead.owner_role || 'Unassigned'}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-300 hover:text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {(error || success) && (
          <div className={`px-6 py-2.5 text-xs font-semibold flex items-center gap-2 ${error ? 'bg-red-50 text-red-700 border-b border-red-200' : 'bg-emerald-50 text-emerald-700 border-b border-emerald-200'}`}>
            {error ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            <span>{error || success}</span>
          </div>
        )}

        {/* 3-Zone Record Layout */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
          {/* ZONE 1: Key Properties & Progressive Stage Form */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Lead Properties</h3>
                <button
                  type="button"
                  onClick={handleSaveProps}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Save Changes
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <Field label="Destination" value={stageFields.intended_destination || ''} onChange={(v) => setStageFields({ ...stageFields, intended_destination: v })} />
                <Field label="Visa Category" value={stageFields.visa_category || ''} onChange={(v) => setStageFields({ ...stageFields, visa_category: v })} />
                <Field label="UAE Emirate" value={stageFields.current_emirate || ''} onChange={(v) => setStageFields({ ...stageFields, current_emirate: v })} />
                <Field label="Nationality" value={stageFields.nationality || ''} onChange={(v) => setStageFields({ ...stageFields, nationality: v })} />
                <Field label="Education" value={stageFields.education_level || ''} onChange={(v) => setStageFields({ ...stageFields, education_level: v })} />
                <Field label="Occupation" value={stageFields.occupation || ''} onChange={(v) => setStageFields({ ...stageFields, occupation: v })} />
                <Field label="English Test" value={stageFields.english_test_status || ''} onChange={(v) => setStageFields({ ...stageFields, english_test_status: v })} />
                <Field label="Budget" value={stageFields.approx_budget || ''} onChange={(v) => setStageFields({ ...stageFields, approx_budget: v })} />
                <Field label="Timeline" value={stageFields.intended_timeline || ''} onChange={(v) => setStageFields({ ...stageFields, intended_timeline: v })} />
                <Field label="Next Action" value={stageFields.next_action || ''} onChange={(v) => setStageFields({ ...stageFields, next_action: v })} />
                <SelectField label="Expectation" value={stageFields.expectation || 'Ready to Start'} options={['Ready to Start', 'Interested but Thinking', 'Needs Meeting', 'Future Follow-up', 'Callback Requested', 'DNQ']} onChange={(v) => setStageFields({ ...stageFields, expectation: v })} />
                <SelectField label="Priority" value={stageFields.priority || 'P2'} options={['P1', 'P2', 'P3', 'P4']} onChange={(v) => setStageFields({ ...stageFields, priority: v })} />
              </div>
              <label className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-2 text-[11px] font-semibold text-emerald-900">
                <input
                  type="checkbox"
                  checked={Number(stageFields.anti_misselling_attested ?? 1) === 1}
                  onChange={(e) => setStageFields({ ...stageFields, anti_misselling_attested: e.target.checked ? 1 : 0 })}
                />
                Anti-Mis-Selling: No Guaranteed Visa Promised
              </label>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Initial Requirement / Objective</label>
                <textarea
                  rows={2}
                  value={stageFields.initial_requirement || ''}
                  onChange={(e) => setStageFields({ ...stageFields, initial_requirement: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            {canManage && (
              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <ArrowRightLeft className="w-3.5 h-3.5" /> Manager Reassignment
                </h3>
                <select
                  value={reassignTo}
                  onChange={(e) => setReassignTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="">Select Role / Counsellor...</option>
                  {users.filter((u) => u.role === 'sales_executive').map((u) => (
                    <option key={u.id} value={u.id}>{u.role_title} ({u.team})</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Reassignment reason"
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleReassign}
                  className="w-full rounded-lg bg-slate-900 text-white text-xs font-semibold py-1.5 hover:bg-slate-800"
                >
                  Reassign Lead
                </button>
              </div>
            )}
          </div>

          {/* ZONE 2: AI Suggestion + Log Activity + Timeline */}
          <div className="lg:col-span-4 space-y-4">
            {!aiDismissed && (
              <div className="rounded-xl bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    <span>{aiSuggestion.title}</span>
                  </div>
                </div>
                <p className="text-[11px] text-indigo-700 mt-1">{aiSuggestion.basis}</p>
                <p className="text-xs text-slate-800 font-medium mt-2 bg-white/80 rounded-lg p-2 border border-indigo-100">
                  {aiSuggestion.actionText}
                </p>
                <div className="flex items-center gap-2 mt-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActNextAction(aiSuggestion.actionText);
                      setAiDismissed(true);
                    }}
                    className="rounded-lg bg-indigo-600 text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-indigo-700"
                  >
                    Accept into Next Action
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiDismissed(true)}
                    className="rounded-lg bg-white text-slate-600 px-2.5 py-1 text-[11px] font-semibold border border-slate-200 hover:bg-slate-50"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* Manual Activity Form (No call recording) */}
            <form onSubmit={handleLogActivity} className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-blue-600" /> Log Manual Activity
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select value={actMethod} onChange={(e) => setActMethod(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <option>Phone</option>
                  <option>WhatsApp</option>
                  <option>Email</option>
                  <option>SMS</option>
                  <option>In-person</option>
                  <option>Other</option>
                </select>
                <select value={actOutcome} onChange={(e) => setActOutcome(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <option>Contacted successfully</option>
                  <option>No answer</option>
                  <option>Number switched off</option>
                  <option>Wrong number</option>
                  <option>WhatsApp message sent</option>
                  <option>Email sent</option>
                  <option>Requested callback</option>
                  <option>Not interested</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Short interaction notes..."
                value={actNotes}
                onChange={(e) => setActNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Next action (required)"
                  value={actNextAction}
                  onChange={(e) => setActNextAction(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={actFollowUp}
                  onChange={(e) => setActFollowUp(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-[#0f2247] text-white text-xs font-semibold py-2 hover:bg-[#163063]">
                Save Activity
              </button>
            </form>

            {/* Activity Timeline */}
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Activity Timeline</h3>
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {activities.length === 0 ? (
                  <p className="text-xs text-slate-400">No activities recorded yet.</p>
                ) : (
                  activities.map((a: any) => (
                    <div key={a.id} className="border-l-2 border-blue-500 pl-3 py-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-900">{a.contact_method} — {a.outcome}</span>
                        <span className="text-slate-400">{new Date(a.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">{a.notes}</p>
                      <div className="text-[10px] text-slate-400 mt-0.5">By {a.actor_role}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* ZONE 3: Stage Progression, Consultation, Proposal, Payment & Handover */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" /> Pipeline Stage Progression
              </h3>
              <select
                value={targetStage}
                onChange={(e) => setTargetStage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold bg-slate-50"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              {/* Conditional stage-specific fields */}
              {['Consultation Booked', 'Consultation Completed'].includes(targetStage) && (
                <div className="space-y-2 rounded-lg bg-slate-50 p-3 border border-slate-200 text-xs">
                  <div className="font-semibold text-slate-700 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Consultation Details</div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Date" type="date" value={stageFields.consultation_date || ''} onChange={(v) => setStageFields({ ...stageFields, consultation_date: v })} />
                    <Field label="Time" type="time" value={stageFields.consultation_time || ''} onChange={(v) => setStageFields({ ...stageFields, consultation_time: v })} />
                    <SelectField label="Type" value={stageFields.consultation_type || ''} options={['Office', 'Phone', 'WhatsApp', 'Video']} onChange={(v) => setStageFields({ ...stageFields, consultation_type: v })} />
                    <SelectField label="Confirmed" value={stageFields.consultation_confirmed || ''} options={['Confirmed', 'Pending', 'Rescheduled']} onChange={(v) => setStageFields({ ...stageFields, consultation_confirmed: v })} />
                  </div>
                  {targetStage === 'Consultation Completed' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Field label="Outcome" value={stageFields.consultation_outcome || ''} onChange={(v) => setStageFields({ ...stageFields, consultation_outcome: v })} />
                      <Field label="Main Concern" value={stageFields.main_concern || ''} onChange={(v) => setStageFields({ ...stageFields, main_concern: v })} />
                      <Field label="Recommended Next" value={stageFields.recommended_next_step || ''} onChange={(v) => setStageFields({ ...stageFields, recommended_next_step: v })} />
                      <Field label="Follow-up Date" type="date" value={stageFields.next_follow_up_date || ''} onChange={(v) => setStageFields({ ...stageFields, next_follow_up_date: v })} />
                    </div>
                  )}
                </div>
              )}

              {['Proposal Sent', 'Payment Pending', 'Won'].includes(targetStage) && (
                <div className="space-y-2 rounded-lg bg-slate-50 p-3 border border-slate-200 text-xs">
                  <div className="font-semibold text-slate-700 flex items-center gap-1"><DollarSign className="w-3.5 h-3.5" /> Proposal, Payment & Handover</div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Service Offered" value={stageFields.service_offered || ''} onChange={(v) => setStageFields({ ...stageFields, service_offered: v })} />
                    <Field label="Proposal Date" type="date" value={stageFields.proposal_date || ''} onChange={(v) => setStageFields({ ...stageFields, proposal_date: v })} />
                    <Field label="Quoted AED" type="number" value={stageFields.quoted_amount || ''} onChange={(v) => setStageFields({ ...stageFields, quoted_amount: v })} />
                    <Field label="Discount %" type="number" value={stageFields.discount_percent || 0} onChange={(v) => setStageFields({ ...stageFields, discount_percent: v })} />
                    <SelectField label="Proposal Status" value={stageFields.proposal_status || ''} options={['Sent', 'Accepted', 'Negotiating', 'Rejected']} onChange={(v) => setStageFields({ ...stageFields, proposal_status: v })} />
                    <Field label="Follow-up Date" type="date" value={stageFields.next_follow_up_date || ''} onChange={(v) => setStageFields({ ...stageFields, next_follow_up_date: v })} />
                    <Field label="Payment AED" type="number" value={stageFields.payment_amount || ''} onChange={(v) => setStageFields({ ...stageFields, payment_amount: v })} />
                    <SelectField label="Payment Status" value={stageFields.payment_status || ''} options={['Unpaid', 'Partial', 'Paid']} onChange={(v) => setStageFields({ ...stageFields, payment_status: v })} />
                    <Field label="Req Date" type="date" value={stageFields.payment_request_date || ''} onChange={(v) => setStageFields({ ...stageFields, payment_request_date: v })} />
                    <Field label="Expected Date" type="date" value={stageFields.expected_payment_date || ''} onChange={(v) => setStageFields({ ...stageFields, expected_payment_date: v })} />
                    <Field label="Received AED" type="number" value={stageFields.amount_received || ''} onChange={(v) => setStageFields({ ...stageFields, amount_received: v })} />
                    <SelectField label="Handover Status" value={stageFields.case_handover_status || ''} options={['Not Started', 'Pending Handover', 'Handed Over']} onChange={(v) => setStageFields({ ...stageFields, case_handover_status: v })} />
                  </div>
                  <Field label="Handover Notes" value={stageFields.handover_notes || ''} onChange={(v) => setStageFields({ ...stageFields, handover_notes: v })} />
                </div>
              )}

              {targetStage === 'Lost' && (
                <div className="space-y-2 rounded-lg bg-rose-50 p-3 border border-rose-200 text-xs">
                  <SelectField label="Lost Reason (Required)" value={stageFields.lost_reason || ''} options={LOST_REASONS} onChange={(v) => setStageFields({ ...stageFields, lost_reason: v })} />
                  {stageFields.lost_reason === 'Other' && (
                    <Field label="Explanation (Required)" value={stageFields.lost_explanation || ''} onChange={(v) => setStageFields({ ...stageFields, lost_explanation: v })} />
                  )}
                </div>
              )}

              {targetStage === 'Disqualified' && (
                <div className="space-y-2 rounded-lg bg-slate-100 p-3 border border-slate-300 text-xs">
                  <Field label="Disqualification Reason" value={stageFields.disqualification_reason || ''} onChange={(v) => setStageFields({ ...stageFields, disqualification_reason: v })} />
                </div>
              )}

              {targetStage === 'Follow-Up Later' && (
                <div className="space-y-2 rounded-lg bg-amber-50 p-3 border border-amber-200 text-xs">
                  <Field label="Follow-Up Date" type="date" value={stageFields.next_follow_up_date || ''} onChange={(v) => setStageFields({ ...stageFields, next_follow_up_date: v })} />
                  <Field label="Reason for Delay" value={stageFields.delay_reason || ''} onChange={(v) => setStageFields({ ...stageFields, delay_reason: v })} />
                  <Field label="Next Action" value={stageFields.next_action || ''} onChange={(v) => setStageFields({ ...stageFields, next_action: v })} />
                </div>
              )}

              <button
                type="button"
                onClick={handleStageChange}
                className="w-full rounded-lg bg-blue-600 text-white text-xs font-semibold py-2 hover:bg-blue-700"
              >
                Update Pipeline Stage
              </button>
            </div>

            {/* Discount Approval Banner */}
            {lead.discount_approval_status === 'Pending' && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span>Discount Approval Pending ({lead.discount_percent}%)</span>
                </div>
                <p className="text-[11px] text-amber-800">Exceeds configured limit. Requires Manager or Sales Head approval.</p>
                {canManage && (
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => handleDiscountDecision('Approved')} className="flex-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold py-1.5">Approve</button>
                    <button onClick={() => handleDiscountDecision('Rejected')} className="flex-1 rounded-lg bg-rose-600 text-white text-xs font-semibold py-1.5">Reject</button>
                  </div>
                )}
              </div>
            )}

            {/* Related Docs */}
            <div className="rounded-xl bg-white border border-slate-200 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2">
                <FileText className="w-3.5 h-3.5" /> Attached Documents ({record.documents.length})
              </h3>
              {record.documents.length === 0 ? (
                <p className="text-xs text-slate-400">No documents attached to this lead yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {record.documents.map((d: any) => (
                    <div key={d.id} className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-2.5 py-1.5">
                      <span className="font-medium text-slate-800 truncate">{d.doc_name}</span>
                      <span className="text-[10px] text-slate-500">{d.file_size}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; value: string | number; type?: string; onChange: (v: string) => void }> = ({
  label, value, type = 'text', onChange
}) => (
  <div>
    <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{label}</label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900"
    />
  </div>
);

const SelectField: React.FC<{ label: string; value: string; options: readonly string[]; onChange: (v: string) => void }> = ({
  label, value, options, onChange
}) => (
  <div>
    <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{label}</label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900"
    >
      <option value="">Select...</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);
