import 'dotenv/config';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { Pool } from 'pg';
import { v7 as uuid } from 'uuid';
import { processOutbox } from './gateway/outbox.js';

let app: INestApplication;
let base: string;
async function call(path: string, method = 'GET', body?: unknown, token?: string, headers?: Record<string, string>) {
  const response = await fetch(`${base}/v1${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}
async function login() {
  const phone = `+55119${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  const challenge = await call('/auth/otp', 'POST', { phone });
  expect(challenge.status).toBe(201);
  const verified = await call('/auth/verify', 'POST', { challengeId: challenge.body.challengeId, code: challenge.body.developmentCode });
  expect(verified.status).toBe(200);
  return { token: verified.body.accessToken as string, challenge: challenge.body };
}

async function registeredPatient() {
  const { token } = await login();
  await call('/profile', 'PUT', { fullName: 'Paciente Fictício' }, token);
  await call('/consents', 'POST', { purpose: 'triage', granted: true }, token);
  return token;
}
async function completeSession(token: string) {
  let session = (await call('/triage-sessions', 'POST', undefined, token)).body;
  const answers: Record<string, string> = { sex: 'nao_informado', comorbidities: 'nenhuma', pain: 'nao', complaint: 'febre', alerta_febre: 'nao', febre_alta: 'nao' };
  while (session.nextQuestion) {
    const id = session.nextQuestion.id;
    const response = await call(`/triage-sessions/${session.sessionId}/answers`, 'POST', { questionId: id, value: answers[id] }, token);
    expect(response.status).toBe(200);
    session = response.body;
  }
  return { session, report: (await call(`/triage-sessions/${session.sessionId}/report`, 'GET', undefined, token)).body };
}

describe.skipIf(process.env.RUN_INTEGRATION !== '1')('API HTTP com PostgreSQL real, somente fixtures sintéticas', () => {
  beforeAll(async () => {
    vi.stubEnv('GOOGLE_MAPS_API_KEY', '');
    app = await createApp(); await app.listen(0, '127.0.0.1'); base = await app.getUrl();
  });
  afterAll(async () => { await app?.close(); vi.unstubAllEnvs(); });
  it('autentica OTP de uso único e protege dados do paciente', async () => {
    expect((await call('/profile')).status).toBe(401);
    expect((await call('/auth/otp', 'POST', { phone: 'invalido' })).status).toBe(400);
    const { token, challenge } = await login();
    expect((await call('/profile', 'GET', undefined, token)).body).toBeNull();
    expect((await call('/auth/verify', 'POST', { challengeId: challenge.challengeId, code: challenge.developmentCode })).status).toBe(401);
  });
  it('cria conta anônima sem celular, isolada das demais', async () => {
    const first = await call('/auth/guest', 'POST'), second = await call('/auth/guest', 'POST');
    expect(first.status).toBe(201);
    expect(first.body.patientId).not.toBe(second.body.patientId);
    expect((await call('/profile', 'GET', undefined, first.body.accessToken)).body).toBeNull();
    expect((await call('/profile', 'PUT', { fullName: 'Paciente de Teste', document: `9${String(Math.floor(Math.random() * 1e14)).padStart(14, '0')}`, birthDate: '1990-01-01' }, first.body.accessToken)).status).toBe(200);
    expect((await call('/profile', 'GET', undefined, second.body.accessToken)).body).toBeNull();
  });
  it('lista a rede de hospitais sem autenticação e sem dados de fila', async () => {
    const facilities = await call('/facilities');
    expect(facilities.status).toBe(200);
    expect(facilities.body).toContainEqual({ facilityId: '019b0000-0000-7000-8000-000000000001', name: 'Santa Casa de Misericórdia de São Paulo', address: 'R. Dr. Cesário Mota Júnior, 112, Vila Buarque', specialties: ['cardiologia', 'cirurgia-geral', 'clinica-geral', 'neurologia', 'ortopedia'], latitude: -23.5432, longitude: -46.6499 });
  });
  it('exige cadastro adulto e permite triagem sem consentir compartilhamento', async () => {
    const { token } = await login();
    expect((await call('/triage-sessions', 'POST', undefined, token)).status).toBe(403);
    const document = `9${String(Math.floor(Math.random() * 1e14)).padStart(14, '0')}`;
    expect((await call('/profile', 'PUT', { fullName: 'Paciente Fictício', document, birthDate: '2020-01-01' }, token)).status).toBe(400);
    expect((await call('/profile', 'PUT', { fullName: 'Paciente Fictício', document, birthDate: '1990-01-01' }, token)).status).toBe(200);
    const consent = await call('/consents', 'POST', { purpose: 'triage', granted: true }, token);
    expect(consent.status).toBe(200);
    expect(consent.body).toContainEqual({ purpose: 'share_with_facility', granted: false, policyVersion: '2026-11' });
    const session = await call('/triage-sessions', 'POST', undefined, token);
    expect(session.status).toBe(201);
    expect(session.body.nextQuestion.id).toBe('sex');
    expect((await call(`/triage-sessions/${session.body.sessionId}`, 'GET', undefined, (await login()).token)).status).toBe(404);
  });
  it('sinal de alerta encerra as perguntas com urgência máxima e mantém recomendação e senha', async () => {
    const token = await registeredPatient();
    const session = (await call('/triage-sessions', 'POST', undefined, token)).body;
    const alarm = await call(`/triage-sessions/${session.sessionId}/answers`, 'POST', { questionId: 'alerta_peito', value: 'sim' }, token);
    expect(alarm.body).toMatchObject({ outcome: 'REPORT_READY', status: 'completed', nextQuestion: null });
    expect((await call(`/triage-sessions/${session.sessionId}`, 'GET', undefined, token)).body.answers).toEqual({ alerta_peito: 'sim' });
    const report = (await call(`/triage-sessions/${session.sessionId}/report`, 'GET', undefined, token)).body;
    expect(report).toMatchObject({ urgencyLevel: 1, redFlags: ['dor_peito_irradiada'], specialties: ['clinica-geral'] });
    const facilities = await call(`/triage-sessions/${session.sessionId}/recommendations?area=Centro`, 'GET', undefined, token);
    expect(facilities.status).toBe(200);
    await call('/consents', 'POST', { purpose: 'share_with_facility', granted: true }, token);
    const issued = await call('/tickets', 'POST', { reportId: report.id, facilityId: facilities.body[0].facilityId }, token, { 'Idempotency-Key': uuid() });
    expect(issued.status).toBe(202);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await processOutbox(pool);
      // Urgência 1 passa à frente das demais senhas ativas da unidade; só outras de urgência 1 anteriores ficam na frente.
      const ahead = await pool.query(`SELECT count(*)::int AS n FROM ops.ticket WHERE facility_id=$1 AND status='active' AND priority=1 AND issued_at < (SELECT issued_at FROM ops.ticket WHERE id=$2)`, [facilities.body[0].facilityId, issued.body.id]);
      expect((await call(`/tickets/${issued.body.id}`, 'GET', undefined, token)).body).toMatchObject({ status: 'active', queuePosition: ahead.rows[0].n + 1 });
      await call(`/tickets/${issued.body.id}/cancel`, 'POST', undefined, token);
      await processOutbox(pool);
    } finally { await pool.end(); }
  });
  it('emite idempotente sob concorrência e cancela apenas após confirmação FHIR sintética', async () => {
    const token = await registeredPatient();
    expect((await call('/tickets/active', 'GET', undefined, token)).body).toBeNull();
    const { session, report } = await completeSession(token);
    expect(report).toMatchObject({ urgencyLevel: 5, redFlags: [], synthetic: true, rulesetVersion: 'adulto-geral-0.3.0' });
    expect(report.contentHash).toMatch(/^[a-f0-9]{64}$/);
    const facilities = await call(`/triage-sessions/${session.sessionId}/recommendations?area=Centro`, 'GET', undefined, token);
    expect(facilities.status).toBe(200);
    expect(facilities.body[0]).toMatchObject({ facilityId: '019b0000-0000-7000-8000-000000000001', travelMinutes: null, waitMinutes: null });
    const body = { reportId: report.id, facilityId: facilities.body[0].facilityId };
    const headers = { 'Idempotency-Key': uuid() };
    expect((await call('/tickets', 'POST', body, token, headers)).status).toBe(403);
    await call('/consents', 'POST', { purpose: 'share_with_facility', granted: true }, token);
    const requests = await Promise.all([call('/tickets', 'POST', body, token, headers), call('/tickets', 'POST', body, token, headers)]);
    expect(requests.map(response => response.status)).toEqual([202, 202]);
    const ticketId = requests[0]!.body.id;
    expect(requests[1]!.body.id).toBe(ticketId);
    expect((await call('/tickets', 'POST', body, token, { 'Idempotency-Key': uuid() })).status).toBe(409);
    expect((await call(`/tickets/${ticketId}`, 'GET', undefined, (await login()).token)).status).toBe(404);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await processOutbox(pool);
      expect((await call(`/tickets/${ticketId}`, 'GET', undefined, token)).body).toMatchObject({ status: 'active', displayCode: expect.stringMatching(/^[A-Z]{3}\d{3}$/), queuePosition: expect.any(Number) });
      const pending = await call(`/tickets/${ticketId}/cancel`, 'POST', undefined, token);
      expect(pending.body).toMatchObject({ status: 'active', cancellationPending: true });
      expect((await call(`/tickets/${ticketId}/simulate-attendance`, 'POST', undefined, token)).status).toBe(409);
      await processOutbox(pool);
      expect((await call(`/tickets/${ticketId}`, 'GET', undefined, token)).body).toMatchObject({ status: 'cancelled', cancellationPending: false });
      expect((await call(`/tickets/${ticketId}/simulate-attendance`, 'POST', undefined, token)).status).toBe(409);
    } finally { await pool.end(); }
  });
  it('titular conclui atendimento exclusivamente sintético no HAPI, com repetição concorrente idempotente', async () => {
    const token = await registeredPatient();
    const { session, report } = await completeSession(token);
    const facilities = (await call(`/triage-sessions/${session.sessionId}/recommendations?area=Centro`, 'GET', undefined, token)).body;
    await call('/consents', 'POST', { purpose: 'share_with_facility', granted: true }, token);
    const issued = await call('/tickets', 'POST', { reportId: report.id, facilityId: facilities[0].facilityId }, token, { 'Idempotency-Key': uuid() });
    expect(issued.status).toBe(202);
    const id = issued.body.id as string;
    const path = `/tickets/${id}/simulate-attendance`;
    expect((await call(path, 'POST')).status).toBe(401);
    expect((await call(path, 'POST', undefined, (await login()).token)).status).toBe(404);
    const staff = await call('/auth/development-staff', 'POST');
    expect((await call(path, 'POST', undefined, staff.body.accessToken)).status).toBe(403);
    expect((await call(path, 'POST', undefined, token)).status).toBe(409);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await processOutbox(pool);
      const active = (await call(`/tickets/${id}`, 'GET', undefined, token)).body;
      expect(active).toMatchObject({ status: 'active', displayCode: expect.stringMatching(/^[A-Z]{3}\d{3}$/) });
      const outcomes = (await pool.query('SELECT * FROM ops.outcome WHERE ticket_id=$1', [id])).rows;
      const results = await Promise.all([call(path, 'POST', undefined, token), call(path, 'POST', undefined, token)]);
      expect(results.map(result => result.status)).toEqual([200, 200]);
      for (const result of results) expect(result.body).toEqual({ ...active, status: 'attended', queuePosition: null });
      const external = await fetch(`http://localhost:8080/fhir/${active.externalRef}`);
      expect(external.status).toBe(200);
      expect(await external.json()).toMatchObject({ resourceType: 'Encounter', status: 'finished' });
      expect((await call(path, 'POST', undefined, token)).body).toEqual(results[0]!.body);
      expect((await call(`/tickets/${id}`, 'GET', undefined, token)).body.status).toBe('attended');
      expect((await call('/tickets/active', 'GET', undefined, token)).body).toBeNull();
      expect((await call(`/tickets/${id}/cancel`, 'POST', undefined, token)).status).toBe(409);
      expect((await pool.query("SELECT payload FROM ops.ticket_event WHERE ticket_id=$1 AND type='ticket.attended'", [id])).rows).toEqual([{ payload: { synthetic: true } }]);
      expect((await pool.query("SELECT actor FROM ops.audit_log WHERE resource=$1 AND action='ticket.attended'", [`ticket:${id}`])).rows).toHaveLength(1);
      expect((await pool.query('SELECT * FROM ops.outcome WHERE ticket_id=$1', [id])).rows).toEqual(outcomes);
      const openapi = await (await fetch(`${base}/openapi.json`)).json();
      expect(openapi.paths['/v1/tickets/{id}/simulate-attendance'].post.responses['200'].content['application/json'].schema.properties.status).toBeDefined();
    } finally { await pool.end(); }
  }, 30000);
  it('preserva active nas falhas de confirmação e retoma finished remoto após perda da resposta', async () => {
    const token = await registeredPatient();
    const { session, report } = await completeSession(token);
    const facilities = (await call(`/triage-sessions/${session.sessionId}/recommendations?area=Centro`, 'GET', undefined, token)).body;
    await call('/consents', 'POST', { purpose: 'share_with_facility', granted: true }, token);
    const issued = await call('/tickets', 'POST', { reportId: report.id, facilityId: facilities[0].facilityId }, token, { 'Idempotency-Key': uuid() });
    expect(issued.status).toBe(202);
    const id = issued.body.id as string, path = `/tickets/${id}/simulate-attendance`;
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const owner = new Pool({ connectionString: process.env.DATABASE_MIGRATOR_URL });
    try {
      await processOutbox(pool);
      const active = (await call(`/tickets/${id}`, 'GET', undefined, token)).body;
      const fixtureFacility = uuid();
      await owner.query(`INSERT INTO network.facility(id,name,org_name,cnpj,kind,address,geo,connector_kind,connector_base_url,connector_secret_ref,synthetic)
        SELECT $1,'Unidade fictícia de teste',org_name,cnpj,kind,address,geo,'fhir_r4',connector_base_url,connector_secret_ref,false
        FROM network.facility WHERE id=$2`, [fixtureFacility, active.facilityId]);
      await pool.query('UPDATE ops.ticket SET facility_id=$2 WHERE id=$1', [id, fixtureFacility]);
      expect((await call(path, 'POST', undefined, token)).status).toBe(403);
      await owner.query("UPDATE network.facility SET synthetic=true,connector_kind='hl7v2' WHERE id=$1", [fixtureFacility]);
      expect((await call(path, 'POST', undefined, token)).status).toBe(403);
      await owner.query("UPDATE network.facility SET connector_kind='fhir_r4',connector_base_url='https://example.org/fhir' WHERE id=$1", [fixtureFacility]);
      expect((await call(path, 'POST', undefined, token)).status).toBe(503);
      await pool.query('UPDATE ops.ticket SET facility_id=$2 WHERE id=$1', [id, active.facilityId]);
      for (const [key, value] of [['APP_MODE', 'real'], ['NODE_ENV', 'production']] as const) {
        vi.stubEnv(key, value);
        try { expect((await call(path, 'POST', undefined, token)).status).toBe(403); }
        finally { vi.unstubAllEnvs(); }
      }
      for (const status of ['requested', 'sent', 'rejected', 'failed', 'cancelled', 'expired', 'no_show']) {
        await pool.query('UPDATE ops.ticket SET status=$2 WHERE id=$1', [id, status]);
        expect((await call(path, 'POST', undefined, token)).status).toBe(409);
      }
      await pool.query("UPDATE ops.ticket SET status='active' WHERE id=$1", [id]);
      const realFetch = globalThis.fetch;
      for (const status of [412, 503, 200]) {
        const http = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
          if (String(input).includes(':8080/fhir/') && init?.method === 'PUT') {
            return new Response(status === 200 ? '{}' : 'Corpo remoto que não pode vazar', { status });
          }
          return realFetch(input, init);
        });
        try {
          const failed = await call(path, 'POST', undefined, token);
          expect(failed.status).toBe(503);
          expect(JSON.stringify(failed.body)).not.toContain('Corpo remoto');
          expect((await call(`/tickets/${id}`, 'GET', undefined, token)).body).toEqual(active);
        } finally { http.mockRestore(); }
      }
      const unavailable = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        if (String(input).includes(':8080/fhir/')) throw new Error('timeout sintético com informação privada');
        return realFetch(input, init);
      });
      try { expect((await call(path, 'POST', undefined, token)).status).toBe(503); }
      finally { unavailable.mockRestore(); }
      expect((await call(`/tickets/${id}`, 'GET', undefined, token)).body).toEqual(active);
      expect((await pool.query("SELECT id FROM ops.ticket_event WHERE ticket_id=$1 AND type='ticket.attended'", [id])).rows).toHaveLength(0);
      const incompatible = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const response = await realFetch(input, init);
        if (String(input).includes(':8080/fhir/') && init?.method === 'GET') {
          return new Response(JSON.stringify({ ...await response.json(), status: 'cancelled' }));
        }
        return response;
      });
      try { expect((await call(path, 'POST', undefined, token)).status).toBe(409); }
      finally { incompatible.mockRestore(); }
      expect((await call(`/tickets/${id}`, 'GET', undefined, token)).body).toEqual(active);
      const lostResponse = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const response = await realFetch(input, init);
        if (String(input).includes(':8080/fhir/') && init?.method === 'PUT') {
          await response.body?.cancel();
          throw new Error('Resposta perdida após commit remoto');
        }
        return response;
      });
      try { expect((await call(path, 'POST', undefined, token)).status).toBe(503); }
      finally { lostResponse.mockRestore(); }
      expect((await call(`/tickets/${id}`, 'GET', undefined, token)).body).toEqual(active);
      expect((await call(path, 'POST', undefined, token)).body).toEqual({ ...active, status: 'attended', queuePosition: null });
    } finally { await pool.end(); await owner.end(); }
  }, 30000);
  it('registra pedido LGPD com prazo e restringe painel à unidade autenticada', async () => {
    const token = await registeredPatient();
    const request = await call('/privacy-requests', 'POST', { kind: 'export' }, token);
    expect(request.status).toBe(201);
    expect(request.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Date(request.body.dueAt).getTime() - new Date(request.body.receivedAt).getTime()).toBe(15 * 86400000);
    expect((await call('/panel/queue', 'GET', undefined, token)).status).toBe(403);
    const staff = await call('/auth/development-staff', 'POST');
    const staffToken = staff.body.accessToken as string;
    expect((await call('/panel/queue', 'GET', undefined, staffToken)).status).toBe(200);
    expect((await call('/profile', 'GET', undefined, staffToken)).status).toBe(403);
    const { session, report } = await completeSession(token);
    const facilities = (await call(`/triage-sessions/${session.sessionId}/recommendations?area=Centro`, 'GET', undefined, token)).body;
    await call('/consents', 'POST', { purpose: 'share_with_facility', granted: true }, token);
    const issued = await call('/tickets', 'POST', { reportId: report.id, facilityId: facilities[0].facilityId }, token, { 'Idempotency-Key': uuid() });
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await processOutbox(pool);
      expect((await call('/panel/queue', 'GET', undefined, staffToken)).body).toContainEqual(expect.objectContaining({ ticket: expect.objectContaining({ id: issued.body.id }) }));
      const outcome = await call(`/panel/tickets/${issued.body.id}/outcome`, 'POST', { urgencyLevel: 3, disposition: 'referred' }, staffToken);
      expect(outcome.body).toEqual({ recorded: true });
      expect((await call(`/triage-sessions/${session.sessionId}/report`, 'GET', undefined, token)).body).toEqual(report);
    } finally { await pool.end(); }
  });
  it('limita OTP e impede novas respostas após revogação sem apagar a sessão', async () => {
    const phone = `+55119${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
    const challenge = (await call('/auth/otp', 'POST', { phone })).body;
    expect((await call('/auth/otp', 'POST', { phone })).status).toBe(429);
    const wrong = challenge.developmentCode === '000000' ? '999999' : '000000';
    for (let attempt = 0; attempt < 5; attempt++) expect((await call('/auth/verify', 'POST', { challengeId: challenge.challengeId, code: wrong })).status).toBe(401);
    expect((await call('/auth/verify', 'POST', { challengeId: challenge.challengeId, code: challenge.developmentCode })).status).toBe(401);
    const token = await registeredPatient();
    const session = (await call('/triage-sessions', 'POST', undefined, token)).body;
    await call('/consents', 'POST', { purpose: 'triage', granted: false }, token);
    expect((await call(`/triage-sessions/${session.sessionId}/answers`, 'POST', { questionId: 'sex', value: 'masculino' }, token)).status).toBe(403);
    expect((await call(`/triage-sessions/${session.sessionId}`, 'GET', undefined, token)).body.answers).toEqual({});
    const openapi = await (await fetch(`${base}/openapi.json`)).json();
    expect(openapi.paths['/v1/tickets'].post.responses['202'].content['application/json'].schema.properties.status).toBeDefined();
  });
});
