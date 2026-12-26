import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const datei = name => readFileSync(new URL("../" + name, import.meta.url));
const sw = String(datei("sw.js"));
const huelle = JSON.parse(sw.match(/const HUELLE = (\[[^\]]*\])/)[1]);

test("STAND passt zum Inhalt der Hülle", () => {
  const summe = createHash("sha256");
  for (const name of huelle) if (name !== "./") summe.update(datei(name));
  const richtig = summe.digest("hex").slice(0, 10);
  assert.equal(sw.match(/const STAND = "([^"]*)"/)[1], richtig, `In sw.js eintragen: const STAND = "${richtig}";`);
});

test("alles, was die App lädt, steht in der Hülle", () => {
  const noetig = [...String(datei("index.html")).matchAll(/\s(?:src|href)="([^"]+)"/g)].map(m => m[1]);
  for (const name of huelle.filter(n => n.endsWith(".js")))
    noetig.push(...[...String(datei(name)).matchAll(/^import\b[^"']*["']([^"']+)["']/gm)].map(m => m[1]));
  noetig.push(...JSON.parse(datei("manifest.webmanifest")).icons.map(i => i.src));
  assert.ok(noetig.length > 5);
  assert.deepEqual(noetig.map(n => n.replace(/^\.\//, "")).filter(n => !huelle.includes(n)), []);
});
