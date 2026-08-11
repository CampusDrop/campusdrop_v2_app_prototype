import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const templateRoot = new URL("../", import.meta.url);
const previewRoot = new URL("../app/_sites-preview/", import.meta.url);

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the CampusDrop application shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="ko">/i);
  assert.match(html, /<title>CampusDrop — 캠퍼스가 게임판이 됩니다<\/title>/i);
  assert.match(html, /class="prototype-stage"/);
  assert.match(html, /입장 조건을 확인하는 중/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("keeps the production app and client-only state wiring in place", async () => {
  const [page, layout, provider, profile] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/DemoProvider.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/screens/ProfileSetupScreens.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /<PrototypeApp \/>/);
  assert.match(layout, /CampusDrop — 캠퍼스가 게임판이 됩니다/);
  assert.match(provider, /useSyncExternalStore/);
  assert.match(provider, /window\.localStorage\.setItem/);
  assert.doesNotMatch(provider, /useEffect/);
  assert.match(profile, /from "next\/image"/);
  assert.match(profile, /<Image[^>]*unoptimized/);
  await assert.rejects(access(previewRoot));
  await assert.rejects(access(new URL("public/_sites-preview", templateRoot)));
});

test("routes daily work through the server-authoritative screens without fixture content", async () => {
  const [router, dailyScreens, pagesConfig, pagesImage, pagesWorkflow, resultScreen] = await Promise.all([
    readFile(new URL("../components/prototype/PrototypeRouter.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/screens/DailyArtifactScreens.tsx", import.meta.url), "utf8"),
    readFile(new URL("../vite.pages.config.ts", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/pagesImage.tsx", import.meta.url), "utf8"),
    readFile(new URL("../.github/workflows/deploy-pages.yml", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/screens/ResultRewardScreens.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(router, /path === "\/daily"/);
  assert.match(router, /path === "\/daily\/hunt"/);
  assert.match(router, /path === "\/daily\/quiz"/);
  assert.match(router, /path === "\/daily\/result"/);
  assert.match(router, /path === "\/expeditions"\) screen = <DailyArtifactHomeScreen/);
  assert.match(router, /path === "\/expeditions\/teams"\) screen = <ExpeditionListScreen/);
  assert.match(dailyScreens, /dailyRewardsRepository\.getDailyExploration/);
  assert.match(dailyScreens, /dailyRewardsRepository\.verifyArrival/);
  assert.match(dailyScreens, /target\.quizOptions/);
  assert.match(dailyScreens, /DemoDailyPlaceholder/);
  assert.match(pagesConfig, /process\.env\.NEXT_PUBLIC_KAKAO_MAP_APP_KEY/);
  assert.match(pagesConfig, /"next\/image"/);
  assert.match(pagesImage, /<img/);
  assert.match(pagesWorkflow, /secrets\.KAKAO_MAP_JAVASCRIPT_KEY/);
  assert.match(resultScreen, /dailyRewardsRepository\.redeemCoupon/);
  assert.match(resultScreen, /DemoRewardPlaceholder/);
});

test("loads public rankings and personal preferences through the production feature contract", async () => {
  const [home, themeDetail, reviews, repository] = await Promise.all([
    readFile(new URL("../components/prototype/screens/HomeScreen.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/screens/ThemeScreens.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/screens/ReviewScreens.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/features/homeThemeReviewRepository.ts", import.meta.url), "utf8"),
  ]);

  assert.match(home, /api\.getHome\(locale\)/);
  assert.match(repository, /\/api\/v1\/me\/home/);
  assert.match(repository, /\/api\/v1\/themes\/\$\{encodeURIComponent\(themeId\)\}\/like/);
  assert.match(repository, /\/api\/v1\/themes\/\$\{encodeURIComponent\(themeId\)\}\/bookmark/);
  assert.match(themeDetail, /aria-pressed=\{theme\.likedByMe\}/);
  assert.match(reviews, /spoilerProtected/);
  assert.doesNotMatch(home, /getThemeRankings|likedThemeIds|themeReviews/);
  assert.doesNotMatch(themeDetail, /themeReviews|likedThemeIds|route-preview/);
});
