import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const [source, config] = process.argv.slice(2);
if (!source || !['Debug', 'Release'].includes(config)) {
  throw new Error('Usage: node tests/sdk.mjs <SDK directory> Release|Debug');
}
const mac = process.platform === 'darwin';
const work = mkdtempSync(path.join(tmpdir(), 'Chromium Base SDK '));
const sdk = path.join(work, 'relocated sdk');
const toolchain = mac ? 'clang-mac-arm64.cmake' : 'clang-win-x64.cmake';
try {
  cpSync(source, sdk, { recursive: true, verbatimSymlinks: true });
  const options = { cwd: work, stdio: 'inherit' };
  execFileSync('cmake', ['-S', path.join(sdk, 'example'), '-B', 'build', '-G', 'Ninja',
    '-DCMAKE_TOOLCHAIN_FILE=' + path.join(sdk, toolchain), '-DChromiumBase_DIR=' + sdk,
    '-DCMAKE_BUILD_TYPE=' + config], options);
  execFileSync('cmake', ['--build', 'build'], options);
  const exe = path.join(work, 'build', mac ? 'base_example' : 'base_example.exe');
  const output = execFileSync(exe, { cwd: work, encoding: 'utf8' }).trim();
  assert.equal(output, 'Chromium base: count=42');
  console.log(output);
} finally {
  rmSync(work, { recursive: true, force: true });
}
