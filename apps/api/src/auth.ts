import type { FastifyRequest } from 'fastify';
import type { AppConfig } from './config.js';
import type { TokenVerifier } from '@vacation/integrations';

export async function requireSubject(request: FastifyRequest, config: AppConfig, verifier?: TokenVerifier): Promise<string> {
  if (config.AUTH_MODE === 'demo') return String(request.headers['x-demo-sub'] ?? 'demo-user');
  const authorization = request.headers.authorization;
  if (!authorization?.startsWith('Bearer ') || !verifier) throw new AuthError('missing bearer token');
  const claims = await verifier.verify(authorization.slice(7));
  if (!claims.sub) throw new AuthError('token has no subject');
  return claims.sub;
}

export class AuthError extends Error {}
