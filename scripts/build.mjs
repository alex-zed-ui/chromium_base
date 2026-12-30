import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { projectRoot, rootArgs, sourceRoot } from './config.mjs';
import { depotEnvironment } from './depot.mjs';
import { ensureSourcePatches } from './patch.mjs';

const gnDir = path.join(projectRoot, 'gn');

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: sourceRoot,
      env: depotEnvironment(),
      stdio: 'inherit',
      windowsHide: true,
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${path.basename(command)} exited with ${signal ?? code}`));
    });
  });
}

function variantArgs({ platform, arch, debug, crt }) {
  const args = [`target_os = "${platform}"`, `target_cpu = "${arch}"`, `is_debug = ${debug}`];
  if (platform === 'mac') return args.join('\n');
  const dynamic = crt.startsWith('MD');
  args.push(`chromium_base_dynamic_crt = ${dynamic}`);
  if (dynamic) {
    // The embedding process and the static base library must share the DLL
    // allocator. BackupRefPtr, pointer compression and alloc-token require PA-E.
    args.push('use_allocator_shim = false', 'enable_backup_ref_ptr_support = false',
      'enable_pointer_compression_support = false', 'use_alloc_token = false');
  }
  return args.join('\n');
}

export async function buildVariant(variant) {
  const { build: directory, gn, ninja, archive, platform } = variant;
  const common = await readFile(path.join(gnDir, 'args.gn'), 'utf8');
  ensureSourcePatches(platform);
  if (platform === 'mac') await run('xcodebuild', ['-version']);
  await run(gn, ['gen', directory, ...rootArgs(variant), `--args=${common}\n${variantArgs(variant)}\n`]);
  const memoryJobs = Math.floor(os.totalmem() / (2 * 1024 ** 3));
  const jobs = Math.max(1, Math.min(20, os.availableParallelism(), memoryJobs));
  await run(ninja, ['-C', directory, '-j', String(jobs), 'base_lib']);
  await stat(archive);
  return archive;
}
