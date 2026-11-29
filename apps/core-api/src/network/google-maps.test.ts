import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleMaps } from './google-maps.js';

const origin = { lat: -23.55051, lng: -46.63331 };
const destination = { lat: -23.56, lng: -46.64 };
function geocoding(city = 'São Paulo', country = 'BR', state = 'SP') {
  return { status: 'OK', results: [{ types: ['sublocality_level_1', 'political'], address_components: [
    { long_name: city, short_name: city, types: ['administrative_area_level_2'] },
    { long_name: state, short_name: state, types: ['administrative_area_level_1'] },
    { long_name: country, short_name: country, types: ['country'] },
  ], geometry: { location: origin } }] };
}
function json(value: unknown) { return new Response(JSON.stringify(value)); }

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('fronteira HTTP do Google Maps opcional', () => {
  it('sem chave mantém somente o catálogo local e ETA nula, sem outbound', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    const maps = new GoogleMaps();
    for (const area of ['Centro', 'Sé', '01001-000']) {
      expect(await maps.geocode(area)).toEqual({ lat: -23.5505, lng: -46.6333 });
      expect(await new GoogleMaps('segredo-teste').geocode(area)).toEqual({ lat: -23.5505, lng: -46.6333 });
    }
    expect(await maps.geocode('Pinheiros')).toBeNull();
    expect(await maps.travelMinutes(origin, [destination])).toEqual([null]);
    expect(http).not.toHaveBeenCalled();
  });

  it('geocodifica bairro/CEP somente no host fixo, com restrição de São Paulo e timeout', async () => {
    const http = vi.fn().mockImplementation(async () => json(geocoding()));
    vi.stubGlobal('fetch', http);
    const maps = new GoogleMaps('segredo-teste');
    for (const area of ['Pinheiros', '05422-000']) {
      expect(await maps.geocode(area)).toEqual(origin);
    }
    const url = new URL(http.mock.calls[0]![0]);
    expect(url.origin + url.pathname).toBe('https://maps.googleapis.com/maps/api/geocode/json');
    expect(url.searchParams.get('address')).toBe('Pinheiros, São Paulo, SP, Brasil');
    expect(url.searchParams.get('components')).toBe('country:BR|administrative_area:SP|locality:São Paulo');
    expect(url.searchParams.get('key')).toBe('segredo-teste');
    expect(http.mock.calls[0]![1]).toMatchObject({ redirect: 'error', signal: expect.any(AbortSignal) });
  });

  it('rejeita outras cidades, países, UF, resultados incompletos e coordenadas inválidas', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    const invalid = [geocoding('Santos'), geocoding('São Paulo', 'PT'), geocoding('São Paulo', 'BR', 'RJ'),
      { status: 'OK', results: [{ ...geocoding().results[0], address_components: [] }] },
      { status: 'OK', results: [{ ...geocoding().results[0], geometry: { location: { lat: 100, lng: -46 } } }] },
      { status: 'OK', results: [{ ...geocoding().results[0], partial_match: true }] },
      { status: 'OK', results: [{ ...geocoding().results[0], address_components: [
        ...geocoding().results[0]!.address_components, { long_name: 'Santos', short_name: 'Santos', types: ['locality'] },
      ] }] },
      { status: 'ZERO_RESULTS', results: [] }, { status: 'REQUEST_DENIED', results: [] }, null];
    for (const response of invalid) {
      http.mockResolvedValueOnce(json(response));
      expect(await new GoogleMaps('segredo-teste').geocode('Pinheiros')).toBeNull();
    }
    http.mockClear();
    for (const area of ['', 'a'.repeat(81), 'https://example.org', 'Rua Teste, 123']) {
      expect(await new GoogleMaps('segredo-teste').geocode(area)).toBeNull();
    }
    expect(http).not.toHaveBeenCalled();
  });

  it('envia somente coordenadas, arredonda origem e limita a matriz aos dez candidatos', async () => {
    const http = vi.fn().mockResolvedValue(json([
      { originIndex: 0, destinationIndex: 1, status: {}, condition: 'ROUTE_EXISTS', duration: '61s' },
      { originIndex: 0, destinationIndex: 0, status: { code: 0 }, condition: 'ROUTE_EXISTS', duration: '600s' },
    ]));
    vi.stubGlobal('fetch', http);
    const points = Array.from({ length: 12 }, (_, index) => ({ lat: -23.56 - index / 100, lng: -46.64 }));
    expect(await new GoogleMaps('segredo-teste').travelMinutes(origin, points)).toEqual([10, 2, null, null, null, null, null, null, null, null, null, null]);
    const [url, request] = http.mock.calls[0]!;
    expect(url).toBe('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix');
    expect(request).toMatchObject({ method: 'POST', redirect: 'error', signal: expect.any(AbortSignal), headers: {
      'Content-Type': 'application/json', 'X-Goog-Api-Key': 'segredo-teste',
      'X-Goog-FieldMask': 'originIndex,destinationIndex,status,condition,duration',
    } });
    const body = JSON.parse(request.body);
    expect(body).toEqual({ origins: [{ waypoint: { location: { latLng: { latitude: -23.55, longitude: -46.63 } } } }],
      destinations: points.slice(0, 10).map(point => ({ waypoint: { location: { latLng: { latitude: point.lat, longitude: point.lng } } } })),
      travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE' });
    expect(request.body).not.toContain('segredo-teste');
  });

  it('não inventa ETA para status, duração, índice ou condição inválidos', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    const valid = { originIndex: 0, destinationIndex: 0, status: {}, condition: 'ROUTE_EXISTS', duration: '60s' };
    for (const element of [
      { ...valid, status: { code: 7 } }, { ...valid, status: undefined }, { ...valid, condition: 'ROUTE_NOT_FOUND' },
      { ...valid, originIndex: 1 }, { ...valid, destinationIndex: -1 }, { ...valid, destinationIndex: 0.5 },
      { ...valid, duration: null }, { ...valid, duration: '-60s' }, { ...valid, duration: 'NaNs' },
      { ...valid, duration: 'Infinitys' }, { ...valid, duration: '60' }, null,
    ]) {
      http.mockResolvedValueOnce(json([element]));
      expect(await new GoogleMaps('segredo-teste').travelMinutes(origin, [destination])).toEqual([null]);
    }
    http.mockResolvedValueOnce(json([valid, { ...valid, duration: '120s' }]));
    expect(await new GoogleMaps('segredo-teste').travelMinutes(origin, [destination])).toEqual([null]);
    http.mockResolvedValueOnce(json([{ ...valid, duration: '0s' }]));
    expect(await new GoogleMaps('segredo-teste').travelMinutes(origin, [destination])).toEqual([0]);
  });

  it('cacheia por três minutos e não mistura origens, destinos ou ordem da matriz', async () => {
    vi.useFakeTimers();
    const http = vi.fn().mockImplementation(async (url: string | URL) => String(url).includes('/geocode/') ? json(geocoding())
      : json([{ originIndex: 0, destinationIndex: 0, status: {}, condition: 'ROUTE_EXISTS', duration: '60s' }]));
    vi.stubGlobal('fetch', http);
    const maps = new GoogleMaps('segredo-teste');
    await maps.geocode('Pinheiros');
    await maps.geocode(' pinheiros ');
    await maps.travelMinutes(origin, [destination]);
    await maps.travelMinutes({ lat: -23.55052, lng: -46.63332 }, [destination]);
    expect(http).toHaveBeenCalledTimes(2);
    await maps.travelMinutes({ lat: -23.57, lng: -46.63 }, [destination]);
    await maps.travelMinutes(origin, [destination, origin]);
    await maps.travelMinutes(origin, [origin, destination]);
    expect(http).toHaveBeenCalledTimes(5);
    vi.advanceTimersByTime(180000);
    await maps.geocode('Pinheiros');
    await maps.travelMinutes(origin, [destination]);
    expect(http).toHaveBeenCalledTimes(7);
  });

  it('limita o cache a 256 entradas, descartando as mais antigas', async () => {
    const http = vi.fn().mockImplementation(async () => json(geocoding()));
    vi.stubGlobal('fetch', http);
    const maps = new GoogleMaps('segredo-teste');
    await maps.geocode('Bairro inicial');
    for (let index = 0; index < 256; index++) await maps.geocode(`Bairro ${index}`);
    await maps.geocode('Bairro inicial');
    expect(http).toHaveBeenCalledTimes(258);
  });

  it('falhas HTTP, JSON, rede e redirecionamentos preservam catálogo/distância sem logar segredos', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error'), vi.spyOn(console, 'info')];
    const failures = [() => new Response('segredo remoto', { status: 503 }),
      () => new Response('segredo remoto', { status: 302, headers: { location: 'https://example.org' } }),
      () => new Response('JSON inválido')];
    for (const response of failures) {
      http.mockImplementation(async () => response());
      const maps = new GoogleMaps('segredo-teste');
      expect(await maps.geocode('Centro')).toEqual({ lat: -23.5505, lng: -46.6333 });
      expect(await maps.geocode('Pinheiros')).toBeNull();
      expect(await maps.travelMinutes(origin, [destination])).toEqual([null]);
    }
    http.mockRejectedValue(new Error('PII e chave não devem escapar'));
    expect(await new GoogleMaps('segredo-teste').travelMinutes(origin, [destination])).toEqual([null]);
    expect(await new GoogleMaps('segredo-teste').geocode('Pinheiros')).toBeNull();
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });

  it('não consulta matrizes vazias ou coordenadas inválidas, mesmo com chave', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    const maps = new GoogleMaps('segredo-teste');
    expect(await maps.travelMinutes(origin, [])).toEqual([]);
    expect(await maps.travelMinutes({ lat: Number.NaN, lng: -46 }, [destination])).toEqual([null]);
    expect(await maps.travelMinutes(origin, [{ lat: -23, lng: 181 }])).toEqual([null]);
    expect(await new GoogleMaps('').travelMinutes(origin, [destination])).toEqual([null]);
    expect(http).not.toHaveBeenCalled();
  });

  it('respostas de matriz ausentes/malformadas mantêm ETA nula', async () => {
    const http = vi.fn();
    vi.stubGlobal('fetch', http);
    for (const response of [null, {}, [], { error: { message: 'segredo remoto' } }]) {
      http.mockResolvedValueOnce(json(response));
      expect(await new GoogleMaps('segredo-teste').travelMinutes(origin, [destination])).toEqual([null]);
    }
  });

  it('aborta chamadas lentas dentro do timeout e retorna fallback', async () => {
    vi.useFakeTimers();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(milliseconds => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), milliseconds);
      return controller.signal;
    });
    vi.stubGlobal('fetch', vi.fn((_url: unknown, request: RequestInit) => new Promise((_resolve, reject) => {
      request.signal!.addEventListener('abort', () => reject(new DOMException('Timeout', 'TimeoutError')));
    })));
    const maps = new GoogleMaps('segredo-teste');
    const geocode = maps.geocode('Pinheiros');
    const routes = maps.travelMinutes(origin, [destination]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await geocode).toBeNull();
    expect(await routes).toEqual([null]);
    expect(timeout).toHaveBeenCalledWith(2000);
  });
});
