import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { evidenceDir, publishFiles, readEvidenceFile, syncEvidence } from './publish.ts';

const execFileAsync = promisify(execFile);
const tempRoot = resolve(tmpdir());
const temp = await mkdtemp(join(tempRoot, 'crossline-publish-'));
const origin = join(temp, 'origin.git');
const clone = join(temp, 'clone');
const author = ['-c', 'user.name=DEMO self-test', '-c', 'user.email=selftest@crossline.invalid'];

async function git(cwd: string, ...args: string[]): Promise<string> {
  return (await execFileAsync('git', args, { cwd })).stdout.trim();
}

const head = () => git(evidenceDir(), 'rev-parse', 'HEAD');
const remoteHead = () => git(origin, 'rev-parse', 'refs/heads/evidence');

try {
  process.env.EVIDENCE_REPO_ROOT = clone;
  delete process.env.NO_PUSH;
  await git(temp, 'init', '--bare', origin);
  await git(temp, 'clone', origin, clone);
  await writeFile(join(clone, 'source.txt'), 'main checkout\n');
  await git(clone, 'add', 'source.txt');
  await git(clone, ...author, 'commit', '-m', 'Seed main checkout');
  const mainHead = await git(clone, 'rev-parse', 'HEAD');

  await syncEvidence();
  assert.equal(await git(evidenceDir(), 'ls-tree', '--name-only', 'HEAD'), 'README.md');
  const rootCommit = await head();
  const archive = 'live/00001.08750';
  const clipPath = `${archive}/12.mp4`;
  const statsPath = `${archive}/stats.json`;
  const files = [
    { path: clipPath, data: Uint8Array.of(0, 1, 254, 255) },
    { path: statsPath, data: '{"version":1}' },
  ];
  await Promise.all([
    publishFiles(files, { message: 'Publish two files' }),
    publishFiles(files, { message: 'Repeat unchanged files' }),
  ]);
  const firstPublish = await head();
  assert.equal(await git(evidenceDir(), 'rev-parse', 'HEAD^'), rootCommit);
  assert.equal(await remoteHead(), firstPublish);
  assert.deepEqual(await readEvidenceFile(clipPath), Buffer.from(files[0].data));

  process.env.NO_PUSH = '1';
  await publishFiles([], { message: 'Remove one file', remove: [clipPath] });
  assert.equal(await readEvidenceFile(clipPath), undefined);
  assert.equal(Buffer.from((await readEvidenceFile(statsPath))!).toString(), files[1].data);
  const removal = await head();
  assert.notEqual(removal, firstPublish);
  assert.equal(await remoteHead(), firstPublish);

  delete process.env.NO_PUSH;
  await publishFiles([], { message: 'Retry pending push' });
  assert.equal(await head(), removal);
  assert.equal(await remoteHead(), removal);

  const writer = join(temp, 'writer');
  await git(temp, 'clone', '--branch', 'evidence', origin, writer);
  await writeFile(join(writer, 'other.txt'), 'remote change\n');
  await git(writer, 'add', 'other.txt');
  await git(writer, ...author, 'commit', '-m', 'Advance local origin');
  await git(writer, 'push', 'origin', 'evidence');
  await publishFiles([{ path: `${archive}/13.json`, data: '{}' }], { message: 'Rebase and publish' });
  assert.equal(await remoteHead(), await head());
  assert.equal(Buffer.from((await readEvidenceFile('other.txt'))!).toString(), 'remote change\n');

  await writeFile(join(evidenceDir(), 'other.txt'), 'dirty worktree\n');
  await syncEvidence();
  assert.equal(await git(evidenceDir(), 'status', '--porcelain'), '');
  assert.equal(await git(clone, 'rev-parse', 'HEAD'), mainHead);
  assert.equal(await git(clone, 'diff', 'HEAD'), '');
  console.log('Evidence publisher self-test passed with a temporary local origin');
} finally {
  assert.equal(dirname(temp), tempRoot);
  await rm(temp, { recursive: true, force: true, maxRetries: 3 });
}
