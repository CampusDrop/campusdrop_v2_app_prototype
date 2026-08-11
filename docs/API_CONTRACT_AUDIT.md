# API contract audit — fixture/localStorage prototype

**Scope.** Documentation-only audit of the routed prototype as of client `f4ef1c5`, against backend source of truth `56d6396` (`openapi.yaml` and the three Korean contract notes supplied with this task). No runtime behavior is changed here.

## Delivery and Git flow

- The repository has `main` locally and at `origin/main`; neither local refs nor `origin` exposes `develop`.
- Use the existing trunk-based variant of Git Flow: branch `codex/<focused-change>` from current `main`, merge/review back into `main`, and do not invent a `develop` branch for this small prototype.
- This audit is on `codex/api-contract-audit`. The next implementation should be separately scoped (for example `codex/api-adapter-foundation`) and should not mix visual work with contract adoption.

## Audit result

`DemoProvider` persists the whole demo model under `campusdrop-demo-v1`; static fixtures live in `lib/prototype/data.ts` and `lib/prototype/artifacts.ts`. This is appropriate only for a no-network demo. It is not a cache: it contains mutable identity, verification, entitlement-like, completion, XP, coupon, and community state that must become server-authoritative.

The router currently blocks every post-auth screen before verification. The API permits authenticated but unverified users to read `/me/home` and `/me/overview` summaries (`schoolVerified=false`). Integration must retain a verification CTA, but must not incorrectly turn those two reads into a 403-only experience.

## Routed screen and fixture mapping

The **Current fixture / local mutation** column identifies state that must stop being an authority; it is not a request to refactor it in this change.

| Area and routes | Current fixture / local mutation | Contract mapping | Key alignment or gap |
| --- | --- | --- | --- |
| Home `/home` | `themes`, `expeditions`, calculated rankings, `nickname/level/xp/coupon/dailyChest*` | `GET /api/v1/me/home?locale={locale}` | Use `viewer`, safe `dailyExploration` progress only, themed arrays, compatible expeditions, and private coupon summary. Do not render a place, clue, quiz, marker, or area label from home. |
| Themes `/themes` | `themes`; filters `전체/지금 가능/심야/완료` | `GET /api/v1/themes?locale=&availability=&category=&sort=&completed=` | Map `now available` to `availability=AVAILABLE`; `completed` is the authenticated completion filter. “심야” has no direct API filter: derive only from returned `availability.displaySchedule`, or add a product/API filter later. |
| Theme detail `/themes/:id` | local theme description, fixed route preview, `likedThemeIds` | `GET /api/v1/themes/{themeId}?locale=`, `PUT .../like`, `PUT .../bookmark` | Detail is marketing-only. Replace exact route/place preview with permitted coarse `itinerary`; never expect mission, asset, answer, or location data. Like/bookmark payload is `{enabled}` and is idempotent. |
| Reviews `/themes/:id/reviews`, `/new` | `themeReviews`, `state.reviews`, client completion gate | `GET/POST /api/v1/community/themes/{themeId}/reviews` | Server protects spoilers and enforces completion/single-review policy. The prototype’s 300-char client limit is stricter than the API’s 2,000; choose one product limit deliberately. `409` covers duplicate/non-completed submission. |
| Daily `/expeditions`, `/daily`, `/daily/hunt`, `/daily/quiz`, `/daily/result` | `chestLocations`, fixed answer, `dailyChest*`, artifact IDs, client coordinates | `GET /api/v1/me/daily-exploration?locale=`, then `POST /daily-artifacts/runs → /arrival-verifications → /quiz-attempts → /discoveries` | The route alias `/expeditions` currently renders Daily. Fetch a nullable active route; locked targets must not show the fixture’s place names, clues, map labels, or answer. Arrival receives raw coordinates only in the request and never persists/returns them. Quiz sends returned `optionId`, never a client-known correct answer. |
| Expeditions `/expeditions/teams`, `/:id`, `/new`, `/:id/invite`, `/:id/chat`, `/:id/meetup` | `expeditions`, `teamMembers`, `joined`, license gate, fixed invite/chat/meetup data | `GET/POST /api/v1/expeditions`, `GET /api/v1/expeditions/{id}`, `POST .../{id}/join`, `POST /game-sessions`; chat/presence through `/ws` | Join has **no body**; eligibility comes only from stored traits/locales. Use `hasJoined`, `canJoin`, `joinBlockedReason`, safe member previews, `memberCount/maxMembers`, and `scheduledState`. API has no invitation or meetup CRUD in this contract; keep those demo-only until a contract exists. |
| Community `/community`, `/community/general`, `/community/themes/:id` | `communityPosts`, local completion gate, client-only like/comment notices | `GET /community/boards`, `/theme-rooms?locale=`, `/boards/{id}/posts`, `/posts/{id}`, `/comments`; post, lounge post, reaction, report endpoints | Theme rooms are server-access controlled (`LOCKED` versus `AVAILABLE`); the client must not infer availability from one `completed` Boolean. General short composer maps to `POST .../lounge-posts` (body 1–220); full posts require title/body. UGC remains in `contentLocale`; never auto-translate it. |
| MY `/my`, `/my/completed`, `/my/level`, `/my/artifacts` | `nickname`, hard-coded profile tags/records/XP history, `artifactIds` | `GET /me/overview?locale=`, `/me/level?locale=&historyLimit=`, `/me/artifacts?locale=&seasonKey=` | Overview supplies viewer, interests, hobbies, completed themes, friend count, coupons, and artifact summaries. Artifact names/descriptions remain hidden (`null`) until discovered; do not turn locked records into fixture copy. |
| MY support `/friends`, `/friends/requests`, `/friends/scan`, `/settings`, `/report`, `/my/license` | local friends, QR URI, language/notification/licence toggles, local report | `/friends`, `/friends/qr`, `/friends/qr/confirm`; `/me/language`; `/me/notification-preferences`; `/community/reports`; `/me/entitlements` | QR friendship is one-time-token creation/confirmation, not a client-parsed profile URI. API persists notification choices only; OS permissions stay device-local. The contract exposes entitlements but not the prototype’s purchasable “license” UI or friend-request list, so those need product/API decisions before implementation. |
| Rewards `/rewards`, `/rewards/:id` | one global `coupon` enum; generated display QR; direct local `used` mutation | `GET /me/coupons`, `GET /me/coupons/{grantId}`, `POST /coupon-redemption-intents`, `POST /coupon-redemption-intents/redeem` | Coupon lists contain only the caller’s grants and never PIN/catalog code. Correct flow is scan opaque cafe QR → short-lived intent → choose AVAILABLE grant → show PIN only from detail → redeem `{intentToken, grantId, pin}`. Do not generate a customer QR, persist intent/PIN, or call deprecated `POST /coupons/{code}/redemptions` (`410`). |
| Onboarding/auth/verification `/`, `/onboarding/*`, `/auth`, `/verification/*`, `/profile/*` | local auth provider, `verified`, profile, interest/hobby arrays | dev only: `/auth/dev-login`; `/auth/refresh`; school email request/confirm; `/me/profile`; `/me/language`; `/me/interests`; `/me/hobbies`; student-auth presign | Email verification maps directly. Image verification cannot be represented by a boolean: obtain an upload presign, upload, then wait for verification workflow/status. Profile update is limited to display name, bio, avatar URL; current gender field has no listed player endpoint. |
| Game `/play/:session`, `/location`, `/ar`, `/team-clue`, `/quiz`, `/result` | fixed puzzle text, client success transitions, `completeGame()` grants XP/coupon | `/game-sessions`, session snapshot, commands/sync, locks, marker rewards | Server commands are authoritative and idempotent; `Idempotency-Key` equals `clientEventId`. Do not ship fixed answers, location labels, raw GPS, client `result=true`, or locally grant completion/XP/coupons. A session locale is immutable. |

## Safe client-state rules

1. Treat API envelopes (`success`, `data`, `error`, `timestamp`, `traceId`) as the only authority for identity, school verification, profile, interests/hobbies, completion, XP/level, artifacts, expedition membership, coupons, and community writes. Store an access/refresh token only in an appropriate protected auth store; never in the demo localStorage key.
2. A cache may hold public theme cards and rendered, non-sensitive server responses with expiry/invalidations. It must never hold PIN, `pinLast4`, redemption intent, QR payload, raw coordinates, target/answer/mechanic data, verification evidence, presigned URLs, or server-private IDs that the response intentionally omits.
3. Mutate only after authorization. Optimistic UI is safe for idempotent like/bookmark/reaction with rollback and refetch; post/review/join/daily discovery/coupon redemption/game commands must reconcile against the returned authority before committing UI state.
4. Generate a fresh client idempotency value per logical retryable action. Reuse it for retry/replay only: daily run/attempt/discovery, game command/sync, and other endpoints that explicitly request it. FIFO-sync no more than 50 game events.
5. Honor redaction and access state literally: `null` daily fields stay hidden; spoiler-protected bodies stay hidden; `LOCKED` theme rooms are cards only; `canJoin=false` disables join and renders `joinBlockedReason`; coupon PIN disappears immediately when the returned grant is no longer `AVAILABLE`.
6. Invalidate/reload dependent aggregates after a successful mutation: home and overview after daily, completion, coupon, or profile-affecting changes; theme/detail/lists after preferences/reviews; expedition lists/detail after join/create; coupon list/detail after redemption.

## HTTP status UX

| Status | UX and state rule |
| --- | --- |
| `401` | Attempt one serialized refresh; retry the original request once only. If refresh fails, clear protected auth state, preserve no sensitive draft, and send the user to sign-in. Do not present this as a verification failure. |
| `403` | Read `error.details.reason` and `verificationEntryPoint`. For unverified protected actions, preserve safe form text locally for the current session only and route to verification. For theme-room completion/membership restrictions, show the locked/access explanation and do not retry. Home/MY summary reads remain allowed when `schoolVerified=false`. |
| `409` | Do not force a local state transition. Refetch the affected entity and give contextual copy: expedition/session no longer joinable/resettable, duplicate review/report, daily validation/reward unavailable, object lock held, legacy grant has no PIN, or intent revoked/expired. Replay only where the endpoint explicitly promises idempotency. |
| `422` | Keep the input visible and identify ordinary invalid fields (locale, post body, eligibility) where safely possible. Coupon redemption must use a neutral “This coupon cannot be used” message: the API deliberately hides whether PIN, ownership, status, or intent is the cause. Normalize locale before request so this is exceptional. |
| `410` | Retired coupon code redemption/partner confirm is terminal: remove the old action and direct users to cafe QR + personal PIN flow. Never retry or fall back to a global coupon code. |

## Locale contract

| Existing prototype | Required adapter behavior |
| --- | --- |
| `ko`, `en`, `ja`, `zh` | Canonical client/store/response set is `ko`, `en`, `ja`, `zh-Hans`. Change display language state/type and translation key from `zh` to `zh-Hans`. |
| Browser/deep-link inbound `zh` | Accept only at the boundary and immediately normalize to `zh-Hans`; never save, render as an API response value, or send `zh` as the app’s canonical locale. |
| API query locale | Public/home/daily/expedition creation may accept inbound `zh` for compatibility, but the adapter should send canonical values. Endpoints typed `GameLocale` accept only canonical values. |
| App versus game locale | `PUT /me/language` sends canonical `appLocale` and non-empty unique `gameLocales`. Existing sessions/expeditions retain their fixed canonical locale; changing app language must not relocalize an active session. |
| UGC | Post/lounge `contentLocale` is canonical source language. Display as authored; do not translate or substitute another locale. |

## Proposed contract-test cases

1. Parse every supported response through the envelope; render/record `traceId` for support diagnostics without exposing secrets.
2. `GET /me/home` with unverified bearer renders a summary plus verification CTA, while a protected mutation receives the `403` flow.
3. Home daily aggregate never reaches a component that renders place/clue/quiz/area; daily locked target fields are `null`/empty and remain hidden.
4. Theme list accepts every canonical locale; inbound `zh` becomes `zh-Hans`; outbound state and next request never contain `zh`.
5. Public theme card rejects/does not require mission, asset, answer, location, bookmark-count, or current-player fields; nullable rating and availability render safely.
6. Like/bookmark sends `{enabled}`, rolls back on failure, and refetches. Bookmark UI does not display a count.
7. Review write is unavailable until server completion permits it; `409` duplicate/completion response leaves draft intact and refreshes the review list.
8. Theme room `LOCKED` card cannot fetch/read/post/comment/react; an API `403 THEME_ROOM_COMPLETION_REQUIRED` is shown as locked, not as a transient error.
9. Lounge post sends only valid 1–220 body plus canonical `contentLocale`; title-post uses the separate full-post endpoint; returned UGC is not translated.
10. Expedition creation validates UUID theme/campus, `2 <= maxMembers <= 20`, and does not exceed returned theme `maxPlayers`; join request has no body and `canJoin/joinBlockedReason` controls its UI.
11. `409` full/stale expedition causes refetch and never flips local `joined=true`; safe member previews have no raw member user ID.
12. Daily flow starts/replays with idempotency, sends raw coordinates only to arrival validation, submits only server option ID after accepted arrival, and cannot discover before accepted prerequisites.
13. Daily/event `409` retains the visible route and fetches authoritative progress; replay with the same idempotency key is not double-rewarded.
14. Game command requires matching `Idempotency-Key/clientEventId`; queue sync is FIFO and capped at 50; client cannot mark GPS/image/AR success without accepted server result.
15. Artifact response with undiscovered `name/description=null` renders generic locked treatment only.
16. Coupon list has no PIN/catalog code. PIN detail is rendered only when `status=AVAILABLE`; it is cleared from component state on USED/EXPIRED/REVOKED, close, rescan, or app background.
17. Coupon scan intent and redeem have no analytics/query/local persistent footprint. Generic `422` wording is identical for invalid PIN, another user’s grant, used, expired, and revoked cases; consumed-intent replay returns the original redemption.
18. Any call to deprecated coupon code endpoint receives `410` and moves to QR-intent flow with no retry.
19. `401` refreshes once across concurrent requests, then routes to auth without infinite retries; `403` verification action follows supplied entry point.
20. Notification preferences round-trip server values while OS location/camera/push permissions remain device-only; friend QR uses one-time token confirmation rather than client QR parsing.

## Implementation blockers / decisions to resolve

- Contract source divergence: OpenAPI types `PublicThemeAvailability.status` as `AVAILABLE|CLOSED`, while `APP_PROTOTYPE_API_CONTRACT_KO.md` describes `AVAILABLE|SCHEDULED|UNSCHEDULED`. Select and publish one response enum before implementing the theme availability UX.
- Contract source divergence: the API note says expedition responses include `startsAt`, `meetingPlace`, and `recruitmentMode`, while the OpenAPI `Expedition` schema shown at `56d6396` does not declare them. The current screen needs schedule/meeting copy, so the backend contract needs a single authoritative DTO.
- The supplied app contract has no endpoints for prototype invitation links, meetup scheduling detail, friend-request inbox/outbox, profile gender, or the license purchase/reinstatement UI. Keep these explicitly demo-only or obtain contract additions before wiring.
- Current routed game chat requires the documented STOMP/SockJS protocol details and server message DTOs beyond the OpenAPI path summary; obtain those before replacing static messages.
- Current daily map intentionally renders exact fixture buildings/coordinates and a fixed answer. Production UI needs a product-approved redacted map/presentation design because the contract never returns those secrets.
