import { AppError } from '../utils/AppError';
import { hashPassword, verifyPassword } from '../utils/password';
import { signToken } from '../utils/jwt';
import { createUser, findUserByEmail, getRoleIdByName } from '../models/user.model';
import { RoleName } from '../types';

export async function register(params: {
  email: string;
  password: string;
  name: string;
  role: Exclude<RoleName, 'ADMIN'>;
}) {
  const existing = await findUserByEmail(params.email);
  if (existing) {
    throw AppError.conflict('A user with this email already exists');
  }

  const roleId = await getRoleIdByName(params.role);
  if (!roleId) {
    throw AppError.badRequest(`Unknown role: ${params.role}`);
  }

  const passwordHash = await hashPassword(params.password);
  const userId = await createUser({
    email: params.email,
    passwordHash,
    name: params.name,
    roleId,
  });

  const token = signToken({ id: userId, email: params.email, role: params.role });
  return {
    token,
    user: { id: userId, email: params.email, name: params.name, role: params.role },
  };
}

export async function login(params: { email: string; password: string }) {
  const user = await findUserByEmail(params.email);

  if (!user) {
    throw AppError.unauthorized('Invalid email or password');
  }
  const ok = await verifyPassword(params.password, user.password_hash);
  if (!ok) {
    throw AppError.unauthorized('Invalid email or password');
  }

  const token = signToken({ id: user.id, email: user.email, role: user.role });
  return {
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}
