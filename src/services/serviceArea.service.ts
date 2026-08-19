import { AppError } from '../utils/AppError';
import {
  assignProviderToArea,
  createServiceArea,
  listServiceAreas,
  serviceAreaExists,
} from '../models/serviceArea.model';
import { findUserById, isProvider } from '../models/user.model';

export async function createArea(name: string) {
  try {
    return await createServiceArea(name);
  } catch (err) {
    const anyErr = err as { code?: string };
    if (anyErr.code === 'ER_DUP_ENTRY') {
      throw AppError.conflict(`Service area '${name}' already exists`);
    }
    throw err;
  }
}

export async function listAreas() {
  return listServiceAreas();
}

export async function assignProvider(serviceAreaId: number, providerId: number) {
  if (!(await serviceAreaExists(serviceAreaId))) {
    throw AppError.notFound(`Service area ${serviceAreaId} does not exist`);
  }
  const user = await findUserById(providerId);
  if (!user) {
    throw AppError.notFound(`User ${providerId} does not exist`);
  }
  if (!(await isProvider(providerId))) {
    throw AppError.badRequest(`User ${providerId} is not a PROVIDER`);
  }
  await assignProviderToArea(providerId, serviceAreaId);
  return { serviceAreaId, providerId, assigned: true };
}
