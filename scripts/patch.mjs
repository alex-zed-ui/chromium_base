import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { hostPlatform, projectRoot, sourceRoot } from './config.mjs';

function gitApply(patch, ...options) {
  const result = spawnSync('git', ['apply', ...options, patch], {
    cwd: sourceRoot,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  return result;
}

function ensurePatch(name) {
  const patch = path.join(projectRoot, 'gn', name);
  const alreadyApplied = () => gitApply(patch, '--reverse', '--check').status === 0;
  if (alreadyApplied()) return;

  const result = gitApply(patch);
  if (result.status === 0) {
    console.log(`Applied gn/${name} to the Chromium checkout.`);
    return;
  }
  // A concurrent build or sync may have applied the same patch first.
  if (!alreadyApplied()) {
    throw new Error(`Could not apply gn/${name} in ${sourceRoot}.\n${result.stderr.trim()}`);
  }
}

export function ensureSourcePatches(platform = hostPlatform()) {
  ensurePatch('skip-angle.patch');
  if (platform === 'win') ensurePatch('windows-crt.patch');
}
