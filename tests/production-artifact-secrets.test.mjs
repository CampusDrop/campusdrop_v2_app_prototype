import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const forbidden = [
  /종탑 남쪽 정원/u,
  /학술정보원 돌계단/u,
  /학생회관 게시판/u,
  /종소리가 가장 먼저 닿는 곳/u,
  /37\.5502/u,
  /127\.0738/u,
  /제주몰빵/u,
  /CD-1024-0718/u,
  /사라진 것은 문/u,
  /answer\s*!==\s*["']열쇠["']/u,
  /answer\.trim\(\)\s*===\s*["']404["']/u,
];

async function textFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map(async (entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return textFiles(target);
    return [target];
  }));
  return files.flat();
}

async function scan(directory) {
  const files = await textFiles(directory);
  const contents = await Promise.all(files.map(async (file) => ({ file, text: await readFile(file, "utf8") })));
  for (const { file, text } of contents) {
    for (const pattern of forbidden) {
      assert.doesNotMatch(text, pattern, `${file} contains prohibited demo secret data`);
    }
  }
}

async function pagesArtifactDirectory() {
  const directory = fileURLToPath(new URL("../gh-pages", import.meta.url));
  let details;

  try {
    details = await stat(directory);
  } catch (error) {
    assert.fail(`Expected Pages build artifact directory does not exist: ${directory} (${error.message})`);
  }

  assert.ok(details.isDirectory(), `Expected Pages build artifact path to be a directory: ${directory}`);
  return directory;
}

test("production source and artifact exclude demo location, answer, and redemption secrets", async () => {
  const artifactDirectory = await pagesArtifactDirectory();

  await Promise.all([
    scan(fileURLToPath(new URL("../app", import.meta.url))),
    scan(fileURLToPath(new URL("../components", import.meta.url))),
    scan(fileURLToPath(new URL("../lib", import.meta.url))),
    scan(artifactDirectory),
  ]);
});
