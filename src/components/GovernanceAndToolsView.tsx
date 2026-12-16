import React, { useEffect, useState } from 'react';
import { Calculator, CalendarCheck, History, Settings, ShieldAlert, Check } from 'lucide-react';
import { apiFetch, User } from '../api';

export const PointsCalculatorView: React.FC = () => {
  const [grid, setGrid] = useState<'crs' | 'fsw' | 'aus'>('crs');
  const [age, setAge] = useState(29);
  const [edu, setEdu] = useState(135);
  const [ielts, setIelts] = useState(136);
  const [exp, setExp] = useState(50);
  const [pnp, setPnp] = useState(false);

  const crsTotal = Math.min(1200, age * 3 + edu + ielts + exp + (pnp ? 600 : 0));
  const fswTotal = Math.min(100, (age <= 35 ? 12 : 8) + (edu >= 135 ? 23 : 21) + (ielts >= 136 ? 24 : 18) + (exp >= 50 ? 13 : 9));
  const ausTotal = (age <= 32 ? 30 : 25) + (edu >= 120 ? 15 : 10) + (ielts >= 136 ? 20 : 10) + (exp >= 50 ? 15 : 5);
  const activeScore = grid === 'crs' ? crsTotal : grid === 'fsw' ? fswTotal : ausTotal;

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-blue-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Immigration Points & Eligibility Calculator</h2>
            <p className="text-xs text-slate-500">Simulate Canada Express Entry (1200-pt), FSW 67-Point Grid, or Australia SkillSelect PR scores</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-semibold">
          <button onClick={() => setGrid('crs')} className={`rounded-xl py-2.5 px-3 border ${grid === 'crs' ? 'bg-[#0f172a] text-white border-[#0f172a]' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
            Canada Express Entry CRS (Max 1200)
          </button>
          <button onClick={() => setGrid('fsw')} className={`rounded-xl py-2.5 px-3 border ${grid === 'fsw' ? 'bg-[#0f172a] text-white border-[#0f172a]' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
            Canada FSW 67-Point Pass Grid
          </button>
          <button onClick={() => setGrid('aus')} className={`rounded-xl py-2.5 px-3 border ${grid === 'aus' ? 'bg-[#0f172a] text-white border-[#0f172a]' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
            Australia SkillSelect (189/190/491)
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Applicant Age ({age} yrs)</label>
            <input type="range" min={18} max={45} value={age} onChange={(e) => setAge(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Education Level (ECA)</label>
            <select value={edu} onChange={(e) => setEdu(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value={90}>High School / Diploma</option>
              <option value={120}>Bachelors Degree</option>
              <option value={135}>Masters / Professional Degree</option>
              <option value={150}>PhD / Doctorate</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">First Official Language (IELTS / PTE)</label>
            <select value={ielts} onChange={(e) => setIelts(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value={92}>CLB 7 / IELTS 6.0</option>
              <option value={116}>CLB 8 / IELTS 6.5–7.0</option>
              <option value={136}>CLB 9+ / IELTS 8.0+</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Skilled Work Experience</label>
            <select value={exp} onChange={(e) => setExp(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value={25}>1–2 Years</option>
              <option value={50}>3–5 Years</option>
              <option value={75}>6+ Years</option>
            </select>
          </div>
        </div>
        {grid === 'crs' && (
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <input type="checkbox" checked={pnp} onChange={(e) => setPnp(e.target.checked)} />
            Provincial Nomination (PNP) (+600 pts)
          </label>
        )}
        <div className="rounded-xl bg-[#0f172a] text-white p-5 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-300">Total Calculated Score ({grid.toUpperCase()})</div>
            <div className="text-3xl font-extrabold text-amber-400">{activeScore} pts</div>
          </div>
          <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-3 py-1 text-xs font-bold">
            {(grid === 'crs' && activeScore >= 470) || (grid === 'fsw' && activeScore >= 67) || (grid === 'aus' && activeScore >= 65)
              ? 'Eligible / Competitive'
              : 'Needs Points Boost'}
          </span>
        </div>
      </div>
    </div>
  );
};

export const HrmsView: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [leaveType, setLeaveType] = useState('Annual Leave');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const load = () => apiFetch('/api/hrms').then(setData);
  useEffect(() => { load(); }, []);

  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/hrms/leaves', {
      method: 'POST',
      body: JSON.stringify({ leave_type: leaveType, start_date: startDate, end_date: endDate, reason }),
    });
    setReason('');
    load();
  };

  if (!data) return <div className="p-6 text-xs text-slate-500">Loading HRMS...</div>;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-1.5">
            <CalendarCheck className="w-4 h-4 text-emerald-600" /> Today's Attendance Pulse
          </h3>
          <div className="space-y-2 text-xs">
            {data.attendance.map((a: any) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <div>
                  <div className="font-semibold text-slate-900">{a.role_title}</div>
                  <div className="text-[10px] text-slate-500">{a.team} • In: {a.clock_in}</div>
                </div>
                <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">{a.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Leave Requests</h3>
          <div className="space-y-2 text-xs mb-4">
            {data.leaves.map((l: any) => (
              <div key={l.id} className="rounded-xl border border-slate-100 p-2.5 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-900">{l.role_title}</div>
                  <div className="text-[10px] text-slate-500">{l.leave_type} • {l.start_date} to {l.end_date}</div>
                </div>
                <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">{l.status}</span>
              </div>
            ))}
          </div>
          <form onSubmit={submitLeave} className="space-y-2 border-t border-slate-100 pt-3 text-xs">
            <div className="font-semibold text-slate-700">Apply for Leave</div>
            <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5">
              <option>Annual Leave</option>
              <option>Sick Leave</option>
              <option>Emergency Leave</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5" />
              <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="rounded-lg border border-slate-200 px-2.5 py-1.5" />
            </div>
            <input type="text" required placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5" />
            <button type="submit" className="w-full rounded-lg bg-[#0f2247] text-white font-semibold py-1.5">Submit Request</button>
          </form>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2">Recruitment Pipeline</h3>
            <div className="space-y-2 text-xs">
              {(data.recruitment || []).map((r: any) => (
                <div key={r.id} className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-900">{r.role_opening}</div>
                    <div className="text-[10px] text-slate-500">{r.applicants_count} applicants • {r.interviews_scheduled} interviews</div>
                  </div>
                  <span className="rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 text-[10px] font-bold">{r.stage}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-2">Training & UAE Holidays</h3>
            <div className="space-y-2 text-xs">
              {(data.training || []).map((t: any) => (
                <div key={t.id} className="rounded-xl bg-amber-50/70 px-3 py-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{t.title}</span>
                  <span className="text-[10px] font-bold text-amber-800">{t.status}</span>
                </div>
              ))}
              {data.holidays.map((h: any) => (
                <div key={h.id} className="flex items-center justify-between rounded-xl bg-blue-50/50 px-3 py-2">
                  <span className="font-semibold text-slate-900">{h.title}</span>
                  <span className="font-mono text-blue-700">{h.holiday_date}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const AuditHistoryView: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  useEffect(() => {
    apiFetch('/api/audit-logs').then((r) => setLogs(r.logs || []));
  }, []);

  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-blue-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Immutable Audit History</h2>
            <p className="text-xs text-slate-500">All assignments, stage changes, discount approvals, handovers, and permission updates</p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 text-slate-600 px-3 py-1 text-[11px] font-semibold">Read-Only Log</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <th className="py-2.5 pr-4">Timestamp</th>
              <th className="py-2.5 pr-4">Actor Role</th>
              <th className="py-2.5 pr-4">Action</th>
              <th className="py-2.5 pr-4">Entity</th>
              <th className="py-2.5">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                <td className="py-2.5 pr-4 font-semibold text-slate-900">{l.actor_role}</td>
                <td className="py-2.5 pr-4">
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">{l.action_type}</span>
                </td>
                <td className="py-2.5 pr-4 font-mono text-blue-700">{l.entity_type} #{l.entity_id}</td>
                <td className="py-2.5 text-slate-700">{l.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const SettingsView: React.FC<{ user: User }> = ({ user }) => {
  const [settings, setSettings] = useState<any>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch('/api/settings').then((r) => setSettings(r.settings));
  }, []);

  if (!settings) return <div className="p-6 text-xs text-slate-500">Loading settings...</div>;

  const w = settings.scoring_weights || {};

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(settings) });
    setSaved(true);
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-5 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-blue-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">CRM Governance & Scoring Configuration</h2>
            <p className="text-xs text-slate-500">Sales Head & Administrator controls</p>
          </div>
        </div>
        {saved && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 px-3 py-1 font-semibold">
            <Check className="w-3.5 h-3.5" /> Saved
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {(['lead_response', 'crm_discipline', 'sales_process', 'follow_up', 'conversion'] as const).map((k) => (
          <div key={k} className="rounded-xl bg-slate-50 p-3 border border-slate-200">
            <label className="block font-semibold text-slate-600 capitalize mb-1">{k.replace('_', ' ')}</label>
            <input
              type="number"
              value={w[k] ?? 20}
              onChange={(e) => setSettings({ ...settings, scoring_weights: { ...w, [k]: Number(e.target.value) } })}
              className="w-full rounded-lg border border-slate-300 px-2 py-1 font-bold"
            />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Discount Approval Limit (%)</label>
          <input
            type="number"
            value={settings.discount_approval_limit ?? 10}
            onChange={(e) => setSettings({ ...settings, discount_approval_limit: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">First-Contact SLA (Minutes)</label>
          <input
            type="number"
            value={settings.first_contact_sla_minutes ?? 30}
            onChange={(e) => setSettings({ ...settings, first_contact_sla_minutes: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Inactive Lead Alert (Days)</label>
          <input
            type="number"
            value={settings.inactive_lead_days ?? 5}
            onChange={(e) => setSettings({ ...settings, inactive_lead_days: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 font-semibold text-slate-700">
        <input
          type="checkbox"
          checked={Boolean(settings.show_own_score_to_exec)}
          onChange={(e) => setSettings({ ...settings, show_own_score_to_exec: e.target.checked })}
        />
        Allow Sales Executives to view their own operational score (never team/other scores)
      </label>

      {['sales_head', 'administrator'].includes(user.role) ? (
        <button type="submit" className="rounded-xl bg-[#0f2247] text-white font-semibold px-5 py-2.5 hover:bg-[#163063]">
          Save Configuration
        </button>
      ) : (
        <div className="flex items-center gap-1.5 text-amber-700 font-semibold">
          <ShieldAlert className="w-4 h-4" /> Read-only for your role.
        </div>
      )}
    </form>
  );
};
