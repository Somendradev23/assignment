import { Application } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { db } from '../src/config/db';

export const app: Application = createApp();

export async function resetDb(): Promise<void> {
  await db.raw('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of [
    'notification_outbox',
    'idempotency_keys',
    'bookings',
    'provider_service_areas',
    'service_areas',
    'users',
  ]) {
    await db(table).truncate();
  }
  await db.raw('SET FOREIGN_KEY_CHECKS = 1');
}

export async function registerUser(role: 'CUSTOMER' | 'PROVIDER', email: string) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'Password123!', name: `Test ${role}`, role });
  return res.body as { token: string; user: { id: number; role: string } };
}

export async function loginAdmin(): Promise<string> {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD });
  if (!res.body.token) {
    throw new Error(`Admin login failed (did you run npm run seed?): ${JSON.stringify(res.body)}`);
  }
  return res.body.token as string;
}

export async function ensureAdmin(): Promise<void> {
  const bcrypt = await import('bcryptjs');
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com';
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!';
  const existing = await db('users').where({ email }).first();
  if (existing) return;
  const adminRole = await db('roles').where({ name: 'ADMIN' }).first();
  await db('users').insert({
    email,
    password_hash: await bcrypt.hash(password, 10),
    name: 'Platform Admin',
    role_id: adminRole.id,
  });
}

export { request, db };
