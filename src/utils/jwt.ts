import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthUser, RoleName } from '../types';

interface TokenClaims {
  sub: number;
  email: string;
  role: RoleName;
}

export function signToken(user: AuthUser): string {
  const payload: TokenClaims = { sub: user.id, email: user.email, role: user.role };
  const options: SignOptions = { expiresIn: env.jwt.expiresIn as SignOptions['expiresIn'] };
  return jwt.sign(payload, env.jwt.secret, options);
}

export function verifyToken(token: string): AuthUser {
  const decoded = jwt.verify(token, env.jwt.secret) as unknown as TokenClaims;
  return { id: decoded.sub, email: decoded.email, role: decoded.role };
}
