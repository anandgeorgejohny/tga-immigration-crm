import React, { useEffect, useState } from 'react';
import { Zap, Play, CheckCircle2, Clock } from 'lucide-react';
import { apiFetch } from '../api';

export const AutomationCenterView: React.FC = () => {
  const [data, setData] = useState<{ rules: any[]; runs: any[] }>({ rules: [], runs: [] });
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<string>('');

  const load = () => apiFetch('/api/automations/status').then(setData);
  useEffect(() => { load(); }, []);

  const handleRunSweep = async () => {
    setRunning(true);
    setLastResult('');
    try {
      const res = await apiFetch<{ summary: string }>('/api/automations/run', { method: 'POST' });
      setLastResult(res.summary);
      await load();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="tga-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center shadow">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Workflow Automation & SLA Engine</h2>
            <p className="text-xs text-slate-500">Automated lead scoring, SLA breach escalation, follow-up wakeups, expiry radar & AML triggers</p>
          </div>
        </div>
        <button
          onClick={handleRunSweep}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0f172a] to-[#1e3a8a] hover:opacity-95 text-white px-4 py-2.5 text-xs font-bold shadow-md cursor-pointer disabled:opacity-60"
        >
          <Play className="w-3.5 h-3.5 text-amber-400" />
          <span>{running ? 'Running Sweep...' : 'Run Automation Sweep Now'}</span>
        </button>
      </div>

      {lastResult && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{lastResult}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {data.rules.map((r) => (
          <div key={r.id} className="tga-panel rounded-2xl p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold">ACTIVE</span>
              <span className="text-[10px] text-slate-500 flex items-center gap-1"><Clock className="w-3 h-3" /> {r.schedule}</span>
            </div>
            <div className="text-sm font-bold text-slate-900">{r.name}</div>
          </div>
        ))}
      </div>

      <div className="tga-panel rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Recent Automation Sweep Logs</h3>
        {data.runs.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No manual sweeps triggered yet. Click "Run Automation Sweep Now" above.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {data.runs.map((run) => (
              <div key={run.id} className="rounded-xl bg-white/80 border border-slate-200/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{run.summary}</div>
                  <div className="text-[10px] text-slate-500">Triggered by {run.triggered_by}</div>
                </div>
                <span className="font-mono text-[10px] text-slate-500">{new Date(run.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
