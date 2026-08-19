# Vacation Studio

Vacation Studio turns a loose collection of places into a reviewable route and
an expiring, exportable travel site. It evolves the private `vacation`
prototype into a multi-customer product assembled from
[PAL](https://github.com/Davidcode2/pal) building blocks.

## Product shape

- **Spots are reusable facts** about a place, stay, meal, activity, or waypoint.
- **Visits schedule spots** without duplicating their knowledge.
- **Legs connect visits** and own navigation and travel time.
- Days, bases, maps, and budgets are UI projections rather than competing data.
- AI returns typed operations and assumptions for review; it cannot silently
  replace the trip document.
- Mollie payments create idempotent publishing entitlements.
- Published sites are immutable, validated artifacts behind revocable,
  expiring access links.

The detailed rationale is in [docs/data-model.md](docs/data-model.md) and
[docs/architecture.md](docs/architecture.md).

## Local development

Requires Node.js 24+ and optionally Docker for PostgreSQL.

```bash
cp .env.example .env
npm ci
docker compose up -d postgres
for migration in db/migrations/*.sql; do psql "$DATABASE_URL" -f "$migration"; done
npm run dev
```

Demo mode is explicit and cannot start in production. Without PostgreSQL the
API uses an in-memory sample trip; without provider keys the planner, billing,
and contact integrations stay in clearly labelled demo/unconfigured states.

## Verification

```bash
npm run check
npm run build
npm run validate:web-artifact
docker build -f Dockerfile.api -t vacation-product-api:test .
docker build -f Dockerfile.web -t vacation-product-web:test .
```

GitHub Actions repeats those checks and publishes immutable
`sha-<commit>` API and web images to GHCR on `main`.

## PAL blocks used

- `auth-keycloak` for browser PKCE and API token verification
- `billing-mollie` for authoritative webhook reconciliation and entitlements
- `email-contact` + `email-transactional` for safe server-side enquiries
- `artifact-static-site` for immutable, scanned, expiring trip sites
- `delivery-github-kubernetes` for OCI builds and GitOps-ready image references

Keycloak operator resources, production GitOps promotion, provider smoke tests,
and legal copy require operator-owned inputs. Follow
[docs/launch-checklist.md](docs/launch-checklist.md); no secrets belong in this
repository.
