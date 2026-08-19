import type { CostItem, Spot, TripDocument, Visit } from './schema.js';

export interface DayProjection {
  date: string;
  visits: Array<{visit: Visit; spot: Spot}>;
  totalMinor: number;
}

export function projectDays(trip: TripDocument): DayProjection[] {
  const spots = new Map(trip.spots.map((spot) => [spot.id, spot]));
  const costsByVisit = new Map<string, CostItem[]>();
  for (const cost of trip.costs) {
    if (!cost.visitId) continue;
    costsByVisit.set(cost.visitId, [...(costsByVisit.get(cost.visitId) ?? []), cost]);
  }
  const byDate = new Map<string, DayProjection>();
  for (const visit of [...trip.visits].sort(compareVisits)) {
    const spot = spots.get(visit.spotId);
    if (!spot) continue;
    const day = byDate.get(visit.start.date) ?? {date: visit.start.date, visits: [], totalMinor: 0};
    day.visits.push({visit, spot});
    day.totalMinor += (costsByVisit.get(visit.id) ?? []).reduce((sum, cost) => sum + cost.amount.amountMinor, 0);
    byDate.set(day.date, day);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function totalCostMinor(trip: TripDocument): number {
  return trip.costs.reduce((sum, cost) => sum + cost.amount.amountMinor, 0);
}

export function compareVisits(a: Visit, b: Visit): number {
  return a.start.date.localeCompare(b.start.date) || (a.start.time ?? '99:99').localeCompare(b.start.time ?? '99:99') || a.order - b.order;
}
