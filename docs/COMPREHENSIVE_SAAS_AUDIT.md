# Comprehensive SaaS Audit — Flora & Lis

**Review date:** 2026-07-23  
**Scope:** repository at `flora-lis-site`, including Next.js web/BFF, NestJS API,
MongoDB schemas, CI/CD, Docker/Nginx, tests, documentation and product surface.  
**Method:** static inspection of the whole repository plus local type-check,
lint, production builds, unit/e2e tests and production dependency audits.

## Executive summary

Flora & Lis is a credible early-stage multi-tenant commerce SaaS for
florists. It combines a white-label storefront, catalog, checkout, Pix/Mercado
Pago, delivery/pickup, events, stock/lot tracking, operational metrics, team
management, custom domains and platform billing. Its clearest market wedge is
vertical depth: perishable stock (FEFO), florist-oriented fulfillment and a
storefront/admin product in one package.

This is materially better engineered than a typical MVP. Strong points include
central tenant scoping through a Mongoose plugin, tenant-bound JWTs, server-side
price calculation, an actual transactional checkout path, immutable cost
snapshots, DTO validation, RBAC, rate limiting, non-root containers, health
checks, automated backups, rollback-aware deployment documentation and 51
passing API e2e scenarios.

It is **not ready for an unrestricted production launch**. The two main launch
gates are:

1. The deployed Next.js version (`16.2.6`) is affected by multiple current
   high-severity advisories, including proxy bypass, SSRF and Server Action DoS.
2. Order/payment/status transitions are not modeled as atomic, monotonic state
   transitions. Concurrent cancellations can restore inventory twice; a
   rejected payment can cancel and restock an order that is later approved
   without re-debiting stock; and a gateway charge is created before the order
   exists, creating orphan and early-webhook races.

Additional high risks are unbounded order/export queries, coupon over-redemption
under concurrency, no frontend test suite, unauthenticated MongoDB on the
internal network, single-node infrastructure, incomplete LGPD/privacy behavior,
and weak operational telemetry.

**Production readiness: 56/100.**  
**Enterprise readiness: 39/100.**  
**Verdict:** conditional rejection. Do not approve broad production traffic
until P0 items in the roadmap are complete and exercised under concurrency.

## System and business model

### Mental model

```text
Browser
  ├─ public storefront / account / checkout
  └─ admin and platform consoles
             │ same-origin cookies (httpOnly JWT)
             ▼
Next.js 16 App Router
  ├─ Server Components
  ├─ route handlers acting as BFF
  ├─ host routing / admin proxy guard
  └─ upload serving (local volume or S3)
             │ server-only HTTP + Bearer JWT + x-tenant-host
             ▼
NestJS 11 API
  ├─ global auth, role and throttle guards
  ├─ tenant resolver + AsyncLocalStorage context
  ├─ controllers → services → repositories/models
  ├─ Mongo transactions for checkout
  └─ Mercado Pago, SMTP and Sentry adapters
             ▼
MongoDB 7 single-node replica set
```

The tenancy boundary is host-based. The BFF forwards the visitor host in
`x-tenant-host`; the API resolves a tenant, opens an AsyncLocalStorage context,
and Mongoose middleware injects `tenantId` into reads, writes and aggregations
(`api/src/common/tenant-scope.plugin.ts`). Admin/customer JWTs carry a tenant id
and are rejected on a different resolved tenant
(`api/src/modules/auth/strategies/jwt.strategy.ts`).

### Target customer and competitive position

The primary customer is a small or medium Brazilian florist that needs a
branded online store but does not want to assemble Shopify/WooCommerce,
inventory plugins, local delivery, Pix and operational tooling. The product
competes indirectly with generic commerce platforms and directly with vertical
store builders/ERP products.

The free/pro model is coherent for acquisition: free permits 25 products and
three images; pro adds unlimited products, eight images, payment gateway and
custom domain (`api/src/modules/tenants/plans.ts`). The main weakness is that
value and cost do not scale together. Unlimited catalog and order volume on one
flat pro tier can produce negative unit economics, while the free tier may be
enough for many small florists.

### Product strengths

- The workflow covers catalog → checkout → fulfillment → stock → reporting.
- Pix and WhatsApp fit the local buying behavior.
- FEFO lots, losses and frozen COGS address real florist pain, not generic
  demo functionality.
- Guest checkout reduces conversion friction; optional accounts add history.
- Custom domain, theming and tenant-aware payment credentials make the product
  genuinely white-label.
- Trial and dunning logic show attention to SaaS retention.

### Business gaps

| Priority | Issue | Why it matters / impact | Recommendation |
|---|---|---|---|
| High | No reliable payment reconciliation/refund workflow | Operators cannot prove that order, gateway and stock agree, especially after webhook failure or cancellation. This creates financial loss and support load. | Add payment/refund entities, append-only events, reconciliation job and an admin exception queue. |
| High | No LGPD self-service or actual privacy page | The cookie banner links to `/privacidade`, but that route does not exist (`components/site/cookie-consent.tsx`). Customer PII has no retention/export/deletion workflow. | Publish privacy/terms pages; define lawful basis and retention; add subject export/delete/anonymize operations and consent records. |
| High | Flat pro tier has unlimited usage | Revenue is decoupled from storage, traffic, orders and support cost. | Meter orders, storage, messages and custom domains; define fair-use limits and a higher-volume tier. |
| Medium | No merchant onboarding verification or go-live checklist enforcement | A store can launch without payment, fulfillment, policy or support configuration. | Add draft/live states and preflight checks for payment, address, delivery, contact and policy pages. |
| Medium | No refund, return, substitution or partial-fulfillment rules | Flowers have availability/substitution and perishability edge cases. Manual handling will corrupt stock and customer expectations. | Model refunds, partial cancellation, substitution approval, delivery failure and restocking policy. |
| Medium | Weak product analytics | Vercel Analytics is loaded, but there are no explicit acquisition, activation, checkout-funnel, trial-conversion, churn or cohort events. | Define a metric taxonomy and tenant-safe events; dashboard activation, GMV, conversion, retention and failed checkout. |
| Medium | Enterprise controls absent | No SSO/SAML, SCIM, granular permissions, approval flows, IP allowlists, contractual audit export, data residency or SLA reporting. | Treat these as a separate enterprise tier after the transaction model is stable. |
| Low | Only two plans | Packaging does not distinguish hobby, growing shop and multi-location operation. | Validate willingness to pay before adding tiers; avoid premature packaging complexity. |

There is not enough repository evidence to claim product-market fit. The code
shows a plausible problem/solution fit, but no retention, conversion, customer
interview or revenue data is present.

## Critical and high-priority findings

### C-1 — Vulnerable production web framework

**Severity:** Critical (launch blocker)  
**Evidence:** `package.json` pins `next` to `16.2.6`. `pnpm audit --prod`
reported 20 findings in the web production tree: 9 high, 10 moderate and 1 low.
High findings include Next.js proxy bypass, Server Action SSRF/DoS and rewrite
SSRF; the patched Next release reported by the audit is `16.2.11`. It also
reported vulnerable Sharp/libvips and build-tool transitive packages.

**Exploitation/failure scenario:** a proxy bypass is especially relevant
because `/admin/*` protection is implemented in `proxy.ts`. An attacker may
bypass the edge gate or exploit an SSRF/DoS path before application-level
authorization is reached.

**Fix:** upgrade Next.js and its lockfile to a patched compatible version,
upgrade affected transitive dependencies, rerun build/e2e/smoke tests, and add
`pnpm audit --prod` (or OSV/Dependabot) as a blocking CI job with an explicit,
expiring exception process. Do not blindly use `--force`.

### C-2 — Non-atomic order status and inventory restoration

**Severity:** Critical (financial and inventory integrity)  
**Evidence:** `OrdersService.updateStatus()` first reads the order, then performs
an unconditional status update, then restores stock if its stale `before`
snapshot was not cancelled
(`api/src/modules/orders/orders.service.ts:405-419`). The repository update
does not compare the previous state
(`api/src/modules/orders/orders.repository.ts:78`).

**Exploitation/failure scenario:** two simultaneous cancel requests both read
`confirmado`, both write `cancelado`, and both add inventory back. A tenant can
then sell units it does not possess. The same race can happen between an admin
and a payment webhook.

**Fix:** encode allowed transitions and use one conditional
`findOneAndUpdate({_id, status: {$in: allowedFrom}}, ...)`. Restore inventory in
the same Mongo transaction and record an idempotency/event key. Return conflict
for stale transitions. Add concurrent tests that issue two cancellation calls
and assert exactly one stock restoration.

### C-3 — Payment state is not a monotonic state machine

**Severity:** Critical  
**Evidence:** the webhook maps `rejected`/`cancelled` to order cancellation and
`approved` to confirmation (`api/src/modules/payments/payments.controller.ts`).
`updateStatusByGatewayReference()` accepts either transition without validating
current state or amount (`api/src/modules/orders/orders.service.ts:447-462`).

**Exploitation/failure scenario:** a delayed provider sequence reports rejected,
the app cancels and restores stock, and a later approved event changes the
order to confirmed without decrementing stock again. A delivered order can
also be moved backward by a late webhook. The webhook fetches the event from
Mercado Pago, which is good authenticity practice, but never compares
`transactionAmount` with `order.total`.

**Fix:** separate payment status from fulfillment status. Persist gateway
events idempotently; enforce monotonic payment transitions; compare provider
account, external reference, payment id, currency and amount; reconcile
out-of-order events; require an explicit refund path rather than treating
payment rejection as a general order cancellation.

### H-1 — Gateway charge is created before the order exists

**Severity:** High  
**Evidence:** `resolvePixCharge()` runs before the Mongo transaction/order
creation (`api/src/modules/orders/orders.service.ts:192`), using a random access
token as external reference.

**Failure scenario:** the payment API succeeds but inventory loses a race or
Mongo fails, leaving a payable orphan with no order. Conversely, a very fast
webhook can arrive before commit, find no order and be acknowledged/forgotten.

**Fix:** create a pending order/payment intent atomically first, reserve stock
with an expiry, then create the gateway payment using the durable order/payment
id. Persist inbound events even when their aggregate is not yet visible and
replay them. Add an idempotency key supplied by the BFF for checkout retries.

### H-2 — Coupon maximum usage is raceable

**Severity:** High  
**Evidence:** validation reads `usedCount < maxUses`, while
`incrementUsage()` later performs an unconditional `$inc`
(`api/src/modules/coupons/coupons.service.ts:92-119`).

**Failure scenario:** several checkouts validate the final remaining use
concurrently and all commit, exceeding the campaign budget.

**Fix:** claim the coupon with one conditional update
`{_id, isActive, usedCount: {$lt: maxUses}}` inside the checkout transaction,
and fail checkout if `modifiedCount !== 1`. Cover contention in e2e tests.

### H-3 — Unbounded list and CSV paths

**Severity:** High at scale  
**Evidence:** admin `GET /orders` intentionally returns every order when `page`
is absent (`api/src/modules/orders/orders.controller.ts:52-71`).
`exportCsv()` loads all orders and builds the full CSV in memory
(`api/src/modules/orders/orders.service.ts:465`). Events and other modules also
retain unpaginated list methods. No repository query uses `.lean()`.

**Failure scenario:** a large tenant or compromised admin requests the
unpaginated endpoint/export, causing high Mongo memory, Node heap growth,
serialization latency and container termination.

**Fix:** make pagination mandatory with bounded limits; remove legacy
unpaginated contracts; stream CSV with a cursor; enqueue large exports and put
them in object storage; use projections/`lean()` for read-only paths.

### H-4 — MongoDB and the deployment host are single points of failure

**Severity:** High for a paid SaaS  
**Evidence:** production runs `mongo:7` as a one-node replica set without
authentication in `docker-compose.prod.yml:80-110`. Web, API, Mongo, backups
and Nginx share one host. Off-host backup is optional.

**Failure scenario:** host loss takes every tenant offline; compromise of any
container on the bridge network exposes an unauthenticated database; without
`BACKUP_S3_BUCKET`, host loss also removes backups.

**Fix:** immediately enable Mongo authentication and least-privilege
credentials, require encrypted off-host backups and alert on backup age. For
growth, move to a managed three-node replica set with encryption, PITR and
tested restore. Split state from compute before marketing availability SLAs.

### H-5 — Test confidence is concentrated in one backend e2e file

**Severity:** High  
**Evidence:** only two test files exist:
`api/src/modules/products/products.service.spec.ts` (4 tests) and
`api/test/app.e2e-spec.ts` (51 tests). There are no frontend component, BFF,
browser/e2e, accessibility, visual regression, load, webhook-race or restore
tests. Coverage thresholds are absent.

**Failure scenario:** login cookies, host rewrites, checkout UI, admin
mutations, hydration and accessibility can regress while CI stays green.
Concurrency bugs above are invisible to sequential happy-path tests.

**Fix:** add Playwright flows for tenant host routing, admin auth, guest/account
checkout and order tracking; test BFF cookie/Origin behavior; add unit tests
around order state transitions and property/concurrency tests; set meaningful
changed-code coverage gates. Keep e2e behavior-focused rather than chasing
global percentage alone.

### H-6 — Privacy/consent implementation is misleading

**Severity:** High (legal/reputation; jurisdiction-dependent)  
**Evidence:** production always renders Vercel Analytics in `app/layout.tsx`;
the consent component only stores “accepted,” has no reject/withdraw path and
links to a nonexistent `/privacidade` route.

**Failure scenario:** analytics is initialized before any consent choice, while
the UI implies a consent mechanism and policy that do not exist.

**Fix:** classify cookies with counsel, publish privacy/terms, block
non-essential analytics until the applicable lawful basis/consent is recorded,
support reject and withdrawal, version the consent record, and document
processors/retention. This report is engineering analysis, not legal advice.

## Security review

### What is done well

- API validation uses whitelist and `forbidNonWhitelisted`.
- Global JWT and role guards default protected, with explicit `@Public`.
- JWT algorithm is restricted to HS256 and secrets must be at least 32 chars.
- Passwords use bcrypt; reset tokens are random, hashed at rest and TTL-bound.
- Admin/customer cookies are `httpOnly`, `SameSite=Lax`, and secure by default
  in production.
- Tenant queries and aggregations fail closed without context.
- Public order lookup requires both id and a random token.
- Public write hotspots have targeted throttles.
- Helmet and constrained CORS are enabled.
- Upload filenames are generated server-side and serving rejects traversal.
- Gateway webhooks query the provider API rather than trusting the posted body.

### Additional findings

| Severity | Finding and evidence | Exploitation scenario | Fix |
|---|---|---|---|
| Medium | JWT validation accepts a non-superadmin token when no tenant resolves because the mismatch check is conditional on `requestTenantId` (`jwt.strategy.ts:29-36`). | On an unknown/platform host, token authentication succeeds; many scoped DB calls fail closed, but unscoped/payload-only routes may disclose identity or become dangerous as code evolves. | Require a tenant context for every non-superadmin token and require no tenant context (or an explicit platform audience) for superadmin. Add `aud`, `iss`, token type and `jti`. |
| Medium | BFF mutation wrappers validate the JWT but do not check `Origin`/CSRF tokens (`lib/api/route-helpers.ts`). | SameSite=Lax mitigates common cross-site forms, but it is not a complete defense for same-site sibling subdomains, browser quirks or future cookie changes. | Reject unsafe requests whose normalized Origin is not an allowed host, and add a CSRF token for admin mutations. |
| Medium | Upload validation trusts browser MIME and buffers the entire file (`app/api/admin/upload/route.ts`). | Polyglot/decompression-bomb images can consume image-processing resources; repeated 5 MB uploads consume memory/storage. | Verify magic bytes, decode/re-encode with strict pixel/frame limits, strip metadata, stream to storage, rate-limit, quota per tenant and malware scan where required. |
| Medium | Global rate limiting is per process and the client key/proxy trust configuration is not explicit. | Horizontal replicas multiply limits; spoofed forwarding headers or NAT can make limits ineffective/unfair. | Use Redis-backed distributed limiting, configure trusted proxies, key auth attempts by tenant+account+IP, and add exponential lockout/alerts. |
| Medium | No CSP is configured in `next.config.mjs`/Nginx evidence inspected. | A future injection has a larger blast radius; admin sessions are still usable through same-origin requests even with httpOnly cookies. | Deploy a nonce/hash-based CSP in report-only mode, then enforce; add frame-ancestors, Permissions-Policy and consistent HSTS at Nginx. |
| Medium | Payment access tokens are stored in tenant settings and returned only through admin shaping, but application-level encryption is not evident. | A database dump or overly broad database access exposes merchant gateway credentials. | Encrypt tenant secrets with envelope encryption/KMS, redact everywhere, rotate, and keep a separate secret document with narrower access. |
| Medium | Public reviews/events/signup can be abused despite request throttles; no CAPTCHA/reputation controls are evident. | Bot submissions create moderation load, email cost or account spam. | Add adaptive bot protection after measuring abuse; use proof-of-work/CAPTCHA selectively and tenant-aware quotas. |
| Low | Admin JWTs are long-lived bearer tokens with no server-side revocation or rotation. | A stolen token remains valid until expiry even after password change/team removal. | Use short access sessions plus server-side session version/revocation; invalidate on password/role changes; record active sessions. |
| Low | README and env examples advertise stable seed credentials. | An operator may deploy/seed without overriding them. | Refuse seed in production without an explicit one-time flag and strong non-default password; remove credentials from user-facing README. |

No direct SQL/NoSQL injection, command injection, unsafe `eval`, path traversal
or exposed repository secret was found in the inspected source. Mongoose DTOs,
query construction and tenant middleware substantially reduce those classes.
This is not equivalent to a penetration test.

## Architecture and code quality

### Architecture assessment

The dominant architecture is a pragmatic modular monolith:

- Next.js uses BFF/Repository/Adapter patterns.
- NestJS uses Controller → Service → Repository/Model by feature.
- Strategy is used for notification channels.
- Decorator/Guard/Chain of Responsibility appear in Nest cross-cutting policy.
- Factory/composition-root behavior comes from Nest modules.
- Transaction Runner approximates Unit of Work.
- The Mongoose plugin is a cross-cutting tenant decorator/interceptor.

This is closer to **vertical feature modules with layered internals** than
Clean Architecture or Hexagonal Architecture. It uses some DDD vocabulary but
Mongoose documents and service classes are the effective domain model. CQRS
and a mediator are not present, and should not be added merely for pattern
completeness.

The current choices are appropriate for the product stage. The harmful
boundary is `OrdersService` (566 lines): checkout pricing, fulfillment,
inventory, coupons, payment orchestration, notification, auditing, export and
state transitions are coupled in one service. This is a genuine “god service,”
not a reason to split the whole deployment into microservices.

### Recommended modular refactor

- `CheckoutApplicationService`: validates cart and orchestrates one checkout.
- `PricingService`: variants, promotions, delivery, gift card and coupons.
- `InventoryReservationService`: reserve/commit/release with expiry.
- `PaymentService`: intents, provider adapter, webhooks and reconciliation.
- `OrderStateMachine`: explicit allowed transitions and transactional effects.
- `OrderQueryService`: paginated projections and streamed exports.
- Outbox worker: durable post-commit email/notification/audit events.

Keep these modules in the same NestJS deployment and Mongo database initially.
Introduce queues/event streaming only where durability or latency justifies it.

### SOLID and maintainability observations

- **SRP:** violated most clearly by `OrdersService`, `TenantsController`
  (343 lines), seed scripts, and several 300–685-line admin components.
- **Dependency inversion:** good around repositories/notification channels, but
  gateway calls are concrete services and the frontend repository layer
  duplicates API DTO/domain types.
- **Open/closed:** notification channels are extensible; payment method/status
  strings are less controlled and will become brittle.
- **Interface segregation:** repository interfaces are mostly focused.
- **DRY:** BFF guard/error translation and tenant scoping are well centralized.
  Fetch/error handling in admin components remains repetitive.
- **KISS/YAGNI:** the modular monolith is sensible. Do not add CQRS,
  microservices or a generic domain framework before fixing transaction state.

### Code smells and debt

| Severity | Smell/debt | Evidence / impact | Remediation |
|---|---|---|---|
| High | God service and implicit workflow | `orders.service.ts` is 566 lines and coordinates most critical systems. | Extract the transaction/state modules above with characterization tests. |
| High | Best-effort critical ledger | `stock.recordSales()` occurs after commit and is described as best-effort (`orders.service.ts:275`). | Use a transactional outbox or write the authoritative stock movement in the checkout transaction. |
| High | Silent payment fallback | Mercado Pago errors are swallowed and converted to offline Pix (`orders.service.ts:331-345`). | Make fallback a tenant-configured policy and tell the buyer/operator which rail is active; emit an alert. |
| Medium | Oversized UI components | `orders-manager.tsx` 685 lines, `appearance-manager.tsx` 502, `checkout-form.tsx` 492, `team-manager.tsx` 429. | Split container/state, schema, table/card presentation and focused dialogs; test hooks/reducers. |
| Medium | Hydrated documents for read paths | Zero `.lean()` calls in API source. | Use lean typed projections for lists/metrics where document methods are unnecessary. |
| Medium | Documentation drift | README still describes mock repositories and obsolete environment surface while also saying backend integration is complete. | Rewrite README around the SaaS architecture; generate endpoint/config references. |
| Medium | Duplicated validation contracts | Zod in web and class-validator DTOs in API can drift. | Generate a client from OpenAPI or share framework-neutral schemas; keep API authoritative. |
| Medium | Lint warnings accepted | Eight React warnings include synchronous state in effects and compiler-incompatible `watch()` use. | Fix warnings and make `--max-warnings=0` a CI policy once clean. |
| Low | Brand metadata leaks into tenant storefront | Root metadata and gateway descriptor contain Flora & Lis constants. | Derive tenant metadata/descriptor safely per request, with platform defaults. |
| Low | Large seed files | `seed-data.ts` 835 lines and `seed.ts` 577. | Move fixtures to versioned JSON/factories; make destructive seed behavior explicit. |

## API review

The API covers auth, users, tenants, billing, products, orders, stock, events,
reviews, coupons, settings, delivery zones, pickup points, payments, audit,
metrics and health. Public/protected intent is generally explicit and status
codes are mostly sensible.

Strengths:

- DTO validation is strict at the API edge.
- Swagger exists and is disabled by default in production.
- Admin, customer and public order-read authorization paths are distinct.
- Query DTOs now support pagination/filtering on products/orders.
- Error bodies are normalized by a global exception filter.

Gaps:

- No URI or media-type API versioning despite a documented “1.0.”
- Response envelopes vary (`{order}`, `{orders}`, raw status objects, etc.).
- Some list routes preserve unbounded legacy behavior.
- Idempotency is used outbound to Mercado Pago but not on inbound checkout,
  admin mutation or webhook event persistence.
- OpenAPI is not used to generate/verify the web client contract.
- `GET /health` returns HTTP 200 even when DB state is degraded, so the Docker
  `wget` health check can keep routing to an unusable API
  (`api/src/modules/health/health.controller.ts`).
- Error handling exposes detailed validation strings, which is useful, but
  there is no request/correlation id in response or logs.

Recommended API standard:

1. Introduce `/api/v1` before third-party integrations depend on current paths.
2. Require cursor/page pagination and enforce a global maximum.
3. Standardize success/error metadata and correlation IDs.
4. Generate a typed client from OpenAPI and run schema compatibility checks.
5. Return 503 for readiness failure and keep a separate liveness endpoint.
6. Support `Idempotency-Key` for checkout and other expensive POST operations.

## Database and data integrity

### Strengths

- Tenant+slug/email/code unique indexes exist on major entities.
- Money is stored in integer cents.
- Order items snapshot price and cost.
- Mongo transactions are used when a replica set is available.
- Event capacity reservation and stock decrement are atomic conditional writes.
- TTL indexes exist for OTP/reset and audit retention.
- Backups use `mongodump --oplog`; restoration is documented.

### Findings

- Order admin queries filter tenant/status/total/search and sort `createdAt`,
  but `OrderSchema` has no compound tenant+created/status indexes. Separate
  single-field indexes cannot efficiently cover the dominant sorted query.
- Product text search index is global (`{name, description}`), not prefixed by
  tenant. Tenant filtering remains correct, but index work/noise grows across
  all shops.
- Review indexes omit tenant and sort time; list moderation will scan/sort.
- Coupon capacity is not conditionally claimed, as described above.
- Stock restoration is not transactional with cancellation.
- Stock movement ledger is post-commit/best-effort, so it is not a fully
  trustworthy audit ledger.
- There are no schema migration/versioning scripts. Mongoose startup and
  bootstrap mutation are not a sufficient long-term migration strategy.
- No documented PII retention/anonymization or tenant deletion cascade exists.
- The replica set is one node; it enables transactions but not availability.

Add indexes based on `explain("executionStats")`, not guesswork. Likely starting
points are `{tenantId:1, createdAt:-1}`, `{tenantId:1,status:1,createdAt:-1}`,
and tenant-prefixed moderation/event indexes. Search across name/phone needs a
different strategy than unanchored regex; normalize exact phone/email fields
and use Atlas Search or a dedicated search index if fuzzy search is required.

## Performance and scalability

### Current bottlenecks

- Every BFF call adds an internal HTTP hop and resolves a tenant by host.
  Tenant host resolution should be cached carefully by normalized host.
- API list reads hydrate full Mongoose documents.
- Admin order export/list is unbounded.
- Metrics aggregation may become expensive with growing orders; inspect its
  pipelines and materialize daily summaries when p95 degrades.
- Upload route buffers up to 5 MB per request.
- Eight font families are declared in the root layout. Although comments claim
  only referenced faces download, verify emitted CSS/network behavior per
  tenant; font CSS and build work still grow.
- The production build warned that filesystem use in `lib/storage.ts` caused
  whole-project NFT tracing for the upload route. This can inflate the
  standalone image/build trace.
- Fifty-four client components increase hydration surface; no bundle budget or
  browser performance gate exists.

### Expected impact of fixes

These are targets to validate with measurement, not guarantees:

- Mandatory pagination/projection/lean reads can cut list response memory by
  50–80% and prevent O(n) tenant history payloads.
- Correct compound indexes can turn large sorted tenant queries from collection
  scans/in-memory sorts into bounded index scans, often an order-of-magnitude
  latency improvement.
- Streaming export changes memory from O(total orders) to roughly O(batch).
- Object storage + CDN removes upload bandwidth from the web container and
  permits immutable edge caching.
- Daily metric rollups make dashboards proportional to days/tenants rather
  than raw lifetime orders.

### Growth failure sequence

| Scale | Likely first failures | Required changes |
|---|---|---|
| 100 users | Current stack is adequate after launch blockers. Operational mistakes, webhook races and missing alerts dominate. | Patch dependencies, fix transaction state, enforce off-host backup, add smoke/uptime alerts. |
| 10,000 users | Unbounded orders/export, missing compound indexes, image volume, SMTP/gateway bursts and one-host downtime become visible. | Mandatory pagination, indexes, S3/CDN, queue/outbox, distributed rate limit, managed Mongo, load tests. |
| 100,000 users | One API/web instance and synchronous metrics/mail become bottlenecks; noisy tenants affect everyone. | Horizontal stateless web/API, Redis, workers, rollups, per-tenant quotas, autoscaling, observability/SLOs. |
| 1 million users | Single database/region and shared collections create blast radius and hot indexes; support/abuse/compliance dominate. | Multi-region edge, tenant placement/sharding strategy, partitioned jobs/queues, DR drills, enterprise IAM and dedicated-tenant options. |

Do not shard early. First eliminate unbounded work, add indexes, measure p95/p99
per endpoint and tenant, then scale stateless compute and move Mongo to a
managed replica set.

## Frontend, UX, SEO and accessibility

Strengths include App Router/Server Components, `next/image`, tenant theming,
responsive components, reduced-motion handling, semantic labels in many forms,
loading/error UI in core flows, sitemap/robots and product JSON-LD.

Important gaps:

- No automated accessibility test or keyboard/screen-reader e2e coverage.
- The cookie dialog is not a true modal/focus-managed choice and has no reject
  path.
- The privacy link is broken because the route is absent.
- Admin fetchers commonly call `.json()` without first handling non-2xx
  consistently; mutation errors and optimistic UI behavior vary by component.
- React lint reports synchronous state updates in effects in admin shell,
  orders manager, site header, cookie consent and scroll reveal.
- React Compiler skips components using React Hook Form `watch()` patterns.
- Root metadata is single-brand rather than tenant-specific, risking wrong
  titles/OpenGraph on white-label domains.
- There is no explicit bundle-size, Core Web Vitals or Lighthouse budget.
- Checkout calls ViaCEP directly from the browser, adding an external privacy
  and availability dependency; fallback/error behavior should be explicit.

Run axe + Playwright against storefront, product, cart, checkout, login and
admin dialogs. Test keyboard focus, error announcement, contrast for every
tenant theme, reduced motion, 200% zoom, and mobile touch targets. Establish
budgets for LCP, INP, CLS and route JS rather than optimizing by intuition.

## DevOps, reliability and observability

### Strengths

- Separate multi-stage, non-root images.
- CI runs lint, type-check, build, unit and e2e tests.
- Images are tagged by immutable commit SHA.
- Production API is not directly published in Compose.
- Nginx/TLS, health checks, backup/restore and operational runbooks exist.
- Deployment validates Nginx and has documented recovery procedures.
- Sentry tags errors with tenant context.

### Gaps and recommendations

- CI has no dependency, container, secret or IaC scan. Add Renovate/Dependabot,
  OSV/SCA, Trivy/Grype, Gitleaks and SBOM/provenance generation.
- Actions are pinned to mutable tags, not commit SHAs; pin high-trust deployment
  actions and review their permissions.
- Deployment uses `force-recreate` on one host and has no automated application
  smoke test or rollback to the previous image after failed readiness.
- `docker image prune -af` before pull reduces rollback cache and is aggressive
  operational coupling; retain at least the last known-good image deliberately.
- Health is binary and shallow. Add liveness, readiness and startup checks;
  verify Mongo read/write and critical configuration without calling external
  providers.
- Sentry is error tracking, not full observability. Add structured JSON logs,
  request/trace IDs, RED metrics (rate/errors/duration), resource saturation,
  queue/webhook lag and per-tenant business metrics.
- Define SLOs (for example checkout success and storefront availability) and
  actionable alerts. Alert on backup freshness and perform scheduled restore
  drills with recorded RTO/RPO.
- Secrets are environment variables on one host. Move to a managed secret
  store with rotation and access audit.
- No feature-flag service or schema-compatible deployment discipline exists.
  Add flags for risky payment/checkout changes and backward-compatible
  migration procedures.

## Testing results

Commands run against the reviewed working tree:

| Check | Result |
|---|---|
| `pnpm typecheck` | Pass |
| `pnpm lint` | Pass with 8 warnings |
| `pnpm build` | Pass; warning about whole-project NFT trace from upload storage |
| `cd api && pnpm build` | Pass |
| `cd api && pnpm test --runInBand` | Pass: 4/4 |
| `cd api && pnpm test:e2e --runInBand` | Pass: 51/51 |
| `pnpm audit --prod` | Fail: 20 findings (9 high, 10 moderate, 1 low) |
| `cd api && pnpm audit --prod` | Fail: 4 findings (2 high, 2 moderate) |

The working tree already contained uncommitted product/order/filter changes
before the review. Findings and test results describe that working tree, not
necessarily the last commit. The audit changed no application code.

## Scorecard

| Area | Score / 10 | Rationale |
|---|---:|---|
| Architecture | 7.0 | Strong modular monolith and tenancy cross-cutting design; order domain is overly centralized. |
| Security | 5.0 | Good baseline controls, but known high framework advisories, incomplete CSRF/secret/DB hardening. |
| Performance | 5.5 | Server rendering and aggregation are sound starts; unbounded/hydrated queries and no budgets/load evidence. |
| Scalability | 4.5 | Tenant model can scale logically; one host/database and synchronous workflows cannot scale operationally. |
| Code quality | 6.5 | Typed, readable and well-commented; several very large services/components and contract duplication. |
| Maintainability | 6.0 | Feature organization is clear; critical workflow coupling and documentation drift raise change risk. |
| Readability | 7.5 | Naming and explanatory comments are generally strong; some comments are unusually long. |
| Testing | 4.5 | Valuable API e2e coverage, but almost no unit breadth and no frontend/browser/concurrency/load suite. |
| Documentation | 7.0 | Architecture/runbook are unusually useful; README and current implementation disagree in places. |
| Business readiness | 5.5 | Good vertical MVP, but reconciliation, legal, support and analytics gaps block dependable commercialization. |
| Developer experience | 7.0 | Simple scripts, Docker and CI; duplicated lockfiles/contracts and slow monolithic tests reduce feedback quality. |
| Infrastructure | 5.0 | Solid container/runbook baseline; single host, unauthenticated DB and optional remote backup. |
| Database | 5.5 | Strong tenant scoping/transactions/snapshots; missing query indexes, migrations and robust ledger semantics. |
| Frontend | 6.0 | Polished surface and modern stack; no frontend tests, metadata/consent/a11y/performance gaps. |
| Backend | 6.5 | Strong validation/RBAC/tenant isolation; payment/order concurrency model is unsafe. |
| API design | 6.0 | Broad, consistent enough internal API; lacks versioning, idempotency and uniformly bounded contracts. |

## Production readiness deductions

Starting from 100:

- **−14:** vulnerable Next.js production version and missing SCA gate.
- **−12:** non-atomic order/payment/status/inventory transitions.
- **−5:** gateway-before-order orphan/early-webhook race.
- **−4:** coupon concurrency and other integrity edge cases.
- **−5:** single-host, unauthenticated one-node Mongo deployment.
- **−4:** missing frontend/concurrency/load test layers.
- **−3:** unbounded queries/exports and insufficient indexes.
- **−3:** incomplete privacy/LGPD behavior.
- **−3:** observability, readiness and alerting gaps.
- **−1:** documentation/lint/build-trace debt.

**Final: 56/100.**

Enterprise readiness is **39/100** because enterprise IAM, audit export,
compliance controls, HA/DR evidence, tenant lifecycle/data governance,
approval workflows, support/SLA operations and scalable telemetry are absent.

## ROI-ordered remediation roadmap

### P0 — before production approval

1. Upgrade Next.js/dependencies to patched versions and make production SCA a
   blocking CI check.
2. Implement an explicit, transactional order/payment state machine. Make
   cancellation idempotent and stock restoration exactly-once.
3. Persist a pending order/payment intent before gateway calls; add checkout
   idempotency and durable webhook inbox/replay.
4. Verify gateway payment amount/currency/reference and add reconciliation.
5. Make coupon claim conditional inside the checkout transaction.
6. Add concurrency tests for double cancel, stock contention, last coupon,
   duplicate checkout and out-of-order webhooks.
7. Enable authenticated managed Mongo or at minimum authenticated Mongo
   credentials; require/test off-host encrypted backup.
8. Publish real privacy/terms pages and correct analytics consent behavior.

### P1 — first 30 days

1. Make all collection endpoints bounded; stream or enqueue CSV export.
2. Add measured compound indexes and query projections/`lean()`.
3. Introduce transactional outbox + worker for email, notifications and ledger.
4. Add Playwright critical flows and axe accessibility checks.
5. Add structured logs, correlation IDs, metrics, SLOs and alerts for checkout,
   webhook failures, backup age and saturation.
6. Split liveness/readiness; add post-deploy smoke tests and automated rollback.
7. Encrypt payment credentials with KMS/envelope encryption and add session
   revocation/versioning.

### P2 — 30–90 days

1. Refactor `OrdersService` and oversized admin components along domain/workflow
   boundaries; do not split deployments.
2. Version the API, standardize envelopes and generate the typed web client.
3. Add schema migration tooling and tenant deletion/export/anonymization jobs.
4. Move all uploads to object storage/CDN with quotas and verified image
   processing.
5. Add product funnel/cohort/activation metrics and usage metering.
6. Move Mongo to HA/PITR and stateless services to horizontally scalable
   compute before meaningful traffic growth.

### P3 — enterprise track

Add granular permission policies, SSO/SAML/SCIM, approval workflows, immutable
audit export, multi-location support, invoicing/tax integration, data residency
options, tenant-specific retention, DR exercises and published SLA reporting.
Only start this track after P0/P1 transaction and reliability foundations.

## Final verdict

As the Staff Engineer accountable for launch, I would **not approve the current
revision for unrestricted production deployment**. I would approve a tightly
controlled internal/beta environment with non-critical merchants, low payment
limits, active monitoring and a documented manual reconciliation process.

The architecture is salvageable and worth continuing; a rewrite would destroy
more value than it creates. The highest-ROI path is to preserve the modular
monolith, patch the framework, turn checkout/payment/status into durable
transactional workflows, bound database work, and add the missing operational
feedback loops. Once those are complete and concurrency/restore tests pass,
the system can reasonably move to a production pilot.
