import React, { useEffect, useState } from 'react';
import {
  Briefcase, FileText, CheckCircle2, AlertTriangle, Upload, Archive, ShieldCheck, FileSignature
} from 'lucide-react';
import { apiFetch } from '../api';

interface OperationsViewProps {
  initialTab?: 'cases' | 'documents' | 'agreements';
}

const PROCESS_STEPS = [
  'Getting Started',
  'Personal Documents',
  'Academic & Skill Assessment',
  'Financial Proofs',
  'Application Lodged',
  'Biometrics & Medical',
  'Visa Granted',
];

export const OperationsView: React.FC<OperationsViewProps> = ({ initialTab = 'cases' }) => {
  const [tab, setTab] = useState<'cases' | 'documents' | 'agreements'>(initialTab);
  const [cases, setCases] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [agreements, setAgreements] = useState<any[]>([]);

  // Upload doc state
  const [docName, setDocName] = useState('');
  const [docCat, setDocCat] = useState('Identity');
  const [fileName, setFileName] = useState('');
  const [docMandatory, setDocMandatory] = useState(true);

  // Agreement generator state
  const [agClient, setAgClient] = useState('');
  const [agCountry, setAgCountry] = useState('Canada');
  const [agLang, setAgLang] = useState('English');
  const [agService, setAgService] = useState('Canada PR Express Entry');
  const [agAmount, setAgAmount] = useState('18000');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = async () => {
    const [cRes, dRes, aRes] = await Promise.all([
      apiFetch('/api/cases'),
      apiFetch(`/api/documents?archived=${showArchived ? '1' : '0'}`),
      apiFetch('/api/agreements'),
    ]);
    setCases(cRes.cases || []);
    if (cRes.cases?.length && !selectedCase) setSelectedCase(cRes.cases[0]);
    else if (selectedCase) {
      const updated = (cRes.cases || []).find((x: any) => x.id === selectedCase.id);
      if (updated) setSelectedCase(updated);
    }
    setDocuments(dRes.documents || []);
    setAgreements(aRes.agreements || []);
  };

  useEffect(() => {
    loadAll();
  }, [showArchived]);

  const handleTaskStatus = async (taskId: number, status: string) => {
    await apiFetch(`/api/case-tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    loadAll();
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/documents', {
      method: 'POST',
      body: JSON.stringify({
        case_id: selectedCase?.id || null,
        doc_name: docName,
        doc_category: docCat,
        file_name: fileName || `${docName.replace(/\s+/g, '_')}.pdf`,
        file_size: '1.1 MB',
        mandatory: docMandatory,
      }),
    });
    setDocName('');
    setFileName('');
    loadAll();
  };

  const handleDocAction = async (id: number, patch: Record<string, boolean>) => {
    await apiFetch(`/api/documents/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    loadAll();
  };

  const handleGenerateAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/agreements', {
      method: 'POST',
      body: JSON.stringify({
        case_id: selectedCase?.id || null,
        template_name: `${agCountry} Retainer Agreement`,
        country: agCountry,
        language: agLang,
        client_name: agClient,
        service_opted: agService,
        retainer_amount: Number(agAmount) || 0,
      }),
    });
    setAgClient('');
    loadAll();
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Migration Operations & Document Hub</h2>
          <p className="text-xs text-slate-500">Multi-country visa TMS, mandatory document checklists, secured vault & agreement generator</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
          <button onClick={() => setTab('cases')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'cases' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
            Cases & TMS ({cases.length})
          </button>
          <button onClick={() => setTab('documents')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'documents' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
            Document Vault ({documents.length})
          </button>
          <button onClick={() => setTab('agreements')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === 'agreements' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
            Agreements ({agreements.length})
          </button>
        </div>
      </div>

      {/* CASES & TMS */}
      {tab === 'cases' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-2.5">
            {cases.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCase(c)}
                className={`w-full text-left rounded-2xl border p-4 transition cursor-pointer ${
                  selectedCase?.id === c.id
                    ? 'bg-[#0f172a] text-white border-[#0f172a] shadow-md'
                    : 'bg-white border-slate-200 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-mono text-[11px] font-bold ${selectedCase?.id === c.id ? 'text-amber-300' : 'text-blue-600'}`}>
                    {c.case_code}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${selectedCase?.id === c.id ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-700'}`}>
                    {c.status}
                  </span>
                </div>
                <div className="text-sm font-bold mt-1">{c.client_name}</div>
                <div className={`text-xs mt-0.5 ${selectedCase?.id === c.id ? 'text-slate-300' : 'text-slate-500'}`}>
                  {c.visa_category} • {c.destination}
                </div>
                {c.missingMandatoryCount > 0 && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                    <AlertTriangle className="w-3 h-3" /> {c.missingMandatoryCount} mandatory checklist items pending
                  </div>
                )}
              </button>
            ))}
          </div>

          <div className="lg:col-span-8">
            {selectedCase ? (
              <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-xs font-semibold text-blue-600">{selectedCase.case_code} • {selectedCase.destination}</div>
                    <h3 className="text-lg font-bold text-slate-900">{selectedCase.client_name} — {selectedCase.visa_category}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ops Owner: {selectedCase.assigned_ops_role} • Sales Owner: {selectedCase.sales_owner_role} • Retainer: AED {Number(selectedCase.retainer_value).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-emerald-700">{selectedCase.progress_percent}% Overall Case Progress</div>
                  </div>
                </div>

                {/* Multi-step Case Progress Stepper */}
                <div className="overflow-x-auto pb-2">
                  <div className="flex items-center justify-between min-w-[600px] gap-2">
                    {PROCESS_STEPS.map((step, idx) => {
                      const currentIdx = PROCESS_STEPS.indexOf(selectedCase.process_stage);
                      const done = idx <= currentIdx;
                      return (
                        <div key={step} className="flex-1 text-center">
                          <div className={`mx-auto w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500 border border-slate-300'}`}>
                            {done ? '✓' : idx + 1}
                          </div>
                          <div className="text-[10px] font-semibold text-slate-600 mt-1.5 leading-tight">{step}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Program-Wise Parallel Trackers & Authority Portal (adapted from Program-Wise Ops & Dossier) */}
                <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px]">
                      {selectedCase.destination} Parallel Processing & Authority Portal
                    </span>
                    <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">
                      QA Score: 94/100
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {selectedCase.destination === 'Canada' ? (
                      <>
                        <ProgramField label="ECA (WES)" options={['Pending', 'Registered', 'Completed', 'Insufficient']} defaultVal="Completed" />
                        <ProgramField label="IELTS / CELPIP" options={['Pending', 'Registered', 'Completed', 'Insufficient']} defaultVal="Completed" />
                        <ProgramField label="Express Entry" options={['Completed', 'Insufficient']} defaultVal="Completed" />
                        <ProgramField label="PNP / ITA" options={['IN PROGRESS', 'APPROVED', 'Rejected', 'DECLINED']} defaultVal="IN PROGRESS" />
                      </>
                    ) : selectedCase.destination === 'Australia' ? (
                      <>
                        <ProgramField label="Skill Assessment" options={['Check-list Issued', 'Documents Pending', 'Submitted', 'Positive', 'Negative']} defaultVal="Positive" />
                        <ProgramField label="IELTS / PTE" options={['Pending', 'Registered', 'Completed', 'Insufficient']} defaultVal="Completed" />
                        <ProgramField label="EOI Status" options={['Pending', 'APPROVED', 'Rejected']} defaultVal="APPROVED" />
                        <ProgramField label="DHA Visa Status" options={['ITA Received', 'Application Submitted', 'Visa Approved', 'DHA - Docs Request']} defaultVal="Application Submitted" />
                      </>
                    ) : (
                      <>
                        <ProgramField label="Authority Portal" options={['ICP / GDRFA', 'UKVI / VFS', 'IRCC', 'DIAC / ImmiAccount', 'German Consular']} defaultVal="ICP / GDRFA" />
                        <ProgramField label="Portal Ref #" options={['REF-2026-8841', 'GWF-991024', 'TRN-44102']} defaultVal="REF-2026-8841" />
                        <ProgramField label="Attestation / Legal" options={['Pending', 'In Progress', 'Completed']} defaultVal="Completed" />
                        <ProgramField label="Biometrics / Medical" options={['Scheduled', 'Completed', 'Not Required']} defaultVal="Completed" />
                      </>
                    )}
                  </div>
                </div>

                {/* Missing Mandatory Warning */}
                {selectedCase.missingMandatoryCount > 0 && (
                  <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Warning: {selectedCase.missingMandatoryCount} mandatory document/process items are incomplete for this visa category.</span>
                  </div>
                )}

                {/* TMS Tasks */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5" /> Task Management System (TMS) Checklist
                  </h4>
                  <div className="space-y-2.5">
                    {(selectedCase.tasks || []).map((t: any) => (
                      <div key={t.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">{t.title}</span>
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${t.required ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                              {t.required ? 'REQUIRED' : 'OPTIONAL'}
                            </span>
                            <span className="rounded bg-blue-50 text-blue-700 px-1.5 py-0.5 text-[10px] font-semibold">
                              {t.task_type}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{t.description}</p>
                        </div>
                        <select
                          value={t.status}
                          onChange={(e) => handleTaskStatus(t.id, e.target.value)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold bg-slate-50"
                        >
                          {['Open', 'Started', 'In Progress', 'Waiting Approval', 'Approved', 'On Hold', 'Completed'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white p-8 text-center text-xs text-slate-400">Select a case to view TMS checklist.</div>
            )}
          </div>
        </div>
      )}

      {/* DOCUMENT VAULT */}
      {tab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleUploadDoc} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-blue-600" /> Secured Document Upload
            </h3>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Document Title *</label>
              <input required value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="e.g. Police Clearance Certificate" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Category</label>
              <select value={docCat} onChange={(e) => setDocCat(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                <option>Identity</option>
                <option>Academic</option>
                <option>Employment</option>
                <option>Financial</option>
                <option>Language</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">File Name</label>
              <input value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="e.g. PCC_Dubai_2026.pdf" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <input type="checkbox" checked={docMandatory} onChange={(e) => setDocMandatory(e.target.checked)} />
              Mandatory for Visa Filing
            </label>
            <button type="submit" className="w-full rounded-xl bg-[#0f2247] text-white font-semibold py-2 hover:bg-[#163063]">
              Upload to Vault
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-indigo-600" /> Client Document Repository
              </h3>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                Show Archived
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Document</th>
                    <th className="py-2 pr-3">File & Size</th>
                    <th className="py-2 pr-3">Uploaded By</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{d.doc_name}</div>
                        <div className="text-[10px] text-slate-500">{d.doc_category} {d.mandatory ? '• Mandatory' : ''}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600">{d.file_name} ({d.file_size})</td>
                      <td className="py-2.5 pr-3 text-slate-600">{d.uploaded_by_role}</td>
                      <td className="py-2.5 pr-3">
                        {d.verified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> Verified
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-semibold">Pending Review</span>
                        )}
                      </td>
                      <td className="py-2.5 flex items-center gap-2">
                        {!d.verified && (
                          <button onClick={() => handleDocAction(d.id, { verified: true })} className="text-blue-600 font-semibold hover:underline flex items-center gap-0.5">
                            <ShieldCheck className="w-3.5 h-3.5" /> Verify
                          </button>
                        )}
                        <button onClick={() => handleDocAction(d.id, { archived: !d.archived })} className="text-slate-500 hover:text-slate-800 flex items-center gap-0.5">
                          <Archive className="w-3.5 h-3.5" /> {d.archived ? 'Restore' : 'Archive'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* AGREEMENT GENERATOR */}
      {tab === 'agreements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleGenerateAgreement} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <FileSignature className="w-4 h-4 text-blue-600" /> Macro Agreement Generator
            </h3>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Client Name *</label>
              <input required value={agClient} onChange={(e) => setAgClient(e.target.value)} placeholder="Client full name" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Country</label>
                <select value={agCountry} onChange={(e) => setAgCountry(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                  <option>Canada</option>
                  <option>Australia</option>
                  <option>United Kingdom</option>
                  <option>Germany</option>
                  <option>UAE</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Language</label>
                <select value={agLang} onChange={(e) => setAgLang(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                  <option>English</option>
                  <option>Arabic</option>
                  <option>Bilingual (EN/AR)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Service Opted *</label>
              <input required value={agService} onChange={(e) => setAgService(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Retainer Amount (AED)</label>
              <input type="number" value={agAmount} onChange={(e) => setAgAmount(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <button type="submit" className="w-full rounded-xl bg-[#0f2247] text-white font-semibold py-2 hover:bg-[#163063]">
              Generate Agreement
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {agreements.map((a) => (
              <div key={a.id} className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{a.template_name} ({a.language})</h4>
                    <p className="text-xs text-slate-500">Generated by {a.generated_by_role} • {new Date(a.created_at).toLocaleDateString()}</p>
                  </div>
                  <span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold">
                    {a.status}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 space-y-1">
                  <div><strong>Client:</strong> {a.client_name} | <strong>Service:</strong> {a.service_opted}</div>
                  <div><strong>Country:</strong> {a.country} | <strong>Retainer:</strong> AED {Number(a.retainer_amount).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const ProgramField: React.FC<{ label: string; options: string[]; defaultVal: string }> = ({ label, options, defaultVal }) => {
  const [val, setVal] = useState(defaultVal);
  return (
    <div>
      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">{label}</label>
      <select value={val} onChange={(e) => setVal(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800">
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
};
