import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const repository = new URL("../lib/features/homeThemeReviewRepository.ts", import.meta.url);

async function source() {
  return readFile(repository, "utf8");
}

function section(code, start, end) {
  return code.slice(code.indexOf(start), code.indexOf(end));
}

test("uses the shared API client for approved Home and public theme routes with canonical request locales", async () => {
  const code = await source();

  assert.match(code, /import type \{ ApiClient, ApiRequest \} from "@\/lib\/api\/client"/);
  assert.match(code, /async function requestData<T>\(client: ApiClient, request: ApiRequest\)/);
  assert.match(code, /normalizeFeatureLocale\(locale:[\s\S]*?return locale === "zh" \? "zh-Hans"/);
  assert.match(code, /path: "\/api\/v1\/me\/home", query: \{ locale: normalizeFeatureLocale\(locale\) \}/);
  assert.match(code, /path: "\/api\/v1\/themes", query: \{ \.\.\.options, locale: normalizeFeatureLocale\(options\.locale\) \}/);
  assert.match(code, /path: `\/api\/v1\/themes\/\$\{encodeURIComponent\(themeId\)\}`, query: \{ locale: normalizeFeatureLocale\(locale\) \}/);
  assert.match(code, /path: "\/api\/v1\/themes\/bookmarks", query: \{ locale: normalizeFeatureLocale\(locale\) \}/);
  assert.doesNotMatch(code, /credentials:\s*["']include["']/);
  assert.doesNotMatch(code, /fetch\(/);
});

test("sends preference and review bodies exactly as the contract permits", async () => {
  const code = await source();

  assert.match(code, /method: "PUT", path: `\/api\/v1\/themes\/\$\{encodeURIComponent\(themeId\)\}\/like`, body: \{ enabled \}/);
  assert.match(code, /method: "PUT", path: `\/api\/v1\/themes\/\$\{encodeURIComponent\(themeId\)\}\/bookmark`, body: \{ enabled \}/);
  assert.match(code, /method: "GET", path: `\/api\/v1\/community\/themes\/\$\{encodeURIComponent\(themeId\)\}\/reviews`/);
  assert.match(code, /method: "POST", path: `\/api\/v1\/community\/themes\/\$\{encodeURIComponent\(themeId\)\}\/reviews`, body: review/);
  assert.doesNotMatch(code, /contentLocale.*createReview/);
});

test("redacts gameplay and unsafe daily fields before feature screens receive data", async () => {
  const code = await source();
  const publicThemeMapper = section(code, "function toPublicTheme", "function toReview");
  const homeMapper = section(code, "function toHomeSummary", "function query");

  assert.match(homeMapper, /dailyExploration: daily \? \{ targetCount: asNumber\(daily\.targetCount\), currentTargetOrder:/);
  assert.doesNotMatch(homeMapper, /placeName|clueText|quizPrompt|mapAreaLabel|latitude|longitude/);
  assert.doesNotMatch(publicThemeMapper, /mission|asset|answer|clue|latitude|longitude/i);
  assert.match(code, /body: typeof review\.body === "string" \? review\.body : null/);
  assert.match(code, /spoilerProtected: asBoolean\(review\.spoilerProtected\)/);
});
