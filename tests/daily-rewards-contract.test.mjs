import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

test("daily repository maps the server-authoritative exploration sequence", async () => {
  const repository = await source("lib/prototype/daily-rewards/repository.ts");

  assert.match(repository, /path: "\/api\/v1\/me\/daily-exploration", query: \{ locale \}/);
  assert.match(repository, /\/api\/v1\/daily-artifacts\/runs"/);
  assert.match(repository, /\/arrival-verifications/);
  assert.match(repository, /\/quiz-attempts/);
  assert.match(repository, /\/discoveries/);
  assert.match(repository, /body: \{ \.\.\.location, idempotencyKey \}/);
  assert.doesNotMatch(repository, /localStorage|sessionStorage|console\./);
});

test("coupon adapter uses only personal grants and QR intent plus PIN redemption", async () => {
  const repository = await source("lib/prototype/daily-rewards/repository.ts");
  const rewardsScreen = await source("components/prototype/screens/ResultRewardScreens.tsx");

  assert.match(repository, /path: "\/api\/v1\/me\/coupons", query: \{ status: "AVAILABLE" \}/);
  assert.match(repository, /\/api\/v1\/coupon-redemption-intents"/);
  assert.match(repository, /\/api\/v1\/coupon-redemption-intents\/redeem/);
  assert.doesNotMatch(repository, /\/api\/v1\/coupons\/\$\{code\}\/redemptions/);
  assert.match(rewardsScreen, /setQrPayload\(""\)/);
  assert.match(rewardsScreen, /setPinDetail\(null\)/);
  assert.match(rewardsScreen, /await dailyRewardsRepository\.listAvailableCoupons\(\)/);
});

test("daily and rewards use the shared authenticated API client rather than a second transport", async () => {
  const repository = await source("lib/prototype/daily-rewards/repository.ts");
  const provider = await source("components/prototype/ApiFoundationProvider.tsx");

  assert.match(repository, /import type \{ ApiClient, ApiRequest as SharedApiRequest \} from "@\/lib\/api\/client"/);
  assert.match(repository, /let transport: ApiClient \| null/);
  assert.match(repository, /getTransport\(\)\.request<T>\(request\)/);
  assert.match(provider, /setDailyRewardsTransport\(client\)/);
});

test("real API mode isolates fixture content and routes game deep links to an unavailable screen", async () => {
  const dailyScreen = await source("components/prototype/screens/DailyArtifactScreens.tsx");
  const rewardsScreen = await source("components/prototype/screens/ResultRewardScreens.tsx");
  const router = await source("components/prototype/PrototypeRouter.tsx");

  assert.match(dailyScreen, /usePrototypeDataSource/);
  assert.match(dailyScreen, /dataSource\.mode === "real" \? <ProductionDailyArtifactHomeScreen/);
  assert.doesNotMatch(dailyScreen, /NEXT_PUBLIC_PROTOTYPE_MODE|process\.env\.NODE_ENV/);
  assert.match(dailyScreen, /ProductionDailyArtifactHuntScreen/);
  assert.match(dailyScreen, /target\.quizOptions/);
  assert.match(dailyScreen, /currentTarget\(refreshed\)\?\.validation\.arrivalVerified/);
  assert.match(rewardsScreen, /usePrototypeDataSource/);
  assert.match(rewardsScreen, /dataSource\.mode === "real" \? <ProductionRewardListScreen/);
  assert.doesNotMatch(rewardsScreen, /NEXT_PUBLIC_PROTOTYPE_MODE|process\.env\.NODE_ENV/);
  assert.match(rewardsScreen, /ProductionRewardDetailScreen/);
  assert.match(rewardsScreen, /detail\.status !== "AVAILABLE" \|\| !detail\.pin/);
  assert.match(dailyScreen, /status === 401.*로그인이 필요해요/);
  assert.match(rewardsScreen, /status === 401.*로그인이 필요해요/);
  assert.match(rewardsScreen, /status === 403/);
  assert.match(rewardsScreen, /status === 422/);
  assert.match(rewardsScreen, /status === 410/);
  assert.match(router, /const gameUnavailable = dataSource\.mode === "real" && \/\^\\\/play/);
  assert.match(router, /<GameUnavailableScreen \/>/);
  assert.doesNotMatch(router, /path\.endsWith\("\/location"\)/);
});
