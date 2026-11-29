import "dotenv/config";
import { Pool } from "pg";

if (
    process.env.APP_MODE !== "synthetic" ||
    process.env.NODE_ENV === "production"
) {
    throw new Error(
        "Seed permitido somente em modo sintético, nunca em produção.",
    );
}
if (!process.env.DATABASE_MIGRATOR_URL)
    throw new Error("Defina DATABASE_MIGRATOR_URL.");
const target = new URL(process.env.DATABASE_MIGRATOR_URL);
if (
    !["localhost", "127.0.0.1", "postgres"].includes(target.hostname) ||
    target.username !== "brvital_migrator"
) {
    throw new Error(
        "Seed permitido somente no PostgreSQL local com a role brvital_migrator.",
    );
}
// Hospitais reais de São Paulo (endereço e coordenadas do OpenStreetMap, novembro de 2026).
// Todos apontam para o HAPI local: nenhuma senha chega à fila de um hospital. CNPJ não é inventado.
// A primeira unidade recebe o id ...0001, padrão do acesso local da equipe de triagem.
// As especialidades por unidade são ilustrativas e não refletem a grade real de cada pronto-socorro.
const facilities = [
    {
        name: "Santa Casa de Misericórdia de São Paulo",
        org: "Irmandade da Santa Casa de Misericórdia de São Paulo",
        kind: "philanthropic",
        street: "R. Dr. Cesário Mota Júnior, 112",
        neighborhood: "Vila Buarque",
        lat: -23.5432,
        lng: -46.6499,
        specialties: ["cardiologia", "neurologia", "cirurgia-geral", "ortopedia"],
    },
    {
        name: "Hospital das Clínicas da FMUSP",
        org: "Hospital das Clínicas da Faculdade de Medicina da USP",
        kind: "public",
        street: "Av. Dr. Enéas Carvalho de Aguiar, 255",
        neighborhood: "Cerqueira César",
        lat: -23.557,
        lng: -46.67,
        specialties: ["cardiologia", "pneumologia", "neurologia", "cirurgia-geral", "ortopedia"],
    },
    {
        name: "Hospital São Paulo",
        org: "Universidade Federal de São Paulo",
        kind: "philanthropic",
        street: "R. Napoleão de Barros, 715",
        neighborhood: "Vila Clementino",
        lat: -23.5978,
        lng: -46.6435,
        specialties: ["cardiologia", "pneumologia", "neurologia"],
    },
    {
        name: "Hospital Municipal do Tatuapé",
        org: "Secretaria Municipal da Saúde de São Paulo",
        kind: "public",
        street: "Av. Celso Garcia, 4815",
        neighborhood: "Tatuapé",
        lat: -23.533,
        lng: -46.5664,
        specialties: ["pneumologia", "cirurgia-geral", "ortopedia"],
    },
    {
        name: "Hospital Universitário da USP",
        org: "Universidade de São Paulo",
        kind: "public",
        street: "Av. Prof. Lineu Prestes, 2565",
        neighborhood: "Butantã",
        lat: -23.5649,
        lng: -46.741,
        specialties: ["pneumologia", "cirurgia-geral", "ortopedia"],
    },
    {
        name: "Hospital Municipal Dr. Arthur Ribeiro de Saboya",
        org: "Secretaria Municipal da Saúde de São Paulo",
        kind: "public",
        street: "Av. Francisco de Paula Quintanilha Ribeiro, 860",
        neighborhood: "Jabaquara",
        lat: -23.6533,
        lng: -46.6457,
        specialties: ["neurologia", "cirurgia-geral", "ortopedia"],
    },
];
const pool = new Pool({
    connectionString: process.env.DATABASE_MIGRATOR_URL,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
});
const client = await pool.connect();
try {
    await client.query("BEGIN");
    for (const [index, facility] of facilities.entries()) {
        const id = `019b0000-0000-7000-8000-${String(index + 1).padStart(12, "0")}`;
        // DO UPDATE: bancos locais antigos guardam a clínica de teste no primeiro id.
        await client.query(
            `INSERT INTO network.facility (
        id, name, org_name, cnpj, kind, address, geo, accepts_remote_tickets,
        connector_kind, connector_base_url, connector_secret_ref, synthetic
      ) VALUES ($1,$2,$3,'nao-informado',$4,$5,ST_SetSRID(ST_MakePoint($6,$7),4326)::geography,true,
        'fhir_r4','http://localhost:8080/fhir','synthetic:no-secret',true)
      ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, org_name=EXCLUDED.org_name, cnpj=EXCLUDED.cnpj,
        kind=EXCLUDED.kind, address=EXCLUDED.address, geo=EXCLUDED.geo`,
            [
                id,
                facility.name,
                facility.org,
                facility.kind,
                JSON.stringify({
                    street: facility.street,
                    neighborhood: facility.neighborhood,
                    city: "São Paulo",
                    state: "SP",
                }),
                facility.lng,
                facility.lat,
            ],
        );
        const specialties = ["clinica-geral", ...facility.specialties];
        await client.query(
            "DELETE FROM network.facility_specialty WHERE facility_id=$1 AND NOT (specialty_code = ANY($2::text[]))",
            [id, specialties],
        );
        await client.query(
            `INSERT INTO network.facility_specialty(facility_id, specialty_code, open_hours)
      SELECT $1::uuid, specialty_code, '{"alwaysOpen":true}'::jsonb FROM unnest($2::text[]) AS specialty(specialty_code)
      ON CONFLICT (facility_id, specialty_code) DO NOTHING`,
            [id, specialties],
        );
    }
    await client.query("COMMIT");
    console.info(
        `${facilities.length} hospitais de São Paulo disponíveis; nenhum paciente foi criado.`,
    );
} catch {
    await client.query("ROLLBACK");
    console.error("Falha no seed. Confira conexão e migrações.");
    process.exitCode = 1;
} finally {
    client.release();
    await pool.end();
}
