# Architecture

Vacation Product has two planes:

```text
Astro + React studio ──> Fastify control plane ──> PostgreSQL aggregate/outbox
                                  │
                                  ├── OpenAI planner (validated operations)
                                  ├── Mollie (payments -> entitlements)
                                  ├── Resend (transactional/contact email)
                                  └── artifact builder ──> shared static storage/gateway
```

The control plane owns identity, projects, planning sessions, payments,
entitlements, publications, grants, and expiry. Generated sites contain only a
versioned trip document and presentation assets. They contain no provider
credentials, access secrets, or mutable business state.

## Aggregate boundary

A trip document is stored as one versioned JSONB aggregate. This is deliberate:

- one AI/user edit can validate and commit atomically;
- preview and published artifacts use the exact same contract;
- optimistic version checks prevent silent overwrites;
- schema evolution is explicit through `schemaVersion`;
- product iteration does not require a join-heavy migration for every content
  field.

Payments, entitlements, outbox messages, publications, and access grants are
relational because their uniqueness, lifecycle, and audit behavior cross trip
versions.

## Security boundary

Local development supports an explicit demo identity. Production refuses demo
auth and verifies Keycloak bearer tokens. Owners are authorized by
`ownerSubject`. Public artifacts are served through revocable, expiring access
grants or a Keycloak-aware gateway; storage keys are never treated as secrets.
