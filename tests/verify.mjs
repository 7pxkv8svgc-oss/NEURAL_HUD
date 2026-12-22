/**
 * Offline verification tests for 3D Neuronal Connectome HUD.
 * Run with: node tests/verify.mjs
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { resolveNodePositions, computeBoundingRadius } from '../src/layout.js';
import { DEMO_PRESETS } from '../src/demo_presets.js';

const ROOT = path.resolve(import.meta.dirname, '..');

const FORBIDDEN_TERMS = [
  'jesse',
  'r9700',
  'qdrant',
  'cyborg',
  'radiance',
  'dannaserv',
  'win5060',
  'duckdb',
  'fin_canon',
  'trade_ledger',
  'etf_flows',
  'thinking_machine',
];

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'vendor') {
      continue;
    }
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

const files = walkFiles(ROOT);

// 1. Verify zero forbidden domain-specific terms & LF line endings
const BINARY_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.ico', '.woff2']);
for (const file of files) {
  const rel = path.relative(ROOT, file);
  if (rel.endsWith('verify.mjs')) continue;
  if (BINARY_EXTS.has(path.extname(file).toLowerCase())) continue;
  const content = fs.readFileSync(file, 'utf8');
  assert.equal(content.includes('\r\n'), false, `CRLF found in ${rel}`);
  const lower = content.toLowerCase();
  for (const term of FORBIDDEN_TERMS) {
    assert.equal(lower.includes(term), false, `Forbidden term "${term}" found in ${rel}`);
  }
}

// 2. Verify JSON Schemas parse and declare expected const types
for (const kind of ['topology', 'state', 'event']) {
  const p = path.join(ROOT, 'schema', `${kind}.schema.json`);
  const schema = JSON.parse(fs.readFileSync(p, 'utf8'));
  assert.equal(schema.type, 'object', `${kind} schema must be object`);
  assert.equal(schema.properties.type.const, kind, `${kind} schema type.const mismatch`);
  assert.ok(Array.isArray(schema.required) && schema.required.includes('type'));
}

// 3. Verify zero external CDN references in src/
const srcFiles = walkFiles(path.join(ROOT, 'src'));
for (const file of srcFiles) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');
  assert.equal(/https?:\/\/cdn\.|unpkg\.com|googleapis\.com/i.test(content), false, `CDN reference in ${rel}`);
}

// 4. Syntax check all authored JS modules
for (const file of srcFiles) {
  if (file.endsWith('.js')) {
    execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  }
}

// 5. Verify deterministic auto-layout on both explicit and omitted positions
const homelabPos1 = resolveNodePositions(DEMO_PRESETS.homelab.topology.nodes, DEMO_PRESETS.homelab.topology.edges, 20260401);
const homelabPos2 = resolveNodePositions(DEMO_PRESETS.homelab.topology.nodes, DEMO_PRESETS.homelab.topology.edges, 20260401);
assert.equal(homelabPos1.size, DEMO_PRESETS.homelab.topology.nodes.length);
for (const [id, p1] of homelabPos1.entries()) {
  const p2 = homelabPos2.get(id);
  assert.deepEqual(p1, p2, `Non-deterministic position for ${id}`);
  assert.equal(p1.length, 3);
  assert.ok(p1.every(Number.isFinite), `Non-finite position for ${id}`);
}
assert.deepEqual(homelabPos1.get('core-sw'), [0, 0, 0], 'Core node must sit at origin');
assert.ok(computeBoundingRadius(homelabPos1) >= 5.0);

// Verify clearance between all auto-laid-out nodes and live spread scaling
const homelabIds = Array.from(homelabPos1.keys());
for (let i = 0; i < homelabIds.length; i++) {
  for (let j = i + 1; j < homelabIds.length; j++) {
    const a = homelabPos1.get(homelabIds[i]);
    const b = homelabPos1.get(homelabIds[j]);
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    assert.ok(dist >= 2.7, `Nodes ${homelabIds[i]} and ${homelabIds[j]} too close (${dist.toFixed(2)})`);
  }
}

const homelabExpanded = resolveNodePositions(DEMO_PRESETS.homelab.topology.nodes, DEMO_PRESETS.homelab.topology.edges, 20260401, 1.5);
assert.ok(
  computeBoundingRadius(homelabExpanded) > computeBoundingRadius(homelabPos1) * 1.35,
  'spread=1.5 must expand bounding radius'
);

// Verify explicit positions are respected verbatim at spread=1.0 and scaled by spread
const explicit = resolveNodePositions([
  { id: 'n1', pos: [1.5, -2.5, 3.5] },
  { id: 'n2', group: 'a' },
]);
assert.deepEqual(explicit.get('n1'), [1.5, -2.5, 3.5]);
assert.ok(explicit.get('n2').every(Number.isFinite));

const explicitScaled = resolveNodePositions([{ id: 'n1', pos: [2, -4, 6] }], [], 1, 1.5);
assert.deepEqual(explicitScaled.get('n1'), [3, -6, 9]);

// 6. Verify all demo event paths reference valid node IDs
for (const [key, preset] of Object.entries(DEMO_PRESETS)) {
  const ids = new Set(preset.topology.nodes.map((n) => n.id));
  for (const edge of preset.topology.edges) {
    assert.ok(ids.has(edge.from), `${key}: edge.from missing ${edge.from}`);
    assert.ok(ids.has(edge.to), `${key}: edge.to missing ${edge.to}`);
  }
  for (const ev of preset.events) {
    assert.ok(ev.path.length >= 1);
    for (const id of ev.path) {
      assert.ok(ids.has(id), `${key}: event path node missing ${id}`);
    }
  }
}

console.log('ALL CHECKS PASSED: schemas, hygiene, LF, zero-CDN, JS syntax, deterministic layout, demo presets.');
