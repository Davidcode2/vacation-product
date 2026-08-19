import { TripDocumentSchema, type TripDocument } from './schema.js';

export function parseTrip(input: unknown): TripDocument {
  const trip = TripDocumentSchema.parse(input);
  const errors = collectInvariantErrors(trip);
  if (errors.length) throw new Error(`Trip invariant violation:\n- ${errors.join('\n- ')}`);
  return trip;
}

export function collectInvariantErrors(trip: TripDocument): string[] {
  const errors: string[] = [];
  if (trip.startDate > trip.endDate) errors.push('startDate must not be after endDate');
  unique(trip.spots.map((item) => item.id), 'spot ID', errors);
  unique(trip.spots.map((item) => item.slug), 'spot slug', errors);
  unique(trip.visits.map((item) => item.id), 'visit ID', errors);
  unique(trip.legs.map((item) => item.id), 'leg ID', errors);
  unique(trip.costs.map((item) => item.id), 'cost ID', errors);
  unique(trip.sources.map((item) => item.id), 'source ID', errors);

  const spotIds = new Set(trip.spots.map((item) => item.id));
  const visitIds = new Set(trip.visits.map((item) => item.id));
  for (const visit of trip.visits) {
    if (!spotIds.has(visit.spotId)) errors.push(`visit ${visit.id} references unknown spot ${visit.spotId}`);
    if (visit.start.date < trip.startDate || visit.start.date > trip.endDate) errors.push(`visit ${visit.id} starts outside the trip`);
    if (visit.end && visit.end.date < visit.start.date) errors.push(`visit ${visit.id} ends before it starts`);
    if (visit.end && visit.end.date > trip.endDate) errors.push(`visit ${visit.id} ends outside the trip`);
  }
  for (const leg of trip.legs) {
    if (!visitIds.has(leg.fromVisitId) || !visitIds.has(leg.toVisitId)) errors.push(`leg ${leg.id} references an unknown visit`);
    if (leg.fromVisitId === leg.toVisitId) errors.push(`leg ${leg.id} connects a visit to itself`);
  }
  for (const cost of trip.costs) {
    if (cost.spotId && !spotIds.has(cost.spotId)) errors.push(`cost ${cost.id} references unknown spot ${cost.spotId}`);
    if (cost.visitId && !visitIds.has(cost.visitId)) errors.push(`cost ${cost.id} references unknown visit ${cost.visitId}`);
    if (cost.amount.currency !== trip.currency) errors.push(`cost ${cost.id} uses ${cost.amount.currency}, expected ${trip.currency}`);
  }
  for (const source of trip.sources) if (source.spotId && !spotIds.has(source.spotId)) errors.push(`source ${source.id} references unknown spot ${source.spotId}`);
  return errors;
}

function unique(values: string[], label: string, errors: string[]) {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) errors.push(`duplicate ${label}: ${value}`);
    seen.add(value);
  }
}
