import { z } from 'zod';

const pointSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
type Point = z.infer<typeof pointSchema>;
const geocodeSchema = z.object({ status: z.literal('OK'), results: z.array(z.object({
  partial_match: z.boolean().optional(), types: z.array(z.string()),
  address_components: z.array(z.object({ long_name: z.string(), short_name: z.string(), types: z.array(z.string()) })),
  geometry: z.object({ location: pointSchema }),
})) });
const routeSchema = z.object({ originIndex: z.literal(0), destinationIndex: z.number().int().nonnegative(),
  status: z.object({ code: z.number().int().optional() }), condition: z.literal('ROUTE_EXISTS'),
  duration: z.string().regex(/^\d+(?:\.\d{1,9})?s$/),
});
type CacheValue = Point | null | (number | null)[];
type CacheEntry = { expiresAt: number; value: CacheValue };
function normalized(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f\s-]/g, '').toLowerCase();
}
function localArea(area: string): Point | null {
  return ['centro', 'se', '01001000'].includes(normalized(area)) ? { lat: -23.5505, lng: -46.6333 } : null;
}

export class GoogleMaps {
  private readonly cache = new Map<string, CacheEntry>();
  constructor(private readonly key?: string) {}

  private cached(key: string): CacheEntry | undefined {
    const entry = this.cache.get(key);
    if (entry && entry.expiresAt > Date.now()) return entry;
    this.cache.delete(key);
    return undefined;
  }

  private remember(key: string, value: CacheValue): void {
    for (const [key, entry] of this.cache) if (entry.expiresAt <= Date.now()) this.cache.delete(key);
    this.cache.delete(key);
    if (this.cache.size >= 256) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { value, expiresAt: Date.now() + 180000 });
  }

  async geocode(area: string): Promise<Point | null> {
    area = area.trim();
    if (!area || area.length > 80 || !/^[\p{L}\p{N} .'’-]+$/u.test(area)) return null;
    const local = localArea(area);
    if (local || !this.key) return local;
    const cacheKey = `geocode:${normalized(area)}`;
    const cached = this.cached(cacheKey);
    if (cached && !Array.isArray(cached.value)) return cached.value;
    const point = await this.lookupArea(area);
    this.remember(cacheKey, point);
    return point;
  }

  private async lookupArea(area: string): Promise<Point | null> {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.search = new URLSearchParams({ address: `${area}, São Paulo, SP, Brasil`,
      components: 'country:BR|administrative_area:SP|locality:São Paulo', key: this.key! }).toString();
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000), redirect: 'error' });
      if (!response.ok) return localArea(area);
      const parsed = geocodeSchema.safeParse(await response.json());
      if (!parsed.success) return null;
      for (const result of parsed.data.results) {
        if (result.partial_match || !result.types.some(type => ['neighborhood', 'sublocality', 'sublocality_level_1', 'postal_code'].includes(type))) continue;
        const components = result.address_components;
        const countries = components.filter(component => component.types.includes('country'));
        const states = components.filter(component => component.types.includes('administrative_area_level_1'));
        const cities = components.filter(component => component.types.some(type => ['locality', 'administrative_area_level_2'].includes(type)));
        if (countries.length && countries.every(component => component.short_name === 'BR')
          && states.length && states.every(component => component.short_name === 'SP')
          && cities.length && cities.every(component => normalized(component.long_name) === 'saopaulo')) return result.geometry.location;
      }
      return null;
    } catch { return localArea(area); }
  }

  async travelMinutes(origin: Point, destinations: Point[]): Promise<(number | null)[]> {
    const empty = destinations.map(() => null);
    if (!this.key || !destinations.length || !pointSchema.safeParse(origin).success) return empty;
    const points = destinations.slice(0, 10);
    if (points.some(point => !pointSchema.safeParse(point).success)) return empty;
    const coarseOrigin = { lat: Math.round(origin.lat * 100) / 100, lng: Math.round(origin.lng * 100) / 100 };
    const cacheKey = `routes:${JSON.stringify([coarseOrigin, points])}`;
    const cached = this.cached(cacheKey);
    const minutes = cached && Array.isArray(cached.value) ? cached.value : await this.matrix(coarseOrigin, points);
    if (!cached) this.remember(cacheKey, minutes);
    return destinations.map((_, index) => minutes[index] ?? null);
  }

  private async matrix(origin: Point, destinations: Point[]): Promise<(number | null)[]> {
    const minutes: (number | null)[] = destinations.map(() => null);
    const waypoint = (point: Point) => ({ waypoint: { location: { latLng: { latitude: point.lat, longitude: point.lng } } } });
    try {
      const response = await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(2000),
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.key!,
          'X-Goog-FieldMask': 'originIndex,destinationIndex,status,condition,duration' },
        body: JSON.stringify({ origins: [waypoint(origin)], destinations: destinations.map(waypoint),
          travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE' }),
      });
      if (!response.ok) return minutes;
      const elements: unknown = await response.json();
      if (!Array.isArray(elements)) return minutes;
      const seen = new Set<number>();
      for (const element of elements) {
        const parsed = routeSchema.safeParse(element);
        if (!parsed.success) continue;
        const { destinationIndex: index, status, duration } = parsed.data;
        if (index >= destinations.length) continue;
        if (seen.has(index)) { minutes[index] = null; continue; }
        seen.add(index);
        const seconds = Number(duration.slice(0, -1));
        if ((status.code === undefined || status.code === 0) && Number.isFinite(seconds)) minutes[index] = Math.ceil(seconds / 60);
      }
      return minutes;
    } catch { return minutes.map(() => null); }
  }
}
