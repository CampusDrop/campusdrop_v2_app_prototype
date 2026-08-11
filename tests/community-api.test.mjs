import assert from "node:assert/strict";
import test from "node:test";

const { canReadThemeRoom, createCommunityRepository, requestForAvailableThemeRoom } = await import("../lib/api/community.ts");

function clientRecorder() {
  const calls = [];
  return {
    calls,
    client: {
      async request(request) {
        calls.push(request);
        return { ok: true, data: [], traceId: null };
      },
    },
  };
}

test("uses only the contracted community paths and sends canonical UGC locales", async () => {
  const { client, calls } = clientRecorder();
  const repository = createCommunityRepository(client);

  await repository.listBoards("en");
  await repository.listThemeRooms("ja");
  await repository.listPosts("board-1");
  await repository.getPost("post-1");
  await repository.listComments("post-1");
  await repository.createPost("board-1", { title: "Title", body: "Body", containsSpoilers: false, contentLocale: "zh-Hans" });
  await repository.createLoungePost("board-1", { body: "Body", containsSpoilers: false, contentLocale: "en" });
  await repository.createComment("post-1", { body: "Reply", parentCommentId: "comment-1" });
  await repository.reactToPost("post-1", "LIKE");
  await repository.reactToComment("comment-1", "LIKE");
  await repository.report("POST", "post-1", "Inappropriate community content");

  assert.deepEqual(calls.map(({ path, method = "GET" }) => [method, path]), [
    ["GET", "/api/v1/community/boards"],
    ["GET", "/api/v1/community/theme-rooms"],
    ["GET", "/api/v1/community/boards/board-1/posts"],
    ["GET", "/api/v1/community/posts/post-1"],
    ["GET", "/api/v1/community/posts/post-1/comments"],
    ["POST", "/api/v1/community/boards/board-1/posts"],
    ["POST", "/api/v1/community/boards/board-1/lounge-posts"],
    ["POST", "/api/v1/community/posts/post-1/comments"],
    ["POST", "/api/v1/community/posts/post-1/reactions"],
    ["POST", "/api/v1/community/comments/comment-1/reactions"],
    ["POST", "/api/v1/community/reports"],
  ]);
  assert.equal(calls[5].body.contentLocale, "zh-Hans");
  assert.equal(calls[6].body.contentLocale, "en");
  assert.deepEqual(calls[0].query, { locale: "en" });
  assert.deepEqual(calls[1].query, { locale: "ja" });
});

test("does not translate or fall back a requested community locale", async () => {
  const { client, calls } = clientRecorder();
  const repository = createCommunityRepository(client);

  await repository.listThemeRooms("ja");
  assert.equal(calls.length, 1, "a missing localization must not trigger a second fallback request");
  assert.deepEqual(calls[0].query, { locale: "ja" });
  await assert.rejects(repository.listThemeRooms("zh"), /canonical locale/);
  await assert.rejects(async () => repository.createLoungePost("board-1", { body: "Body", containsSpoilers: false, contentLocale: "zh" }), /canonical locale/);
});

test("LOCKED theme-room cards never authorize a post, detail, or comment request", async () => {
  const locked = { access: "LOCKED" };
  const available = { access: "AVAILABLE" };
  let calls = 0;
  const request = async () => { calls += 1; return "server state"; };

  assert.equal(canReadThemeRoom(locked), false);
  assert.equal(canReadThemeRoom(available), true);
  assert.equal(await requestForAvailableThemeRoom(locked, request), null);
  assert.equal(calls, 0);
  assert.equal(await requestForAvailableThemeRoom(available, request), "server state");
  assert.equal(calls, 1);
});
