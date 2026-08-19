export class ResendClient {
  constructor(private readonly apiKey: string, private readonly fetchImpl: typeof fetch = fetch, private readonly baseUrl = 'https://api.resend.com') {
    if (!apiKey) throw new Error('RESEND_API_KEY is required');
  }

  async send(input: {from: string; to: string[]; subject: string; html: string; text: string; replyTo?: string; idempotencyKey: string}): Promise<{id: string}> {
    if (!input.to.length || !input.from || !input.subject || !input.idempotencyKey) throw new Error('from, to, subject, and idempotencyKey are required');
    const response = await this.fetchImpl(`${this.baseUrl}/emails`, {
      method: 'POST',
      headers: {Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': input.idempotencyKey},
      body: JSON.stringify({from: input.from, to: input.to, subject: input.subject, html: input.html, text: input.text, ...(input.replyTo ? {reply_to: input.replyTo} : {})})
    });
    if (!response.ok) throw new Error(`Resend API ${response.status}: ${await response.text()}`);
    return response.json() as Promise<{id: string}>;
  }
}

export interface ContactSite {
  allowedOrigins: string[];
  from: string;
  recipient: string;
  subjectPrefix: string;
}

export function createContactHandler(sites: Record<string, ContactSite>, send: (message: Parameters<ResendClient['send']>[0]) => Promise<unknown>) {
  return async (origin: string | undefined, body: Record<string, unknown>) => {
    const site = typeof body.siteId === 'string' ? sites[body.siteId] : undefined;
    if (!site) return {status: 404, code: 'unknown_site'};
    if (!origin || !site.allowedOrigins.includes(origin)) return {status: 403, code: 'origin_denied'};
    if (body.companyWebsite) return {status: 202, code: 'accepted'};
    const name = text(body.name, 120);
    const email = text(body.email, 254);
    const message = text(body.message, 5000);
    const requestId = text(body.requestId, 128);
    if (!name || !email || !message || !requestId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {status: 400, code: 'invalid_submission'};
    await send({from: site.from, to: [site.recipient], replyTo: email, subject: `${site.subjectPrefix}: ${name}`, text: `${name} <${email}>\n\n${message}`, html: `<p><strong>${escapeHtml(name)}</strong> &lt;${escapeHtml(email)}&gt;</p><p>${escapeHtml(message).replaceAll('\n', '<br>')}</p>`, idempotencyKey: requestId});
    return {status: 202, code: 'accepted'};
  };
}

function text(value: unknown, max: number) { return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : undefined; }
function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (char) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]!)); }
