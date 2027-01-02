import assert from "node:assert/strict";
import { radarVertices, skillMapNodeHref } from "../lib/skillmap/gridModel";
import type { NodeId } from "../lib/skillmap/nodes";

const ids: NodeId[] = ["accuracy", "blunders", "tactics", "time", "opening", "endgame"];
const allZero = Object.fromEntries(ids.map((id) => [id, 0])) as Record<NodeId, number | null>;
const vertices = radarVertices(allZero);
assert.equal(vertices.length, 6);
assert.ok(vertices.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
assert.equal(radarVertices({ ...allZero, accuracy: 100 })[0][0], 50);
assert.equal(skillMapNodeHref("tactics"), "/dashboard/skillmap/tactics");
assert.equal(skillMapNodeHref("tactics", 41), "/dashboard/skillmap/tactics?index=41");
assert.deepEqual(radarVertices({ ...allZero, accuracy: null })[0], [50, 45]);

console.log("Skill map grid logic checks passed.");
