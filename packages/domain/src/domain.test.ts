import { describe, expect, it } from 'vitest';
import { applyOperations, collectInvariantErrors, parseTrip, projectDays, totalCostMinor } from './index.js';
import { sampleTrip } from './sample.js';

describe('trip domain', () => {
  it('validates the sample and derives days from visits', () => {
    const trip = parseTrip(sampleTrip);
    expect(projectDays(trip)).toHaveLength(3);
    expect(projectDays(trip)[0]?.visits.map(({spot}) => spot.name)).toEqual(['Münster harbor', 'Principle Market']);
    expect(totalCostMinor(trip)).toBe(26_000);
  });

  it('rejects dangling references and duplicate spot slugs', () => {
    const broken = structuredClone(sampleTrip);
    broken.visits[0]!.spotId = '00000000-0000-4000-8000-000000009999';
    broken.spots[1]!.slug = broken.spots[0]!.slug;
    expect(collectInvariantErrors(broken)).toEqual(expect.arrayContaining([
      expect.stringContaining('unknown spot'), expect.stringContaining('duplicate spot slug')
    ]));
  });

  it('rejects a visit that extends beyond the trip boundary', () => {
    const broken = structuredClone(sampleTrip);
    broken.visits[0]!.end = {date: '2026-08-26', time: '10:00'};
    expect(collectInvariantErrors(broken)).toContainEqual(expect.stringContaining('ends outside the trip'));
  });

  it('applies validated AI-style operations as one new version', () => {
    const next = applyOperations(sampleTrip, [{type: 'trip.describe', subtitle: 'Slower days, better stories'}], '2026-08-19T09:00:00Z');
    expect(next.version).toBe(2);
    expect(next.subtitle).toBe('Slower days, better stories');
  });
});
