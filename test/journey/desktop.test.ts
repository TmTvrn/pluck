// The saves of the desktop game: whatever happens to a file, there is one to go back to.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { read, write } = createRequire(import.meta.url)('../../desktop/keeper.cjs') as {
  read(file: string): Record<string, unknown> | undefined;
  write(file: string, kept: unknown): boolean;
};

test('what was kept is there again, and a broken file gives way to the one before', () => {
  const folder = mkdtempSync(join(tmpdir(), 'pluck-'));
  try {
    const file = join(folder, 'deep', 'saves.json');
    assert.equal(read(file), undefined);
    assert.ok(write(file, { stamp: 1 }));
    assert.ok(write(file, { stamp: 2 }));
    assert.deepEqual(read(file), { stamp: 2 });
    // The power went in the middle of it.
    writeFileSync(file, '{"stamp":');
    assert.deepEqual(read(file), { stamp: 1 });
    // The broken one never takes the place of the good spare.
    assert.ok(write(file, { stamp: 3 }));
    assert.deepEqual(JSON.parse(readFileSync(file + '.spare', 'utf8')), { stamp: 1 });
    writeFileSync(file, '[]');
    assert.deepEqual(read(file), { stamp: 1 });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('where nothing can be written it says so and goes on', () => {
  assert.equal(write('/dev/null/no/saves.json', {}), false);
});
