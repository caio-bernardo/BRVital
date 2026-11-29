import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { Facility, Recommendation } from '@brvital/contracts';
import { Database, audit } from '../database.js';
import { TriageService } from '../triage/triage.service.js';
import { GoogleMaps } from './google-maps.js';

const addressLine = (address: { street: string; neighborhood?: string }) => [address.street, address.neighborhood].filter(Boolean).join(', ');

@Injectable()
export class NetworkService {
  private readonly maps: GoogleMaps;
  constructor(@Inject(Database) private readonly db: Database, @Inject(TriageService) private readonly triage: TriageService) {
    this.maps = new GoogleMaps(db.config.GOOGLE_MAPS_API_KEY);
  }
  /** Rede credenciada para o mapa e a busca; não depende de pré-triagem nem expõe dados de fila. */
  async facilities(): Promise<Facility[]> {
    const result = await this.db.pool.query(`SELECT f.id, f.name, f.address, ST_Y(f.geo::geometry) AS lat, ST_X(f.geo::geometry) AS lng,
      ARRAY(SELECT fs.specialty_code FROM network.facility_specialty fs WHERE fs.facility_id=f.id ORDER BY fs.specialty_code) AS specialties
      FROM network.facility f WHERE f.accepts_remote_tickets AND f.synthetic ORDER BY f.name LIMIT 100`);
    return result.rows.map(row => ({ facilityId: row.id, name: row.name, address: addressLine(row.address), specialties: row.specialties, latitude: Number(row.lat), longitude: Number(row.lng) }));
  }
  async recommend(patientId: string, sessionId: string, location: { lat?: number; lng?: number; area?: string }): Promise<Recommendation[]> {
    const report = await this.triage.report(patientId, sessionId);
    let { lat, lng } = location;
    if (lat === undefined || lng === undefined) {
      const point = await this.maps.geocode(location.area ?? '');
      if (!point) throw new BadRequestException(this.db.config.GOOGLE_MAPS_API_KEY
        ? 'Não encontramos esse bairro ou CEP em São Paulo. Confira o texto ou use sua localização.'
        : 'Não encontramos esse endereço. Tente Centro, Sé ou o CEP 01001-000, ou use sua localização.');
      ({ lat, lng } = point);
    }
    const latitude = Math.round(lat * 100) / 100, longitude = Math.round(lng * 100) / 100;
    const candidates = await this.db.pool.query(`SELECT f.*, ST_Y(f.geo::geometry) AS lat, ST_X(f.geo::geometry) AS lng,
      ST_Distance(f.geo,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography)/1000 AS distance,
      ARRAY(SELECT fs.specialty_code FROM network.facility_specialty fs WHERE fs.facility_id=f.id) AS specialties
      FROM network.facility f WHERE f.accepts_remote_tickets AND f.synthetic AND f.connector_kind='fhir_r4'
      AND ST_DWithin(f.geo,ST_SetSRID(ST_MakePoint($1,$2),4326)::geography,50000)
      AND EXISTS(SELECT 1 FROM network.facility_specialty fs WHERE fs.facility_id=f.id AND fs.specialty_code=ANY($3::text[])
        AND fs.open_hours @> '{"alwaysOpen":true}'::jsonb)
      ORDER BY distance LIMIT 10`, [longitude, latitude, report.specialties]);
    const travelMinutes = await this.maps.travelMinutes({ lat: latitude, lng: longitude },
      candidates.rows.map(row => ({ lat: Number(row.lat), lng: Number(row.lng) })));
    const recommendations: Recommendation[] = [];
    for (const [index, row] of candidates.rows.entries()) {
      if (!['http://localhost:8080/fhir', 'http://hapi:8080/fhir'].includes(row.connector_base_url)) continue;
      try {
        const response = await fetch(`${row.connector_base_url}/metadata`, { signal: AbortSignal.timeout(1500), redirect: 'error', headers: { Accept: 'application/fhir+json' } });
        if (!response.ok) continue;
      } catch { continue; }
      const fresh = row.status_updated_at && Date.now() - row.status_updated_at.getTime() < 60000;
      recommendations.push({ facilityId: row.id, name: row.name, address: addressLine(row.address),
        specialties: row.specialties, distanceKm: Math.round(Number(row.distance) * 10) / 10,
        travelMinutes: travelMinutes[index] ?? null, waitMinutes: fresh ? row.avg_wait_min : null, statusUpdatedAt: fresh ? row.status_updated_at.toISOString() : null,
        latitude: Number(row.lat), longitude: Number(row.lng) });
    }
    // Sem ETA para qualquer unidade, mantém a ordem por distância do PostGIS, sem estimar tempos.
    if (recommendations.every(item => item.travelMinutes !== null)) {
      recommendations.sort((a, b) => a.travelMinutes! - b.travelMinutes! || a.distanceKm - b.distanceKm);
    }
    await this.db.transaction(async client => {
      await client.query(`UPDATE clinical.triage_session SET coarse_geo=ST_SetSRID(ST_MakePoint($2,$3),4326)::geography,recommendations=$4 WHERE id=$1 AND patient_id=$5`, [sessionId, longitude, latitude, JSON.stringify(recommendations), patientId]);
      await audit(client, `patient:${patientId}`, 'network.recommendations', `session:${sessionId}`);
    });
    return recommendations;
  }
}
