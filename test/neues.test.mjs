import test from "node:test";
import assert from "node:assert/strict";
import { NEUES } from "../inhalt.js";

test("NEUES: nr lückenlos ab 1, jeder Punkt aus Titel und Satz", () => {
  assert.ok(NEUES.length);
  NEUES.forEach(({nr, punkte}, i) => {
    assert.equal(nr, i + 1);
    assert.ok(punkte.length && punkte.every(p => p.length === 2 && p.every(t => typeof t === "string" && t.trim())), "nr " + nr);
  });
});
