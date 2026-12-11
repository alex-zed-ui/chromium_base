import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildDirectory, projectRoot, sourceRoot } from './config.mjs';
import { ensureCrtPatch } from './patch.mjs';

const gnDir = path.join(projectRoot, 'gn');

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: sourceRoot,
      env: { ...process.env, DEPOT_TOOLS_WIN_TOOLCHAIN: '0' },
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

function variantArgs(crt) {
  const dynamic = crt.startsWith('MD');
  const args = [`is_debug = ${crt.endsWith('d')}`, `chromium_base_dynamic_crt = ${dynamic}`];
  if (dynamic) {
    // The embedding process and the static base library must share the DLL
    // allocator. BackupRefPtr, pointer compression and alloc-token require PA-E.
    args.push('use_allocator_shim = false', 'enable_backup_ref_ptr_support = false',
      'enable_pointer_compression_support = false', 'use_alloc_token = false');
  }
  return args.join('\n');
}

export async function buildVariant(crt) {
  const directory = buildDirectory(crt);
  const gn = path.join(sourceRoot, 'buildtools', 'win', 'gn.exe');
  const ninja = path.join(sourceRoot, 'third_party', 'ninja', 'ninja.exe');
  const rootLabel = projectRoot.replaceAll('\\', '/');
  const common = await readFile(path.join(gnDir, 'args.gn'), 'utf8');
  ensureCrtPatch();
  await run(gn, ['gen', directory, `--root-target=${rootLabel}`,
    `--root-pattern=${rootLabel}:base_lib`, `--args=${common}\n${variantArgs(crt)}\n`]);
  const memoryJobs = Math.floor(os.totalmem() / (2 * 1024 ** 3));
  const jobs = Math.max(1, Math.min(20, os.availableParallelism(), memoryJobs));
  await run(ninja, ['-C', directory, '-j', String(jobs), 'base_lib']);
  const library = path.join(directory, 'lib', 'base.lib');
  await stat(library);
  return library;
}
