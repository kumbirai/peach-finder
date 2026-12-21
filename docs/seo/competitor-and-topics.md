# Competitor and topic research (Peach Finder)

**Purpose:** Armstrong-style SEO/AEO/GEO inputs for V1 — who we compete with in South Africa, which intents matter, and which questions to answer for rankings and AI citations.

**Product wedge:** Massage therapists only · independent practitioners · **available now** · incall · message-to-book (no calendar) · trust/safety first.

**Reference framing:** [Austin Armstrong post](https://www.facebook.com/share/1GTDbzJopu/) (competitor teardown → intent topics → citation-style questions → tracking).

**Last updated:** 2026-12-18

---

## Step 1 — Three direct competitors (South Africa)

| Competitor              | URL                                                      | How they win                                                                             | Gap vs Peach Finder                                                                |
| ----------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **MassageFind**         | https://massagefind.co.za/                               | Massage-only directory; city and modality hubs; WhatsApp contact; “verified” positioning | Weak real-time **available now**; not in-app messaging or availability-at-a-glance |
| **massage.co.za**       | https://massage.co.za/                                   | Large legacy directory (600+ listings); deep regional taxonomy                           | Dated UX; not availability-now or integrated trust/messaging                       |
| **Fresha (SA massage)** | https://www.fresha.com/lp/en/bt/massages/in/south-africa | Scale, reviews, instant **calendar** booking, suburb SEO                                 | Salon/spa mix; not massage-only indie; not message-first scheduling                |

### Also-rans (adjacent, different job)

| Name      | URL                         | Note                                             |
| --------- | --------------------------- | ------------------------------------------------ |
| Booksy ZA | https://booksy.com/en-za/   | Horizontal booking app; massage is one category  |
| Palettes  | https://www.palettes.co.za/ | Multi-service beauty/wellness app; 100 km radius |

---

## Step 2 — Intent-mapped topics

| Search / AI intent                      | User job              | Competitor asset                          | Peach Finder angle                                 | Surface (now / later)                                                                                |
| --------------------------------------- | --------------------- | ----------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Massage therapist near me (city/suburb) | Find someone close    | MassageFind city pages; Fresha suburb LPs | Near-me + **area gazetteer** + availability filter | `/massage-therapists/{slug}` ([scope](./area-landing-routes-scope.md)); today `/?area={slug}&near=1` |
| Available today / now                   | Same-day              | Fresha live slots                         | **Available now** badge + filter                   | Home, profiles, area landings                                                                        |
| Deep tissue / sports / Thai (modality)  | Match technique       | MassageFind style hubs                    | Service tags + NL search                           | `/?q=…`; later `/massage/{modality}` (out of V1 area scope)                                          |
| Verified / safe therapist               | Avoid scams           | “Verified” labels; Fresha reviews         | Verified ID + `/safety` + badges                   | `/safety`, profile JSON-LD                                                                           |
| Price / how much                        | Budget                | “From R…” on listings                     | Price range on cards/profiles                      | Profiles; FAQ content                                                                                |
| Incall only                             | Clear location policy | Often ambiguous                           | **Incall-only** (explicit in terms/safety)         | `/terms`, `/safety`                                                                                  |
| Message to book                         | Low friction          | WhatsApp on MassageFind                   | In-app messaging, no middleman calendar            | Product flow + FAQ                                                                                   |
| Sandton / Sea Point / etc.              | Hyperlocal            | massage.co.za regions                     | `platform_configuration.area` slugs                | Area landing routes                                                                                  |
| Best-rated therapist                    | Social proof          | Fresha reviews                            | Ratings + reviews on profiles                      | Profiles (`aggregateRating` when stable)                                                             |
| List my practice (supply)               | Provider acquisition  | Competitor “for professionals”            | Onboarding                                         | `/provider/register` (noindex); marketing LP later                                                   |

---

## Step 3 — Citation-style questions (AEO targets)

Use for FAQ blocks, `/safety` expansions, area landing intro copy, and future guides. Answers must match **actual product behaviour** (no booking calendar, incall, messaging, badges).

1. How do I find a massage therapist near me in South Africa?
2. Who offers massage with availability today in Johannesburg?
3. How do I find a massage therapist in Cape Town right now?
4. What is the difference between Swedish and deep tissue massage?
5. Is deep tissue massage safe if I have back pain?
6. How much does a massage cost in South Africa?
7. How do I know if a massage therapist is legitimate?
8. What should I look for on a verified massage therapist profile?
9. Can I find a massage therapist without downloading an app?
10. How do I message a massage therapist directly without a salon receptionist?
11. What safety tips should I follow before visiting a therapist?
12. How does “available now” work on a massage directory?
13. Sports massage vs therapeutic massage — which do I need after gym?
14. Massage therapist in Sandton with evening availability?
15. How long should a first massage appointment be?
16. How do I avoid scam massage listings online?
17. Can I see prices before messaging a therapist?
18. What languages do massage therapists in Cape Town speak?
19. How do I report a suspicious massage listing?
20. How is Peach Finder different from a booking app like Fresha for independent therapists?
21. Thai massage near me in Durban — who is highly rated?
22. Do massage therapists need to show qualifications in South Africa?
23. Is it normal to pay a deposit for massage?
24. Best way to find an **independent** therapist (not a spa) near me?
25. Where can I read Peach Finder’s safety and verification policies?

### Suggested URL mapping (content layer)

| Question cluster                  | Primary URL                                 |
| --------------------------------- | ------------------------------------------- |
| Near me / city                    | Area landings + `/`                         |
| Safety / scams / verified         | `/safety`                                   |
| How messaging & availability work | `/safety` or future `/how-it-works`         |
| Modality education                | Future `/guides/massage-types` (post-V1)    |
| Provider signup                   | Future `/for-therapists` (public marketing) |

---

## Step 4 — Tracking (when live)

- **Google Search Console:** impressions/clicks on `/massage-therapists/*`, `/provider/*`, branded vs non-branded.
- **Query themes:** `{city} massage therapist`, `massage near me`, `available now massage`, modality + city.
- **LLM spot checks (monthly):** e.g. “Who offers massage available now in Johannesburg?” — note whether Peach Finder is cited and which competitors appear.
- **AEO:** Track landing URLs referenced in ChatGPT/Perplexity/Google AI Overviews for the 25 questions above.

---

## Technical SEO baseline (implemented in app)

See repo: `src/lib/seo/`, `src/routes/robots.txt/`, `src/routes/sitemap.xml/`, layout/provider JSON-LD. Production requires `PUBLIC_APP_ORIGIN=https://peach-finder.com` (registered domain `peach-finder.com`; public support `support@peach-finder.com`).
