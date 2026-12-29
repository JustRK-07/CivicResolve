import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import {
  initialCall,
  answer,
  question,
  readback,
} from "../apps/mobile/helpline.ts";

// Resolve the design package's extensionless Metro import under Node.
const hook = registerHooks({
  resolve(id, ctx, next) {
    return next(id === "./outlines" ? "./outlines.ts" : id, ctx);
  },
});
const { nandedTalukas: towns } =
  await import("../packages/design/nandedMap.ts");
hook.deregister();

function choose(indices) {
  let state = initialCall("en");
  for (const index of indices) {
    const { chips } = question(state);
    assert.ok(chips.length >= 2 && chips.length <= 3);
    const next = answer(state, chips[index], towns);
    assert.ok(next && next !== "review", state.step);
    state = next;
  }
  return state;
}

test("Marathi assisted call reads back all fields and requires an explicit yes", () => {
  const state = choose([1, 1, 1, 0, 0, 0, 0, 1, 0]);
  assert.equal(state.step, "summary");
  assert.equal(state.role, "anganwadi");
  const summary = readback(state, "नांदेड");
  for (const field of [
    "आशा",
    "अंगणवाडी",
    "पाणी",
    "बाजार चौक",
    "नांदेड",
    "5 लोक",
    "तातडीचे",
  ])
    assert.ok(summary.includes(field));
  assert.equal(answer(state, "नाही", towns).step, "problem");
  assert.equal(answer(state, "कदाचित", towns), undefined);
  assert.equal(answer(state, "होय।", towns), "review");
});

test("self-service skips helper questions in all languages and accepts all 16 talukas", () => {
  assert.equal(towns.length, 16);
  for (const index of [0, 1, 2]) {
    const state = choose([index, 0, 0]);
    assert.equal(state.step, "zone");
    assert.equal(state.role, undefined);
    for (const town of towns)
      assert.equal(
        answer(state, town.names[state.lang], towns)?.zone,
        town.zone,
      );
    for (const invalid of ["Pune", "Kinwat Nanded"])
      assert.equal(answer(state, invalid, towns), undefined);
    assert.equal(choose([index, 0, 0, 0, 0, 2, 1]).urgency, "normal");
  }
  assert.equal(answer(initialCall("en"), "२", towns).lang, "mr");
  assert.equal(answer(choose([1, 1, 2]), "आशा पाटील", towns), undefined);
});
