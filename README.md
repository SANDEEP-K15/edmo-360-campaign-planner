# EDMO 360 Campaign Planner

Turns an event brief into approved, ready-to-launch campaigns for the fictional **Connected University**. A marketing user fills in a brief, adjusts the recommended channels and budgets, reviews the drafted copy, and launches (simulated). The server blocks non-compliant copy, unapproved launches and the wrong role.

All people, programs and addresses are fictional (`example.edu`).

- **Live demo:** https://edmo-360-campaign-planner-nine.vercel.app
- **Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS 4, Zod, Vitest, Postgres or a JSON file

## Setup

Needs Node.js 22.12 or newer. No database, key or `.env` file is needed.

```bash
git clone https://github.com/SANDEEP-K15/edmo-360-campaign-planner.git edmo-360-campaign-planner
cd edmo-360-campaign-planner
npm install
npm run dev
```

Open http://localhost:3000 and choose a user. **Fill with an example** on the brief form is the fastest way in.

| Task | Command |
| --- | --- |
| Run all tests | `npm test` |
| Check types | `npm run typecheck` |
| Production build | `npm run build` |
| Production server | `npm start` (set `SESSION_SECRET` first) |

## A five-minute tour

1. Sign in as **Maya Chen (Marketing)**, choose **New campaign**, then **Fill with an example**.
2. Raise a budget. The estimate and total are recalculated by the server, and going over budget blocks approval.
3. Approve the plan. Edit the Google ad's headline to `Guaranteed admission to our Online MBA`. Both the length and the claim are flagged, and approval is blocked.
4. Edit the registration form and remove the email consent. Approval is blocked.
5. **Regenerate** both, approve everything, and launch from the confirmation dialog.
6. Open the **Audit log**.
7. Switch to **Priya Nair (Admissions advisor)**. The planner disappears, and every API route returns 403.
8. As Maya, open **Plan by chat** and type `Plan a webinar for the Online MBA on Jan 14 with $4,000`.

## Architecture

```
 Browser   pages + components/            chat panel
              |                               |  proposes, then on Confirm
              |  fetch /api/...               |  calls the same endpoints
 -------------v-------------------------------v---------------------------
 Server    app/api/**/route.ts
              |  plannerRoute(): session -> role (401/403) -> Zod body
              v
           CampaignService            every stage gate, check and audit entry
              |            |                      |
              v            v                      v
         lib/domain    lib/checks          CampaignGenerator
         recommend,    limits, claims,       |- TemplateGenerator (default, offline)
         totals,       consent               '- LLMGenerator (needs a key,
         blockers                                 falls back to templates)
              |
              v
         CampaignRepository
           |- FileRepository       data/db.json (local default)
           '- PostgresRepository   when DATABASE_URL is set
```

| Folder | What is in it |
| --- | --- |
| `lib/domain/` | Types, Zod schemas, channel configuration, recommendation rules, plan totals and blockers |
| `lib/checks/` | The compliance checks, as pure functions |
| `lib/generators/` | The text generation interface and its two implementations |
| `lib/storage/` | The repository interface and its two adapters |
| `lib/services/` | The workflow. Start reading at `campaign-service.ts` |
| `lib/auth/`, `lib/http/` | Signed session, and the wrapper around every planner route |
| `lib/chat/` | Plain-language parser and replies |
| `app/`, `components/` | API routes, pages and UI |

### API

Every route except `session` needs the marketing role.

| Method and path | Purpose |
| --- | --- |
| `POST /api/session` | Choose a user |
| `GET, POST /api/campaigns` | List, or create from a brief |
| `GET /api/campaigns/:id` | Read one |
| `PUT /api/campaigns/:id/brief` | Edit the brief and recommend again |
| `PATCH /api/campaigns/:id/options/:optionId` | Change a budget or selection |
| `POST /api/campaigns/:id/approve-plan` | Approve the plan and draft the assets |
| `PATCH /api/campaigns/:id/assets/:assetId` | Edit an asset |
| `POST /api/campaigns/:id/assets/:assetId/regenerate` | Draft it again |
| `POST /api/campaigns/:id/assets/:assetId/approve` | Approve it, if it passes the checks |
| `POST /api/campaigns/:id/launch` | Launch, with `confirm: true` |
| `GET /api/audit` | Audit log, optionally `?campaignId=` |
| `POST /api/chat` | Turn a message into a proposal. Changes nothing |

Refusals: `400` invalid input, `401` no session, `403` wrong role, `409` wrong stage or out-of-date view, `422` blocked by a gate or check.

## Data model

```
Campaign                                    AuditEntry (append-only)
  id, version, status                         id, at
  brief    { eventType, program, title,       actor  { id, name, email, role }
             startsAt, timezone, audience,    action (campaign.created, brief.edited,
             registrationGoal, paidBudget }           option.edited, plan.approved,
  options  [{ channel, audience, rationale,           asset.edited, asset.regenerated,
             budget, costPerRegistration,             asset.approved, campaign.launched)
             estimatedRegistrations,          campaignId, campaignTitle
             selected }]                      target { type, id, label }
  assets   [{ name, content, status,          metadata (old and new values)
             revision, variant, generatedBy,
             approvedBy, approvedAt }]
  launch   { launchedAt, launchedBy, items }

status: planning -> drafting -> launched
```

A campaign is always read and changed as a whole, so it is stored as one document: a JSON object in the file store, a `jsonb` row in Postgres. The audit log is a separate table.

## Key decisions

**The server decides and the UI explains.** All gates are in `CampaignService`. The API returns the reasons something is blocked, and the UI displays those. The editor runs the same `runChecks` function for live feedback, so the two cannot disagree.

**Role checks cannot be forgotten.** `plannerRoute` checks the role before it reads the body or loads data. A test finds every route file under `app/api` and asserts 401 and 403, so a new unprotected route fails the tests. The cookie holds a signed user id and no role; the role is looked up on the server.

**A bad draft can be saved but not approved.** Blocking the save would lose people's work. Any edit or regenerate withdraws an earlier approval.

**You approve what you saw.** Approve requests carry the asset's `revision` or the campaign's `version`. If it changed in the meantime, the server answers 409 rather than approving unseen copy.

**No unlogged changes.** The repository has one write method, which saves a campaign and its audit entries together. In Postgres it is a single SQL statement. Two people saving at once are detected by version, and the change is retried against fresh data.

**One interface for text.** The workflow only knows `CampaignGenerator`. The LLM's output goes through the same checks as a person's. If it fails them, or the call fails, the template is used and the card says so. The model never controls which fields a form has, so it cannot drop the consent field.

**The recommendation rationale is not generated text.** It explains a fixed rule, so it lives beside that rule in `lib/domain/recommend.ts`.

**Missing the goal warns; going over budget blocks.** A shortfall is a judgement for the marketer. The brief's budget is a limit.

**Chat has no powers of its own.** `/api/chat` only returns proposals. Confirm calls the normal endpoints, one confirmation per approval.

## Rules and research

Everything here is configuration, in [`channels.ts`](lib/domain/channels.ts) and [`prohibited-claims.ts`](lib/checks/prohibited-claims.ts).

| Channel | Character limits | Cost per registration |
| --- | --- | --- |
| Google Search | headline 30, description 90 | $55 |
| LinkedIn | intro 150, headline 70 | $64 |
| Meta | primary text 125, headline 40 | $32 |
| Retargeting | headline 30, description 90 | $24 |
| Organic Social | post 280 | $15 |
| Email | subject 60, preview 90, body 1,500 | $8 |

- **Limits.** Google's are [hard platform limits](https://support.google.com/google-ads/answer/7684791). LinkedIn's are its [recommended lengths before truncation](https://www.linkedin.com/help/lms/answer/a426534). Meta's are the commonly recommended lengths, which I did not confirm against Meta's own documentation. The rest are house rules.
- **Costs are planning assumptions, not benchmarks.** I found no published cost per *event registration* for higher education. The nearest figure is [UPCEA's cost per inquiry](https://upcea.edu/understanding-cost-per-inquiry-in-higher-education-marketing/), about $140 on average. A free event asks for less commitment than an inquiry, so these are set lower. Replace them with real results.
- **Small budgets.** A paid channel whose share would not cover one registration starts unselected at $0, with the reason shown. The user can still add it.
- **Consent.** The form's consent field must mention email and have the person agree to it. "I do not want email" does not count.
- **Claims.** US rules on misrepresentation ([34 CFR 668 Subpart F](https://www.ecfr.gov/current/title-34/subtitle-B/chapter-VI/part-668/subpart-F)) cover how a school describes its programs and its graduates' employability. Honest wording such as "Admission is not guaranteed" is allowed.

**Known limits.** The claim check matches patterns: it can miss an unusual paraphrase, or a claim split across two fields, so human approval still matters. The role picker is a demo, not authentication.

## Tests

`npm test` covers the checks, gates, role access on every route, the full flow over the API handlers, the audit log, recommendations, both generators, both storage adapters and the chat parser. The template test tries every program, event type, asset and variant. The Postgres adapter runs its production SQL against [PGlite](https://pglite.dev), which is Postgres in WebAssembly. No test uses the network.

## Deploy to Vercel

1. Push the repository to GitHub, then link it:
   ```bash
   npx vercel link
   ```
2. In the Vercel dashboard, open **Storage** and add **Neon Postgres** to the project. This sets `DATABASE_URL`. Tables are created on the first request.
3. Add a session secret of at least 16 random characters:
   ```bash
   npx vercel env add SESSION_SECRET production
   ```
4. Deploy:
   ```bash
   npx vercel --prod
   ```

Vercel's disk is not persistent, so the app refuses to start its file store there and asks for `DATABASE_URL`, rather than losing data silently.

**Optional AI drafting.** Set `ANTHROPIC_API_KEY` in Vercel or `.env.local`. Without it, the app makes no external calls. `LLM_MODEL` overrides the default, `claude-opus-5-6`. Keys are read only from the environment, and `.env*` files are git-ignored.

## What I would build next

1. Single sign-on, with roles from the identity provider.
2. Estimates that learn from actual registrations.
3. A second approver for high budgets, and comments on drafts.
4. Reopening an approved plan to add or remove a channel.
5. A model-based second opinion on claims, alongside the fixed rules.
6. Real ad platform connections behind a `LaunchProvider` interface.

## How AI tools were used

- **Tools:** Claude Code (Claude Opus 5.6). The detailed build prompt it worked from was also written with AI help, based on the assignment.
- **What AI did:** Claude Code wrote the code, the tests and this README. It also created the commits, set up the Vercel project and Neon database, and deployed the app.
- **What the prompt set:** Next.js, TypeScript, Tailwind, Zod and Vitest; a replaceable storage layer; one generator interface with an offline template default and an optional LLM; and roles, checks and launch gates enforced on the server.
- **What Claude Code chose within that:** the cost-per-registration figures, the copy limits beyond the Google ones, the wording of the claim rules, and the version checks that reject out-of-date approvals.
- **How it was checked:** I read the main code and used the live app. Claude Code ran the automated tests and an end-to-end run against the live site.
- **What the review changed:** I asked for a second check of everything against the assignment. It found that the claim check missed plain promises such as "We promise you admission", along with gaps in the consent wording, hidden characters and very small budgets. I had all four fixed, with tests.
