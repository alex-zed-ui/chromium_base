import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { hostPlatform, sdkGroups, sourceRoot, variants } from '../scripts/config.mjs';
import { depotEnvironment, findGclient } from '../scripts/depot.mjs';

test('only native macOS arm64 and Windows x64 hosts are supported', () => {
  assert.equal(hostPlatform('darwin', 'arm64'), 'mac');
  assert.equal(hostPlatform('win32', 'x64'), 'win');
  for (const [os, cpu] of [['darwin', 'x64'], ['win32', 'arm64'], ['linux', 'x64']]) {
    assert.throws(() => hostPlatform(os, cpu), /Unsupported host/);
  }
});

test('macOS defaults to Release and isolates each arm64 configuration', () => {
  const all = variants('mac', 'ALL');
  assert.deepEqual(variants('mac'), [all[0]]);
  assert.deepEqual(variants('mac', 'debug'), [all[1]]);
  assert.deepEqual(all.map(v => [v.name, v.debug]), [['Release', false], ['Debug', true]]);
  for (const v of all) {
    assert.equal(v.arch, 'arm64');
    assert.equal(v.crt, null);
    assert.equal(v.archive, path.join(sourceRoot, 'out', `Base-mac-arm64-${v.name}`, 'lib', 'libbase.a'));
    assert.equal(v.gn, path.join(sourceRoot, 'buildtools', 'mac', 'gn'));
    assert.equal(path.basename(v.ninja), 'ninja');
  }
});

test('Windows preserves MD by default and all existing CRT output directories', () => {
  const all = variants('win', 'all');
  assert.deepEqual(variants('win'), [all[0]]);
  assert.deepEqual(variants('win', 'mt'), [all[2]]);
  assert.deepEqual(all.map(v => v.crt), ['MD', 'MDd', 'MT', 'MTd']);
  assert.deepEqual(all.map(v => v.debug), [false, true, false, true]);
  assert.deepEqual(all.map(v => path.basename(v.build)), ['Base-MD', 'Base-MDd', 'BaseRelease', 'Base-MTd']);
  assert.equal(all[2].archive, path.join(sourceRoot, 'out', 'BaseRelease', 'lib', 'base.lib'));
  assert.equal(all[0].gn, path.join(sourceRoot, 'buildtools', 'win', 'gn.exe'));
  assert.equal(path.basename(all[0].ninja), 'ninja.exe');
});

test('Windows publishes both build types once per CRT family', () => {
  const [md, mdd, mt, mtd] = variants('win', 'all');
  assert.deepEqual(sdkGroups('win', 'all'), [[md, mdd], [mt, mtd]]);
  assert.deepEqual(sdkGroups('win'), [[md, mdd]]);
  assert.deepEqual(sdkGroups('win', 'md'), [[md, mdd]]);
  assert.deepEqual(sdkGroups('win', 'MDd'), [[md, mdd]]);
  assert.deepEqual(sdkGroups('win', 'MT'), [[mt, mtd]]);
  assert.deepEqual(sdkGroups('win', 'mtd'), [[mt, mtd]]);
  assert.deepEqual(variants('win', 'MDd'), [mdd]);
  assert.throws(() => sdkGroups('win', 'Release'), /Unknown configuration/);
});

test('macOS still publishes one SDK per build type', () => {
  const [release, debug] = variants('mac', 'all');
  assert.deepEqual(sdkGroups('mac', 'all'), [[release], [debug]]);
  assert.deepEqual(sdkGroups('mac', 'Debug'), [[debug]]);
});

test('configuration names cannot cross platforms', () => {
  assert.throws(() => variants('mac', 'MD'), /Unknown configuration/);
  assert.throws(() => variants('win', 'Debug'), /Unknown configuration/);
  assert.throws(() => variants('mac', ''), /Unknown configuration/);
});

test('depot_tools lookup and build environment stay local to the child', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'depot tools-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const gclient = path.join(dir, process.platform === 'win32' ? 'gclient.bat' : 'gclient');
  assert.equal(findGclient([dir]), undefined);
  writeFileSync(gclient, '', { mode: 0o755 });
  assert.equal(findGclient(['', `"${dir}"`]), gclient);
  const { PATH, DEPOT_TOOLS_UPDATE } = process.env;
  const env = depotEnvironment({ gclient });
  const key = Object.keys(env).find(k => k.toUpperCase() === 'PATH');
  assert.equal(env[key].split(path.delimiter)[0], dir);
  assert.equal(env.DEPOT_TOOLS_UPDATE, '0');
  assert.equal(depotEnvironment({ gclient, sync: true }).DEPOT_TOOLS_UPDATE, DEPOT_TOOLS_UPDATE);
  assert.equal(process.env.PATH, PATH);
  assert.equal(process.env.DEPOT_TOOLS_UPDATE, DEPOT_TOOLS_UPDATE);
});
