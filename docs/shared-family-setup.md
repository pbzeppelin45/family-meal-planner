# Shared family data — setup

This feature is developed on `feature/shared-family-data`. Until a Supabase project is connected, **the existing app continues to save locally**. No service-role keys should be placed in browser code.

## Architecture
- Supabase Auth: passwordless email link; no password management in the app.
- Postgres with Row Level Security: each household's plan, recipes, and membership records are isolated.
- The household owner can create an email-bound invitation that expires after 7 days.
- The invited user signs in with exactly that email and redeems the invitation code.
- Manual **Save current plan** and **Load shared plan** prevent unexpected synchronization while testing.
- Plans currently store the same selected recipes and pantry Have/Need state already used by the local prototype.
- Shopping and emails remain review-only; no cart modifications or automatic sends.

## Supabase configuration (project owner)
1. Create a Supabase project under your account.
2. In **SQL Editor**, review and execute `supabase/migrations/20261117_001_family_data.sql` (or apply the migration using your migration runner).
3. In **Authentication > URL Configuration**, configure your production Site URL to `https://family-meal-planner-blush.vercel.app`; add the Vercel preview hostname(s) as redirect URLs when testing preview.
4. In **Authentication > Providers > Email**, enable email-link sign-in and set your desired verification and rate-limit options.
5. In Vercel project environment variables, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for the target environments. These are the **public** project URL and anon/publishable key, not the service-role key.
6. Redeploy after setting environment variables.
7. Create the initial family workspace using your email sign-in. Create an invitation for the second user's verified email. Sign into that email in the other browser/device and redeem its code.

## Smoke tests
- With no Supabase variables, the app builds and local meal planning still works.
- With Supabase configured, sign in using an email link. Create a family workspace, Save the menu, then refresh and Load it.
- Sign in as a second family member with their own account and accept an email-bound invitation. Load the same shared menu and Save an edit. Reload in the original account to verify the edit.
- Confirm a separate, unrelated signed-in user cannot query other households' rows.
- Confirm a wrong-email user cannot redeem an invitation and that unauthenticated users cannot use privileged RPCs.
- Check that an email link redirected back to the exact Vercel origin after signing in.

## Limitations and next work
- Manual Save / Load is intentional for MVP; simultaneous edits can overwrite each other. Add revision checks and real-time subscriptions before automatic sync.
- The pantry is currently a Have/Need flag keyed by ingredient name. Future releases should normalize units and track actual quantity before grocery cart automation.
- Optional per-household custom recipes are represented by `family_recipes`, but the recipe editor has not been built.
- Add an explicit household invitation management screen, invitation revocation, audit history, and account deletion for a production rollout.

## Project provisioned

Supabase project: `mxirdzjbmjumknctyjdp` (US West). The base schema has been applied and row-level security confirmed on all five family tables. Vercel preview-only public environment variables are configured. This branch needs a new preview build to ingest them. Set Authentication URL Configuration before email-link tests.

## Next iteration: automatic saving and recipe library
- Plan revisions are checked by the `save_family_plan` RPC. A stale save raises `VERSION_CONFLICT` instead of overwriting.
- Realtime listens for family plan updates; periodic polling handles missed notifications.
- Changes save automatically after approximately one second of inactivity.
- If another device edits while local changes remain unsaved, the user must select **Load their version** or explicitly **Keep my version** after confirmation.
- Old clients' manual updates are tracked through a backward-compatible revision trigger.
- The family recipe library supports storing curated meals, adding custom recipes, marking favorites, and placing saved recipes in any of the five meal slots.
- Recipes are stored in `family_recipes` and isolated by household RLS, with Realtime plus periodic refresh.
- The live production application remains unchanged until the feature branch has been tested end to end.

## Important preview sign-in configuration
The fixed test deployment hostname previously authorized in Supabase differs from new preview deployment hostnames. For reliable preview sign-in, add the **stable branch alias** below to Supabase Authentication > URL Configuration > Redirect URLs:

`https://family-meal-planner-git-feature-sha-80c361-liamphilipbrett-1194.vercel.app/**`

Use this stable branch alias for testing new commits. Avoid repeatedly adding ephemeral commit-specific hostnames.

## Menu recommendations (new)
- Signed-in household members can use **Weekly menu ideas** to rank curated recipes and the household recipe library.
- Recommendations consider recent approved menus (last 3 approvals), pantry Have flags, protein variety, dinner time limits, and comma-separated ingredient exclusions.
- Approving a weekly menu records a brief history inside the shared family plan, capped at 16 menu entries. Suggestions do not overwrite the current plan until the user explicitly selects **Use this suggested menu** and confirms.
- Suggestions are user-reviewed, not automatically purchased or emailed.

### Optional paid AI recipe generation
The app now has a server-side `POST /api/ai-menu` endpoint for generating complete new recipes. **This feature is OFF until a server-side API credential is deliberately added.** It requires `OPENAI_API_KEY` in Vercel (use an encrypted or sensitive *server-only* environment variable; never prefix with `NEXT_PUBLIC_`). Optionally configure `OPENAI_MEAL_MODEL`; default is `gpt-5-mini`. Do not commit keys to GitHub, expose them in screenshots, or paste them into public chat.
- Requests require a valid Supabase access token and household membership. The endpoint checks the family with the caller's identity before making a model request.
- A database-backed quota permits up to 3 AI menu generations per household member per UTC day. Quota reservation is atomic; the underlying usage table is not writable through the public API.
- The prompt requests five fully specified recipes, honoring ingredient exclusions and realistic weeknight preparation times. Returned JSON is validated before it may be previewed.
- A successful generation incurs OpenAI API charges based on the selected model and token usage. A Vercel project env var is not sufficient by itself if the OpenAI API account lacks billing/credits.
- The app deliberately does not make any model calls while `OPENAI_API_KEY` is unset. The no-cost smart recipe recommendations remain usable.
- Before enabling real paid generation, review billing limits and test with a single request from an authorized family account.

### Acceptance checks
- With no AI key, selecting AI mode displays a clear unavailable message without modifying the weekly plan.
- With a configured key, only household members may generate; a nonmember receives 403 and an unauthenticated request receives 401.
- The 4th AI generation on the same UTC day returns a limit error.
- The generated menu requires explicit confirmation; changing preferences alone does not replace menu choices.
- After approval, the previous approved menu appears in history and new weekly suggestions deprioritize repeats.
- Avoid-list constraints never silently fall back to disallowed recipes in the smart recommender.

## Gemini free-tier AI option (November 2026)
The `/api/ai-menu` route now prefers `GEMINI_API_KEY` when present. It uses Google's REST `generateContent` endpoint with `responseMimeType: application/json` and `responseJsonSchema` and defaults to `gemini-2.5-flash-lite`. Override with `GEMINI_MEAL_MODEL` if that model is not available to a newly created project. If no Gemini key is configured but `OPENAI_API_KEY` is present, the route falls back to OpenAI's `gpt-5-nano` (override with `OPENAI_MEAL_MODEL`). Without either key, it returns an explicit not-configured response and does not consume the quota.
The existing authentication, household membership, three-AI-menus-per-day limit, schema checks, ingredient exclusions, and explicit menu approval remain in place.

**Configuration:** Visit https://aistudio.google.com/apikey, create a Gemini API key in an eligible project, then set `GEMINI_API_KEY` in Vercel Project Settings > Environment Variables for **Preview only** as a sensitive server-side variable. Never use `NEXT_PUBLIC_` for API keys. Redeploy the preview to populate the new key. Free-tier capacity is rate-limited, eligible models and project availability can change, and Google may use free-tier content to improve services; do not send highly sensitive personal details in preferences. Verify the per-key quota and applicable privacy terms in AI Studio. The keys are NOT configured by this change.
Official pricing: https://ai.google.dev/gemini-api/docs/pricing and https://developers.openai.com/api/docs/models/gpt-5-nano

### Gemini activation verification
On 2026-11-24, the Vercel project's Preview environment showed a sensitive `GEMINI_API_KEY`. A fresh feature-branch deployment is required to apply the variable to the running server function. The key must remain server-only; don't paste its value into GitHub or client code.

## Published recipe discovery mode
The **Weekly menu ideas** UI now has three distinct modes: **Recommend from our recipes**, **Find published recipes with AI search**, and **Create original recipes with AI**.
The new `POST /api/find-recipes` endpoint uses Gemini's Google Search grounding tool to find published recipe suggestions, collects citations only from `candidates[0].groundingMetadata.groundingChunks[].web`, and returns a brief five-meal summary plus clickable source links. It does **not** synthesize full ingredient lists or import scraped instructions: the user must visit and review the original site. No remote sources are silently treated as verified full recipes. Search uses the same authenticated household access, shared three-AI-requests-per-day quota, model, and Preview-only key as original generation. Google's search-grounding tool may have separate eligibility or billing limits; verify free-tier eligibility before assuming grounded requests are free.
Future work: recipe-page extraction with publisher attribution and permission-conscious ingredient/step import, preferably using Schema.org Recipe JSON-LD, followed by user approval.

## 2026-11-24 published-recipe search free-tier correction
Gemini 3.x Google Search grounding is not available for this project's free-tier Gemini API account: the upstream returned HTTP 429 RESOURCE_EXHAUSTED. The previous version incorrectly consumed one of three original-generation slots before that rejected request; it was restored in Supabase for the affected household.
- The `/api/find-recipes` route **no longer invokes Gemini grounding**.
- Without `TAVILY_API_KEY`, it returns five targeted Google Search links explicitly labeled as search handoffs, **not** retrieved or verified recipe results. This path consumes neither external search API credits nor an app quota slot.
- Optional `TAVILY_API_KEY` (server-side Preview-only sensitive variable) enables five actual web searches, one per meal slot. Official Tavily Researcher Free tier offers 1,000 credits/month without a credit card, basic searches consume one credit each. See https://docs.tavily.com/documentation/api-credits and https://app.tavily.com/.
- Live search uses a separate daily limit of six searches per signed-in household member, enforced by `reserve_family_recipe_search`. This does not affect the three daily original-recipe generations, and never introduces a public writable usage table.
- Tavily results show actual search URLs and titles, but do not claim time, ingredient exclusions or full recipe steps were verified. Search failures return honest Google search links as fallback.
- Published recipe import remains future work; manually review linked publisher pages.

## Tavily API activation
TAVILY_API_KEY has been added as a Vercel Preview sensitive environment variable. Trigger a new `feature/shared-family-data` preview build to load the variable into `/api/find-recipes`; previous preview deployments do not automatically inherit later environment changes. Do not expose or commit the key itself.

## Published recipe auto-import and per-meal replacement
- Published recipe mode now calls `POST /api/published-menu`, not the old `/api/find-recipes` link-only endpoint.
- It sends five focused Tavily basic searches, rejects obvious video/roundup results and finds individual pages with both an ingredients section and directions. If search content lacks full text, it attempts a Tavily Extract call for selected URLs.
- A **single batched Gemini extraction** converts each source's measured ingredients and cooking directions into a usable family recipe. Gemini is instructed to preserve quantities, paraphrase directions, not invent missing ingredients, and avoid excluded foods. The API additionally validates source-backed ingredient coverage before offering a menu.
- Every imported recipe retains `sourceUrl` and `sourceTitle`. Source links are shown in recommendation cards, approved menu cards, and downloaded/shared recipe packets.
- **Try another published recipe** requests a replacement for a single meal slot, excludes previously offered source URLs, and preserves all other suggestions. Applying the five recipes requires the usual explicit confirmation; the consolidated grocery list then uses their ingredients.
- If a source is a roundup or its essential measurements/directions cannot be determined, the importer rejects it instead of inventing a complete recipe. A subsequent search can retry.
- One initial menu request or one per-slot replacement uses one of the household member's six daily published-recipe *search attempts*. This is separate from the original AI menu-generation quota. Tavily free credits and Gemini free-tier rate limits still apply.
- Acceptance tests: genuine published source links for every recipe; ingredients and step summaries present; swapping slot 2 changes only that slot; applying replaces the weekly menu; grocery list reflects imported quantities; legacy original AI mode remains functional.
- Search-backed extraction needs its first live authenticated browser acceptance test to confirm external provider responses match the configured account's actual quotas and outputs.

## Unified meal-selection UX (2026-11-24)
- The original **Choose your meals** step is now the only menu-editing surface.
- Its source selector offers **Stored recipes**, **Find published recipes**, and **Create with AI**. All three fill the same five meal cards with their provenance (publisher links where available), ingredient/step previews, Include checkboxes, and per-meal substitutions.
- Newly generated suggestions stay in a local unapproved draft until **Approve menu** is selected; the user's approved family plan remains intact while evaluating suggestions. Missing imported recipes appear as placeholder cards that can be retried or manually replaced with stored recipes; skipped missing slots do not block approval.
- The family cloud section no longer displays a second **Weekly menu ideas** panel. It still manages email login, household invitations, sync status, and the persistent recipe library.
- The common approval action records menu history, updates the shared plan, and advances to pantry inventory; grocery list construction is unchanged.
- Published-recipe searches and AI creation require a signed-in household; stored recipe recommendations are available without API usage.
- Test: five initial cards display, source selection fills the same cards, per-slot swaps preserve other cards, discarding a draft restores the existing approved menu, approval advances to pantry and syncs, and the page contains no second menu section.

## Safeway cart preparation (development milestone)
The **Shopping list** step now contains **Prepare Safeway cart**. It uses the consolidated list of needed ingredients, calculates selected practical package suggestions for recognizable products, and marks uncertain matches for human review. Every row supports excluding the item, editing the Safeway search phrase, and editing estimated purchase count.

**Important architectural boundary:** The connected Safeway ChatGPT plugin is not a public credential/API available to the Vercel web app. The website DOES NOT search Safeway stock, load live product prices, or add items directly. Instead **Copy Safeway cart request** transfers a structured, approval-first request back into ChatGPT for the connected Safeway product-search and cart workflow. A JSON export is also available. Never claim a cart was populated until the user explicitly approves the matching products and the Safeway tool confirms the operation.

Package suggestions are estimates, not live catalog matches: broth 32 fl oz cartons, eggs by the dozen, pasta 16 oz boxes, coconut milk 13.5 fl oz cans, milk half-gallons. Weighted goods and unusual quantities remain flagged. Purchases should be confirmed against actual catalog product size and price.

Acceptance checks: cart preparation uses only Need items; Have/Need changes recompute candidates while retaining unrelated edits; editing quantity and search phrase changes the copied request; all checkout and additions require a subsequent approved Safeway action in ChatGPT. Vercel build runs cart-prep and recipe-scaling tests.

## Ingredient intelligence milestone
- Grocery names use a deliberately conservative alias registry. Known equivalent names (e.g., ginger/fresh ginger root, garlic/garlic cloves, eggs/large eggs) merge; substantially different products (ground vs fresh ginger, fresh limes vs lime juice, or different pepper colors) remain separate.
- Aggregation parses Unicode and mixed fractions; converts compatible volume units exactly (3 tsp = 1 tbsp; 1 cup = 16 tbsp), and compatible mass units (1 lb = 16 oz). It does not round away required amounts or assume volume-to-weight density.
- Missing or nonspecific quantities (e.g., white miso paste — 3, sliced almonds — ¼ cup plus more) are flagged at Pantry, Shopping list, and cart preparation. No assumptions are made about missing units. Different measurement dimensions remain separate and trigger review.
- Cart selection estimates are still not live Safeway matches. A **Remember search phrase** action saves the explicitly entered search phrase in this browser for future carts; it does not store a verified UPC, make a purchase or sync to other family members.
- The test:ingredients script runs before deploy, alongside scaling and cart-prep tests.
- Remaining work: confirmation/edit UI for ambiguous *recipe* units, robust packaged-food parsing, user-approved SKU mappings stored per-household in Supabase, live product comparison, and direct website cart API if one becomes available.

## Inline ingredient correction (2026-12)
The Pantry and Shopping list screens now provide a per-ingredient **Correct quantity** / **Edit quantity** control. It identifies the contributing source recipe(s), lets the user choose an amount and a unit (or enter a complete measurement), and rejects measurements still judged ambiguous or invalid. Saving updates the specific ingredient in the selected meal's recipe within the shared family plan, which triggers grocery recomputation and the existing household auto-sync. The user's original publisher/source link and steps remain intact. When editing a previously scaled recipe, the edit becomes the new baseline, avoiding stale original-scale data overwriting the correction.

The correction is persisted **in the current family plan**, not automatically in every matching recipe record in the Family recipe library. To reuse corrected recipes across future menus, users can explicitly save this week's corrected recipe to the shared recipe library; automatic reconciliation with saved library records remains a future milestone. No Safeway cart is changed by correction, and no order is placed.

Regression: test:corrections checks contributing recipe selection, amount validation, recomputed grocery totals, immutability of original recipe, and clearing stale scaling metadata.

## Shared Safeway preferences (development milestone)
- The SQL migration `supabase/migrations/20261215_001_family_safeway_household_preferences.sql` creates `family_safeway_preferences`, with RLS policies restricting CRUD to signed-in household members via `private.is_family_member`.
- In Shopping list → Prepare Safeway cart, **Share search phrase** saves an ingredient-specific query for both family members. It is explicitly *not* a product approval.
- **Record approved product** requires the exact Safeway product name and numeric catalog product ID, an optional package size, and a deliberate review checkbox. The approval records which household user made the choice; another household member can see it.
- Shared entries refresh through Supabase Realtime and 30-second polling, without touching the existing Safeway cart. Changing a search phrase invalidates the previous approved product mapping rather than silently treating a new product as approved.
- Any previous approved product is presented only as a suggestion in the cart request, and must be verified for current price, stock, pack size and quantity before the user authorizes cart additions in ChatGPT. The standalone Vercel site still has no direct Safeway cart API.
- Local-only search phrase saving remains available while signed out. Browser-local existing phrases are not silently promoted into household-approved catalog products.
- Current limitation: existing approvals from the ChatGPT Safeway cart are **not automatically imported** into Supabase. To record them, enter their exact catalog product names/IDs and approve in the development app. Acceptance test requires a second authenticated household member to verify cross-device retrieval, write permissions, and unrelated-household isolation.

## ChatGPT → household Safeway match bulk import

Shopping list → Prepare Safeway cart → **Import approved Safeway matches from ChatGPT** is an optional approval-first interchange. It does not depend on an unsupported direct Safeway API.

1. Click **Copy ChatGPT export request** and paste it into the ChatGPT thread where Safeway product approvals were obtained.
2. ChatGPT must return JSON with `schema: "family-meal-planner-safeway-matches-v1"` and `matches` array containing exact `ingredient`, `searchPhrase`, `productName`, `productId`, `packageSize`, and `storeId` (`"1477"`) fields. It must omit products without verified IDs, package sizes, or user approval. Example output is available for format guidance but is NOT a confirmed import.
3. Paste JSON into the importer; malformed records, duplicate normalized ingredient keys, missing product data, invalid numeric IDs, foreign store IDs, and oversized payloads are rejected. A checked selection is initially offered only for ingredients currently marked Need; all other imported matches default to unchecked.
4. Review the exact matches, explicitly check the approval statement, and save selected matches as household preferences. One multi-row Supabase upsert runs under membership RLS; the current Safeway cart is never modified. Successful save refreshes the shared preference list.
5. Existing Safeway cart approval is not inferred from JSON. **The review checkbox is a new explicit approval to store preferences for future reference**, not a standing authorization for future cart additions, checkout, or orders.

Tests: `npm run test:safeway-import`. Full test and Next.js build run in Vercel on the development branch. No automated end-to-end browser session with two separate signed-in household members has yet been conducted.
