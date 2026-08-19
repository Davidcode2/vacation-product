# Kubernetes handoff

This base deliberately omits environment-specific Ingress, namespace, database,
Keycloak resources, and Secret values. Copy it into the existing app-of-apps
layout, replace both image tags with the same verified commit SHA, and add the
platform-owned resources there.

The two containers share one Pod by design: Nginx serves the static studio and
proxies product/API paths to `127.0.0.1:4000`; the API writes immutable customer
artifacts to the mounted volume. This is one long-lived product workload, not a
workload per customer artifact.
