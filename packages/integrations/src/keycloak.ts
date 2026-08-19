import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

export interface TokenVerifier { verify(token: string): Promise<JWTPayload>; }

export function createKeycloakVerifier({issuer, audience}: {issuer: string; audience: string}): TokenVerifier {
  const normalized = issuer.replace(/\/$/, '');
  if (new URL(normalized).protocol !== 'https:') throw new Error('KEYCLOAK_ISSUER must use HTTPS');
  const jwks = createRemoteJWKSet(new URL(`${normalized}/protocol/openid-connect/certs`));
  return {verify: async (token) => (await jwtVerify(token, jwks, {issuer: normalized, audience})).payload};
}

export function rolesFromClaims(claims: JWTPayload, clientId: string): Set<string> {
  const realm = (claims.realm_access as {roles?: string[]} | undefined)?.roles ?? [];
  const clients = claims.resource_access as Record<string, {roles?: string[]}> | undefined;
  return new Set([...realm, ...(clients?.[clientId]?.roles ?? [])]);
}
