import { parseTrip } from './invariants.js';
import type { PlanOperation, TripDocument } from './schema.js';

export function createTrip(input: {ownerSubject: string; slug: string; title: string; startDate: string; endDate: string; travelers: number; locale?: string; timezone?: string; currency?: string}, id: string, now = new Date().toISOString()): TripDocument {
  return parseTrip({schemaVersion:'1.0',id,version:1,ownerSubject:input.ownerSubject,slug:input.slug,title:input.title,locale:input.locale ?? 'en',timezone:input.timezone ?? 'Europe/Berlin',currency:input.currency ?? 'EUR',startDate:input.startDate,endDate:input.endDate,travelers:input.travelers,status:'draft',preferences:{pace:'balanced',interests:[],accessibility:[]},spots:[],visits:[],legs:[],costs:[],sources:[],createdAt:now,updatedAt:now});
}

export function applyOperations(trip: TripDocument, operations: PlanOperation[], now = new Date().toISOString()): TripDocument {
  const next = structuredClone(trip);
  for (const operation of operations) {
    if (operation.type === 'spot.upsert') upsert(next.spots, operation.spot);
    if (operation.type === 'visit.schedule') upsert(next.visits, operation.visit);
    if (operation.type === 'leg.connect') upsert(next.legs, operation.leg);
    if (operation.type === 'visit.remove') {
      next.visits = next.visits.filter((visit) => visit.id !== operation.visitId);
      next.legs = next.legs.filter((leg) => leg.fromVisitId !== operation.visitId && leg.toVisitId !== operation.visitId);
      next.costs = next.costs.filter((cost) => cost.visitId !== operation.visitId);
    }
    if (operation.type === 'trip.describe') {
      if (operation.title) next.title = operation.title;
      if (operation.subtitle !== undefined) next.subtitle = operation.subtitle;
    }
  }
  next.version += 1;
  next.updatedAt = now;
  return parseTrip(next);
}

function upsert<T extends {id: string}>(items: T[], item: T) {
  const index = items.findIndex((candidate) => candidate.id === item.id);
  if (index === -1) items.push(item);
  else items[index] = item;
}
