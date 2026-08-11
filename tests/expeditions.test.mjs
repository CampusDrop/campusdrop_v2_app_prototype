import assert from "node:assert/strict";
import test from "node:test";

const {
  createExpeditionRepository,
  expeditionFailureMessage,
  mapExpedition,
} = await import("../lib/prototype/expeditions.ts");

const expedition = {
  id: "00000000-0000-4000-8000-000000000010",
  campusId: "00000000-0000-4000-8000-000000000011",
  themeId: "00000000-0000-4000-8000-000000000012",
  themeVersionId: "00000000-0000-4000-8000-000000000013",
  locale: "ko",
  title: "금요일 열쇠 원정대",
  maxMembers: 4,
  memberCount: 2,
  members: [{
    userId: "must-not-reach-the-screen-model",
    displayName: "캠퍼스루키",
    avatarUrl: "https://images.example.test/avatar.png",
    role: "HOST",
    completedThemeCount: 3,
    representativeTrait: "사진",
  }],
  theme: {
    id: "00000000-0000-4000-8000-000000000012",
    title: "사라진 총장의 열쇠",
    imageUrl: "https://images.example.test/theme.png",
  },
  startsAt: "2026-08-12T09:00:00Z",
  meetingPlace: "학생회관 앞",
  recruitmentMode: "OPEN",
  hasJoined: false,
  canJoin: true,
  joinBlockedReason: null,
  scheduledState: "UPCOMING",
};

function ok(data) {
  return { ok: true, data, traceId: "trace-expedition" };
}

test("maps only contract-approved expedition member previews", () => {
  const mapped = mapExpedition(expedition);
  assert.equal(mapped?.theme.title, "사라진 총장의 열쇠");
  assert.deepEqual(mapped?.members[0], {
    displayName: "캠퍼스루키",
    avatarUrl: "https://images.example.test/avatar.png",
    role: "HOST",
    completedThemeCount: 3,
    representativeTrait: "사진",
  });
  assert.equal("userId" in mapped.members[0], false);
});

test("uses only the contracted expedition paths and creation fields", async () => {
  const requests = [];
  const repository = createExpeditionRepository({
    mode: "real",
    client: {
      async request(request) {
        requests.push(request);
        if (request.path === "/api/v1/expeditions") return request.method === "POST" ? ok(expedition) : ok([expedition]);
        if (request.path.endsWith("/join")) return ok(null);
        return ok(expedition);
      },
    },
  });

  const listed = await repository.list();
  const created = await repository.create({
    campusId: expedition.campusId,
    themeId: expedition.themeId,
    title: expedition.title,
    maxMembers: 4,
    locale: "zh",
    startsAt: "2026-08-12T09:00:00.000Z",
    meetingPlace: "학생회관 앞",
    recruitmentMode: "OPEN",
  });
  await repository.get(expedition.id);
  await repository.join(expedition.id);

  assert.equal(listed.ok, true);
  assert.equal(created.ok, true);
  assert.deepEqual(requests.map(({ path, method }) => [path, method ?? "GET"]), [
    ["/api/v1/expeditions", "GET"],
    ["/api/v1/expeditions", "POST"],
    [`/api/v1/expeditions/${expedition.id}`, "GET"],
    [`/api/v1/expeditions/${expedition.id}/join`, "POST"],
  ]);
  assert.deepEqual(requests[1].body, {
    campusId: expedition.campusId,
    themeId: expedition.themeId,
    title: expedition.title,
    maxMembers: 4,
    locale: "zh-Hans",
    contentLocale: "zh-Hans",
    startsAt: "2026-08-12T09:00:00.000Z",
    meetingPlace: "학생회관 앞",
    recruitmentMode: "OPEN",
  });
  assert.equal(requests[3].body, undefined);
  assert.equal("members" in requests[1].body, false);
  assert.equal("latitude" in requests[1].body, false);
  assert.equal("longitude" in requests[1].body, false);
});

test("maps required expedition failures to safe Korean guidance", () => {
  for (const [kind, expected] of [
    ["AUTHENTICATION_REQUIRED", "로그인이 필요"],
    ["VERIFICATION_REQUIRED", "학교 인증"],
    ["CONFLICT", "공개 버전"],
    ["VALIDATION", "현재 언어"],
  ]) {
    const result = { ok: false, error: { kind, status: null, code: null, traceId: null } };
    assert.match(expeditionFailureMessage(result), new RegExp(expected));
  }
});
