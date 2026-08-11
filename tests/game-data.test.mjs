import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("ships vowel content and all three game modes", async () => {
  const data = await readFile(
    new URL("../app/game-data.ts", import.meta.url),
    "utf8",
  );
  const app = await readFile(
    new URL("../app/game-app.tsx", import.meta.url),
    "utf8",
  );
  for (const letter of ["A", "E", "I", "O", "U", "Y"]) {
    assert.match(data, new RegExp(`letter: "${letter}"`));
  }
  for (const name of ["SoundHunt", "MagicE", "PhonicsTemple"]) {
    assert.match(app, new RegExp(`function ${name}`));
  }
});
