# Scope: area landing routes (`/massage-therapists/{slug}`)

**Status:** Phase A–C implemented (2026-12-18)  
**Author / date:** 2026-12-18  
**Related:** [competitor-and-topics.md](./competitor-and-topics.md) · product wedge in [PRODUCT.md](../../PRODUCT.md)

---

## 1. Goal

Ship **indexable, stable URLs** for “massage therapists in {area}” that:

- Reuse existing **discovery search** (`runSearch` with `areaSlug` + `near: true`).
- Match MassageFind-style **city/suburb SEO** without duplicating ranking logic.
- Canonicalize away from brittle query URLs (`/?area=sandton&near=1`) for crawlers and sharing.
- Feed the **XML sitemap** with one URL per eligible area.

### Non-goals (this scope)

- Modality landings (`/massage/deep-tissue`) — separate programmatic SEO pass.
- Paid geo pages for areas with **zero** listings (optional policy below).
- hreflang (single locale: en-ZA content, no alternate languages in V1).
- Changing provider profile URL shape (`/provider/{uuid}` stays).

---

## 2. URL design

| Item                    | Choice                                                      |
| ----------------------- | ----------------------------------------------------------- |
| Pattern                 | `/massage-therapists/[slug]`                                |
| `slug` source           | `platform_configuration.area.slug` where `is_active = true` |
| Invalid / inactive slug | HTTP **404** (not redirect to home)                         |
| Trailing slash          | Follow site default (no trailing slash)                     |

**Examples (seed gazetteer today):**

| Slug           | Display name |
| -------------- | ------------ |
| `johannesburg` | Johannesburg |
| `sandton`      | Sandton      |
| `rosebank`     | Rosebank     |
| `pretoria`     | Pretoria     |
| `cape-town`    | Cape Town    |
| `sea-point`    | Sea Point    |
| `durban`       | Durban       |

Source: `ZA_AREAS` in `src/lib/server/modules/platform-configuration/index.ts` (also extended via admin gazetteer over time).

---

## 3. Page behaviour

### 3.1 Search semantics

Each landing runs the **same search pipeline** as the homepage:

```text
runSearch(db, {
  areaSlug: <slug from route>,
  near: true,
  limit: <default page size>,
  lexicon: getActiveLexiconForSearch(db),
  areas: listActiveSearchAreas(db)
}, anonymousAuth)
```

- **No default `available: true`** on V1 landings (empty metros still show therapists; optional Phase 2 toggle in copy only).
- Pagination: `?cursor=` on the **area URL**, not on `/` (canonical remains `/massage-therapists/{slug}` without stripping cursor — self-referencing canonical per page; see SEO §4).
- Filters (`q`, tags, verified, etc.) may append query params on the area route; canonical strategy in §4.2.

### 3.2 UI

**Preferred (DRY):** Extract shared “discover results” shell from `src/routes/+page.svelte` into a component (e.g. `$lib/components/DiscoverResults.svelte`) used by:

- `/` (`+page.svelte`)
- `/massage-therapists/[slug]` (`+page.svelte`)

**Area-specific chrome:**

- H1: `Massage therapists in {area.name}`
- Short intro (2–3 sentences): independent therapists, available-now signals, message to book — aligned with [PRODUCT.md](../../PRODUCT.md).
- Breadcrumb (visual + JSON-LD): Home → Massage therapists → {area.name}
- `NearMeControl` pre-set to area slug (or read-only label “Searching in {area}” with link to change on home).

**Performance:** Same `DISCOVERY_CACHE_CONTROL` as homepage load.

### 3.3 Redirects (duplicate URL hygiene)

| Request                                                           | Action                                                                                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /?area={slug}&near=1` only (no `q`, no filters, no `cursor`) | **301** → `/massage-therapists/{slug}`                                                                                                                        |
| `GET /?area={slug}` without `near`                                | **301** → `/massage-therapists/{slug}` (landing implies near)                                                                                                 |
| `GET /?area={slug}` + other params (`q`, `verified`, …)           | **200** on `/` for now, or **301** to `/massage-therapists/{slug}?…` in Phase 2 (pick one; recommend Phase 2 to avoid breaking bookmarked filtered home URLs) |

Implement redirect in `src/routes/+page.server.ts` **before** search work (cheap guard on param set).

---

## 4. SEO

### 4.1 Meta

| Field                | Template                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `<title>`            | `Massage therapists in {name} — Peach Finder`                                                                       |
| `meta description`   | `Browse independent massage therapists in {name}. See who’s available now, compare profiles, and message directly.` |
| `link rel=canonical` | `{PUBLIC_APP_ORIGIN}/massage-therapists/{slug}` (+ `?cursor=` when paginated)                                       |
| Open Graph           | Same as provider/home patterns (`og:url`, `og:title`, `og:description`, `og:site_name`)                             |

Reuse `data.seo.origin` from root layout; area load adds `area: { slug, name }`.

### 4.2 Canonical / indexation rules

- Area landings: **index, follow**.
- Paginated area pages: self-canonical including `cursor` (avoid collapsing pagination to page 1).
- Filtered area URLs: index if content differs materially; otherwise `noindex` + canonical to bare area URL (defer fine-grained rules to Phase 2; default index with filters in V1 is acceptable at low volume).

### 4.3 JSON-LD

Add `src/lib/seo/json-ld.ts` helpers:

- `BreadcrumbList`: Home → Massage therapists → {area}
- Optional `CollectionPage` with `name` / `description` / `url`
- Optional `ItemList` of `ListItem` → provider profile URLs (cap at first page, e.g. 20 items, to limit payload)

Provider cards already have ProfilePage schema on `/provider/{id}`.

### 4.4 Sitemap

Extend `buildPublicSitemapXml` (`src/lib/server/seo/sitemap-response.ts`):

**Inclusion policy (recommended V1):**

- Include `/massage-therapists/{slug}` for each **active** area that has **≥1** row in `discovery_search.search_projection` for that `area_id`.
- Omit empty areas from sitemap (avoid soft-404 thin pages in GSC).

**Implementation sketch:**

- New infra query in `discovery-search`: `listAreaSlugsWithPublicListings(db): Promise<{ slug: string; updatedAt: Date }[]>` joining projection → `platform_configuration.area`.
- Unit test + integration test (seed core).

Static paths stay in `STATIC_SITEMAP_PATHS`; area paths are dynamic.

### 4.5 robots.txt

No change: area routes live under `Allow: /`.

---

## 5. Architecture (hexagonal / modules)

Align with existing boundaries:

| Layer                                                            | Responsibility                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Route** `src/routes/massage-therapists/[slug]/+page.server.ts` | Resolve slug via `getActiveAreaBySlug`; 404 if missing; call discovery search; optional redirect helpers |
| **discovery-search**                                             | No new ranking rules; optional thin `app/search-by-area.ts` wrapper over `runSearch` for tests           |
| **platform-configuration**                                       | `getActiveAreaBySlug`, `listActiveSearchAreas` (already exported)                                        |
| **lib/seo**                                                      | `areaLandingPath(slug)`, title/description builders, JSON-LD builders                                    |
| **lib/components**                                               | Shared discover UI extraction                                                                            |

No cross-schema SQL from routes except through module facades (existing pattern).

### 5.1 Proposed files (implementation checklist)

```text
src/lib/seo/site.ts                          — AREA_LANDING_PATH_PREFIX = '/massage-therapists'
src/lib/seo/area-landing-meta.ts             — title/description helpers (+ tests)
src/lib/seo/json-ld.ts                       — breadcrumb / collection helpers (+ tests)
src/lib/server/modules/discovery-search/infra/area-listing-slugs.ts
src/lib/server/modules/discovery-search/index.ts — export list fn
src/lib/server/seo/sitemap-response.ts       — append area URLs
src/routes/massage-therapists/[slug]/+page.server.ts
src/routes/massage-therapists/[slug]/+page.svelte
src/routes/massage-therapists/[slug]/area-landing-canonical.test.ts  — source contract
src/lib/server/modules/discovery-search/area-listing-slugs.integration.test.ts
testing/playwright/area-landing.e2e.ts       — 200, H1, canonical link, one card from seed
```

---

## 6. Tests (required when implemented)

| Layer       | What                                                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Unit        | Meta builders, JSON-LD, `areaLandingPath`, redirect param guard (pure functions)                                              |
| Integration | `listAreaSlugsWithPublicListings` against seeded DB; sitemap contains `/massage-therapists/rosebank` when seed profiles exist |
| Contract    | Canonical + title in `+page.server.ts` / `+page.svelte` (mirror `provider-page-canonical.test.ts`)                            |
| E2E         | Playwright: visit `/massage-therapists/rosebank`, see seeded therapist, canonical tag points to same path                     |

---

## 7. Phased delivery

### Phase A — MVP (recommended first PR)

- Route + server load + minimal page (reuse extract or duplicate thin wrapper).
- Meta + canonical + breadcrumb JSON-LD.
- Sitemap entries for areas with listings.
- 301 from bare `/?area=slug` → landing.
- Tests per §6.

### Phase B — UX / SEO polish (done)

- Shared `DiscoverResults` extraction from homepage.
- Filter query params on area URL + canonical policy (`resolveAreaLandingCanonical`, `noindex` when filtered).
- `ItemList` JSON-LD for first page (`buildAreaLandingItemListJsonLd` in area load).
- Internal links: footer “Browse by area” (`browseAreas` in root layout).
- Homepage `?area=` (except `near=0`) → 301 to `/massage-therapists/{slug}` with preserved filters (`homeAreaDiscoveryRedirect`).

### Phase C — Content / AEO (done)

- Unique intro paragraphs per metro in `src/lib/seo/area-landing-content.ts` (admin/CMS later).
- FAQ block + `FAQPage` JSON-LD from AEO question clusters (`AreaLandingFaq.svelte`, `buildFaqPageJsonLd`).

---

## 8. Open questions

1. **Empty areas:** Show 404 vs “coming soon” with `noindex` — recommend **200 + empty state + noindex** if we want marketing URLs before supply; recommend **omit from sitemap** either way.
2. **Parent areas:** List Sandton under Johannesburg in breadcrumbs (`parent_area_id`) but only child slug as landing URL?
3. **Synthetic seed profiles:** E2E-only personas must not appear on production landings (existing `syntheticDiscoveryProfilesAllowed` gate in search).
4. **Analytics:** Fire `captureAppearance` on area landings same as home (yes, for parity).

---

## 9. Acceptance criteria (done = shippable)

- [ ] All active areas with ≥1 public listing return 200 at `/massage-therapists/{slug}`.
- [ ] Unknown slug returns 404.
- [ ] Canonical uses `PUBLIC_APP_ORIGIN`.
- [ ] Sitemap lists area URLs matching inclusion policy.
- [ ] `npm run check` clean; unit + integration + E2E green for new behaviour.
- [ ] Bare `/?area={slug}&near=1` 301s to landing.
