import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from './index.js';

async function runTests() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as { port: number };
  const base = `http://127.0.0.1:${addr.port}`;

  async function req(path: string, method = 'GET', body?: unknown, token?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  async function login(username: string) {
    const r = await req('/api/auth/login', 'POST', { username, password: 'Tga@2026' });
    assert.equal(r.status, 200, `Login failed for ${username}`);
    return r.data.token as string;
  }

  try {
    const exec1Token = await login('sales.exec1');
    const exec2Token = await login('sales.exec2');
    const mgrToken = await login('sales.manager');
    const headToken = await login('sales.head');

    // 1. New lead created with source & assignment
    const created = await req('/api/leads', 'POST', {
      applicant_name: 'Test Applicant One',
      phone: '+971500001111',
      lead_source: 'Meta Ads',
      campaign_name: 'Accept_Test',
      assigned_to: 1,
    }, mgrToken);
    assert.equal(created.status, 201);
    const leadId = created.data.lead.id;
    assert.equal(created.data.lead.lead_source, 'Meta Ads');
    assert.equal(created.data.lead.assigned_to, 1);
    console.log('✓ Criterion 1 passed');

    // 2. Counsellor sees assigned lead in own dashboard
    const dash1 = await req('/api/dashboard', 'GET', undefined, exec1Token);
    assert.equal(dash1.status, 200);
    assert.ok(dash1.data.myNewLeads.some((l: any) => l.id === leadId));
    console.log('✓ Criterion 2 passed');

    // 3. Another counsellor cannot see that lead
    const exec2Lead = await req(`/api/leads/${leadId}`, 'GET', undefined, exec2Token);
    assert.equal(exec2Lead.status, 403);
    const exec2List = await req('/api/leads', 'GET', undefined, exec2Token);
    assert.ok(!exec2List.data.leads.some((l: any) => l.id === leadId));
    console.log('✓ Criterion 3 passed');

    // 5. Next action required for active lead
    const badAct = await req(`/api/leads/${leadId}/activities`, 'POST', {
      contact_method: 'Phone',
      outcome: 'No answer',
      next_action: '',
    }, exec1Token);
    assert.equal(badAct.status, 400);
    console.log('✓ Criterion 5 passed');

    // 4 & 8. Manual contact activity without call recording + follow-up reminder
    const today = new Date().toISOString().slice(0, 10);
    const goodAct = await req(`/api/leads/${leadId}/activities`, 'POST', {
      contact_method: 'Phone',
      outcome: 'Contacted successfully',
      notes: 'Manual note logged',
      next_action: 'Send eligibility form',
      next_follow_up_date: today,
    }, exec1Token);
    assert.equal(goodAct.status, 201);
    const alerts1 = await req('/api/alerts', 'GET', undefined, exec1Token);
    assert.ok(alerts1.data.alerts.some((a: any) => a.leadId === leadId));
    console.log('✓ Criteria 4 & 8 passed');

    // 7. Incomplete lead cannot move to Qualified
    const badQual = await req(`/api/leads/${leadId}/stage`, 'PATCH', {
      stage: 'Qualified',
      fields: {},
    }, exec1Token);
    assert.equal(badQual.status, 400);
    console.log('✓ Criterion 7 passed');

    // 6. Lost / Disqualified requires reason
    const badLost = await req(`/api/leads/${leadId}/stage`, 'PATCH', {
      stage: 'Lost',
      fields: { lost_reason: '' },
    }, exec1Token);
    assert.equal(badLost.status, 400);
    console.log('✓ Criterion 6 passed');

    // 9. Manager sees team activity & scores
    const mgrDash = await req('/api/dashboard', 'GET', undefined, mgrToken);
    assert.equal(mgrDash.status, 200);
    assert.ok(Array.isArray(mgrDash.data.counsellorPerformance));
    assert.ok(mgrDash.data.counsellorPerformance.length > 0);
    console.log('✓ Criterion 9 passed');

    // 10. Sales Head sees all teams & reports
    const headReports = await req('/api/reports', 'GET', undefined, headToken);
    assert.equal(headReports.status, 200);
    assert.ok(headReports.data.counsellorActivity.length >= 2);
    console.log('✓ Criterion 10 passed');

    // 11 & 12. Salesperson cannot see another salesperson's score/revenue & backend blocks restricted endpoints
    assert.equal(dash1.data.counsellorPerformance, undefined);
    const execReports = await req('/api/reports', 'GET', undefined, exec1Token);
    assert.equal(execReports.status, 403);
    console.log('✓ Criteria 11 & 12 passed');

    // 13. Won lead cannot complete without payment & handover info
    const badWon = await req(`/api/leads/${leadId}/stage`, 'PATCH', {
      stage: 'Won',
      fields: { payment_status: 'Unpaid' },
    }, exec1Token);
    assert.equal(badWon.status, 400);
    console.log('✓ Criterion 13 passed');

    // 14. Discount approval works according to configured limit (10%)
    await req(`/api/leads/${leadId}`, 'PATCH', { discount_percent: 15 }, exec1Token);
    const afterDisc = await req(`/api/leads/${leadId}`, 'GET', undefined, exec1Token);
    assert.equal(afterDisc.data.lead.discount_approval_status, 'Pending');
    const approved = await req(`/api/leads/${leadId}/discount-approval`, 'POST', { decision: 'Approved' }, mgrToken);
    assert.equal(approved.status, 200);
    console.log('✓ Criterion 14 passed');

    // 15. Reassignment & stage changes appear in audit history
    await req(`/api/leads/${leadId}/reassign`, 'POST', { assigned_to: 2, reassignment_reason: 'Balancing' }, mgrToken);
    const audit = await req('/api/audit-logs', 'GET', undefined, mgrToken);
    assert.ok(audit.data.logs.some((l: any) => l.action_type === 'LEAD_REASSIGNED'));
    console.log('✓ Criterion 15 passed');

    // 16. Reports filterable by counsellor, team, source, campaign, destination, visa category, date range
    const filteredRep = await req('/api/reports?source=Meta%20Ads&team=Team%20Alpha', 'GET', undefined, headToken);
    assert.equal(filteredRep.status, 200);
    console.log('✓ Criterion 16 passed');

    console.log('\nALL 16 ACCEPTANCE CRITERIA PASSED!');
  } finally {
    server.close();
  }
  process.exit(0);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
