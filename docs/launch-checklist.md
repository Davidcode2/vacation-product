# Launch checklist

The repository is safe to build publicly. A commercial deployment still needs
the following operator-owned configuration and external verification.

## 1. Choose the public surface

1. Pick the canonical HTTPS hostname.
2. Route it to the `vacation-product` Service.
3. Set `PUBLIC_BASE_URL` to that exact origin.
4. Replace both `sha-REPLACE_WITH_COMMIT` values in
   `deploy/kubernetes/kustomization.yaml` with one verified commit SHA.
5. Set `PUBLISHED_ROOT=/data/published` in `vacation-product-env`.

The web image uses same-origin API requests. Its Nginx container proxies API,
contact, webhook, health, and artifact paths to the API container in the same
Pod.

## 2. Provision identity

Use PAL `auth-keycloak-operator` against the existing Hostzero operator:

- realm: choose a stable lowercase realm;
- SPA client: `vacation-web`;
- exact redirect URI: `<PUBLIC_BASE_URL>/app` and the Keycloak adapter callback
  paths it emits;
- web origin: the exact public origin;
- PKCE: S256; implicit and direct grants: disabled;
- API audience: `vacation-api`.

Configure the API with `AUTH_MODE=keycloak`, `KEYCLOAK_ISSUER`,
`OIDC_CLIENT_ID=vacation-web`, and `OIDC_AUDIENCE=vacation-api`. The browser
loads these public values from `/v1/config`, so the same web image can be
promoted across environments.
Complete login, refresh, logout, wrong-audience, and cross-account tests.

## 3. Create the database and secret

Create PostgreSQL credentials in the platform secret store, apply
`db/migrations/001_initial.sql`, then set `DATABASE_URL`. Create the
`vacation-product-env` Secret without committing its values.

## 4. Enable planning

Set `PLANNER_PROVIDER=openai`, `OPENAI_API_KEY`, and the approved
`OPENAI_MODEL`. Run proposal/apply tests with deliberately stale versions and
verify that invented prices, bookings, or sources are presented only as
assumptions. Decide the per-trip usage budget before offering unrestricted AI
planning; usage metering is not yet a paid entitlement.

## 5. Enable Mollie test mode

Choose the exact one-time `PRODUCT_PRICE`, set a test `MOLLIE_API_KEY`, and keep
the currency/hosting duration explicit. Complete a test checkout, replay the
same webhook concurrently, and confirm exactly one entitlement and one outbox
event. Only then replace the key with a live key.

## 6. Enable email

Verify the sender domain in Resend, then set `RESEND_API_KEY`, `EMAIL_FROM`, and
`CONTACT_RECIPIENT`. Submit valid, invalid, cross-origin, XSS, honeypot, and
rate-limit cases. The payment outbox is persisted, but a production outbox
worker/template recipient mapping must be added before claiming receipt email
delivery.

Marketing email is intentionally absent. Add PAL `email-marketing` only after
deciding the consent wording, privacy-policy version, audience, and Resend
segment; broadcasts must remain draft-first.

## 7. Supply legal and operational policy

Before a public commercial launch, provide the responsible business identity,
imprint/legal-notice content, privacy policy, terms, refund/cancellation terms,
cookie/analytics decision, support address, artifact retention/recovery window,
and deletion/export process. Have the final copy reviewed for the target market.

## 8. Promote through GitOps

Copy the Kubernetes base into the established app-of-apps structure, add the
Ingress/TLS resources and namespace policy, validate against live CRDs, and
promote the exact image digests or immutable SHA tags. Launch is complete only
after Argo CD is Healthy/Synced and the running Pod image IDs match the build.
