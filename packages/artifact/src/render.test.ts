import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sampleTrip } from '@vacation/domain';
import { buildTripArtifact, renderItineraryMarkdown, renderTripHtml } from './index.js';

describe('trip artifact', () => {
  it('renders UI projections without embedding secrets or mutable controls', () => {
    const html = renderTripHtml(sampleTrip);
    expect(html).toContain('Danish coast, unhurried');
    expect(html).toContain('Münster harbor');
    expect(html).not.toContain('MOLLIE_API_KEY');
    expect(renderItineraryMarkdown(sampleTrip)).toContain('## 2026-08-22');
  });

  it('writes immutable content-addressed files', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'vacation-artifact-'));
    const first = await buildTripArtifact(sampleTrip, root, '2026-08-19T09:00:00Z');
    const second = await buildTripArtifact(sampleTrip, root, '2026-08-19T09:01:00Z');
    expect(second.hash).toBe(first.hash);
    expect(await readFile(path.join(root, sampleTrip.id, first.hash, 'index.html'), 'utf8')).toContain('<!doctype html>');
  });
});
