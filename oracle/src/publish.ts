// DEMO evidence archive. Only the dedicated worktree is used for commits.
import { execFile } from 'node:child_process';
import { lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export const EVIDENCE_BRANCH = 'evidence';
export const EVIDENCE_RAW_BASE: string = process.env.EVIDENCE_RAW_BASE
  ?? 'https://raw.githubusercontent.com/hsankc/traffic-bet/evidence/';

export interface EvidenceFile {
  path: string;
  data: Uint8Array | string;
}

const worktree = '.evidence-worktree';
const remoteRef = `refs/remotes/origin/${EVIDENCE_BRANCH}`;
const author = ['-c', 'user.name=crossline-oracle', '-c', 'user.email=oracle@crossline.invalid'];
const execFileAsync = promisify(execFile);
let queue: Promise<void> = Promise.resolve();

function repoRoot(): string {
  return resolve(process.env.EVIDENCE_REPO_ROOT ?? fileURLToPath(new URL('../../', import.meta.url)));
}

export function evidenceDir(): string {
  return join(repoRoot(), worktree);
}

function git(cwd: string, ...args: string[]) {
  // Keep archived bytes identical to the inputs, including on Windows.
  return execFileAsync('git', ['-c', 'core.autocrlf=false', ...args], {
    cwd, env: { ...process.env, LC_ALL: 'C' },
  });
}

function enqueue(work: () => Promise<void>): Promise<void> {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

async function fileStat(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

async function assertEvidenceWorktree(dir: string): Promise<void> {
  const { stdout: top } = await git(dir, 'rev-parse', '--show-toplevel');
  const { stdout: branch } = await git(dir, 'symbolic-ref', '--short', 'HEAD');
  if (relative(dir, top.trim()) !== '' || branch.trim() !== EVIDENCE_BRANCH) {
    throw new Error(`Expected the ${EVIDENCE_BRANCH} worktree at ${dir}`);
  }
}

export async function syncEvidence(): Promise<void> {
  const root = repoRoot();
  const dir = join(root, worktree);
  return enqueue(async () => {
    let remoteExists = true;
    try {
      await git(root, 'fetch', 'origin', EVIDENCE_BRANCH);
    } catch (error) {
      if (!(error as { stderr?: string }).stderr?.includes(`couldn't find remote ref ${EVIDENCE_BRANCH}`)) throw error;
      remoteExists = false;
    }
    if (await fileStat(dir)) {
      await assertEvidenceWorktree(dir);
      if (remoteExists) await git(dir, 'reset', '--hard', remoteRef);
      return;
    }
    if (remoteExists) {
      await git(root, 'worktree', 'add', '-B', EVIDENCE_BRANCH, worktree, remoteRef);
      return;
    }
    await git(root, 'worktree', 'add', '--detach', worktree);
    await git(dir, 'checkout', '--orphan', EVIDENCE_BRANCH);
    await git(dir, 'rm', '-rf', '--ignore-unmatch', '.');
    await writeFile(join(dir, 'README.md'),
      'Crossline live-mode evidence archive. DEMO data. Source: TfL open data, Powered by TfL Open Data.\n');
    await git(dir, 'add', '--', 'README.md');
    await git(dir, ...author, 'commit', '-m', 'Initialize DEMO evidence archive');
  });
}

async function archivePath(dir: string, path: string): Promise<string> {
  const parts = path.split('/');
  let target = dir;
  for (const part of parts) {
    if (!part || /[\\:\x00-\x1f]/.test(part) || /[. ]$/.test(part)
      || /^(?:\.git|git~\d+)$/i.test(part)) {
      throw new Error(`Invalid evidence path "${path}"`);
    }
    target = join(target, part);
    if ((await fileStat(target))?.isSymbolicLink()) throw new Error(`Symbolic link in evidence path "${path}"`);
  }
  return target;
}

export async function readEvidenceFile(path: string): Promise<Uint8Array | undefined> {
  try {
    return await readFile(await archivePath(evidenceDir(), path));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

async function pushEvidence(dir: string): Promise<void> {
  const { stdout: refs } = await git(dir, 'for-each-ref', '--format=%(refname)', remoteRef);
  if (refs.trim() === remoteRef) {
    const { stdout: ahead } = await git(dir, 'rev-list', '--count', `${remoteRef}..HEAD`);
    if (Number(ahead.trim()) === 0) return;
  }
  try {
    await git(dir, 'push', 'origin', EVIDENCE_BRANCH);
  } catch (error) {
    if (!/\[(?:remote )?rejected\]/.test((error as { stderr?: string }).stderr ?? '')) throw error;
    try {
      await git(dir, ...author, 'pull', '--rebase', 'origin', EVIDENCE_BRANCH);
    } catch (rebaseError) {
      await git(dir, 'rebase', '--abort').catch(() => {});
      throw rebaseError;
    }
    await git(dir, 'push', 'origin', EVIDENCE_BRANCH);
  }
}

export async function publishFiles(files: EvidenceFile[], opts: { message: string; remove?: string[] }): Promise<void> {
  const dir = evidenceDir();
  return enqueue(async () => {
    await assertEvidenceWorktree(dir);
    const paths = await Promise.all(files.map(({ path }) => archivePath(dir, path)));
    const removals = await Promise.all((opts.remove ?? []).map((path) => archivePath(dir, path)));
    for (const [index, { data }] of files.entries()) {
      const path = paths[index];
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, data);
    }
    for (const path of removals) await rm(path, { force: true });
    await git(dir, 'add', '-A');
    const { stdout: changes } = await git(dir, 'diff', '--cached', '--name-only');
    if (changes) await git(dir, ...author, 'commit', '-m', opts.message);
    if (process.env.NO_PUSH !== '1') await pushEvidence(dir);
  });
}
