import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { projectRoot, sourceRoot } from './config.mjs';

const patch = path.join(projectRoot, 'gn', 'windows-crt.patch');

function gitApply(...options) {
  const result = spawnSync('git', ['apply', ...options, patch], {
    cwd: sourceRoot,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  return result;
}

export function ensureCrtPatch() {
  const alreadyApplied = () => gitApply('--reverse', '--check').status === 0;
  if (alreadyApplied()) return;

  const result = gitApply();
  if (result.status === 0) {
    console.log('Applied gn/windows-crt.patch to the Chromium checkout.');
    return;
  }
  // A concurrent build or sync may have applied the same patch first.
  if (!alreadyApplied()) {
    throw new Error(`Could not apply gn/windows-crt.patch in ${sourceRoot}.\n${result.stderr.trim()}`);
  }
}
