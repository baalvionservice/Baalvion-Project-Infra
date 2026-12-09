// React clears event.currentTarget once the handler first waits. Reading it afterwards throws, which
// on the credit and coupon forms left staff unsure whether the save had happened.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

function offences(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const visit = (node) => {
    if (ts.isFunctionLike(node) && node.body) {
      const params = new Set(node.parameters.map((p) => p.name.getText(tree)));
      const awaits = [];
      const reads = [];
      const walk = (n) => {
        if (ts.isFunctionLike(n)) return;
        if (ts.isAwaitExpression(n)) awaits.push(n.end);
        if (ts.isPropertyAccessExpression(n) && n.name.text === 'currentTarget' && params.has(n.expression.getText(tree))) reads.push(n.pos);
        ts.forEachChild(n, walk);
      };
      walk(node.body);
      const firstResume = Math.min(...awaits);
      for (const at of reads.filter((r) => r >= firstResume)) found.push(`${relative(SRC, file)}:${tree.getLineAndCharacterOfPosition(at).line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []));

test('the check itself notices the mistake', () => {
  assert.equal(offences(join(SRC, 'x.tsx'), 'async function f(e) { await save(); e.currentTarget.reset(); }').length, 1);
  assert.equal(offences(join(SRC, 'x.tsx'), 'async function f(e) { const form = e.currentTarget; await save(read(e.currentTarget)); form.reset(); }').length, 0);
});

test('no form handler reads event.currentTarget after waiting', () => {
  assert.deepEqual(files(SRC).flatMap((f) => offences(f, readFileSync(f, 'utf8'))), []);
});
