import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { projectRoot, sourceRoot } from './config.mjs';
import { ensureCrtPatch } from './patch.mjs';

const git = process.platform === 'win32' ? 'git.exe' : 'git';

function pinnedSource() {
  const spec = readFileSync(path.join(projectRoot, '.gclient'), 'utf8');
  const match = spec.match(/^\s*["']url["']\s*:\s*["']([^"'\n]+)@([0-9a-f]{40})["']/m);
  if (!match) throw new Error('Expected a Chromium URL pinned to a full commit in .gclient.');
  // Use the same public Chromium mirror as the project's manual sparse checkout.
  const url = match[1] === 'https://chromium.googlesource.com/chromium/src.git'
    ? 'https://github.com/chromium/chromium.git' : match[1];
  return { url, revision: match[2] };
}

function gitValue(...args) {
  return execFileSync(git, ['-C', sourceRoot, ...args], { encoding: 'utf8' }).trim();
}

function run(exe, args, options = {}) {
  execFileSync(exe, args, { cwd: projectRoot, stdio: 'inherit', ...options });
}

async function retry(label, operation) {
  for (let attempt = 1; ; attempt++) {
    try {
      operation();
      return;
    } catch (error) {
      if (attempt >= 3 || error.status == null) throw error;
      console.error(`${label} failed (exit ${error.status}); retrying (${attempt}/2).`);
      await delay(attempt * 1000);
    }
  }
}

function initializeSource(url, revision) {
  mkdirSync(sourceRoot, { recursive: true });
  if (readdirSync(sourceRoot).length) throw new Error(`Expected an empty source directory: ${sourceRoot}`);
  // Publish the configured Git directory atomically so an interrupted fetch can resume.
  const stage = mkdtempSync(path.join(projectRoot, '.base-sync-'));
  try {
    run(git, ['init', '--quiet', stage]);
    run(git, ['-C', stage, 'remote', 'add', 'origin', url]);
    for (const [key, value] of Object.entries({
      'core.longpaths': 'true', 'core.autocrlf': 'false',
      'remote.origin.promisor': 'true', 'remote.origin.partialclonefilter': 'blob:none',
      'chromiumbase.initializing': revision,
    })) {
      run(git, ['-C', stage, 'config', key, value]);
    }
    renameSync(path.join(stage, '.git'), path.join(sourceRoot, '.git'));
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

function currentHead() {
  const result = spawnSync(git, ['-C', sourceRoot, 'rev-parse', '--quiet', '--verify', 'HEAD'],
                           { encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status === 1) return null;
  if (result.status !== 0) throw new Error(result.stderr.trim() || 'Cannot read Chromium HEAD.');
  return result.stdout.trim();
}

async function checkoutSource() {
  const { url, revision } = pinnedSource();
  if (!existsSync(path.join(sourceRoot, '.git'))) initializeSource(url, revision);
  const head = currentHead();
  if (head === revision) {
    console.log(`Using existing Chromium checkout at ${revision}.`);
    return;
  }
  if (head) throw new Error(`Existing src is at ${head}. The project expects ${revision}.`);
  if (gitValue('config', '--get', 'chromiumbase.initializing') !== revision ||
      gitValue('remote', 'get-url', 'origin') !== url) {
    throw new Error(`Existing src does not match this download: ${sourceRoot}`);
  }
  const patterns = readFileSync(path.join(projectRoot, 'sparse-checkout.txt'));
  run(git, ['-C', sourceRoot, 'sparse-checkout', 'set', '--no-cone', '--stdin'],
      { input: patterns, stdio: ['pipe', 'inherit', 'inherit'] });
  await retry('Chromium fetch', () => run(git, ['-C', sourceRoot, 'fetch', '--depth=1',
    '--filter=blob:none', '--no-tags', '--no-recurse-submodules', 'origin', revision]));
  await retry('Chromium checkout', () => run(git, ['-C', sourceRoot, 'checkout',
    '--detach', '--no-overwrite-ignore', '--no-recurse-submodules', revision]));
  if (currentHead() !== revision) throw new Error('Chromium revision verification failed.');
}

function gclientCommand() {
  const name = process.platform === 'win32' ? 'gclient.bat' : 'gclient';
  for (const dir of (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    const file = path.resolve(dir.replace(/^"|"$/g, ''), name);
    if (existsSync(file)) return file;
  }
  throw new Error(`Add Chromium depot_tools to PATH so ${name} can be found.`);
}

async function syncDependencies(gclient) {
  if (process.platform !== 'win32') {
    await retry('gclient sync', () => run(gclient, ['sync', '--no-history']));
    return;
  }
  const env = { ...process.env, BASE_SYNC_GCLIENT: gclient, DEPOT_TOOLS_WIN_TOOLCHAIN: '0' };
  // Expand the quoted batch path once, without CALL reparsing PATH characters.
  const args = ['/d', '/v:off', '/s', '/c', '""%BASE_SYNC_GCLIENT%" sync --no-history"'];
  await retry('gclient sync', () => run(process.env.ComSpec || 'cmd.exe', args,
    { env, windowsVerbatimArguments: true }));
}

export async function syncSource() {
  const gclient = gclientCommand();
  await checkoutSource();
  await syncDependencies(gclient);
  ensureCrtPatch();
}
