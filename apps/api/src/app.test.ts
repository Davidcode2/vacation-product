import { describe, expect, it } from 'vitest';
import { sampleTrip } from '@vacation/domain';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { MemoryProductStore } from './store.js';

const config = loadConfig({NODE_ENV:'test',AUTH_MODE:'demo',PLANNER_PROVIDER:'demo',PUBLIC_BASE_URL:'http://localhost:4321',PUBLISHED_ROOT:'./published-test'} as NodeJS.ProcessEnv);

describe('control plane API', () => {
  it('lists only the authenticated owner trips', async () => {
    const app = await buildApp(config, {store:new MemoryProductStore()});
    const response = await app.inject({method:'GET',url:'/v1/trips',headers:{'x-demo-sub':'demo-user'}});
    expect(response.statusCode).toBe(200);
    expect(response.json()[0].id).toBe(sampleTrip.id);
  });

  it('publishes browser auth configuration without secrets', async () => {
    const app = await buildApp(config, {store:new MemoryProductStore()});
    const response = await app.inject({method:'GET',url:'/v1/config'});
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({authMode:'demo',oidcClientId:'vacation-web'});
    expect(JSON.stringify(response.json())).not.toContain('SECRET');
  });

  it('refuses ephemeral or insecure production configuration', () => {
    expect(() => loadConfig({NODE_ENV:'production',AUTH_MODE:'demo'} as NodeJS.ProcessEnv)).toThrow('AUTH_MODE=demo');
    expect(() => loadConfig({NODE_ENV:'production',AUTH_MODE:'keycloak',KEYCLOAK_ISSUER:'https://auth.test/realms/vacation',PUBLIC_BASE_URL:'https://vacation.test',PUBLISHED_ROOT:'/data/published'} as NodeJS.ProcessEnv)).toThrow('DATABASE_URL');
    expect(() => loadConfig({NODE_ENV:'production',AUTH_MODE:'keycloak',KEYCLOAK_ISSUER:'https://auth.test/realms/vacation',DATABASE_URL:'postgres://db/vacation',PUBLIC_BASE_URL:'http://vacation.test',PUBLISHED_ROOT:'/data/published'} as NodeJS.ProcessEnv)).toThrow('HTTPS');
  });

  it('uses optimistic versions for writes', async () => {
    const app = await buildApp(config, {store:new MemoryProductStore()});
    const changed = {...sampleTrip, version:2, title:'A changed trip'};
    const ok = await app.inject({method:'PUT',url:`/v1/trips/${sampleTrip.id}`,headers:{'x-demo-sub':'demo-user','if-match':'1'},payload:changed});
    expect(ok.statusCode).toBe(200);
    const conflict = await app.inject({method:'PUT',url:`/v1/trips/${sampleTrip.id}`,headers:{'x-demo-sub':'demo-user','if-match':'1'},payload:{...changed,version:3}});
    expect(conflict.statusCode).toBe(409);
  });

  it('keeps AI proposals separate from apply', async () => {
    const app = await buildApp(config, {store:new MemoryProductStore()});
    const proposal = await app.inject({method:'POST',url:`/v1/trips/${sampleTrip.id}/planner/proposals`,headers:{'x-demo-sub':'demo-user'},payload:{message:'Add a lighthouse'}});
    expect(proposal.statusCode).toBe(200);
    expect(proposal.json().operations).toEqual([]);
    const trip = await app.inject({method:'GET',url:`/v1/trips/${sampleTrip.id}`,headers:{'x-demo-sub':'demo-user'}});
    expect(trip.json().version).toBe(1);
  });

  it('revokes published access without exposing token hashes', async () => {
    const store = new MemoryProductStore();
    const app = await buildApp(config, {store});
    const published = await app.inject({method:'POST',url:`/v1/trips/${sampleTrip.id}/publish`,headers:{'x-demo-sub':'demo-user'},payload:{label:'Family'}});
    expect(published.statusCode).toBe(200);
    const listed = await app.inject({method:'GET',url:`/v1/trips/${sampleTrip.id}/publications`,headers:{'x-demo-sub':'demo-user'}});
    expect(listed.statusCode).toBe(200);
    const grant = listed.json()[0].grants[0];
    expect(grant.tokenHash).toBeUndefined();
    expect((await app.inject({method:'POST',url:`/v1/trips/${sampleTrip.id}/access-grants/${grant.id}/revoke`,headers:{'x-demo-sub':'demo-user'}})).statusCode).toBe(204);
    const denied = await app.inject({method:'GET',url:new URL(published.json().accessUrl).pathname});
    expect(denied.statusCode).toBe(404);
  });
});
