import assert from "node:assert/strict";
import test from "node:test";
import { createHomeThemeReviewRepository, type FeatureRequest, type FeatureRequestAdapter } from "../lib/features/homeThemeReviewRepository";

const theme = {
  id: "theme id", title: "A public theme", summary: "Marketing copy", description: "Only public detail", image: { imageUrl: "https://images.example/theme.jpg", altText: "Theme cover" },
  difficulty: "NORMAL", estimatedSeconds: 3600, maxPlayers: 4, completedByMe: false, likeCount: 12, reviewCount: 2, averageRating: 4.5,
  likedByMe: false, bookmarkedByMe: false, categoryCode: "MYSTERY", labels: ["Campus"], availability: { status: "AVAILABLE", displaySchedule: "Open", nextOpeningAt: null },
  mission: "must never reach the feature UI", latitude: 37.5, answer: "secret",
};

test("feature repository sends only contracted requests and redacts unsafe response fields", async () => {
  const calls: FeatureRequest[] = [];
  const adapter: FeatureRequestAdapter = {
    async request<T>(request: FeatureRequest) {
      calls.push(request);
      if (request.path.startsWith("/api/v1/me/home")) return { status: 200, body: { success: true, data: { viewer: { displayName: "Kim", schoolVerified: true, avatarUrl: null, xpTotal: 100, level: 2, levelTitle: "Explorer", nextLevelXp: 200 }, dailyExploration: { targetCount: 3, currentTargetOrder: 1, userRun: { status: "ACTIVE" }, targets: [{ placeName: "private", quizPrompt: "private" }] }, rankedThemes: [theme], availableThemes: [], newThemes: [], compatibleExpeditions: [], coupons: { availableCount: 0, usedCount: 0, expiredCount: 0, featuredAvailableCoupon: null } } } as T };
      if (request.method === "PUT") return { status: 200, body: { success: true, data: { enabled: true, likeCount: 13 } } as T };
      if (request.method === "POST") return { status: 200, body: { success: true, data: { id: "review", rating: 5, body: "Good", containsSpoilers: false, spoilerProtected: false, createdAt: "2026-08-11T00:00:00Z", author: { displayName: "Kim", avatarUrl: null }, reactionCount: 0, myReaction: null, contentLocale: "ko" } } as T };
      return { status: 200, body: { success: true, data: [theme] } as T };
    },
  };
  const repository = createHomeThemeReviewRepository(adapter);

  const home = await repository.getHome("zh");
  const themes = await repository.listThemes({ locale: "zh", availability: "AVAILABLE", category: "MYSTERY", sort: "POPULAR", completed: false });
  await repository.getTheme("theme id", "zh");
  await repository.setLike("theme id", true);
  await repository.setBookmark("theme id", true);
  await repository.listBookmarks("zh");
  await repository.listReviews("theme id");
  await repository.createReview("theme id", { rating: 5, body: "Good", containsSpoilers: false });

  assert.equal(calls[0].path, "/api/v1/me/home?locale=zh-Hans");
  assert.equal(calls[1].path, "/api/v1/themes?locale=zh-Hans&availability=AVAILABLE&category=MYSTERY&sort=POPULAR&completed=false");
  assert.equal(calls[2].path, "/api/v1/themes/theme%20id?locale=zh-Hans");
  assert.deepEqual(calls[3], { method: "PUT", path: "/api/v1/themes/theme%20id/like", body: { enabled: true } });
  assert.deepEqual(calls[4], { method: "PUT", path: "/api/v1/themes/theme%20id/bookmark", body: { enabled: true } });
  assert.equal(calls[5].path, "/api/v1/themes/bookmarks?locale=zh-Hans");
  assert.equal(calls[6].path, "/api/v1/community/themes/theme%20id/reviews");
  assert.deepEqual(calls[7], { method: "POST", path: "/api/v1/community/themes/theme%20id/reviews", body: { rating: 5, body: "Good", containsSpoilers: false } });
  assert.deepEqual(home.dailyExploration, { targetCount: 3, currentTargetOrder: 1, status: "ACTIVE" });
  assert.equal("mission" in themes[0], false);
  assert.equal("latitude" in themes[0], false);
  assert.equal("answer" in themes[0], false);
});
