import { accessSync, constants, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.mjs';

export const localDepot = path.join(projectRoot, '.tools', 'depot_tools');
const windows = process.platform === 'win32';

export function findGclient(directories = [...(process.env.PATH ?? '').split(path.delimiter), localDepot]) {
  for (const dir of directories.filter(Boolean)) {
    const file = path.resolve(dir.replace(/^"|"$/g, ''), windows ? 'gclient.bat' : 'gclient');
    try {
      accessSync(file, constants.X_OK);
      if (statSync(file).isFile()) return file;
    } catch {
      // Skip missing or inaccessible PATH entries.
    }
  }
}

export function depotEnvironment({ gclient = findGclient(), sync = false } = {}) {
  const env = { ...process.env };
  if (gclient) {
    // Keep Windows' original Path spelling so spawn sees only one PATH entry.
    const key = windows ? Object.keys(env).find(k => k.toUpperCase() === 'PATH') ?? 'PATH' : 'PATH';
    env[key] = [path.dirname(gclient), env[key]].filter(Boolean).join(path.delimiter);
  }
  if (windows) env.DEPOT_TOOLS_WIN_TOOLCHAIN = '0';
  // A command line tools selection alone cannot run Chromium's xcodebuild probes.
  const xcode = '/Applications/Xcode.app/Contents/Developer';
  if (process.platform === 'darwin' && !env.DEVELOPER_DIR && existsSync(xcode)) {
    env.DEVELOPER_DIR = xcode;
  }
  if (!sync) env.DEPOT_TOOLS_UPDATE = '0';
  return env;
}
