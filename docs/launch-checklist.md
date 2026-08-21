# Launch checklist

The repository is safe to build publicly. A commercial deployment still needs
the following operator-owned configuration and external verification.

## 1. Choose the public surface

The selected production origin is `https://travel.jakob-lingel.dev`.
Draft app-of-apps PR [#18](https://github.com/Davidcode2/app-of-apps/pull/18)
adds its TLS Ingress, sets `PUBLIC_BASE_URL`, and keeps
`PUBLISHED_ROOT=/data/published`. Both product image overrides now use the
same immutable full source tag,
`sha-88bf2361a71afc0500d383a9442bba02fc16f809`.

The web image uses same-origin API requests. Its Nginx container proxies API,
contact, webhook, health, and artifact paths to the API container in the same
Pod.

## 2. Provision identity

Keycloak operator PR [#1](https://github.com/Davidcode2/keycloak-operator/pull/1)
uses PAL `auth-keycloak-operator` against the existing Hostzero operator:

- realm: `vacation`;
- SPA client: `vacation-web`;
- exact login redirect URI: `https://travel.jakob-lingel.dev/app`;
- exact logout redirect URI: `https://travel.jakob-lingel.dev/`;
- web origin: `https://travel.jakob-lingel.dev`;
- PKCE: S256; implicit and direct grants: disabled;
- API audience: `vacation-api`.

Configure the API with `AUTH_MODE=keycloak`, `KEYCLOAK_ISSUER`,
`OIDC_CLIENT_ID=vacation-web`, and `OIDC_AUDIENCE=vacation-api`. The browser
loads these public values from `/v1/config`, so the same web image can be
promoted across environments.
Complete login, refresh, logout, wrong-audience, and cross-account tests.

## 3. Create the database and secret

Infra PR [#59](https://github.com/Davidcode2/infra/pull/59) defines the DNS and
`/vacation-product/db/{user,name,password}` SSM parameters. Draft app-of-apps
PR #18 uses External Secrets Operator to construct `DATABASE_URL` and the
`vacation-product-env` Secret, provisions PostgreSQL, and applies
`001_initial.sql` followed by `002_owner_scoped_trip_slugs.sql` through an
idempotent migration ledger.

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

The public `/legal` route reuses the responsible business identity, address,
contact, business identification number, content responsibility, and dispute
resolution statement already published by `business-website`. Before a public
commercial launch, additionally provide the privacy policy, terms,
refund/cancellation terms, cookie/analytics decision, support address, artifact retention/recovery window,
and deletion/export process. Have the final copy reviewed for the target market.

## 8. Promote through GitOps

Copy the Kubernetes base into the established app-of-apps structure, add the
Ingress/TLS resources and namespace policy, validate against live CRDs, and
promote the exact image digests or immutable SHA tags. Launch is complete only
after Argo CD is Healthy/Synced and the running Pod image IDs match the build.
