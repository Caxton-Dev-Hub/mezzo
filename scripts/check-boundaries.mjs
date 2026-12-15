#!/usr/bin/env node
// Enforces the bounded-context rules in docs/architecture/escrow-charge-separation.md:
// platform/ never imports escrow/ or charge/, and the two products never import each other.
// Known violations live in apps/api/boundary-baseline.json and may only shrink.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'apps/api/src');
const BASELINE = join(ROOT, 'apps/api/boundary-baseline.json');

const FORBIDDEN = {
  platform: ['escrow', 'charge'],
  escrow: ['charge'],
  charge: ['escrow'],
};

const IMPORT_RE =
  /(?:\bfrom|\bimport|\brequire\s*\(|\bimport\s*\(|\bjest\.(?:mock|requireActual|doMock)\s*\()\s*['"](\.{1,2}\/[^'"]+)['"]/g;

function listTs(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return listTs(full);
    return full.endsWith('.ts') ? [full] : [];
  });
}

function contextOf(rel) {
  const top = rel.split('/')[0];
  return top in FORBIDDEN ? top : null;
}

function resolveImport(fromRel, spec) {
  const base = posix.normalize(posix.join(posix.dirname(fromRel), spec));
  for (const candidate of [base, `${base}.ts`, `${base}/index.ts`]) {
    const full = join(SRC, candidate);
    if (existsSync(full) && statSync(full).isFile()) return candidate;
  }
  return base;
}

function findViolations() {
  const violations = [];
  for (const file of listTs(SRC)) {
    const rel = relative(SRC, file).split('\\').join('/');
    const from = contextOf(rel);
    if (!from) continue;
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT_RE)) {
      const target = resolveImport(rel, spec);
      const to = contextOf(target);
      if (to && FORBIDDEN[from].includes(to)) violations.push(`${rel} -> ${target}`);
    }
  }
  return [...new Set(violations)].sort();
}

function main() {
  const current = findViolations();

  if (process.argv.includes('--update')) {
    writeFileSync(BASELINE, `${JSON.stringify(current, null, 2)}\n`);
    console.log(`Wrote ${current.length} known violation(s) to ${relative(ROOT, BASELINE)}`);
    return;
  }

  const baseline = new Set(existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : []);
  const added = current.filter((v) => !baseline.has(v));
  const fixed = [...baseline].filter((v) => !current.includes(v));

  if (added.length > 0) {
    console.error('\n✗ New cross-context imports (see docs/architecture/escrow-charge-separation.md):');
    for (const v of added) console.error(`  - ${v}`);
    console.error(
      '\n  platform/ must not import escrow/ or charge/, and escrow/ and charge/ must not import each other.\n' +
        '  Invert the dependency (register a handler/contributor with platform) instead.\n',
    );
  }

  if (fixed.length > 0) {
    console.error('\n✗ Baseline lists violations that no longer exist, so it can shrink:');
    for (const v of fixed) console.error(`  - ${v}`);
    console.error('\n  Run `node scripts/check-boundaries.mjs --update` and commit the smaller baseline.\n');
  }

  if (added.length > 0 || fixed.length > 0) {
    process.exitCode = 1;
    return;
  }

  console.log(`Boundaries OK (${current.length} known violation(s) remaining in baseline).`);
}

main();
