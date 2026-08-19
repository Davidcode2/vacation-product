export interface MolliePayment {
  id: string;
  status: string;
  amount: {value: string; currency: string};
  metadata?: Record<string, unknown>;
  _links?: {checkout?: {href?: string}};
}

export class MollieClient {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly baseUrl = 'https://api.mollie.com/v2'
  ) {
    if (!apiKey) throw new Error('MOLLIE_API_KEY is required');
  }

  async createPayment(input: {
    amount: string; currency: string; description: string; redirectUrl: string;
    webhookUrl: string; metadata: Record<string, string>; idempotencyKey: string;
  }): Promise<MolliePayment> {
    if (!/^\d+\.\d{2}$/.test(input.amount) || Number(input.amount) <= 0) throw new Error('amount must be a positive decimal');
    assertHttps(input.redirectUrl, 'redirectUrl');
    assertHttps(input.webhookUrl, 'webhookUrl');
    const payment = await this.request('/payments', {
      method: 'POST', headers: {'Idempotency-Key': input.idempotencyKey},
      body: {amount: {value: input.amount, currency: input.currency}, description: input.description, redirectUrl: input.redirectUrl, webhookUrl: input.webhookUrl, metadata: input.metadata}
    });
    if (!payment._links?.checkout?.href) throw new Error('Mollie response has no checkout URL');
    return payment;
  }

  getPayment(id: string): Promise<MolliePayment> {
    if (!/^tr_[A-Za-z0-9]+$/.test(id)) throw new Error('invalid Mollie payment ID');
    return this.request(`/payments/${encodeURIComponent(id)}`);
  }

  private async request(path: string, init: {method?: string; headers?: Record<string, string>; body?: unknown} = {}): Promise<MolliePayment> {
    const request: RequestInit = {
      method: init.method ?? 'GET',
      headers: {Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json', ...init.headers}
    };
    if (init.body !== undefined) request.body = JSON.stringify(init.body);
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, request);
    if (!response.ok) throw new Error(`Mollie API ${response.status}: ${await response.text()}`);
    return response.json() as Promise<MolliePayment>;
  }
}

export function paymentOutcome(status: string): 'confirmed' | 'pending' | 'failed' | 'ignored' {
  if (status === 'paid') return 'confirmed';
  if (['open', 'pending', 'authorized'].includes(status)) return 'pending';
  if (['failed', 'canceled', 'expired'].includes(status)) return 'failed';
  return 'ignored';
}

function assertHttps(value: string, label: string) {
  if (new URL(value).protocol !== 'https:') throw new Error(`${label} must use HTTPS`);
}
