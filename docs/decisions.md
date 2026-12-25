# Architecture decisions

Each entry: date, decision, why, and what would make us revisit it. Newest last.

## D-001 · 2026-10-10 · One TypeScript monorepo, shared domain package

**Decision:** pnpm workspace with `apps/web`, `apps/worker`, `packages/core`, `packages/db`.
All business rules live in `packages/core` and are called by the web app, the WhatsApp
webhook and the worker.
**Why:** the spec requires web and WhatsApp to share business logic; one package makes
that structural rather than a convention.
**Revisit if:** a second deployable needs a different language or release cadence.

## D-002 · 2026-10-10 · Next.js on Netlify, Supabase for Postgres/Auth/Storage

**Decision:** Next.js (App Router) PWA hosted on Netlify; Supabase for Postgres, email-link
auth and file storage.
**Why:** both accounts already exist and are connected; one deploy target serves UI, API
routes and webhooks.
**Revisit if:** Netlify Free-plan limits or function timeouts block the web tier.

## D-003 · 2026-10-10 · Separate worker for long jobs, pg-boss queue

**Decision:** agent runs, video renders and outreach execution run in a Node worker
container that pulls jobs from a Postgres-backed queue (pg-boss).
**Why:** renders and multi-step agent runs exceed serverless limits; a Postgres queue adds
no vendor. Host chosen at M4 with measured render times.
**Revisit if:** job volume or scheduling needs outgrow pg-boss.

## D-004 · 2026-10-10 · SQL-first migrations with a psql runner

**Decision:** schema changes are reviewed SQL files with up and down scripts, applied by
`packages/db/src/migrate.ts`, which shells out to `psql`. The application query layer
(Drizzle, planned) reads the same schema but does not own migrations.
**Why:** SQL is the most reviewable form for constraints and triggers (the outreach guard,
the append-only audit log). It also let M0 proceed while this session's network policy
blocked the npm registry.
**Revisit if:** keeping Drizzle's schema types in sync by hand becomes error-prone — then
generate types from the database (`drizzle-kit pull`).

## D-005 · 2026-10-10 · Models chosen by configuration only

**Decision:** agents request a role (reasoning, fast, creative); a ModelRouter maps roles to
provider + model in configuration. Model names are banned from `packages/core` by lint.
**Why:** the model/provider spec requires provider independence.

## D-006 · 2026-10-10 · Database guards mirror domain state machines

**Decision:** a trigger on `outreach_actions` enforces the same legal transitions as
`packages/core`, freezes content once approved and clears approval when an action returns
to draft. A test compares all 36 transition pairs.
**Why:** "nothing sends without approval" must hold even if a future code path bypasses
the service layer.

## D-007 · 2026-10-10 · SMS and WhatsApp-to-prospect unavailable in MVP

**Decision:** `MVP_AVAILABLE_CHANNELS` is email, mail and call tasks. Email sending is
behind `GENCUT_LIVE_EMAIL_SENDING`, off by default.
**Why:** SMS needs A2P 10DLC registration and prior express written consent
(Fla. Stat. 501.059(8)); WhatsApp needs opt-in and templates; counsel review comes first.

## D-008 · 2026-10-10 · Opportunity data starts with Florida DOR assessment rolls

**Decision:** first source adapter reads the Florida Department of Revenue NAL/SDF files;
paid sources (Miami-Dade Clerk, RentCast) are add-ons behind the same interface after
approval.
**Why:** statewide, public, documented, exempt records already removed.

## D-009 · 2026-10-13 · Discovery runs on GitHub Actions; one roll serves every workspace

**Decision:** the Florida DOR roll is imported by a scheduled GitHub Actions workflow
(`.github/workflows/discovery.yml`, every 10 minutes, idle when nothing is due) running
`apps/worker`. Parcels are stored once per county ZIP as shared public `source_records`
(residential parcels only, only the columns GenCut uses) and scored per workspace.
**Why:** GitHub's runners can reach the DOR portal; Netlify functions are too short-lived
for a 59 MB download and a 938,000-row parse, and the development workspaces cannot reach
the portal at all. Importing per requested ZIP keeps the free database tier small.
**Revisit if:** imports need to start within seconds of a profile save (trigger the
workflow from the app), or the D-003 worker host exists.

## D-010 · 2026-10-13 · Seller scoring v2: tenure from the assessment gap

**Decision:** `seller-v2` drops the purchase-date tenure signal and reads long ownership
from the ratio of non-school assessed value (`AV_NSD`) to market value (`JV`): Florida
caps annual assessment increases at 3% for homesteads and 10% for other residential
property, so a wide gap builds only over years. Absentee means a different tax-mail street
line **and** no homestead exemption. A sale on the roll in the last two years subtracts
points. Opportunities need 55 points (two signals beyond the focus match); a workspace
keeps its best 100, ties broken by the wider gap.
**Why:** the NAL roll's sale fields cover only the current and previous year, so v1's
tenure signal had no data. The school assessed value (`AV_SD`) is not capped for
non-homestead property and would hide the gap. The bar of 40 qualified 42% of 33180's
parcels in the dry run, which is not a useful filter.
**Revisit if:** recorded campaign outcomes (M6) show which signals predict listings.

## D-011 · 2026-10-14 · Scoring v3: tenure only from two rolls; institutions and large buildings out

**Decision:**
- Claim long ownership only when the assessment gap appears on two consecutive rolls. DOR
  publishes only the current year's rolls, so the previous roll is GenCut's own stored import.
- Skip parcels with institutional exemptions, and never read personal exemptions.
- Leave 10+ unit buildings out unless the profile includes them.
- Keep investor-owned parcels, with filters for owner type and signals.

**Why:** a cross-check against the Miami-Dade Property Appraiser
(`docs/validation/2026-10-14-property-appraiser-crosscheck.md`) found the facts right for 10 of
10 parcels, but one false tenure claim caused by a one-year revaluation, and one religious owner.
Personal exemptions (seniors, disability, widows, veterans) would be protected-class proxies.

**Revisit if:** a licensed deed-history source (Clerk records, the Property Appraiser's bulk data)
can give exact purchase dates.

## D-012 · 2026-10-14 · Campaign drafts: one model call, deterministic checks, background function

**Decision:**
- A draft is one call to the `creative` role. The router maps it to Anthropic Sonnet 5.5 by default, and `GENCUT_MODEL_<ROLE>` overrides it.
- The reply must be JSON, and deterministic checks in core decide whether it may be shown:
  - every figure must match a provided fact;
  - no fair-housing, hardship, how-we-found-you or pressure wording;
  - the brokerage name is in the signature.
- A failing draft gets one retry that lists the problems; after that it is marked failed with the reasons.
- Every call is recorded in `model_runs` with provider, model, tokens, cost, latency, prompt version and the fact keys used.
- Drafting runs in a Netlify background function (Free plan; up to 15 minutes), started by the server action, because normal requests time out before a draft finishes.
- Netlify functions are written in `apps/web/functions-src/` and bundled by `apps/web/scripts/bundle-functions.ts` (part of `next build`'s script) into self-contained modules in `apps/web/netlify/functions/`. Netlify's own packaging left imports of the TypeScript workspace packages unresolved (ERR_MODULE_NOT_FOUND in production, even with `node_bundler = "esbuild"`), so the first drafts never started. `apps/web/test/functions-bundle.test.ts` fails if a bundle still imports a workspace package. Netlify functions also bypass the session proxy (`apps/web/proxy.ts` matcher).
- The letter is stored as one outreach action in state DRAFT. Approval and sending come later, through the compliance gate.

**Why:** deterministic checks are free, testable and auditable, unlike a second "checker" model. The facts given to the writer exclude how the owner was found, the roll value and sale history, so the letter cannot reveal them. Netlify's normal function limit is shorter than a typical draft.

**Revisit if:** drafts often fail the checks (tune the prompt or the lists), or a second channel (email) needs its own template rules.

## D-013 · 2026-10-23 · Film Crew slice 1: agent headshot, seller-area social post, illustrative picture

**Decision (with Paul, 22–23 Oct):**
- The agent uploads a real headshot (Profile). GenCut does not generate or restyle a likeness.
- For a campaign whose letter is drafted, the Film Crew writes one social post and generates one picture.
  - The post markets the **agent** to homeowners in the area who may sell. It is given only area facts (ZIP, city when the roll names one, county, home type) and the agent's profile, never the address, the owner or anything about how the owner was selected. Checks in `packages/core/src/campaign/media.ts` reject a post that names the property, its street or its owner, omits the agent's name or brokerage, invents a figure, uses prohibited wording, or has malformed hashtags. One retry with the problems listed, as for letters.
  - The picture is a general scene of the area, generated by Google (`gemini-nano-banana-2.1`, $0.0336 per 1K image, chosen by `GENCUT_IMAGE_MODEL`) from the post's image brief wrapped in fixed rules: no people, no text or signs, never a single identifiable house. It is stored with `illustrative = true` (a database constraint) and always shown labelled "Illustrative image".
- Media budget: $1 per campaign (`MEDIA_BUDGET_USD_PER_CAMPAIGN`), counting every Film Crew call. Each paid step checks the budget first; image calls are logged in `model_runs` with role `image`.
- Images are stored in Postgres (`media_assets`, bytea, ≤ 5 MB, headshots ≤ 3 MB) and served to workspace members by `/media/[id]`.
- Nothing is posted. Publishing would be a new channel behind approval and the gate.

**Why:** the campaign's home is not for sale; advertising it, or "how to buy it", would be misleading advertising (Fla. Stat. §475.25(1)(c)) and would expose an owner who never asked for attention. Florida ads must carry the brokerage name (Fla. Admin. Code R. 61J2-10.025). GenCut has no photos of the home, so any picture of "the house" would be invented. Human models in housing ads raise fair-housing questions, so pictures have no people. Postgres storage needs no new service or secret and keeps tenant checks in one place; images are reached only through `film-crew.ts`, so moving to object storage changes one module.

**Revisit if:** image storage passes ~200 MB (move to Supabase Storage or Netlify Blobs), video is added (budget per run, provider abstraction already in `images.ts`), or posting is enabled (needs approval, platform terms and the gate).

## D-014 · 2026-10-26 · Buyer Radar B1: company buyers from verified roll purchases

**Decision (with Paul, 22 and 26 Oct; plan "Buyer Radar Implementation Plan"):**
- The Buyers tab starts with investor buyers from public records. Inbound buyer leads come later (B5).
- Source: the same Florida DOR NAL roll the seller import reads, in the same pass. A purchase is kept when the latest sale on the roll is qualified (codes 01–06), at least $10,000, dated in the roll year or the year before, and the owner of record is a company (`ownerKindOf`). Individuals, trusts and estates are never stored.
- Purchases live in `property_transactions` (county-wide, shared, one import per roll file in `transaction_imports`). Purchases older than the newest roll's window are deleted on import.
- A buyer is a company with 2+ purchases, grouped by a normalized name (`ownerKey`). Its profile (count, window, ZIPs, home types, prices, tax mailing address) is arithmetic over the cited purchases and nothing else. Each buyer opportunity stores `evidence` with the purchase ids; the database requires evidence for `investor_buyer` opportunities and a source record for every other type.
- Ranking rule `buyer-v1` (purchases, recency against the roll date, focus ZIPs, home type, price range; capped at 100). It is a ranking, not a probability that the company buys again, and is shown with its version.
- Outcomes are recorded and reported per opportunity type, so buyer results never mix with seller results. Outcome list extended with `qualified_conversation`, `offer` and `closed`.
- The page states what the records do not show: current intent, related companies, other counties, contact details. Nothing is sent; no buyer campaign until B2.

**Why:** a qualified sale to a company is a verified fact on a public record; anything about what the company wants next is inference and is labelled as such. Companies only, because building purchase histories of private individuals isn't needed for the investor use case and raises privacy risk. Reusing the roll avoids a new source, licence or secret. One pass keeps the worker within its GitHub Actions budget.

**Revisit if:** the Property Appraiser cross-check (plan criterion 3) shows the 2026 roll does not list buyers as owners on recent sales; deed records become available (Clerk terms or a licensed feed) for faster alerts (B4); or related companies need grouping (registered agent or mailing address — inference, must be labelled).

## D-015 · 2026-10-26 · Buyer Radar B2: buyer introduction letters, checked by the rules they were written under

**Decision:**
- From a buyer, GenCut drafts one letter introducing the agent to the company and offering to share opportunities in the ZIP codes and home types it has bought (`buyer-intro-v1`). Same flow as seller letters: one model call plus one retry, deterministic checks, a mail outreach action in state DRAFT, cost in `model_runs`.
- The writer gets the company name, its top three ZIP codes and home types, and the agent's profile. Never addresses, prices, dates, counts, the mailing address or the score.
- Checks: all seller-letter checks, plus no claimed intent, no claimed availability, and nothing about what the company bought or how it was found (letter text only; the strategy, which only the agent sees, may say what it bought). The company's own name is set aside before checking.
- Each campaign's prompt and checks are looked up by its stored `prompt_version` (`draftKind` in core), so an edit is re-checked under the rules the letter was written with, and an unknown version fails clearly instead of being checked by the wrong rules.
- Social posts stay seller-only: they market the agent around a seller's home, and a buyer has no such area.

**Why:** the plan's evidence labels: past purchases are verified, current intent is not, so the letter is an offer and never a claim. Keying rules to the stored version keeps old campaigns stable when a new kind or version is added.

**Revisit if:** buyer letters are sent (counsel review of mailing companies at their tax-mailing address first), or confirmed intent exists (B5 inbound buyers), which would allow a different letter.

## D-016 · 2026-10-26 · Buyer ranking v2: a multi-parcel deed is one purchase

**Found in production (26 Oct, first import):** 1,530 of 11,474 stored purchases (13%) carry DOR qualification code 05, an arm's-length sale of several parcels on one deed, where the roll prints the deed's full price on every parcel ([DOR sale qualification codes](https://floridarevenue.com/property/Documents/salequalcodes_aft01012025.pdf)). They are 206 deeds. Under `buyer-v1` each parcel counted as a purchase with that full price: one homebuilder showed 237 "purchases" that were 45 deeds, and lots showed prices of $3–5 million each. The same names also appeared under two spellings ("D R HORTON INC" / "DR HORTON INC").

**Decision (`buyer-v2`):**
- A purchase is a deed. Code-05 rows of one company with the same sale month and price are one purchase of several parcels; every other row is its own purchase. Purchase counts, the 2-purchase minimum, recency and ZIP/type counts all use deeds.
- Prices on a profile come from single-parcel purchases only. A multi-parcel sale is shown as "N parcels on one deed, $X total", never as a price per home. A company whose purchases are all multi-parcel has no price range.
- Owner keys drop spaces after normalizing, so spacing variants group. Migration 0010 rewrites stored keys the same way, removes untouched buyer opportunities and re-scores every workspace.

**Why:** the profile must state only what the record supports. A per-parcel copy of a bulk price is not what the company paid for that home.

**Revisit if:** the Property Appraiser cross-check shows other codes (03 new construction, 06 cross-county) distort profiles, or homebuilders crowd the list (a "builder" label from use code 000 lots is possible but would be inference).

## D-017 · 2026-10-27 · WhatsApp assistant, slice 1: agents only, Meta Cloud API, read and draft

**Decision:**
- An agent links their own WhatsApp number to their GenCut account with a one-time code made on the Profile page (6 digits, stored hashed, 15 minutes, single use; 5 wrong codes in an hour block the number). Display names are never trusted. One active link per number and per user; linking and unlinking are audited. "STOP" or Unlink on Profile removes the link.
- Provider: Meta's WhatsApp Cloud API directly (no reseller), behind a `ChatSender` interface so another provider or channel can replace it. Webhook POSTs are checked with the app secret's HMAC-SHA256 signature before anything is read; messages are stored once each by WhatsApp message id and answered by a background function that claims them, so retries never double-answer.
- What an agent can do: what is new; best sellers; best buyers; campaigns; details of a numbered item; save or dismiss; draft a letter (the same `startCampaignDraft` / `generateCampaignDraft` as the web, sent back when written). Every action uses the web app's services with a context built from the linked user (`via: 'whatsapp'`), so permissions and tenant checks are identical.
- Understanding: a deterministic parser first. Text it does not know goes to the fast model, which may only answer with one of the parser's commands; its answer is parsed again and numbers must come from the last list. Linking and unlinking are never inferred. Model calls are logged in `model_runs` (`assistant_intent`).
- Not in slice 1: approving or sending anything (the web has no approval yet either), messages to prospects (D-007 stands), notifications GenCut starts on its own (they need approved templates), media.

**Costs:** Meta bills per delivered message. Since 1 Oct 2026, replies inside the 24-hour window are free only for the first 1,000 per business number per month ([Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)). The fast model costs well under a cent per message it reads, and only for messages the parser does not understand.

**Why:** the spec requires one source of truth for web and WhatsApp and an authenticated association, not display names. Keeping slice 1 to reading and drafting keeps every consequential action behind the web app's review until approvals exist.

**Revisit if:** approvals ship on the web (then "approve" over WhatsApp with a confirmation step), notifications are wanted (template approval with Meta), or message volume passes the free tier.

## D-018 · 2026-10-28 · WhatsApp slice 2: conversation, suggestions, letter edits, debriefs (Boardy-style)

**Decision (Paul, 28 Oct: work like Boardy on WhatsApp, change nothing in the web app):**
- Free text is a conversation. The fast model sees the agent's profile and counts, the last list, what is being discussed, the open question and the last 8 messages, and answers with a short reply plus at most one action from a fixed list (`assistant-chat-v1`). The action goes through the same parser and list check as typed text. The reply is dropped if it claims anything was sent, mailed, called or approved, or states a figure not in the context.
- "next" offers the single best seller or buyer not yet offered (alternating), with its reason and "Should I draft…?"; "yes" drafts it, "no" skips it.
- "shorter", "warmer" or "edit: …" rewrites the letter being discussed under the same rules and facts it was written with, checked the same way, and saved through the same edit path as the app (`reviseCampaignLetter`, `revise-v1`).
- "2 replied", "meeting set" or a plain sentence records an outcome through `recordOutcome`, on the item or letter being discussed.
- Session state per number (migration 0013): the open question, the item in focus, and items already suggested.
- Not yet: a daily top-3 message (needs a Meta-approved template), voice notes (needs a speech-to-text provider), WhatsApp calls.

**Why:** Boardy's WhatsApp experience is a conversation that proposes one thing at a time and asks before acting. The fixed action list and reply checks keep that conversation inside what the agent is allowed to do and what the records say.

## D-019 · 2026-10-28 · Fallback if Meta does not approve WhatsApp (planned, not built)

**Decision (Paul, 28 Oct):** stay on WhatsApp through Meta's official Cloud API. Keep a fallback ready on paper, and do not build it unless Meta refuses the business, the number or the templates.

**Ruled out:** unofficial WhatsApp libraries that drive the WhatsApp Web client (Baileys, whatsapp-web.js, whatsmeow, and tools built on them such as Evolution API or Matrix bridges). They sit outside WhatsApp's terms, Meta detects them, and bans attach to the number, sometimes permanently ([summary with WhatsApp policy quotes](https://www.dragapp.com/blog/whatsapp-mcp-server/)). A banned business number would take the agents' channel down with no way back.

**Fallback order, if needed:**
1. Another official route to WhatsApp: a Business Solution Provider (for example Twilio or 360dialog). Same Meta rules, but they help with verification and templates.
2. Telegram: an official, free [Bot API](https://core.telegram.org/bots/api), no template approval, rich buttons. Weaker in the US than WhatsApp, strong with international buyers.
3. A chat inside the GenCut PWA, with web push for "your letter is ready". Needs nothing from anyone.
4. SMS (Twilio), agent-facing only: needs A2P 10DLC registration; prospects stay out (D-007).
5. Open-source inbox: [Chatwoot](https://github.com/chatwoot/chatwoot) (self-hosted) if agents want one inbox across channels; it uses the official APIs.

**Why this is cheap to switch:** the assistant (commands, conversation, replies, session) lives in `packages/core` and `packages/services/src/whatsapp.ts` behind a `ChatSender` interface; only the webhook parser and the sender are WhatsApp-specific. A second channel is a new webhook route and sender, about a day of work.

**Revisit when:** Meta answers the business verification, or rejects a number or template.

## D-020 · 2026-10-28 · Seller–buyer matching v1 (B3), agent-only, computed on read

**Decision:** a buyer matches a seller opportunity when its verified purchases include the home's ZIP code and its kind of home (`match-v1`: ZIP 40–50, kind 25, roll market value inside 80–120% of its single-home prices 15, latest purchase within 12 months of the roll 10). The seller page lists the five best-fitting investors; the buyer page lists the five best-fitting seller opportunities. Both say a match is a fit with past purchases, not a sign of buying, and not permission to contact anyone; only the agent sees them. Matches are computed from the workspace's own records when the page loads, so they are never stale.

**Not yet:** storing matches with a status ("useful / not useful") to measure them, and offering matches over WhatsApp. Both come next if agents use them.

## D-021 · 2026-10-29 · Outreach email, test inboxes only until counsel review

**Decision (Paul, 29 Oct):** campaign letters can be sent as email through Resend. Until counsel reviews live outreach, deploys run in `test_only` mode: messages really send, but only to the team's test inboxes (`GENCUT_EMAIL_TEST_INBOXES`). `live` is a configuration change, made only after review.

**How a message goes out:**
1. The workspace owner turns on contact by email once (`contact` permission, channel `email`). Finding opportunities and writing letters never contacts anyone.
2. The agent enters the recipient and subject; GenCut builds the email from the reviewed letter (`email-v1`) with the advertisement notice, the agent's license and office address, and an unsubscribe link, and saves it as a READY outreach action.
3. The agent approves that exact message (READY → APPROVED, with who and when).
4. The executor runs the compliance gate at send time (permission, suppression list, brokerage name, postal address, unsubscribe link, ad notice, sending mode) and only then sends (APPROVED → EXECUTING → COMPLETED, or FAILED with the reasons). Each step is in the audit log.

**Details:** replies go to the agent's sign-in email (Reply-To); the From name is the agent and brokerage on GenCut's verified sending domain. Unsubscribe links are signed per message, work without sign-in, and add the address to the workspace's suppression list; a one-click `List-Unsubscribe` header is included (RFC 8058). The provider gets the action id as an idempotency key, so a retried send is not delivered twice. An email prepared before the letter was edited cannot be approved; it must be prepared again. A campaign does not email the same address twice. Prospects from public records have no email addresses; the agent supplies one.

**Not yet:** delivery, bounce and open tracking (Resend webhooks), follow-up emails on the campaign's schedule, sending to a buyer's contact found by GenCut. The mailed letter is unchanged and is never sent by GenCut.

## D-022 · 2026-10-29 · Leads tab: the prospecting run as six agents

**Decision (Paul, 29 Oct):** a Leads tab presents discovery as one workflow of six agents (Finder, Researcher, Signal Hunter, Enricher, Qualifier, Prioritizer), with the run's real totals (homes on the county roll, homes in focus, sellers qualified, investors kept, skipped), a feed of the latest leads with their outreach state (shortlisted, saved, in campaign, emailed), a ranked shortlist with one-click drafting and the number of investors that fit each home (match-v1), and the lead sources. Read-only over existing records (`getLeadsOverview`); no new data or scoring.

**Honesty rules on this page:** the Enricher is marked "Next" (GenCut has mailing addresses only; emails come from the agent); social media is listed as a source only with its true status ("Not connected yet" until a social source actually delivers leads). Animations respect reduced motion.

## D-023 · 2026-10-29 · Social leads, step 1: the agent's lead page

**Decision (Paul, 29 Oct):** leads from social media start with a public lead page per agent (`/l/<slug>`), the link that goes in an Instagram or Facebook bio, a post, an ad, or an automatic Instagram DM reply. Visitors say what they want (selling, buying, investing, home value), leave a name and email (phone optional), and tick a consent box whose exact text is stored as a `consents` row (email, `email_marketing`, disclosure shown). The lead (`inbound_leads`, migration 0014) appears at once on the Leads tab with its source, taken from the link's `?src=` (one copy button per network) or the referring site.

**Guards:** no sign-in; a hidden honeypot field; at most 5 submissions per visitor per day (a one-way hash of network address and day, never the address itself) and 200 per page per day; every submission audited. The page promises only a personal reply from the agent.

**Next (same day):** connect an Instagram professional account through Meta's official Instagram API so comments and DMs become leads and get a DM reply linking to this page. Unofficial scraping of groups or other accounts stays ruled out.

## D-024 · 2026-10-29 · Instagram comments as leads (pilot, one account)

**Decision (Paul, 29 Oct):** connect an Instagram professional account through Meta's official Instagram API with Instagram Login. GenCut checks the account's 10 most recent posts for comments containing a keyword (default VALUE, SEND, INFO, HOME, LINK; `INSTAGRAM_KEYWORDS`), keeps only those (migration 0015, `instagram_comments`), and lists them on the Leads tab. The agent clicks **Send link by DM** to send one private reply with the lead-page link (`?src=instagram`); the click is the approval, every reply is audited, and Meta's rules hold (one private reply per comment, within 7 days). The person becomes a full lead, with consent, when they fill in the lead page (D-023).

**Why polling and one account:** real-time comment webhooks need Advanced Access, and other accounts need App Review and business verification. Until then the pilot uses a token generated in the App Dashboard for one account (`INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_WORKSPACE_ID`), and the check runs when the Leads tab opens (at most every 2 minutes, never holding the page more than 6 seconds) or on **Check Instagram now**.

**Next:** "Connect Instagram" through Instagram Business Login per agent, webhooks instead of checks, DMs as well as comments, and token refresh (dashboard tokens last 60 days) once Meta approves the app.

## D-025 · 2026-11-05 · Share anywhere: a share kit, not posting through Meta

**Decision (Paul, 3 Nov):** keep Meta work to WhatsApp; let agents share their content on Instagram and other networks without GenCut publishing for them. The share kit (`share-v1`, `packages/core/src/social/share.ts`) turns the agent's lead page into a caption and a tagged link per network (Instagram, Facebook, WhatsApp, TikTok, LinkedIn, X, text message). On the Leads tab, each network button copies that network's caption and opens the network's own share screen (wa.me, Facebook and LinkedIn sharers, X intent, `sms:`); Instagram and TikTok have no share screen, so the agent pastes the caption and puts the link in the bio or a story link sticker. On a phone, **Share…** opens the phone's share menu. On WhatsApp, `share` (or "post to Instagram", "my link"…) sends how to post, then the caption alone so it can be forwarded as is; if the agent has no lead page yet, it is created (owner only, audited).

**Why:** publishing through Meta's APIs needs extra permissions and, for other agents' accounts, App Review; a share screen needs neither, works for every account and network, and keeps the agent the one who presses Post. Captions are fixed text, not model output, and always end with the agent, the brokerage and the license number (Florida advertising rule). Each link carries `?src=` so every lead shows its network (D-023). Prompts that route WhatsApp messages know the new command: `assistant-chat-v2`, `assistant-intent-v2`.

**Next:** share the Film Crew's image or video with the caption (once `GEMINI_API_KEY` is set), sent as media on WhatsApp so it can be posted straight from the phone.

## D-026 · 2026-11-05 · Public privacy policy and data-deletion page

**Why now:** Meta delivers real WhatsApp messages (even from app admins) only to published apps, and publishing requires a Privacy Policy URL and data-deletion instructions. `/privacy` (public, no sign-in) states only what GenCut does today: the data kept for agents, public-record owners and buyers, lead-page visitors, Instagram commenters and email recipients; the processors (Supabase, Netlify, Anthropic, Resend, Meta); no selling, no advertising use; and how to have data deleted (`/privacy#delete`: email request within 30 days, STOP on WhatsApp, unsubscribe links). The lead page links to it.

**Rule:** update the page with every new kind of data or processor. Counsel review before the commercial launch.

## D-027 · 2026-11-05 · Active buyers (buyer-v3), and why not the county's weekly sales feed

**Decision (Paul, 5 Nov):** mark investor buyers with recent repeat buying. A company is an **active buyer** when it made 2 or more purchases (deeds) within 3 calendar months and the latest of them is within 6 months of the roll's file date. It earns 15 points (reason `active`), a badge on the Buyers list, buyer page, Leads tab and WhatsApp lists, an "Active buyers only" filter and a count on the Buyers tab. The wording is always "recent buying on the records, not a confirmed plan to buy": the records show what a company bought, never what it intends. Profiles keep the streak (`streak`: purchases, from, to); buyers ranked by an older rule are ranked again by the next discovery run. On the 28 Oct 2026 roll, 161 of 856 Miami-Dade companies with 2+ purchases qualify.

**Considered and rejected for now:** Miami-Dade's free weekly "Property Point View" open data (owner, last sale date and price, updated weekly). Measured on 5 Nov 2026 it held 139 sales of any kind since 1 Sept and 26 in October: deeds reach it with the same 2–3 month lag as the state roll GenCut already imports, and it lacks the state's qualification codes (family and related-company transfers). Truly faster data needs the Clerk's daily recorded documents ($110/month), deferred until the budget allows.

**Also:** card lists use one explicit column on phones, so a long company name truncates instead of widening the page.

## D-028 · 2026-11-05 · Who is behind a buying company: the Florida company register

**Decision (Paul, 5 Nov):** show, on each investor buyer, its record in the Florida company register (Division of Corporations, "Sunbiz"): registered name, active or inactive, type, filing date and annual-report years, business and mailing addresses, registered agent, and the officers or managers on file (name and title; a company holding a role is marked as such). WhatsApp buyer details name up to three people on file.

**Source and import:** the Department of State's quarterly corporate file (`doc/quarterly/cor/cordata.zip` on its public SFTP server, about 1.8 GB, 13 million fixed-width records; public login published on its Data Downloads page). `.github/workflows/registry.yml` checks weekly and downloads only when the file is new or a roll import finished since the last run (new buyers). The worker streams the archive and keeps only records whose name matches an owner on stored roll purchases (`company_records`, migration 0016; `company_imports` logs each file). Measured: 2 minutes to download, about 1.5 minutes to scan.

**Matching:** by the same name key Buyer Radar groups owners by. An exact match wins (an active company first). The roll keeps 30 characters of an owner's name; when a name fills them and nothing matches exactly, a company whose registered name starts with it is used only if it is the only active one (or the only one), and the page says so. No match is shown as no match, never guessed.

**Data kept:** officers' own addresses, the registered agent's address and the federal tax number are not read. The page says people on file are officers or managers as filed, not confirmation of who decides on purchases. The privacy policy lists the register as a source.

**Next:** address buyer letters to the person on file ("Attn:"), and group companies that share a manager (one investor behind several LLCs).

## D-029 · 2026-11-05 · The agent's dashboard is the Home screen

**Decision (Paul, 5 Nov):** the dashboard is for GenCut's customers, inside the app, not a page in Claude. Home becomes each agent's dashboard (`getAgentDashboard`), built only from GenCut's own records, scoped to the agent's workspace plus the shared public-record purchases of its county:

- **Six figures**, each opening its tab: seller leads, active investor buyers (of all buyers), letters to review, emails sent, social leads (new), WhatsApp on or off.
- **Do next**, at most four, most useful first: letters waiting for review, new social leads, Instagram comments waiting, the strongest new seller lead, the strongest active buyer, then setup gaps (lead page, WhatsApp).
- **Your market**: company purchases in the agent's ZIP codes by month (18 months to the newest sale on record; months within 3 of the roll are marked as still filling in), the latest 12 months' totals and median price (multi-home deeds left out of the price), and the county's busiest ZIP codes with the agent's own marked.
- Results by score and the agent's settings stay below.

**Why not the Claude dashboard or Claude connectors:** a Claude dashboard runs on the viewer's own Claude connections, so agents could not open it, and connectors such as Acquirepad or Rental Market Data belong to Paul's Claude account (Rental Market Data also allows 50 lookups a month and has no Miami rents). Market data from outside GenCut joins the agent dashboard only through GenCut's own data imports or API accounts.

## D-030 · 2026-11-09 · Buyer letters addressed to the person on the register record

**Decision (Paul, 9 Nov):** when a buying company matches the Florida company register exactly and is active there, its letter is addressed to the person on file: managers first, then members, then presidents and directors, people only (never a company holding a role), in filed order within a title. The model is given `company.contact` ("Jane Doe") and `company.contact_title` ("Manager"), greets them by full name, and never says where the name came from; a letter whose greeting lacks the contact's last name is flagged (`greeting`) for review. Prompt version `buyer-intro-v2`.

**Names:** the register's 42-character officer name holds last name (20), first name (14), middle initial and suffix in fixed slots (13,285 of 13,424 people on the matched records fit them). Names are shown in normal case ("Jane A Doe", "McKay"). A name typed freely outside the slots is shown as filed and never used as a contact, since its first and last names cannot be told apart.

**Mail to:** a company campaign shows a "Mail to" block with a Copy button: the company, an "Attn: Jane Doe, Manager" line, and the register's mailing address when the match is exact and the company active; otherwise no Attn line and the tax roll's mailing address. A shortened-name match, an inactive company or no match keeps the letter addressed to the company team, as before.

## D-031 · 2026-11-09 · Prompt changes never strand stored campaigns; a retry is written under current rules

**What happened:** D-030 renamed the buyer letter rules `buyer-intro-v2`. A buyer letter stored under `buyer-intro-v1` that had failed on 29 Oct could no longer be retried ("which GenCut no longer supports"), and the one v1 letter in review could not be edited or rewritten and was shown as a seller letter.

**Decision:** retired versions map to the kind that now reads them (`RETIRED_VERSIONS`); `buyer-intro-v1` maps to `buyer-intro-v2`, whose only addition, the greeting rule, applies only when `company.contact` is a fact, which v1 campaigns never have. "Try again" on a failed draft re-plans it from its opportunity under the current version, the agent's current profile and the register as stored now (so a newly found contact is used); a failed draft has no letter to keep. AGENTS.md now says how to bump a campaign prompt version.

## D-032 · 2026-11-09 · The home-type label is not a count

**What happened:** the retried Barboza letter failed twice with "The letter must not count the homes the company owns or bought." The writer is given the county's home-type label as a fact ("multifamily, under 10 units"), and the count check (a number or "several" before homes, units, properties…) rejected "10 units" in it. Any buyer of small multifamily buildings would fail the same way.

**Decision:** before the count check, the home-type labels given as facts are set aside, as the company's own name already is. A count written next to them ("you hold 3 homes") is still caught. Only the check changed, so the prompt version stays `buyer-intro-v2`.

## D-033 · 2026-11-09 · The contact's title is never attached to the agent

**What happened:** the first letter to a named contact (Barboza Investment Group) read "I am writing to introduce myself to you as President of Barboza Investment Group Corp.", which reads as if the agent were the President.

**Decision:** prompt `buyer-intro-v3` tells the writer the contact's title is theirs: attach it to them ("in your role as President"), never to a sentence about the agent. A check (`readsAsAgentsTitle`) flags a sentence about the agent ("I am…", "introduce myself") that carries the title after "as", unless it is explicitly theirs ("your role / capacity / position"); the draft is retried with the problem named. `buyer-intro-v1` and `-v2` map to v3 (`RETIRED_VERSIONS`): v3 only tightens wording.

## D-034 · 2026-11-18 · Sign-in links work on any device; auth email goes through Resend

**What happened:** a new user asked for a sign-in link and opened it on an iPhone; it failed twice. The project still used Supabase's default email, whose link is a PKCE code that only the browser that asked for it can complete. GenCut's `/auth/confirm` already accepted token-hash links, but the templates were never switched, and on Supabase's built-in sender they cannot be edited.

**Decision (Paul, 18 Nov):** GenCut Dev sends auth email through Resend SMTP from `noreply@mail.gencut.ai` (the domain already verified for outreach), and the Magic link and Confirm sign up templates link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/home`. Verified: a link requested on a laptop signed in on a phone. The sign-in page no longer says to open the link in the same browser. Setup steps are in docs/development.md. The SMTP username must be `resend` in lowercase; a capitalised one fails every send with "unexpected_failure".

## D-035 · 2026-11-19 · Beta readiness: letters that can be answered, buyers ranked by where they buy

**How found:** a test agent ("Beta Tester", ZIP 33156 and 33143) signed up and went through the product in a real browser on 19 Nov: sign-in, onboarding, discovery (12 minutes; 22,928 homes, 609 qualified, 100 shown; 200 buyers), an opportunity, a campaign draft.

**Findings and decisions**
- **Letters gave no way to reply.** The profile had no phone, and neither the phone nor the email reached the writer. Profiles now have a phone (migration 0017). Letters get `agent.phone` and the sign-in email of the agent who starts the draft as `agent.email`, and the signature must carry at least one (`missing_contact`), but only when those facts are present, so older campaigns stay editable. The phone in any format is not treated as an ungrounded figure. Home suggests "Add your phone number" when it is missing.
- **Letters gave no reason to reply** and worked against themselves ("My own focus is family homes…" to a condo owner; "a distinctive home, I'd enjoy learning more about it"). Prompt `campaign-draft-v2`:
  - one specific, low-pressure offer (a free estimate of what the home could sell for, or a summary of recent sales nearby) and how to reach the agent;
  - the specialty only when it fits the property;
  - no remarks about the home being unusual.
  - It gets a new fact, `market.recent_sales`: qualified sales of the same kind of home in the owner's ZIP code in the 12 months ending with the newest sale, from the whole stored roll. It leaves out multi-parcel deeds and the owner's own parcel, needs at least 5 sales, and reads e.g. "6 condominium sales in ZIP 33156 from Aug 2025 to Jul 2026, median price $415,000".
  - Buyer letters (`buyer-intro-v4`) get the same contact details and rule.
  - v1 and buyer v3 map forward (`RETIRED_VERSIONS`).
- **Buyers were ranked by volume, not by where they buy.** Homebuilders, a hospital and companies that never bought in the agent's ZIP codes scored 95, above local buyers. `buyer-v4` scoring:
  - buying in the agent's ZIP codes 25, +10 when it is half or more of the company's purchases;
  - volume 20/25/30, recency 15/8, active streak 10, type 10, price 5.
  - A company that never bought there tops out at 70.
- **A 2020 condo scored as long-held** (+10, "assessed at 39% of market value"). `seller-v4`: no tenure points from the assessment gap for homes built in the last 10 years.
- **Seller scoring now re-runs when its version changes**, as buyer scoring already did, so new rules reach existing workspaces on the next run.
- **The landing page promised a video** the product does not make. It now describes what GenCut delivers today: buyers as well as sellers, and a social post with a neighborhood picture. The footer links Privacy instead of showing "Database reachable".
- **The Leads shortlist** said "Every lead here already has a campaign" before any leads existed. It now explains that the shortlist appears after the first run.

**Open:** the Film Crew needs `GEMINI_API_KEY` on Netlify; without it every campaign shows "not set up on this site yet".

## D-036 · 2026-11-22 · Continue with Google, and a code to type from the sign-in email

**Why:** in GenCut Famous, both of the first two real outside sign-ups stalled at the email step: one link expired, and one email was never opened. Two Google sign-ups went straight through. Properties has the same email-only sign-in. Work mail scanners can also use up a one-time link before the person clicks it.

**Decision:**
- **"Continue with Google"** is on the sign-in page only when `GENCUT_GOOGLE_SIGNIN=on`, after the Google provider is enabled in this Supabase project (GenCut Dev). Without that order, the button would return "provider is not enabled".
  - A server action calls `signInWithOAuth` with `skipBrowserRedirect`, and returns to `/auth/confirm?via=google`.
  - The PKCE verifier stays in the same browser, so the existing code exchange completes it.
  - A failure with `via=google` shows its own message.
  - `/api/health` reports `googleSignIn`. Google Cloud has a project of its own ("GenCut Properties"), so the consent screen names this app, with no logo so it can be published at once.
- **The sign-in email also carries its code (`{{ .Token }}`).** The "Check your inbox" screen has a code box (`verifyOtp` with type `email`), plus "Send a new email", "Use a different email" and a check-your-spam hint.
  - Links and codes last 24 hours (Email OTP expiration 86400).
- Email sign-in stays as the fallback. There's no invite or referral state to carry through sign-up in this app.

## D-037 · 2026-12-02 · A save button agents can tap, and a shorter first run

**Why:** on 2 Dec, three of the five outside agents had signed in and never saved the setup form, and a fourth had found nothing since October. Checking on a 390 × 844 phone screen showed why the first three stalled:
- The form's save bar was fixed to the bottom of the screen, under the tab bar (`z-10`). Only a sliver showed, and a tap hit "Buyers". The Profile page shares the form, so edits on a phone could not be saved either.
- The form asked twelve questions, the ZIP codes from memory, and had no property type ticked, so a first save failed.
- The fourth agent saved P.O.-box ZIP codes (33002–33005, 33299) in October, before ZIP codes were checked on save (no homes on the roll, so discovery found nothing).

**Decision:**
- The save bar is `sticky`, 4 rem plus the safe area above the bottom of the screen, `z-20`: above the tab bar on phones, in the flow on wider screens.
- **First run (`ProfileForm quick`)** asks only name, brokerage, phone, market, ZIP codes and property types; single-family, condos and townhouses start ticked. License number, specialty, office address and price range wait for Profile. The button reads "Find my first leads".
- **ZIP codes show their homes as they are typed** (`homesInZips`, `checkZipsAction`): the count on the county roll, "no homes (P.O. boxes?)", or the market the ZIP is in. Reads county-wide counts only. Saving still runs `zipsWithoutHomes`.
- **Home flags saved ZIP codes with no homes** and links to Profile; when none of them has homes, the "Reading public records" panel is hidden, since it would never finish.
- First motion utilities in `globals.css`: `press`, `chip-in`, `glow-attention`; the existing reduced-motion rule turns them off.

## D-038 · 2026-12-03 · Motion: presses, glows and screens that settle in

**Why:** Paul asked for sleek, subtle animation: features that respond when pressed, and glow in the places that matter. The phone tab bar also never showed which screen was open.

**Decision:**
- **One shared set of rules in `globals.css`, not per-component code**, so every current and future button, link-button and card behaves the same. All of it sits inside `@media (prefers-reduced-motion: no-preference)`: a device set to reduce motion gets no animation, press or glow (checked with Playwright's `reduced_motion`).
  - Buttons and link-buttons scale to 97% while pressed. Link cards (`a.rounded-panel`) lift 2 px on hover and settle when pressed.
  - Teal primary actions glow on hover and keyboard focus.
  - "Approve and send" breathes (`glow-primary`): it is the one control that sends something.
  - Each screen's top-level sections rise in, 60 ms apart; score rings fill from empty.
- **The tab bar marks the current tab** (`nav-links.tsx`, `usePathname`). On phones a glowing teal marker slides to it; on wider screens the header link gets an underline. Sub-pages count as their section (an opportunity page is under Sellers). Links carry `aria-current="page"`.
- No animation library: CSS only, so nothing is added to the bundle.

## D-039 · 2026-12-11 · New light UI: icon navigation, desktop sidebar, chat entry

**Why:** Paul approved new mockups (light mode only; night mode is deferred). The six tabs were text-only on phones and a header row on desktop.

**Decision:**
- **Navigation** (`nav-icons.tsx`, `nav-links.tsx`, `layout.tsx`): one set of six icons (Home, Leads, Sellers, Buyers, Campaigns, Profile), 24 px grid, 1.8 stroke, round caps. Phones get the icon-over-label tab bar with the current tab on a soft teal pill; from `md` (768 px) up there is a fixed 15 rem sidebar with the GenCut mark, the same links, and the workspace name with Sign out. The "Opportunities" link is now labeled Sellers everywhere, as on the phone.
- **Chat entry** (`ask-gencut.tsx`): the assistant lives in WhatsApp; the web has no chat backend, so the entry is a link, never an input. A centered prompt bar on desktop and a small ribbon above the tab bar on phones. A linked agent opens the GenCut WhatsApp chat; everyone else goes to Profile's WhatsApp section. A web chat is a later milestone and must use the same services as the WhatsApp assistant.
- `--color-paper` is now white (the mockups' background). Light only: no dark theme tokens yet.
- The tab marker and header underline motion from D-038 are replaced by a color transition on the pill (`nav-pill`); still inside the reduced-motion rule.

## D-040 · 2026-12-24 · Ownership length from the county's transfer dates (`seller-v5`)

**Why:** a review of the live leads found that the strongest seller signal never fired. "Long held" (+30) needs two
yearly rolls; the state publishes one, and 0 of 42,656 stored homes had a second. Every seller lead therefore scored
55, 60 or 65, and which 100 of 602 qualifying homes an agent saw was mostly decided by a tie-break.

**Decision:**
- Read the latest recorded transfer (folio, date, price; never owner names) from Miami-Dade's free weekly parcel layer
  when a ZIP is imported. Measured 24 Dec 2026: 41,844 of 42,354 homes in three ZIP codes (99%) have a date. The layer was
  rejected on 5 Nov as a source of *fresh sales*; its lag does not matter for ownership length.
- A date replaces the assessment gap: 10+ years +30, 5+ years +15. A transfer without a sale price counts as a minimum,
  and only from five years. A sale newer than the roll counts against the home (-30). The gap remains the fallback.
- **No extra points beyond ten years.** Very long ownership goes with an owner's age, which must not steer ranking.
- The layer is optional: if it cannot be read, the import finishes and the ZIP is read again after six hours.
- `PARCEL_IMPORT_VERSION` 3 re-imports covered ZIPs and `seller-v5` re-scores every workspace on the next run.

**Not shown:** that these homes sell more often. The weights are still a heuristic. The state supplies past rolls on
request; scoring an old roll and checking which homes then sold is the test to run next.

**Revisit if:** that back-test disagrees with the weights, counsel objects to ownership length as a signal, or the county
changes the layer or its terms.

## D-041 · 2026-12-24 · Faster loading: awake server, instant frame, static landing page

**Why:** Paul asked for the web app to load much faster. Netlify's request log for 24 Dec showed most pages take 0.05 to
0.7 s on a running server, but 6.0 to 6.7 s for the first page after a quiet spell, and about 3 s for tabs loaded
together right after it. The host stops an idle server; the public landing page needed that server too, and even checked
the database. No screen showed anything until its last query finished.

**Decision:**
- **Landing page is static** (served from the CDN). `proxy.ts` now sends signed-in agents to `/home`, finishes sign-ins that
  land on the site address, and asks signed-out visitors to sign in (`lib/entry-redirect.ts`). These redirects only save a
  wait: every page still verifies the session itself with `requireSession`.
- **The app frame waits for nothing.** The layout shows no data of its own except the workspace name and chat link, which
  stream in. `(app)/loading.tsx` shows plain shapes, never placeholder figures, while a screen is prepared.
- **Keep-warm** (`functions-src/keep-warm.mts`, scheduled in `netlify.toml`): two calls to `/api/warm` every five minutes,
  7 am to midnight Miami time, published site only. About 18,000 function calls a month. It cannot cover a sudden crowd or
  the first page straight after a deploy.
- **Smaller server bundle:** 63 MB to 25 MB, by leaving out Next's image optimizer. Adding `next/image` with optimization
  means removing `outputFileTracingExcludes`.
- **Fewer waits on the database:** `ensureWorkspace` is one read for a known user (it was a five-step write transaction on
  every request); the dashboard's independent reads run together; membership checks run beside the read they guard, and a
  failed check still rejects before anything is returned.
- **Tabs are kept for 30 seconds** in the browser (`staleTimes.dynamic`). A server action that changes data must call
  `revalidatePath`, which clears that copy. Changes made elsewhere (WhatsApp, the worker) can show up to 30 s late.
- The Instagram check on the Leads tab runs after the page is sent; it could hold the page for 6 s. New comments show the
  next time the tab loads.

**Measured** locally on a production build with 10 ms added each way to the database: Home 0.69 s to 0.41 s, Sellers 0.46 s to
0.29 s, Campaigns 0.26 s to 0.13 s; response to a tab tap 0.3 to 0.76 s down to about 0.1 s or less.

**Revisit if:** the request log still shows multi-second first pages (then consider a host with an always-on server), or
keep-warm uses a noticeable share of the Netlify plan.
