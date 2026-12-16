import React, { useEffect, useState } from 'react';
import { Plus, LayoutGrid, List, Search, AlertTriangle, Clock, X } from 'lucide-react';
import { apiFetch, User } from '../api';

interface LeadsPipelineViewProps {
  user: User;
  initialMode?: 'list' | 'kanban';
  onSelectLead: (leadId: number) => void;
  refreshKey: number;
}

export const LeadsPipelineView: React.FC<LeadsPipelineViewProps> = ({
  user,
  initialMode = 'kanban',
  onSelectLead,
  refreshKey,
}) => {
  const [mode, setMode] = useState<'list' | 'kanban'>(initialMode);
  const [leads, setLeads] = useState<any[]>([]);
  const [stages, setStages] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  // New Lead Form
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newSource, setNewSource] = useState('Meta Ads');
  const [newCampaign, setNewCampaign] = useState('');
  const [newDest, setNewDest] = useState('Canada');
  const [newVisa, setNewVisa] = useState('Canada PR');
  const [newEnquiry, setNewEnquiry] = useState('');
  const [formErr, setFormErr] = useState('');

  const load = () => {
    apiFetch('/api/leads').then((res) => {
      setLeads(res.leads || []);
      setStages(res.stages || []);
    });
  };

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    load();
  }, [refreshKey]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    try {
      await apiFetch('/api/leads', {
        method: 'POST',
        body: JSON.stringify({
          applicant_name: newName,
          phone: newPhone,
          email: newEmail,
          lead_source: newSource,
          campaign_name: newCampaign,
          intended_destination: newDest,
          visa_category: newVisa,
          original_enquiry: newEnquiry,
        }),
      });
      setAddOpen(false);
      setNewName('');
      setNewPhone('');
      setNewEmail('');
      setNewEnquiry('');
      load();
    } catch (err: any) {
      setFormErr(err.message);
    }
  };

  const filtered = leads.filter((l) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      l.applicant_name.toLowerCase().includes(q) ||
      l.lead_code.toLowerCase().includes(q) ||
      (l.intended_destination || '').toLowerCase().includes(q) ||
      (l.visa_category || '').toLowerCase().includes(q);
    const matchesSource = !sourceFilter || l.lead_source === sourceFilter;
    return matchesSearch && matchesSource;
  });

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {mode === 'kanban' ? 'Leads Pipeline (13 Stages)' : 'Leads Directory'}
          </h2>
          <p className="text-xs text-slate-500">
            {filtered.length} visible leads • Progressive stage validation enforced
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter leads..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
          >
            <option value="">All Sources</option>
            <option>Meta Ads</option>
            <option>Google Ads</option>
            <option>WhatsApp</option>
            <option>Website</option>
            <option>Referral</option>
          </select>
          <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
            <button
              onClick={() => setMode('list')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button
              onClick={() => setMode('kanban')}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${mode === 'kanban' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
          </div>
          <button
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Lead
          </button>
        </div>
      </div>

      {/* KANBAN VIEW */}
      {mode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {stages.map((stage) => {
            const colLeads = filtered.filter((l) => l.pipeline_stage === stage);
            const totalVal = colLeads.reduce((s, l) => s + (Number(l.quoted_amount) || 0), 0);
            return (
              <div
                key={stage}
                className="w-72 shrink-0 rounded-2xl bg-slate-100/90 border border-slate-200/80 flex flex-col max-h-[72vh]"
              >
                <div className="p-3 border-b border-slate-200/80 bg-white/70 rounded-t-2xl">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">{stage}</span>
                    <span className="rounded-full bg-slate-200 text-slate-800 px-2 py-0.5 text-[11px] font-bold">
                      {colLeads.length}
                    </span>
                  </div>
                  {totalVal > 0 && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      AED {totalVal.toLocaleString()}
                    </div>
                  )}
                </div>
                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {colLeads.length === 0 ? (
                    <div className="text-[11px] text-slate-400 text-center py-6">No leads</div>
                  ) : (
                    colLeads.map((l) => {
                      const isOverdue =
                        l.next_follow_up_date &&
                        l.next_follow_up_date < today &&
                        !['Won', 'Lost', 'Disqualified'].includes(l.pipeline_stage);
                      return (
                        <button
                          key={l.id}
                          onClick={() => onSelectLead(l.id)}
                          className="w-full text-left rounded-xl bg-white border border-slate-200 hover:border-blue-400 hover:shadow-md p-3 transition space-y-1.5 cursor-pointer"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900">{l.applicant_name}</span>
                            <span className="font-mono text-[10px] text-blue-600 font-semibold">{l.lead_code}</span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {l.visa_category || 'Visa TBD'} • {l.intended_destination || 'Dest TBD'}
                          </div>
                          <div className="flex items-center justify-between text-[10px] pt-1">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                              {l.lead_source}
                            </span>
                            {isOverdue ? (
                              <span className="inline-flex items-center gap-0.5 text-red-600 font-semibold">
                                <AlertTriangle className="w-3 h-3" /> Overdue
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-slate-500">
                                <Clock className="w-3 h-3" /> {l.next_follow_up_date || 'No F/U'}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate border-t border-slate-100 pt-1">
                            Owner: {l.owner_role || 'Unassigned'}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* LIST VIEW */
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 sticky top-0">
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Applicant</th>
                  <th className="py-3 px-4">Source / Campaign</th>
                  <th className="py-3 px-4">Destination & Visa</th>
                  <th className="py-3 px-4">Owner Role</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4">Next Follow-Up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((l) => (
                  <tr key={l.id} onClick={() => onSelectLead(l.id)} className="hover:bg-blue-50/40 cursor-pointer">
                    <td className="py-3 px-4 font-mono font-semibold text-blue-700">{l.lead_code}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{l.applicant_name}</div>
                      <div className="text-[11px] text-slate-500">{l.phone}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{l.lead_source}</div>
                      <div className="text-[11px] text-slate-400">{l.campaign_name || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {l.intended_destination || 'TBD'} • {l.visa_category || 'General'}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{l.owner_role || 'Unassigned'}</td>
                    <td className="py-3 px-4">
                      <span className="rounded-full bg-slate-100 text-slate-800 px-2.5 py-0.5 text-[11px] font-semibold">
                        {l.pipeline_stage}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{l.next_follow_up_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {addOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Ingest New Lead</h3>
              <button onClick={() => setAddOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Applicant Name *</label>
                  <input required value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Phone *</label>
                  <input required value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+971 50..." className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Email</label>
                  <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Lead Source *</label>
                  <select value={newSource} onChange={(e) => setNewSource(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                    <option>Meta Ads</option>
                    <option>Google Ads</option>
                    <option>WhatsApp</option>
                    <option>Website</option>
                    <option>Referral</option>
                    <option>Walk-in</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Campaign Name</label>
                  <input value={newCampaign} onChange={(e) => setNewCampaign(e.target.value)} placeholder="e.g. UAE_Canada_PR" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Intended Destination</label>
                  <select value={newDest} onChange={(e) => setNewDest(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                    <option>Canada</option>
                    <option>Australia</option>
                    <option>United Kingdom</option>
                    <option>Germany</option>
                    <option>UAE</option>
                    <option>Europe</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Visa / Service Category</label>
                <select value={newVisa} onChange={(e) => setNewVisa(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                  <option>Canada PR</option>
                  <option>Australia Student Visa</option>
                  <option>UK Skilled Worker</option>
                  <option>Germany Opportunity Card</option>
                  <option>UAE Golden Visa</option>
                  <option>Europe Job Search</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Original Enquiry Message</label>
                <textarea rows={2} value={newEnquiry} onChange={(e) => setNewEnquiry(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              {formErr && <p className="text-red-600 font-semibold">{formErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddOpen(false)} className="rounded-lg px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="rounded-lg bg-[#0f2247] px-4 py-2 font-semibold text-white hover:bg-[#163063]">Create & Auto-Assign</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
