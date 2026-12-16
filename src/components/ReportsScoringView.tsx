import React, { useEffect, useState } from 'react';
import { BarChart3, Filter, ShieldCheck, MessageSquarePlus } from 'lucide-react';
import { apiFetch } from '../api';

export const ReportsScoringView: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    dateFrom: '',
    dateTo: '',
    team: '',
    counsellorId: '',
    source: '',
    destination: '',
    visaCategory: '',
  });

  // Manager remark modal
  const [remarkTarget, setRemarkTarget] = useState<any>(null);
  const [remarkText, setRemarkText] = useState('');
  const [scoreAdj, setScoreAdj] = useState('0');

  const load = async () => {
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const [rRes, uRes] = await Promise.all([
      apiFetch(`/api/reports?${qs.toString()}`),
      apiFetch('/api/users'),
    ]);
    setData(rRes);
    setUsers(uRes.users || []);
  };

  useEffect(() => {
    load();
  }, [filters]);

  const submitRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarkTarget) return;
    await apiFetch('/api/remarks', {
      method: 'POST',
      body: JSON.stringify({
        target_user_id: remarkTarget.id,
        remark: remarkText,
        score_adjustment: Number(scoreAdj) || 0,
      }),
    });
    setRemarkTarget(null);
    setRemarkText('');
    setScoreAdj('0');
    load();
  };

  if (!data) return <div className="p-8 text-xs text-slate-500">Loading reports...</div>;

  const lq = data.leadQualityReport;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Management Reports & Counsellor Scoring</h2>
          </div>
          <button
            onClick={() => setFilters({ dateFrom: '', dateTo: '', team: '', counsellorId: '', source: '', destination: '', visaCategory: '' })}
            className="text-xs font-semibold text-blue-600 hover:underline"
          >
            Reset Filters
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
          <input type="date" value={filters.dateFrom} onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-1.5" />
          <input type="date" value={filters.dateTo} onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-1.5" />
          <select value={filters.team} onChange={(e) => setFilters({ ...filters, team: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
            <option value="">All Teams</option>
            <option>Team Alpha</option>
            <option>Team Beta</option>
          </select>
          <select value={filters.counsellorId} onChange={(e) => setFilters({ ...filters, counsellorId: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
            <option value="">All Counsellors</option>
            {users.filter((u) => u.role === 'sales_executive').map((u) => (
              <option key={u.id} value={u.id}>{u.role_title}</option>
            ))}
          </select>
          <select value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
            <option value="">All Sources</option>
            <option>Meta Ads</option>
            <option>Google Ads</option>
            <option>WhatsApp</option>
            <option>Website</option>
            <option>Referral</option>
          </select>
          <select value={filters.destination} onChange={(e) => setFilters({ ...filters, destination: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
            <option value="">All Destinations</option>
            <option>Canada</option>
            <option>Australia</option>
            <option>United Kingdom</option>
            <option>Germany</option>
            <option>UAE</option>
            <option>Europe</option>
          </select>
          <select value={filters.visaCategory} onChange={(e) => setFilters({ ...filters, visaCategory: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-1.5">
            <option value="">All Visa Categories</option>
            <option>Canada PR</option>
            <option>Australia Student Visa</option>
            <option>UK Skilled Worker</option>
            <option>Germany Opportunity Card</option>
            <option>UAE Golden Visa</option>
            <option>Europe Job Search</option>
          </select>
        </div>
      </div>

      {/* Lead Quality + Conversion Funnel + Lost Reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Lead Quality Report</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-slate-500">Total Leads</div>
              <div className="text-xl font-bold text-slate-900">{lq.totalLeads}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <div className="text-emerald-700">Qualified</div>
              <div className="text-xl font-bold text-emerald-900">{lq.qualifiedLeads}</div>
            </div>
            <div className="rounded-xl bg-rose-50 p-3">
              <div className="text-rose-700">Disqualified</div>
              <div className="text-xl font-bold text-rose-900">{lq.disqualifiedLeads}</div>
            </div>
            <div className="rounded-xl bg-blue-50 p-3">
              <div className="text-blue-700">Qualification Rate</div>
              <div className="text-xl font-bold text-blue-900">{lq.qualificationRate}%</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Conversion Funnel Report</h3>
          {data.conversionFunnel.map((f: any) => (
            <div key={f.step} className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">{f.step}</span>
              <span className="font-bold text-slate-900">{f.count}</span>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">Lost-Lead Reasons</h3>
          {data.lostLeadReport.length === 0 ? (
            <p className="text-xs text-slate-400">No lost leads in selected filter.</p>
          ) : (
            data.lostLeadReport.map((r: any) => (
              <div key={r.reason} className="flex items-center justify-between text-xs">
                <span className="text-slate-700">{r.reason}</span>
                <span className="rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 font-bold">{r.count}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Counsellor Activity & Performance-Score Report */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <ShieldCheck className="w-4 h-4 text-amber-600" />
          <h3 className="text-sm font-bold text-slate-900">Counsellor Activity & Performance-Score Report (100-Point Model)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2.5 pr-3">Counsellor Role</th>
                <th className="py-2.5 pr-3">Assigned</th>
                <th className="py-2.5 pr-3">Contacted</th>
                <th className="py-2.5 pr-3">Consults</th>
                <th className="py-2.5 pr-3">Proposals</th>
                <th className="py-2.5 pr-3">Won</th>
                <th className="py-2.5 pr-3">Score Breakdown (R/D/P/F/C)</th>
                <th className="py-2.5 pr-3">Total Score</th>
                <th className="py-2.5">Manager Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.counsellorActivity.map((c: any) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3 font-semibold text-slate-900">{c.role_title}</td>
                  <td className="py-3 pr-3">{c.assignedLeads}</td>
                  <td className="py-3 pr-3">{c.contactedLeads}</td>
                  <td className="py-3 pr-3">{c.consultationsBooked}</td>
                  <td className="py-3 pr-3">{c.proposalsSent}</td>
                  <td className="py-3 pr-3 font-bold text-emerald-700">{c.wonLeads}</td>
                  <td className="py-3 pr-3 font-mono text-[11px] text-slate-600">
                    {c.breakdown.leadResponse}/{c.breakdown.crmDiscipline}/{c.breakdown.salesProcess}/{c.breakdown.followUp}/{c.breakdown.conversion}
                  </td>
                  <td className="py-3 pr-3 font-bold text-amber-700">{c.score}/100</td>
                  <td className="py-3">
                    <button
                      onClick={() => setRemarkTarget(c)}
                      className="inline-flex items-center gap-1 text-blue-600 font-semibold hover:underline"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" /> Add Remark
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Remark Modal */}
      {remarkTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form onSubmit={submitRemark} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Management Remark — {remarkTarget.role_title}</h3>
            <textarea
              required
              rows={3}
              placeholder="Internal performance comment (hidden from Sales Executive)..."
              value={remarkText}
              onChange={(e) => setRemarkText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5"
            />
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Score Adjustment (-10 to +10)</label>
              <input type="number" min={-10} max={10} value={scoreAdj} onChange={(e) => setScoreAdj(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRemarkTarget(null)} className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#0f2247] text-white font-semibold">Save Remark</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
