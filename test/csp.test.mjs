import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lesen = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");

test("die CSP erlaubt außer GitHub genau den eingetragenen Server", () => {
  const server = lesen("github.js").match(/export const SERVER = "([^"]*)"/)[1];
  const erlaubt = lesen("index.html").match(/connect-src ([^;"]*)/)[1].split(" ");
  assert.deepEqual(erlaubt, ["'self'", "https://api.github.com", ...server ? [new URL(server).origin] : []]);
});
