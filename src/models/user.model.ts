import { db } from '../config/db';
import { RoleName } from '../types';

export interface UserRecord {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  role_id: number;
  role: RoleName;
  created_at: Date | string;
}

export async function findUserByEmail(email: string): Promise<UserRecord | undefined> {
  return db('users')
    .join('roles', 'users.role_id', 'roles.id')
    .select('users.*', 'roles.name as role')
    .where('users.email', email)
    .first<UserRecord>();
}

export async function findUserById(id: number): Promise<UserRecord | undefined> {
  return db('users')
    .join('roles', 'users.role_id', 'roles.id')
    .select('users.*', 'roles.name as role')
    .where('users.id', id)
    .first<UserRecord>();
}

export async function getRoleIdByName(name: RoleName): Promise<number | undefined> {
  const row = await db('roles').where({ name }).first<{ id: number }>();
  return row?.id;
}

export async function createUser(params: {
  email: string;
  passwordHash: string;
  name: string;
  roleId: number;
}): Promise<number> {
  const [id] = await db('users').insert({
    email: params.email,
    password_hash: params.passwordHash,
    name: params.name,
    role_id: params.roleId,
  });
  return id;
}

export async function isProvider(userId: number): Promise<boolean> {
  const row = await db('users')
    .join('roles', 'users.role_id', 'roles.id')
    .where('users.id', userId)
    .andWhere('roles.name', 'PROVIDER')
    .first();
  return Boolean(row);
}
