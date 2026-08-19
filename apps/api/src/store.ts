import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { parseTrip, sampleTrip, type TripDocument } from '@vacation/domain';

export interface PaymentRecord {
  id: string; tripId: string; ownerSubject: string; providerPaymentId?: string;
  amountMinor: number; currency: string; status: string; checkoutUrl?: string;
}
export interface PublicationRecord {id: string; tripId: string; tripVersion: number; artifactHash: string; storageKey: string; status: string; expiresAt: string;}
export interface AccessGrantRecord {id: string; publicationId: string; tokenHash: string; label: string; expiresAt: string; revokedAt?: string;}
export interface PublicationAccess {publication: PublicationRecord; grants: AccessGrantRecord[];}

export interface ProductStore {
  listTrips(ownerSubject: string): Promise<TripDocument[]>;
  getTrip(id: string, ownerSubject: string): Promise<TripDocument | undefined>;
  saveTrip(trip: TripDocument, expectedVersion: number): Promise<TripDocument>;
  createPayment(payment: PaymentRecord): Promise<void>;
  updatePayment(id: string, update: Partial<PaymentRecord>): Promise<void>;
  getPaymentByProviderId(providerPaymentId: string): Promise<PaymentRecord | undefined>;
  confirmPayment(paymentId: string, providerStatus: string, payload: unknown, validUntil: string, outbox: {id: string; recipient: string; payload: unknown}): Promise<boolean>;
  hasPublishEntitlement(tripId: string, at: string): Promise<boolean>;
  createPublication(publication: PublicationRecord): Promise<void>;
  createAccessGrant(grant: AccessGrantRecord): Promise<void>;
  findAccessGrant(tokenHash: string): Promise<{grant: AccessGrantRecord; publication: PublicationRecord} | undefined>;
  listPublicationAccess(tripId: string, ownerSubject: string): Promise<PublicationAccess[]>;
  revokeAccessGrant(tripId: string, ownerSubject: string, grantId: string, revokedAt: string): Promise<boolean>;
}

export class MemoryProductStore implements ProductStore {
  private trips = new Map([[sampleTrip.id, structuredClone(sampleTrip)]]);
  private payments = new Map<string, PaymentRecord>();
  private paymentByProvider = new Map<string, string>();
  private entitlements = new Map<string, string>();
  private publications = new Map<string, PublicationRecord>();
  private grants = new Map<string, AccessGrantRecord>();
  private processedEvents = new Set<string>();

  async listTrips(ownerSubject: string) { return [...this.trips.values()].filter((trip) => trip.ownerSubject === ownerSubject).map((trip) => structuredClone(trip)); }
  async getTrip(id: string, ownerSubject: string) { const trip = this.trips.get(id); return trip?.ownerSubject === ownerSubject ? structuredClone(trip) : undefined; }
  async saveTrip(input: TripDocument, expectedVersion: number) {
    const trip = parseTrip(input); const current = this.trips.get(trip.id);
    if (trip.version !== expectedVersion + 1) throw new ConflictError('new trip version must increment by one');
    if (current && current.version !== expectedVersion) throw new ConflictError(`expected version ${expectedVersion}, found ${current.version}`);
    this.trips.set(trip.id, structuredClone(trip)); return structuredClone(trip);
  }
  async createPayment(payment: PaymentRecord) { if (this.payments.has(payment.id)) throw new ConflictError('payment already exists'); this.payments.set(payment.id, {...payment}); }
  async updatePayment(id: string, update: Partial<PaymentRecord>) { const payment = this.payments.get(id); if (!payment) throw new Error('payment not found'); const next = {...payment, ...update}; this.payments.set(id, next); if (next.providerPaymentId) this.paymentByProvider.set(next.providerPaymentId, id); }
  async getPaymentByProviderId(providerPaymentId: string) { const id = this.paymentByProvider.get(providerPaymentId); const payment = id ? this.payments.get(id) : undefined; return payment ? {...payment} : undefined; }
  async confirmPayment(paymentId: string, providerStatus: string, _payload: unknown, validUntil: string) {
    const event = `${paymentId}:${providerStatus}`; if (this.processedEvents.has(event)) return false;
    const payment = this.payments.get(paymentId); if (!payment) return false;
    this.processedEvents.add(event); payment.status = providerStatus; this.entitlements.set(payment.tripId, validUntil); return true;
  }
  async hasPublishEntitlement(tripId: string, at: string) { const until = this.entitlements.get(tripId); return Boolean(until && until > at); }
  async createPublication(publication: PublicationRecord) { this.publications.set(publication.id, {...publication}); }
  async createAccessGrant(grant: AccessGrantRecord) { this.grants.set(grant.tokenHash, {...grant}); }
  async findAccessGrant(tokenHash: string) { const grant = this.grants.get(tokenHash); const publication = grant ? this.publications.get(grant.publicationId) : undefined; return grant && publication ? {grant: {...grant}, publication: {...publication}} : undefined; }
  async listPublicationAccess(tripId: string, ownerSubject: string) {
    if ((await this.getTrip(tripId, ownerSubject)) === undefined) return [];
    return [...this.publications.values()].filter((publication) => publication.tripId === tripId).map((publication) => ({publication: {...publication}, grants: [...this.grants.values()].filter((grant) => grant.publicationId === publication.id).map((grant) => ({...grant}))}));
  }
  async revokeAccessGrant(tripId: string, ownerSubject: string, grantId: string, revokedAt: string) {
    if ((await this.getTrip(tripId, ownerSubject)) === undefined) return false;
    const entry = [...this.grants.entries()].find(([, grant]) => grant.id === grantId && this.publications.get(grant.publicationId)?.tripId === tripId);
    if (!entry) return false;
    entry[1].revokedAt = revokedAt;
    return true;
  }
}

export class PostgresProductStore implements ProductStore {
  private readonly pool: Pool;
  constructor(databaseUrl: string) { this.pool = new Pool({connectionString: databaseUrl}); }
  async listTrips(ownerSubject: string) { const result = await this.pool.query('SELECT document FROM trip_projects WHERE owner_subject=$1 ORDER BY updated_at DESC', [ownerSubject]); return result.rows.map((row) => parseTrip(row.document)); }
  async getTrip(id: string, ownerSubject: string) { const result = await this.pool.query('SELECT document FROM trip_projects WHERE id=$1 AND owner_subject=$2', [id, ownerSubject]); return result.rowCount ? parseTrip(result.rows[0].document) : undefined; }
  async saveTrip(input: TripDocument, expectedVersion: number) {
    const trip = parseTrip(input);
    if (trip.version !== expectedVersion + 1) throw new ConflictError('new trip version must increment by one');
    const result = await this.pool.query(`INSERT INTO trip_projects(id,owner_subject,slug,version,status,document) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(id) DO UPDATE SET slug=EXCLUDED.slug,version=EXCLUDED.version,status=EXCLUDED.status,document=EXCLUDED.document,updated_at=now()
      WHERE trip_projects.owner_subject=EXCLUDED.owner_subject AND trip_projects.version=$7 RETURNING document`, [trip.id, trip.ownerSubject, trip.slug, trip.version, trip.status, trip, expectedVersion]);
    if (!result.rowCount) throw new ConflictError('trip version or ownership conflict');
    return parseTrip(result.rows[0].document);
  }
  async createPayment(payment: PaymentRecord) { await this.pool.query('INSERT INTO payments(id,trip_id,owner_subject,provider,amount_minor,currency,status) VALUES($1,$2,$3,\'mollie\',$4,$5,$6)', [payment.id,payment.tripId,payment.ownerSubject,payment.amountMinor,payment.currency,payment.status]); }
  async updatePayment(id: string, update: Partial<PaymentRecord>) { await this.pool.query('UPDATE payments SET provider_payment_id=COALESCE($2,provider_payment_id),status=COALESCE($3,status),checkout_url=COALESCE($4,checkout_url),updated_at=now() WHERE id=$1', [id,update.providerPaymentId,update.status,update.checkoutUrl]); }
  async getPaymentByProviderId(providerPaymentId: string) { const result = await this.pool.query('SELECT id,trip_id,owner_subject,provider_payment_id,amount_minor,currency,status,checkout_url FROM payments WHERE provider_payment_id=$1',[providerPaymentId]); if (!result.rowCount) return undefined; return paymentFromRow(result.rows[0]); }
  async confirmPayment(paymentId: string, providerStatus: string, payload: unknown, validUntil: string, outbox: {id: string; recipient: string; payload: unknown}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const paymentResult = await client.query('SELECT * FROM payments WHERE id=$1 FOR UPDATE', [paymentId]);
      if (!paymentResult.rowCount) { await client.query('ROLLBACK'); return false; }
      const inserted = await client.query('INSERT INTO payment_events(provider_payment_id,provider_status,payload,processed_at) VALUES($1,$2,$3,now()) ON CONFLICT DO NOTHING RETURNING id', [paymentResult.rows[0].provider_payment_id, providerStatus, payload]);
      if (!inserted.rowCount) { await client.query('ROLLBACK'); return false; }
      await client.query('UPDATE payments SET status=$2,updated_at=now() WHERE id=$1',[paymentId,providerStatus]);
      await client.query('INSERT INTO entitlements(trip_id,payment_id,capability,valid_until) VALUES($1,$2,\'publish\',$3) ON CONFLICT DO NOTHING',[paymentResult.rows[0].trip_id,paymentId,validUntil]);
      await client.query('INSERT INTO outbox_messages(id,event_type,recipient,payload) VALUES($1,\'payment.confirmed\',$2,$3) ON CONFLICT DO NOTHING',[outbox.id,outbox.recipient,outbox.payload]);
      await client.query('COMMIT'); return true;
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
  async hasPublishEntitlement(tripId: string, at: string) { const result = await this.pool.query("SELECT 1 FROM entitlements WHERE trip_id=$1 AND capability='publish' AND valid_until>$2 LIMIT 1",[tripId,at]); return Boolean(result.rowCount); }
  async createPublication(p: PublicationRecord) { await this.pool.query('INSERT INTO publications(id,trip_id,trip_version,artifact_hash,storage_key,status,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[p.id,p.tripId,p.tripVersion,p.artifactHash,p.storageKey,p.status,p.expiresAt]); }
  async createAccessGrant(g: AccessGrantRecord) { await this.pool.query('INSERT INTO access_grants(id,publication_id,token_hash,label,expires_at) VALUES($1,$2,$3,$4,$5)',[g.id,g.publicationId,g.tokenHash,g.label,g.expiresAt]); }
  async findAccessGrant(tokenHash: string) { const result = await this.pool.query('SELECT g.*,p.trip_id,p.trip_version,p.artifact_hash,p.storage_key,p.status AS publication_status,p.expires_at AS publication_expires_at FROM access_grants g JOIN publications p ON p.id=g.publication_id WHERE g.token_hash=$1',[tokenHash]); if (!result.rowCount) return undefined; const row=result.rows[0]; return {grant:{id:row.id,publicationId:row.publication_id,tokenHash:row.token_hash,label:row.label,expiresAt:new Date(row.expires_at).toISOString(),...(row.revoked_at?{revokedAt:new Date(row.revoked_at).toISOString()}:{})},publication:{id:row.publication_id,tripId:row.trip_id,tripVersion:row.trip_version,artifactHash:row.artifact_hash,storageKey:row.storage_key,status:row.publication_status,expiresAt:new Date(row.publication_expires_at).toISOString()}}; }
  async listPublicationAccess(tripId: string, ownerSubject: string) {
    const result = await this.pool.query(`SELECT p.id AS publication_id,p.trip_id,p.trip_version,p.artifact_hash,p.storage_key,p.status AS publication_status,p.expires_at AS publication_expires_at,
      g.id AS grant_id,g.token_hash,g.label,g.expires_at AS grant_expires_at,g.revoked_at
      FROM publications p JOIN trip_projects t ON t.id=p.trip_id LEFT JOIN access_grants g ON g.publication_id=p.id
      WHERE p.trip_id=$1 AND t.owner_subject=$2 ORDER BY p.published_at DESC,g.created_at`,[tripId,ownerSubject]);
    const publications = new Map<string, PublicationAccess>();
    for (const row of result.rows) {
      let item = publications.get(row.publication_id);
      if (!item) { item = {publication:{id:row.publication_id,tripId:row.trip_id,tripVersion:row.trip_version,artifactHash:row.artifact_hash,storageKey:row.storage_key,status:row.publication_status,expiresAt:new Date(row.publication_expires_at).toISOString()},grants:[]}; publications.set(row.publication_id,item); }
      if (row.grant_id) item.grants.push({id:row.grant_id,publicationId:row.publication_id,tokenHash:row.token_hash,label:row.label,expiresAt:new Date(row.grant_expires_at).toISOString(),...(row.revoked_at?{revokedAt:new Date(row.revoked_at).toISOString()}:{})});
    }
    return [...publications.values()];
  }
  async revokeAccessGrant(tripId: string, ownerSubject: string, grantId: string, revokedAt: string) { const result = await this.pool.query(`UPDATE access_grants g SET revoked_at=$4 FROM publications p,trip_projects t WHERE g.id=$1 AND g.publication_id=p.id AND p.trip_id=$2 AND t.id=p.trip_id AND t.owner_subject=$3 AND g.revoked_at IS NULL RETURNING g.id`,[grantId,tripId,ownerSubject,revokedAt]); return Boolean(result.rowCount); }
}

export class ConflictError extends Error {}
export function newPayment(trip: TripDocument, amountMinor: number, currency: string): PaymentRecord { return {id: randomUUID(),tripId:trip.id,ownerSubject:trip.ownerSubject,amountMinor,currency,status:'created'}; }
function paymentFromRow(row: Record<string, unknown>): PaymentRecord { return {id:String(row.id),tripId:String(row.trip_id),ownerSubject:String(row.owner_subject),providerPaymentId:String(row.provider_payment_id),amountMinor:Number(row.amount_minor),currency:String(row.currency),status:String(row.status),...(row.checkout_url?{checkoutUrl:String(row.checkout_url)}:{})}; }
