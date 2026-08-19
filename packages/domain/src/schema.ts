import { z } from 'zod';

const Id = z.uuid();
const Slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const DateOnly = z.iso.date();
const TimeOnly = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Currency = z.string().regex(/^[A-Z]{3}$/);

export const MoneySchema = z.object({
  amountMinor: z.int().nonnegative(),
  currency: Currency
});

export const SpotSchema = z.object({
  id: Id,
  slug: Slug,
  kind: z.enum(['place', 'activity', 'accommodation', 'food', 'transport', 'waypoint']),
  name: z.string().min(1).max(160),
  summary: z.string().min(1).max(500),
  description: z.string().max(10_000).optional(),
  location: z.object({
    label: z.string().min(1).max(240),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    mapsUrl: z.url().optional()
  }).optional(),
  practical: z.array(z.string().min(1).max(1000)).max(20).default([]),
  tags: z.array(Slug).max(20).default([]),
  media: z.array(z.object({
    id: Id,
    url: z.string().min(1),
    alt: z.string().min(1).max(500),
    credit: z.string().max(300).optional(),
    license: z.string().max(120).optional(),
    sourceUrl: z.url().optional()
  })).max(20).default([]),
  links: z.array(z.object({label: z.string().min(1).max(120), url: z.url()})).max(20).default([])
});

export const VisitSchema = z.object({
  id: Id,
  spotId: Id,
  start: z.object({date: DateOnly, time: TimeOnly.optional()}),
  end: z.object({date: DateOnly, time: TimeOnly.optional()}).optional(),
  order: z.int().nonnegative(),
  status: z.enum(['idea', 'planned', 'booked', 'done', 'skipped']).default('planned'),
  titleOverride: z.string().min(1).max(160).optional(),
  notes: z.string().max(4000).optional(),
  bookingReference: z.string().max(300).optional()
});

export const LegSchema = z.object({
  id: Id,
  fromVisitId: Id,
  toVisitId: Id,
  mode: z.enum(['walk', 'bike', 'car', 'transit', 'ferry', 'flight', 'other']),
  durationMinutes: z.int().nonnegative().optional(),
  distanceKm: z.number().nonnegative().optional(),
  navigationUrl: z.url().optional(),
  notes: z.string().max(2000).optional()
});

export const CostItemSchema = z.object({
  id: Id,
  label: z.string().min(1).max(200),
  category: z.enum(['stay', 'food', 'transport', 'activity', 'other']),
  amount: MoneySchema,
  state: z.enum(['estimate', 'booked', 'paid']),
  spotId: Id.optional(),
  visitId: Id.optional(),
  sharedByTravelers: z.boolean().default(true),
  notes: z.string().max(1000).optional()
});

export const SourceSchema = z.object({
  id: Id,
  spotId: Id.optional(),
  label: z.string().min(1).max(200),
  url: z.url(),
  checkedAt: z.iso.datetime().optional()
});

export const TripDocumentSchema = z.object({
  schemaVersion: z.literal('1.0'),
  id: Id,
  version: z.int().positive(),
  ownerSubject: z.string().min(1).max(240),
  slug: Slug,
  title: z.string().min(1).max(200),
  subtitle: z.string().max(500).optional(),
  locale: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/),
  timezone: z.string().min(1).max(120),
  currency: Currency,
  startDate: DateOnly,
  endDate: DateOnly,
  travelers: z.int().positive().max(100),
  status: z.enum(['draft', 'ready', 'published', 'expired', 'archived']),
  preferences: z.object({
    pace: z.enum(['slow', 'balanced', 'full']),
    interests: z.array(Slug).max(30),
    accessibility: z.array(z.string().min(1).max(500)).max(20),
    budgetTarget: MoneySchema.optional()
  }),
  spots: z.array(SpotSchema),
  visits: z.array(VisitSchema),
  legs: z.array(LegSchema),
  costs: z.array(CostItemSchema),
  sources: z.array(SourceSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime()
});

export const PlanOperationSchema = z.discriminatedUnion('type', [
  z.object({type: z.literal('spot.upsert'), spot: SpotSchema}),
  z.object({type: z.literal('visit.schedule'), visit: VisitSchema}),
  z.object({type: z.literal('leg.connect'), leg: LegSchema}),
  z.object({type: z.literal('visit.remove'), visitId: Id}),
  z.object({type: z.literal('trip.describe'), title: z.string().min(1).max(200).optional(), subtitle: z.string().max(500).optional()})
]);

export const PlanProposalSchema = z.object({
  message: z.string().min(1).max(4000),
  assumptions: z.array(z.string().min(1).max(1000)).max(20),
  operations: z.array(PlanOperationSchema).max(100)
});

export type Money = z.infer<typeof MoneySchema>;
export type Spot = z.infer<typeof SpotSchema>;
export type Visit = z.infer<typeof VisitSchema>;
export type Leg = z.infer<typeof LegSchema>;
export type CostItem = z.infer<typeof CostItemSchema>;
export type TripDocument = z.infer<typeof TripDocumentSchema>;
export type PlanOperation = z.infer<typeof PlanOperationSchema>;
export type PlanProposal = z.infer<typeof PlanProposalSchema>;
