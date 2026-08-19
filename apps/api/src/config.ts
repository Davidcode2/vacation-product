import { z } from 'zod';
import path from 'node:path';

const Environment = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  PUBLIC_BASE_URL: z.url().default('http://localhost:4321'),
  DATABASE_URL: z.string().optional(),
  AUTH_MODE: z.enum(['demo', 'keycloak']).default('demo'),
  KEYCLOAK_ISSUER: z.string().optional(),
  OIDC_CLIENT_ID: z.string().default('vacation-web'),
  OIDC_AUDIENCE: z.string().default('vacation-api'),
  PLANNER_PROVIDER: z.enum(['demo', 'openai']).default('demo'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-5.6-sol'),
  MOLLIE_API_KEY: z.string().optional(),
  PRODUCT_PRICE: z.string().regex(/^\d+\.\d{2}$/).default('29.00'),
  PRODUCT_CURRENCY: z.string().regex(/^[A-Z]{3}$/).default('EUR'),
  PRODUCT_HOSTING_DAYS: z.coerce.number().int().positive().default(90),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('Vacation Studio <hello@example.com>'),
  CONTACT_RECIPIENT: z.string().optional(),
  PUBLISHED_ROOT: z.string().default('./published')
});

export type AppConfig = z.infer<typeof Environment>;

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const config = Environment.parse(environment);
  if (config.NODE_ENV === 'production') {
    if (config.AUTH_MODE === 'demo') throw new Error('AUTH_MODE=demo is forbidden in production');
    if (!config.DATABASE_URL) throw new Error('DATABASE_URL is required in production');
    if (new URL(config.PUBLIC_BASE_URL).protocol !== 'https:') throw new Error('PUBLIC_BASE_URL must use HTTPS in production');
    if (!path.isAbsolute(config.PUBLISHED_ROOT)) throw new Error('PUBLISHED_ROOT must be absolute in production');
  }
  if (config.AUTH_MODE === 'keycloak' && !config.KEYCLOAK_ISSUER) throw new Error('KEYCLOAK_ISSUER is required for Keycloak auth');
  if (config.PLANNER_PROVIDER === 'openai' && !config.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is required for OpenAI planning');
  return config;
}
