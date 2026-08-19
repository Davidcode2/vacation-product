import { describe, expect, it, vi } from 'vitest';
import { createContactHandler, DemoPlanner, MollieClient, paymentOutcome, ResendClient } from './index.js';
import { sampleTrip } from '@vacation/domain';

describe('provider integrations', () => {
  it('creates Mollie checkout with an idempotency key', async () => {
    const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { calls.push([input, init]); return new Response(JSON.stringify({id: 'tr_1', status: 'open', amount: {value: '29.00', currency: 'EUR'}, _links: {checkout: {href: 'https://checkout.mollie.test/1'}}}), {status: 200}); });
    const client = new MollieClient('test_x', fetchMock as typeof fetch, 'https://mollie.test/v2');
    await client.createPayment({amount: '29.00', currency: 'EUR', description: 'Vacation publish', redirectUrl: 'https://vacation.test/billing/return', webhookUrl: 'https://vacation.test/webhooks/mollie', metadata: {tripId: sampleTrip.id}, idempotencyKey: 'payment-1'});
    const init = calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('payment-1');
    expect(paymentOutcome('paid')).toBe('confirmed');
  });

  it('sends Resend messages and safely renders contact content', async () => {
    const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { calls.push([input, init]); return new Response(JSON.stringify({id: 'email_1'}), {status: 200}); });
    const resend = new ResendClient('re_x', fetchMock as typeof fetch, 'https://resend.test');
    const handle = createContactHandler({vacation: {allowedOrigins: ['https://vacation.test'], from: 'Site <site@example.com>', recipient: 'owner@example.com', subjectPrefix: 'Contact'}}, (message) => resend.send(message));
    expect((await handle('https://vacation.test', {siteId: 'vacation', requestId: 'r1', name: '<Jakob>', email: 'j@example.com', message: '<script>x</script>'})).status).toBe(202);
    expect(JSON.parse(calls[0]?.[1]?.body as string).html).toContain('&lt;script&gt;');
  });

  it('keeps demo planning explicit and side-effect free', async () => {
    const proposal = await new DemoPlanner().propose(sampleTrip, 'Add a lighthouse');
    expect(proposal.operations).toEqual([]);
    expect(proposal.assumptions[0]).toContain('No provider call');
  });
});
