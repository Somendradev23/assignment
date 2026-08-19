import { db } from '../config/db';

export interface ServiceAreaRecord {
  id: number;
  name: string;
  created_at: Date | string;
}

export async function createServiceArea(name: string): Promise<ServiceAreaRecord> {
  const [id] = await db('service_areas').insert({ name });
  const row = await db('service_areas').where({ id }).first<ServiceAreaRecord>();
  return row!;
}

export async function listServiceAreas(): Promise<ServiceAreaRecord[]> {
  return db('service_areas').select('*').orderBy('id', 'asc');
}

export async function serviceAreaExists(id: number): Promise<boolean> {
  const row = await db('service_areas').where({ id }).first();
  return Boolean(row);
}

export async function assignProviderToArea(providerId: number, serviceAreaId: number): Promise<void> {
  await db('provider_service_areas')
    .insert({ provider_id: providerId, service_area_id: serviceAreaId })
    .onConflict(['provider_id', 'service_area_id'])
    .ignore();
}

export async function getProviderAreaIds(providerId: number): Promise<number[]> {
  const rows = await db('provider_service_areas')
    .where({ provider_id: providerId })
    .select('service_area_id');
  return rows.map((r) => r.service_area_id as number);
}

export async function getProviderIdsForArea(serviceAreaId: number): Promise<number[]> {
  const rows = await db('provider_service_areas')
    .where({ service_area_id: serviceAreaId })
    .select('provider_id');
  return rows.map((r) => r.provider_id as number);
}

export async function providerCoversArea(providerId: number, serviceAreaId: number): Promise<boolean> {
  const row = await db('provider_service_areas')
    .where({ provider_id: providerId, service_area_id: serviceAreaId })
    .first();
  return Boolean(row);
}
