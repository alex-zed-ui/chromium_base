import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/, '');
export const sourceRoot = path.join(projectRoot, 'src');
export const crtOptions = ['MD', 'MDd', 'MT', 'MTd'];

export function buildDirectory(crt) {
  if (!crtOptions.includes(crt)) throw new Error(`Unknown CRT: ${crt}`);
  // Keep the original Release /MT output so an existing checkout can reuse it.
  return path.join(sourceRoot, 'out', crt === 'MT' ? 'BaseRelease' : `Base-${crt}`);
}
