import React, { useEffect, useState } from 'react';
import {
  Calendar, Megaphone, DollarSign, ShieldAlert, Plus, Copy, Check,
  Link2, Send, Award, BookOpen, AlertTriangle, CheckCircle2
} from 'lucide-react';
import { apiFetch } from '../api';

// ---------- APPOINTMENTS VIEW ----------
export const AppointmentsView: React.FC = () => {
  const [appointments, setAppointments] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState('Office Consultation');
  const [role, setRole] = useState('Senior Counsellor / Immigration Consultant');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('11:00');
  const [notes, setNotes] = useState('');

  const load = () => apiFetch('/api/appointments').then((r) => setAppointments(r.appointments || []));
  useEffect(() => { load(); }, []);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/appointments', {
      method: 'POST',
      body: JSON.stringify({ applicant_name: name, phone, appointment_type: type, assigned_role: role, appt_date: date, appt_time: time, notes }),
    });
    setName(''); setPhone(''); setNotes('');
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form onSubmit={handleBook} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-blue-600" /> Book Appointment / Walk-In
        </h3>
        <input required placeholder="Applicant Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Phone *" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <select value={type} onChange={(e) => setType(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option>Office Consultation</option>
          <option>Walk-in Consultation</option>
          <option>Video Consultation</option>
          <option>Callback Requested</option>
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option>Senior Counsellor / Immigration Consultant</option>
          <option>Sales Executive - Desk 1</option>
          <option>Sales Executive - Desk 2</option>
          <option>Telecaller / Lead Gen Executive</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
        </div>
        <textarea rows={2} placeholder="Notes / Visa interest..." value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <button type="submit" className="w-full rounded-xl bg-[#0f2247] text-white font-semibold py-2 hover:bg-[#163063]">Schedule Appointment</button>
      </form>

      <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 mb-4">Appointment & Callback Calendar</h3>
        <div className="space-y-2.5 text-xs">
          {appointments.map((a) => (
            <div key={a.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-100 p-3.5 hover:bg-slate-50">
              <div>
                <div className="font-bold text-slate-900">{a.applicant_name} • <span className="text-blue-600">{a.appointment_type}</span></div>
                <div className="text-[11px] text-slate-500">{a.phone} • Assigned: {a.assigned_role}</div>
                {a.notes && <div className="text-[11px] text-slate-600 mt-0.5">{a.notes}</div>}
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono font-bold text-slate-800">{a.appt_date} {a.appt_time}</div>
                <span className="inline-block rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-[10px] font-semibold mt-1">{a.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ---------- MARKETING HUB VIEW ----------
export const MarketingHubView: React.FC<{ initialSub?: 'hub' | 'campaigns' | 'broadcasts' | 'collaterals' | 'utms' }> = ({ initialSub = 'hub' }) => {
  const [sub, setSub] = useState(initialSub);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  const [utmPage, setUtmPage] = useState('https://theglobalaxis.ae/assessment');
  const [utmSource, setUtmSource] = useState('meta_instagram');
  const [utmMedium, setUtmMedium] = useState('paid_social');
  const [utmCampaign, setUtmCampaign] = useState('ca_express_entry_crs_boost');
  const [utmContent, setUtmContent] = useState('carousel_points_boost');

  const [newCampName, setNewCampName] = useState('');
  const [newCampChannel, setNewCampChannel] = useState('Meta Ads (FB/IG)');
  const [newCampDest, setNewCampDest] = useState('Canada');
  const [newCampBudget, setNewCampBudget] = useState('15000');

  useEffect(() => { setSub(initialSub); }, [initialSub]);
  const load = () => apiFetch('/api/marketing/campaigns').then((r) => setCampaigns(r.campaigns || []));
  useEffect(() => { load(); }, []);

  const totalSpend = campaigns.reduce((s, c) => s + (Number(c.spend) || 0), 0);
  const totalInq = campaigns.reduce((s, c) => s + (Number(c.inquiries) || 0), 0);
  const blendedCpl = totalInq ? (totalSpend / totalInq).toFixed(2) : '0.00';
  const generatedUtm = `${utmPage}?utm_source=${utmSource}&utm_medium=${utmMedium}&utm_campaign=${utmCampaign}&utm_content=${utmContent}`;

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/marketing/campaigns', {
      method: 'POST',
      body: JSON.stringify({ name: newCampName, channel: newCampChannel, destination: newCampDest, budget: Number(newCampBudget) }),
    });
    setNewCampName('');
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-blue-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Marketing & Growth Command Center</h2>
            <p className="text-xs text-slate-500">Multi-channel campaigns, CPL/ROI analytics, WhatsApp broadcasts & UTM attribution</p>
          </div>
        </div>
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 p-1 bg-slate-50 text-xs font-semibold">
          {([
            ['hub', 'Marketing Hub'],
            ['campaigns', 'Campaigns & Ads'],
            ['utms', 'Lead Inflow & UTMs'],
            ['broadcasts', 'Broadcasts'],
            ['collaterals', 'Success Stories & Guides'],
          ] as const).map(([k, label]) => (
            <button key={k} onClick={() => setSub(k)} className={`rounded-lg px-3 py-1.5 ${sub === k ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {sub === 'hub' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <KpiBox label="Active Campaigns" value={campaigns.length} sub="Live in market" />
            <KpiBox label="Total Inquiries" value={totalInq} sub="Across channels" />
            <KpiBox label="Blended CPL" value={`AED ${blendedCpl}`} sub="Cost per inquiry" />
            <KpiBox label="Monthly Spend" value={`AED ${totalSpend.toLocaleString()}`} sub="Ad budget utilized" />
            <KpiBox label="Avg Qual. Rate" value="54.2%" sub="Marketing to SQL" />
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm overflow-x-auto">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Active Immigration Campaigns</h3>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Campaign</th>
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 pr-3">Inquiries</th>
                  <th className="py-2 pr-3">Qual. Rate</th>
                  <th className="py-2 pr-3">Spend / Budget</th>
                  <th className="py-2 pr-3">CPL</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{c.name} <span className="block text-[10px] font-mono text-slate-400">{c.campaign_code} • {c.destination}</span></td>
                    <td className="py-2.5 pr-3 text-slate-600">{c.channel}</td>
                    <td className="py-2.5 pr-3 font-bold">{c.inquiries}</td>
                    <td className="py-2.5 pr-3 text-emerald-700 font-semibold">{c.qualified_rate}%</td>
                    <td className="py-2.5 pr-3">AED {Number(c.spend).toLocaleString()} / {Number(c.budget).toLocaleString()}</td>
                    <td className="py-2.5 pr-3 font-semibold text-amber-700">AED {c.cpl}</td>
                    <td className="py-2.5"><span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">{c.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'campaigns' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleLaunch} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><Plus className="w-4 h-4 text-blue-600" /> Launch New Campaign</h3>
            <input required placeholder="Campaign Name *" value={newCampName} onChange={(e) => setNewCampName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <select value={newCampChannel} onChange={(e) => setNewCampChannel(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option>Meta Ads (FB/IG)</option>
              <option>Google Search (SEM)</option>
              <option>TikTok Video Ads</option>
              <option>LinkedIn Sponsored</option>
              <option>Immigration Seminars / Expo</option>
            </select>
            <input placeholder="Target Destination" value={newCampDest} onChange={(e) => setNewCampDest(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input type="number" placeholder="Budget (AED)" value={newCampBudget} onChange={(e) => setNewCampBudget(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <button type="submit" className="w-full rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2">+ Launch Campaign</button>
          </form>
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            {campaigns.map((c) => (
              <div key={c.id} className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">{c.status}</span>
                  <span className="font-mono text-[10px] text-slate-400">{c.campaign_code}</span>
                </div>
                <div className="text-sm font-bold text-slate-900">{c.name}</div>
                <div className="text-[11px] text-slate-500">{c.channel} • {c.destination}</div>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                  <div><div className="text-[10px] text-slate-500">Inquiries</div><div className="font-bold">{c.inquiries}</div></div>
                  <div><div className="text-[10px] text-slate-500">Qual. Rate</div><div className="font-bold text-emerald-700">{c.qualified_rate}%</div></div>
                  <div><div className="text-[10px] text-slate-500">CPL</div><div className="font-bold text-amber-700">AED {c.cpl}</div></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'utms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Active Acquisition Channels</h3>
            <div className="space-y-2 text-xs">
              {[
                ['Meta Ads (FB/IG)', 'META_ADS', '38%'],
                ['Google Search (SEM)', 'GOOGLE_ADS', '29%'],
                ['WhatsApp Direct', 'WHATSAPP', '18%'],
                ['Website Intake', 'WEBSITE', '10%'],
                ['Client Referral', 'REFERRAL', '5%'],
              ].map(([name, code, share]) => (
                <div key={code} className="flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5">
                  <span className="font-semibold text-slate-900">{name}</span>
                  <span className="font-mono text-slate-500">{code}</span>
                  <span className="font-bold text-blue-700">{share}</span>
                  <span className="rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">ACTIVE</span>
                </div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><Link2 className="w-4 h-4 text-blue-600" /> UTM Campaign Builder</h3>
            <input value={utmPage} onChange={(e) => setUtmPage(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
            <input value={utmSource} onChange={(e) => setUtmSource(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
            <input value={utmMedium} onChange={(e) => setUtmMedium(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
            <input value={utmCampaign} onChange={(e) => setUtmCampaign(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
            <input value={utmContent} onChange={(e) => setUtmContent(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
            <div className="rounded-xl bg-[#0f172a] text-amber-300 p-3 font-mono text-[11px] break-all">{generatedUtm}</div>
            <button
              type="button"
              onClick={() => { navigator.clipboard?.writeText(generatedUtm); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold py-2"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied Tracking Link' : 'Copy Tracking Link'}
            </button>
          </div>
        </div>
      )}

      {sub === 'broadcasts' && (
        <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-4 text-xs">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><Send className="w-4 h-4 text-emerald-600" /> Automated WhatsApp & Email Broadcasts</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              ['Express Entry Draw Alert #298', 'WhatsApp Template', 'Sent to 142 Qualified Leads', '94% Delivered'],
              ['UAE Golden Visa Salary Rule Update', 'Email Newsletter', 'Sent to 310 High-Intent Leads', '62% Open Rate'],
              ['Payment Instalment Reminder Sequence', 'Automated WhatsApp', 'Active for Payment Pending stage', 'Auto-Triggered'],
            ].map(([title, ch, aud, stat]) => (
              <div key={title} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                <div className="font-bold text-slate-900">{title}</div>
                <div className="text-slate-500">{ch} • {aud}</div>
                <span className="inline-block rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">{stat}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'collaterals' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><Award className="w-4 h-4 text-amber-500" /> Recent Visa Success Stories</h3>
            <div className="rounded-xl bg-slate-50 p-3"><strong>UK Skilled Worker Visa Granted</strong> — Tech Executive, Dubai to London (14 days)</div>
            <div className="rounded-xl bg-slate-50 p-3"><strong>Canada Express Entry COPR</strong> — Software Architect, CRS 488</div>
            <div className="rounded-xl bg-slate-50 p-3"><strong>UAE 10-Year Golden Visa</strong> — VP Engineering, Approved in 5 days</div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><BookOpen className="w-4 h-4 text-blue-600" /> Collaterals & Country Guides</h3>
            <div className="rounded-xl bg-slate-50 p-3">Canada Express Entry & PNP 2026 Brochure (PDF)</div>
            <div className="rounded-xl bg-slate-50 p-3">Germany Opportunity Card (Chancenkarte) Points Guide (PDF)</div>
            <div className="rounded-xl bg-slate-50 p-3">Australia Subclass 189/190/491 Checklist (PDF)</div>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------- FINANCE VIEW ----------
export const FinanceView: React.FC = () => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [client, setClient] = useState('');
  const [service, setService] = useState('Canada PR Express Entry');
  const [fee, setFee] = useState('15000');
  const [disb, setDisb] = useState('0');
  const [due, setDue] = useState(new Date().toISOString().slice(0, 10));

  const load = () => apiFetch('/api/finance').then((r) => setInvoices(r.invoices || []));
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/finance/invoices', {
      method: 'POST',
      body: JSON.stringify({ client_name: client, service_name: service, professional_fee: Number(fee), disbursements: Number(disb), due_date: due }),
    });
    setClient('');
    load();
  };

  const totalPaid = invoices.reduce((s, i) => s + (Number(i.paid_amount) || 0), 0);
  const totalVat = invoices.reduce((s, i) => s + (Number(i.vat_amount) || 0), 0);
  const overdue = invoices.filter((i) => i.status === 'Overdue').reduce((s, i) => s + (i.total_amount - i.paid_amount), 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <KpiBox label="Payments Received" value={`AED ${totalPaid.toLocaleString()}`} sub="Collected retainers" />
        <KpiBox label="5% UAE VAT Segregation" value={`AED ${totalVat.toLocaleString()}`} sub="FTA tax liability" />
        <KpiBox label="Overdue Instalments" value={`AED ${overdue.toLocaleString()}`} sub="Follow-up required" />
        <KpiBox label="Total Invoices" value={invoices.length} sub="Active billing" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleCreate} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5"><DollarSign className="w-4 h-4 text-emerald-600" /> Generate UAE VAT Invoice</h3>
          <input required placeholder="Client Name *" value={client} onChange={(e) => setClient(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <input required placeholder="Service Name *" value={service} onChange={(e) => setService(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-1">Professional Fee (AED)</label>
              <input type="number" value={fee} onChange={(e) => setFee(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-1">0% Disbursements</label>
              <input type="number" value={disb} onChange={(e) => setDisb(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
          </div>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button type="submit" className="w-full rounded-xl bg-[#0f2247] text-white font-semibold py-2">Issue Invoice (+5% VAT)</button>
        </form>

        <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Itemized Invoices & Instalments</h3>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <th className="py-2 pr-3">Invoice #</th>
                <th className="py-2 pr-3">Client / Service</th>
                <th className="py-2 pr-3">Prof. Fee + VAT</th>
                <th className="py-2 pr-3">Paid / Total</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="py-2.5 pr-3 font-mono font-bold text-blue-700">{i.invoice_no}</td>
                  <td className="py-2.5 pr-3"><div className="font-semibold text-slate-900">{i.client_name}</div><div className="text-[10px] text-slate-500">{i.service_name}</div></td>
                  <td className="py-2.5 pr-3">AED {Number(i.professional_fee).toLocaleString()} + {Number(i.vat_amount).toLocaleString()}</td>
                  <td className="py-2.5 pr-3 font-semibold">AED {Number(i.paid_amount).toLocaleString()} / {Number(i.total_amount).toLocaleString()}</td>
                  <td className="py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${i.status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : i.status === 'Overdue' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                      {i.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Segregated Client Trust (Escrow) & Operating Ledger</h3>
        <EscrowLedgerTable />
      </div>
    </div>
  );
};

const EscrowLedgerTable: React.FC = () => {
  const [ledger, setLedger] = useState<any[]>([]);
  useEffect(() => {
    apiFetch('/api/escrow').then((r) => setLedger(r.ledger || []));
  }, []);
  return (
    <table className="w-full text-left text-xs border-collapse">
      <thead>
        <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
          <th className="py-2 pr-3">Ref #</th>
          <th className="py-2 pr-3">Client</th>
          <th className="py-2 pr-3">Account Classification</th>
          <th className="py-2 pr-3">Bank Ref</th>
          <th className="py-2">Amount (AED)</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {ledger.map((e) => (
          <tr key={e.id}>
            <td className="py-2 pr-3 font-mono font-bold text-blue-700">{e.ref_no}</td>
            <td className="py-2 pr-3 font-semibold text-slate-900">{e.client_name}</td>
            <td className="py-2 pr-3 text-slate-600">{e.account_type}</td>
            <td className="py-2 pr-3 font-mono text-slate-500">{e.bank_ref}</td>
            <td className="py-2 font-bold text-emerald-700">AED {Number(e.amount).toLocaleString()} ({e.direction})</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

// ---------- COMPLIANCE & ESCALATIONS VIEW ----------
export const ComplianceView: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    apiFetch('/api/compliance').then((r) => setItems(r.items || []));
  }, []);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <ShieldAlert className="w-5 h-5 text-amber-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Compliance, Legal, AML & Fraud Controls</h2>
            <p className="text-xs text-slate-500">Consultant licenses (ICCRC/MARA), AML screening, PDPL privacy & fraud alerts</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {items.map((it) => (
            <div key={it.id} className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600">{it.category} • {it.reference_code}</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{it.title}</div>
                <div className="text-slate-600 mt-1">{it.notes}</div>
                {it.expiry_date && <div className="text-[10px] text-slate-400 mt-1">Expiry: {it.expiry_date}</div>}
              </div>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                it.severity === 'Critical' ? 'bg-rose-100 text-rose-700' : it.severity === 'Warning' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'
              }`}>
                {it.severity === 'Normal' ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                {it.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const KpiBox: React.FC<{ label: string; value: string | number; sub: string }> = ({ label, value, sub }) => (
  <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm">
    <div className="text-[11px] font-medium text-slate-500">{label}</div>
    <div className="text-xl font-bold text-slate-900 mt-1">{value}</div>
    <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
  </div>
);

export const PassportCustodyView: React.FC = () => {
  const [custody, setCustody] = useState<any[]>([]);
  const [client, setClient] = useState('');
  const [passportNo, setPassportNo] = useState('');
  const [location, setLocation] = useState('Safe-01 / Shelf-A / Slot-01');

  const load = () => apiFetch('/api/custody').then((r) => setCustody(r.custody || []));
  useEffect(() => { load(); }, []);

  const handleReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/custody', {
      method: 'POST',
      body: JSON.stringify({ client_name: client, passport_number: passportNo, safe_location: location }),
    });
    setClient(''); setPassportNo('');
    load();
  };

  const updateStatus = async (id: number, status: string) => {
    await apiFetch(`/api/custody/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form onSubmit={handleReceive} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
        <h3 className="text-sm font-bold text-slate-900">Receive Physical Passport into Safe</h3>
        <input required placeholder="Client Name *" value={client} onChange={(e) => setClient(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Passport Number *" value={passportNo} onChange={(e) => setPassportNo(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <input placeholder="Safe Bin Location" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <button type="submit" className="w-full rounded-xl bg-[#0f2247] text-white font-semibold py-2">Generate Barcode & Check In</button>
      </form>
      <div className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Physical Passport Safe Custody Ledger</h3>
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <th className="py-2 pr-3">Barcode</th>
              <th className="py-2 pr-3">Client / Passport #</th>
              <th className="py-2 pr-3">Safe Location</th>
              <th className="py-2 pr-3">Custodian Role</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {custody.map((c) => (
              <tr key={c.id}>
                <td className="py-2.5 pr-3 font-mono font-bold text-blue-700">{c.barcode}</td>
                <td className="py-2.5 pr-3"><div className="font-semibold text-slate-900">{c.client_name}</div><div className="font-mono text-[10px] text-slate-500">{c.passport_number}</div></td>
                <td className="py-2.5 pr-3 text-slate-700">{c.safe_location}</td>
                <td className="py-2.5 pr-3 text-slate-600">{c.custodian_role}</td>
                <td className="py-2.5">
                  <select value={c.status} onChange={(e) => updateStatus(c.id, e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold bg-slate-50">
                    <option value="in_safe">In Safe</option>
                    <option value="checked_out_embassy">Checked Out (Embassy/VFS)</option>
                    <option value="with_client">With Client</option>
                    <option value="returned_final">Returned Final</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const EscalationDeskView: React.FC = () => {
  const [escalations, setEscalations] = useState<any[]>([]);
  const [ref, setRef] = useState('');
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState('High');
  const [notes, setNotes] = useState('');

  const load = () => apiFetch('/api/escalations').then((r) => setEscalations(r.escalations || []));
  useEffect(() => { load(); }, []);

  const handleLog = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/escalations', {
      method: 'POST',
      body: JSON.stringify({ entity_ref: ref, title, severity, notes }),
    });
    setRef(''); setTitle(''); setNotes('');
    load();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form onSubmit={handleLog} className="lg:col-span-4 rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3 text-xs h-fit">
        <h3 className="text-sm font-bold text-slate-900">Log Dispute / SLA Escalation</h3>
        <input placeholder="Lead / Case Ref (e.g. TGA-L-1002)" value={ref} onChange={(e) => setRef(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <input required placeholder="Escalation Title *" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
          <option>High</option>
          <option>Critical</option>
          <option>Medium</option>
        </select>
        <textarea required rows={3} placeholder="Immutable escalation notes..." value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        <button type="submit" className="w-full rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold py-2">Submit Escalation</button>
      </form>
      <div className="lg:col-span-8 space-y-3 text-xs">
        {escalations.map((e) => (
          <div key={e.id} className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] font-bold text-rose-700">{e.ticket_code} • {e.entity_ref}</div>
              <div className="text-sm font-bold text-slate-900 mt-0.5">{e.title}</div>
              <p className="text-slate-600 mt-1">{e.notes}</p>
              <div className="text-[10px] text-slate-400 mt-1">Owner: {e.owner_role} • {e.created_at}</div>
            </div>
            <span className="rounded-full bg-rose-100 text-rose-700 px-2.5 py-0.5 text-[10px] font-bold shrink-0">{e.severity} • {e.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
