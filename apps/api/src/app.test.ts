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
});
