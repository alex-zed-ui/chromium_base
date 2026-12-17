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

function checkWindowsConfig() {
  const commands = execFileSync('ninja', ['-C', 'build', '-t', 'commands', 'base_example'],
    { cwd: work, encoding: 'utf8' }).replaceAll('\\', '/');
  const other = config === 'Debug' ? 'Release' : 'Debug';
  assert.ok(commands.includes(`/${config}/include/gen`), 'Expected matching generated headers');
  assert.ok(commands.includes(`/${config}/lib/base.lib`), 'Expected matching static library');
  assert.ok(!commands.includes(`/${other}/include`), 'Mixed SDK header paths');

  const family = path.basename(source).match(/-(md|mt)$/i)?.[1].toUpperCase();
  if (!family) return; // A consumer may have renamed the SDK directory.
  const suffix = config === 'Debug' ? 'd' : '';
  const runtime = family === 'MD' ? 'msvcprt' : 'libcpmt';
  const flags = [...commands.matchAll(/\s[-/](M[DT]d?)\b/g)].map(match => match[1]);
  assert.deepEqual([...new Set(flags)], [family + suffix]);
  assert.ok(commands.includes(`/DEFAULTLIB:${runtime}${suffix}.lib`));
}

try {
  cpSync(source, sdk, { recursive: true, verbatimSymlinks: true });
  const options = { cwd: work, stdio: 'inherit' };
  execFileSync('cmake', ['-S', path.join(sdk, 'example'), '-B', 'build', '-G', 'Ninja',
    '-DCMAKE_TOOLCHAIN_FILE=' + path.join(sdk, toolchain), '-DChromiumBase_DIR=' + sdk,
    '-DCMAKE_BUILD_TYPE=' + config], options);
  if (!mac) checkWindowsConfig();
  execFileSync('cmake', ['--build', 'build'], options);
  const exe = path.join(work, 'build', mac ? 'base_example' : 'base_example.exe');
  const output = execFileSync(exe, { cwd: work, encoding: 'utf8' }).trim();
  assert.equal(output, 'Chromium base: count=42');
  console.log(output);
} finally {
  rmSync(work, { recursive: true, force: true });
}
