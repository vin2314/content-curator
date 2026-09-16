/** Quick check that public asset URLs respect Vite BASE_URL. */
import assert from "node:assert/strict";

function asset(path: string, base = "/content-curator/"): string {
  const clean = path.replace(/^\//, "");
  return `${base}${clean}`;
}

assert.equal(asset("images/hero-battle.png"), "/content-curator/images/hero-battle.png");
assert.equal(asset("/images/hero-battle.png"), "/content-curator/images/hero-battle.png");
assert.equal(asset("images/hero-battle.png", "/"), "/images/hero-battle.png");
console.log("asset check ok");
