
import { afterEach, describe, expect, it, vi } from 'vitest';
import { finishSyntheticEncounter, sendFhir } from './fhir.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('fronteira HTTP do gateway sintético', () => {
  it('recusa produção e destinos externos antes de qualquer envio', async () => {
    vi.stubEnv('APP_MODE', 'synthetic');
    vi.stubEnv('NODE_ENV', 'production');
    await expect(sendFhir('http://localhost:8080/fhir', {}, 100)).rejects.toThrow('sintético');
    vi.stubEnv('NODE_ENV', 'test');
    for (const url of ['https://example.org/fhir', 'http://localhost:8080/fhir@evil.org', 'http://localhost:8080/fhir?destino=externo', 'http://usuario:senha@localhost:8080/fhir']) {
      await expect(sendFhir(url, {}, 100)).rejects.toThrow('local');
    }
  });

  it('conclui somente o Encounter sintético correspondente usando If-Match e confirma finished', async () => {
    vi.stubEnv('APP_MODE', 'synthetic');
    vi.stubEnv('NODE_ENV', 'test');
    const data = { externalRef: 'Encounter/demo', idempotencyKey: 'chave-sintetica', ticketId: 'abc', facilityId: 'unidade-sintetica', displayCode: 'UAY039' };
    const resource = { resourceType: 'Encounter', id: 'demo', status: 'planned', meta: { versionId: '7', tag: [{ system: 'urn:brvital:ambiente', code: 'synthetic' }] },
      identifier: [{ system: 'urn:brvital:idempotency:Encounter', value: data.idempotencyKey }, { system: 'urn:brvital:synthetic-ticket', value: 'UAY039' }],
      serviceProvider: { identifier: { system: 'urn:brvital:facility', value: data.facilityId } } };
    const http = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(resource)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...resource, status: 'finished' })));
    vi.stubGlobal('fetch', http);
    await finishSyntheticEncounter('http://localhost:8080/fhir', data, 1000);
    expect(http.mock.calls[1]![1]).toMatchObject({ method: 'PUT', redirect: 'manual', headers: { 'If-Match': 'W/"7"' } });
    expect(JSON.parse(http.mock.calls[1]![1].body)).toEqual({ ...resource, status: 'finished' });
    http.mockReset().mockResolvedValue(new Response(JSON.stringify({ ...resource, status: 'finished' })));
    await finishSyntheticEncounter('http://localhost:8080/fhir', data, 1000);
    expect(http).toHaveBeenCalledOnce();
  });

  it('recusa conclusão fora do sandbox, referências inválidas e respostas não sintéticas ou incompatíveis', async () => {
    vi.stubEnv('APP_MODE', 'synthetic');
    vi.stubEnv('NODE_ENV', 'test');
    const data = { externalRef: 'Encounter/demo', idempotencyKey: 'chave-sintetica', ticketId: 'abc', facilityId: 'unidade-sintetica', displayCode: 'UAY039' };
    const resource = { resourceType: 'Encounter', id: 'demo', status: 'planned', meta: { versionId: '7', tag: [{ system: 'urn:brvital:ambiente', code: 'synthetic' }] },
      identifier: [{ system: 'urn:brvital:idempotency:Encounter', value: data.idempotencyKey }, { system: 'urn:brvital:synthetic-ticket', value: 'UAY039' }],
      serviceProvider: { identifier: { system: 'urn:brvital:facility', value: data.facilityId } } };
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    for (const url of ['https://example.org/fhir', 'http://localhost:8080/fhir?destino=externo', 'http://usuario:senha@localhost:8080/fhir']) {
      await expect(finishSyntheticEncounter(url, data, 1000)).rejects.toThrow('local');
    }
    for (const externalRef of ['Patient/demo', 'Encounter/demo/_history/1', 'Encounter/../Patient/demo', 'http://example.org/Encounter/demo']) {
      await expect(finishSyntheticEncounter('http://localhost:8080/fhir', { ...data, externalRef }, 1000)).rejects.toThrow('FHIR_REFERENCIA_INVALIDA');
    }
    vi.stubEnv('APP_MODE', 'real');
    await expect(finishSyntheticEncounter('http://localhost:8080/fhir', data, 1000)).rejects.toThrow('sintético');
    vi.stubEnv('APP_MODE', 'synthetic');
    vi.stubEnv('NODE_ENV', 'production');
    await expect(finishSyntheticEncounter('http://localhost:8080/fhir', data, 1000)).rejects.toThrow('sintético');
    expect(http).not.toHaveBeenCalled();
    vi.stubEnv('NODE_ENV', 'test');
    const invalid = [
      { ...resource, id: 'outro' }, { ...resource, resourceType: 'Patient' },
      { ...resource, identifier: [] }, { ...resource, identifier: [null] },
      { ...resource, meta: { versionId: '7', tag: [] } },
      { ...resource, serviceProvider: { identifier: { system: 'urn:brvital:facility', value: 'outra-unidade' } } },
      { ...resource, meta: { tag: resource.meta.tag } },
      { ...resource, meta: { ...resource.meta, versionId: '7"invalida' } },
      ...['cancelled', 'entered-in-error', 'unknown'].map(status => ({ ...resource, status })),
    ];
    for (const response of invalid) {
      http.mockReset().mockResolvedValue(new Response(JSON.stringify(response)));
      await expect(finishSyntheticEncounter('http://localhost:8080/fhir', data, 1000)).rejects.toThrow();
      expect(http).toHaveBeenCalledOnce();
    }
    http.mockReset().mockResolvedValue(new Response(JSON.stringify(resource)));
    await expect(finishSyntheticEncounter('http://localhost:8080/fhir', { ...data, displayCode: 'ZZZ000' }, 1000)).rejects.toThrow('FHIR_ATENDIMENTO_SINTETICO_NAO_CONFIRMADO');
    expect(http).toHaveBeenCalledOnce();
    for (const status of ['arrived', 'in-progress']) {
      http.mockReset().mockResolvedValueOnce(new Response(JSON.stringify({ ...resource, status })))
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...resource, status: 'finished' })));
      await finishSyntheticEncounter('http://localhost:8080/fhir', data, 1000);
    }
    for (const response of [new Response('segredo remoto', { status: 412 }), new Response('segredo remoto', { status: 503 }),
      new Response('segredo remoto', { status: 302, headers: { location: 'https://example.org' } }),
      new Response(JSON.stringify(resource)), new Response(JSON.stringify({ ...resource, id: 'outro', status: 'finished' })), new Response('{}')]) {
      http.mockReset().mockResolvedValueOnce(new Response(JSON.stringify(resource))).mockResolvedValueOnce(response);
      await expect(finishSyntheticEncounter('http://localhost:8080/fhir', data, 1000)).rejects.toThrow(/FHIR_|ATENDIMENTO_NAO_CONFIRMADO/);
    }
  });

  it('não segue redirecionamento do HAPI e não expõe o corpo remoto no erro', async () => {
    vi.stubEnv('APP_MODE', 'synthetic');
    vi.stubEnv('NODE_ENV', 'test');
    const fetch = vi.fn().mockResolvedValue(new Response('PII que não deve aparecer no erro', {
      status: 302, headers: { location: 'https://example.org/dados' },
    }));
    vi.stubGlobal('fetch', fetch);
    await expect(sendFhir('http://localhost:8080/fhir', {}, 1000)).rejects.toThrow('FHIR_HTTP_302');
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]![1].redirect).toBe('manual');
  });
});
