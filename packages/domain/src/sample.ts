import type { TripDocument } from './schema.js';

export const sampleTrip: TripDocument = {
  schemaVersion: '1.0', id: '00000000-0000-4000-8000-000000000001', version: 1,
  ownerSubject: 'demo-user', slug: 'denmark-coast', title: 'Danish coast, unhurried', subtitle: 'Three days between brick harbors and North Sea wind',
  locale: 'en', timezone: 'Europe/Copenhagen', currency: 'EUR', startDate: '2026-08-22', endDate: '2026-08-25', travelers: 2, status: 'draft',
  preferences: {pace: 'slow', interests: ['coast', 'food', 'history'], accessibility: [], budgetTarget: {amountMinor: 120_000, currency: 'EUR'}},
  spots: [
    {id: '00000000-0000-4000-8000-000000000101', slug: 'muenster-harbor', kind: 'place', name: 'Münster harbor', summary: 'A waterside first pause after the drive north.', location: {label: 'Hafenplatz, Münster'}, practical: ['Leave the car after check-in.'], tags: ['brick', 'walk'], media: [], links: []},
    {id: '00000000-0000-4000-8000-000000000102', slug: 'prinzipalmarkt', kind: 'activity', name: 'Principle Market', summary: 'Arcades, gabled houses, and the start of the journey story.', location: {label: 'Prinzipalmarkt, Münster', mapsUrl: 'https://maps.google.com/?q=Prinzipalmarkt+Muenster'}, practical: [], tags: ['history'], media: [], links: []},
    {id: '00000000-0000-4000-8000-000000000103', slug: 'ribe-old-town', kind: 'place', name: 'Ribe old town', summary: 'Cobbles, the cathedral, and the edge of the Wadden Sea.', location: {label: 'Ribe, Denmark', latitude: 55.328, longitude: 8.762}, practical: ['Explore before day visitors arrive.'], tags: ['history', 'walk'], media: [], links: []},
    {id: '00000000-0000-4000-8000-000000000104', slug: 'wadden-sea', kind: 'activity', name: 'Wadden Sea horizon', summary: 'A guided encounter with the tidal landscape.', location: {label: 'Vadehavscentret'}, practical: ['Never enter the mudflats without a guide.'], tags: ['coast', 'nature'], media: [], links: []},
    {id: '00000000-0000-4000-8000-000000000105', slug: 'danhostel-ribe', kind: 'accommodation', name: 'Danhostel Ribe', summary: 'Simple base by the river, five minutes from the cathedral.', location: {label: 'Sct. Peders Gade 16, Ribe'}, practical: ['Bring bed linen to save the rental fee.'], tags: ['stay'], media: [], links: []}
  ],
  visits: [
    {id: '00000000-0000-4000-8000-000000000201', spotId: '00000000-0000-4000-8000-000000000101', start: {date: '2026-08-22', time: '17:00'}, order: 0, status: 'planned'},
    {id: '00000000-0000-4000-8000-000000000202', spotId: '00000000-0000-4000-8000-000000000102', start: {date: '2026-08-22', time: '19:00'}, order: 1, status: 'planned'},
    {id: '00000000-0000-4000-8000-000000000203', spotId: '00000000-0000-4000-8000-000000000103', start: {date: '2026-08-23', time: '14:00'}, order: 0, status: 'planned'},
    {id: '00000000-0000-4000-8000-000000000204', spotId: '00000000-0000-4000-8000-000000000105', start: {date: '2026-08-23', time: '17:00'}, end: {date: '2026-08-25', time: '10:00'}, order: 1, status: 'booked'},
    {id: '00000000-0000-4000-8000-000000000205', spotId: '00000000-0000-4000-8000-000000000104', start: {date: '2026-08-24', time: '10:00'}, order: 0, status: 'planned'}
  ],
  legs: [
    {id: '00000000-0000-4000-8000-000000000301', fromVisitId: '00000000-0000-4000-8000-000000000201', toVisitId: '00000000-0000-4000-8000-000000000202', mode: 'walk', durationMinutes: 22, distanceKm: 1.7},
    {id: '00000000-0000-4000-8000-000000000302', fromVisitId: '00000000-0000-4000-8000-000000000202', toVisitId: '00000000-0000-4000-8000-000000000203', mode: 'car', durationMinutes: 190, distanceKm: 260}
  ],
  costs: [
    {id: '00000000-0000-4000-8000-000000000401', label: 'Two nights in Ribe', category: 'stay', amount: {amountMinor: 24_000, currency: 'EUR'}, state: 'booked', visitId: '00000000-0000-4000-8000-000000000204', sharedByTravelers: true},
    {id: '00000000-0000-4000-8000-000000000402', label: 'Wadden Sea tour', category: 'activity', amount: {amountMinor: 2_000, currency: 'EUR'}, state: 'estimate', visitId: '00000000-0000-4000-8000-000000000205', sharedByTravelers: false}
  ],
  sources: [{id: '00000000-0000-4000-8000-000000000501', spotId: '00000000-0000-4000-8000-000000000104', label: 'Wadden Sea Centre', url: 'https://www.vadehavscentret.dk/en/', checkedAt: '2026-08-19T08:00:00Z'}],
  createdAt: '2026-08-19T08:00:00Z', updatedAt: '2026-08-19T08:00:00Z'
};
