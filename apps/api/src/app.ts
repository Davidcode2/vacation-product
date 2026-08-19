import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import formbody from '@fastify/formbody';
import rateLimit from '@fastify/rate-limit';
import { applyOperations, createTrip, PlanOperationSchema, TripDocumentSchema } from '@vacation/domain';
import { buildTripArtifact } from '@vacation/artifact';
import { createContactHandler, createKeycloakVerifier, DemoPlanner, MollieClient, OpenAIPlanner, paymentOutcome, ResendClient, type Planner, type TokenVerifier } from '@vacation/integrations';
import type { AppConfig } from './config.js';
import { AuthError, requireSubject } from './auth.js';
import { ConflictError, MemoryProductStore, newPayment, type ProductStore } from './store.js';

export interface AppDependencies {store?: ProductStore; planner?: Planner; mollie?: MollieClient; resend?: ResendClient; verifier?: TokenVerifier; now?: () => Date;}

export async function buildApp(config: AppConfig, dependencies: AppDependencies = {}) {
  const app = Fastify({logger: config.NODE_ENV !== 'test', bodyLimit: 128 * 1024});
  await app.register(cors, {origin: config.NODE_ENV === 'production' ? config.PUBLIC_BASE_URL : true});
  await app.register(formbody);
  await app.register(rateLimit, {global: false});
  const store = dependencies.store ?? new MemoryProductStore();
  const planner = dependencies.planner ?? (config.PLANNER_PROVIDER === 'openai' ? new OpenAIPlanner(config.OPENAI_API_KEY!, config.OPENAI_MODEL) : new DemoPlanner());
  const mollie = dependencies.mollie ?? (config.MOLLIE_API_KEY ? new MollieClient(config.MOLLIE_API_KEY) : undefined);
  const resend = dependencies.resend ?? (config.RESEND_API_KEY ? new ResendClient(config.RESEND_API_KEY) : undefined);
  const verifier = dependencies.verifier ?? (config.AUTH_MODE === 'keycloak' ? createKeycloakVerifier({issuer: config.KEYCLOAK_ISSUER!, audience: config.OIDC_AUDIENCE}) : undefined);
  const now = dependencies.now ?? (() => new Date());

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AuthError) return reply.code(401).send({code: 'unauthorized', message: error.message});
    if (error instanceof ConflictError) return reply.code(409).send({code: 'version_conflict', message: error.message});
    if (error instanceof Error && error.name === 'ZodError') return reply.code(400).send({code: 'invalid_input', message: error.message});
    app.log.error(error); return reply.code(500).send({code: 'internal_error'});
  });

  app.get('/health', async () => ({status: 'ok'}));
  app.get('/v1/config', async () => ({authMode: config.AUTH_MODE, keycloakIssuer: config.AUTH_MODE === 'keycloak' ? config.KEYCLOAK_ISSUER : undefined, oidcClientId: config.OIDC_CLIENT_ID}));

  app.get('/v1/trips', async (request) => store.listTrips(await requireSubject(request, config, verifier)));
  app.post<{Body:{title:string;slug:string;startDate:string;endDate:string;travelers:number;locale?:string;timezone?:string}}>('/v1/trips', async (request, reply) => {
    const ownerSubject = await requireSubject(request, config, verifier);
    const trip = createTrip({...request.body,ownerSubject}, randomUUID(), now().toISOString());
    return reply.code(201).send(await store.saveTrip(trip, 0));
  });
  app.get<{Params:{id:string}}>('/v1/trips/:id', async (request, reply) => {
    const trip = await store.getTrip(request.params.id, await requireSubject(request, config, verifier));
    return trip ?? reply.code(404).send({code: 'not_found'});
  });
  app.put<{Params:{id:string};Body:unknown;Headers:{'if-match'?:string}}>('/v1/trips/:id', async (request, reply) => {
    const subject = await requireSubject(request, config, verifier);
    const trip = TripDocumentSchema.parse(request.body);
    if (trip.id !== request.params.id || trip.ownerSubject !== subject) return reply.code(403).send({code: 'forbidden'});
    const expected = Number(request.headers['if-match']);
    if (!Number.isInteger(expected)) return reply.code(428).send({code: 'version_required'});
    return store.saveTrip(trip, expected);
  });

  app.post<{Params:{id:string};Body:{message:string}}>('/v1/trips/:id/planner/proposals', async (request, reply) => {
    const trip = await store.getTrip(request.params.id, await requireSubject(request, config, verifier));
    if (!trip) return reply.code(404).send({code:'not_found'});
    if (!request.body?.message?.trim()) return reply.code(400).send({code:'message_required'});
    return planner.propose(trip, request.body.message);
  });
  app.post<{Params:{id:string};Body:{expectedVersion:number;operations:unknown[]}}>('/v1/trips/:id/planner/apply', async (request, reply) => {
    const trip = await store.getTrip(request.params.id, await requireSubject(request, config, verifier));
    if (!trip) return reply.code(404).send({code:'not_found'});
    if (trip.version !== request.body.expectedVersion) throw new ConflictError('trip changed after proposal');
    const operations = request.body.operations.map((operation) => PlanOperationSchema.parse(operation));
    return store.saveTrip(applyOperations(trip, operations, now().toISOString()), request.body.expectedVersion);
  });

  app.post<{Params:{id:string}}>('/v1/trips/:id/checkout', async (request, reply) => {
    const subject = await requireSubject(request, config, verifier);
    const trip = await store.getTrip(request.params.id, subject);
    if (!trip) return reply.code(404).send({code:'not_found'});
    if (!mollie) return reply.code(503).send({code:'billing_not_configured'});
    const amountMinor = Math.round(Number(config.PRODUCT_PRICE) * 100);
    const local = newPayment(trip, amountMinor, config.PRODUCT_CURRENCY);
    await store.createPayment(local);
    const payment = await mollie.createPayment({amount: config.PRODUCT_PRICE, currency: config.PRODUCT_CURRENCY, description: `Publish ${trip.title}`, redirectUrl: `${config.PUBLIC_BASE_URL}/app?billing=return&trip=${trip.id}`, webhookUrl: `${config.PUBLIC_BASE_URL}/api/webhooks/mollie`, metadata: {tripId: trip.id, paymentId: local.id}, idempotencyKey: local.id});
    await store.updatePayment(local.id, {providerPaymentId: payment.id, status: payment.status, checkoutUrl: payment._links!.checkout!.href!});
    return {checkoutUrl: payment._links!.checkout!.href, paymentId: local.id};
  });

  app.post<{Body:{id?:string}}>('/webhooks/mollie', async (request, reply) => {
    if (!mollie || !request.body?.id) return reply.code(200).send();
    const local = await store.getPaymentByProviderId(request.body.id);
    if (!local) return reply.code(200).send();
    const remote = await mollie.getPayment(request.body.id);
    if (remote.id !== local.providerPaymentId || remote.amount.value !== minorToDecimal(local.amountMinor) || remote.amount.currency !== local.currency || remote.metadata?.paymentId !== local.id || remote.metadata?.tripId !== local.tripId) throw new Error('Mollie payment reconciliation mismatch');
    const outcome = paymentOutcome(remote.status);
    if (outcome === 'confirmed') {
      const validUntil = addDays(now(), config.PRODUCT_HOSTING_DAYS).toISOString();
      await store.confirmPayment(local.id, remote.status, remote, validUntil, {id: randomUUID(), recipient: local.ownerSubject, payload: {tripId: local.tripId, validUntil}});
    } else await store.updatePayment(local.id, {status: remote.status});
    return reply.code(200).send();
  });

  app.post<{Params:{id:string};Body:{label?:string}}>('/v1/trips/:id/publish', async (request, reply) => {
    const subject = await requireSubject(request, config, verifier);
    const trip = await store.getTrip(request.params.id, subject);
    if (!trip) return reply.code(404).send({code:'not_found'});
    if (config.NODE_ENV === 'production' && !(await store.hasPublishEntitlement(trip.id, now().toISOString()))) return reply.code(402).send({code:'payment_required'});
    const manifest = await buildTripArtifact(trip, config.PUBLISHED_ROOT, now().toISOString());
    const publicationId = randomUUID(); const expiresAt = addDays(now(), config.PRODUCT_HOSTING_DAYS).toISOString();
    const storageKey = `${trip.id}/${manifest.hash}`;
    await store.createPublication({id:publicationId,tripId:trip.id,tripVersion:trip.version,artifactHash:manifest.hash,storageKey,status:'published',expiresAt});
    const token = randomBytes(32).toString('base64url');
    await store.createAccessGrant({id:randomUUID(),publicationId,tokenHash:hashToken(token),label:request.body?.label ?? 'Family and friends',expiresAt});
    return {publicationId, tripVersion:trip.version, expiresAt, accessUrl:`${config.PUBLIC_BASE_URL}/s/${token}/`, exportUrl:`${config.PUBLIC_BASE_URL}/s/${token}/itinerary.md`};
  });

  app.get<{Params:{id:string}}>('/v1/trips/:id/publications', async (request, reply) => {
    const subject = await requireSubject(request, config, verifier);
    const trip = await store.getTrip(request.params.id, subject);
    if (!trip) return reply.code(404).send({code:'not_found'});
    const publications = await store.listPublicationAccess(trip.id, subject);
    return publications.map(({publication,grants}) => ({...publication, grants: grants.map(({tokenHash: _tokenHash,...grant}) => grant)}));
  });

  app.post<{Params:{id:string;grantId:string}}>('/v1/trips/:id/access-grants/:grantId/revoke', async (request, reply) => {
    const subject = await requireSubject(request, config, verifier);
    const revoked = await store.revokeAccessGrant(request.params.id, subject, request.params.grantId, now().toISOString());
    return revoked ? reply.code(204).send() : reply.code(404).send({code:'not_found'});
  });

  app.get<{Params:{token:string;'*':string}}>('/s/:token/*', async (request, reply) => {
    const match = await store.findAccessGrant(hashToken(request.params.token));
    if (!match || match.grant.revokedAt || match.grant.expiresAt <= now().toISOString() || match.publication.expiresAt <= now().toISOString()) return reply.code(404).send({code:'not_found'});
    const requested = request.params['*'] || 'index.html';
    if (!['index.html','itinerary.md','manifest.json'].includes(requested)) return reply.code(404).send({code:'not_found'});
    const file = await readFile(path.join(config.PUBLISHED_ROOT, match.publication.storageKey, requested));
    return reply.type(requested.endsWith('.html')?'text/html; charset=utf-8':requested.endsWith('.md')?'text/markdown; charset=utf-8':'application/json').send(file);
  });

  const contact = config.CONTACT_RECIPIENT && resend ? createContactHandler({vacation:{allowedOrigins:[config.PUBLIC_BASE_URL],from:config.EMAIL_FROM,recipient:config.CONTACT_RECIPIENT,subjectPrefix:'Vacation Product'}}, (message) => resend.send(message)) : undefined;
  app.post<{Body:Record<string,unknown>}>('/contact', {config:{rateLimit:{max:5,timeWindow:'10 minutes'}}}, async (request, reply) => {
    if (!contact) return reply.code(503).send({code:'contact_not_configured'});
    const result = await contact(request.headers.origin, request.body);
    return reply.code(result.status).send({code:result.code});
  });

  return app;
}

function minorToDecimal(value: number) { return (value / 100).toFixed(2); }
function addDays(date: Date, days: number) { return new Date(date.getTime() + days * 86_400_000); }
function hashToken(token: string) { return createHash('sha256').update(token).digest('hex'); }
