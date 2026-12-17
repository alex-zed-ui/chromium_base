import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/, '');
export const sourceRoot = path.join(projectRoot, 'src');
export const crtOptions = ['MD', 'MDd', 'MT', 'MTd'];
const macOptions = ['Release', 'Debug'];

export function hostPlatform(os = process.platform, cpu = process.arch) {
  if (os === 'darwin' && cpu === 'arm64') return 'mac';
  if (os === 'win32' && cpu === 'x64') return 'win';
  throw new Error(`Unsupported host ${os}/${cpu}. Use native arm64 Node on macOS or x64 Node on Windows.`);
}

export function variants(platform, choice) {
  const mac = platform === 'mac';
  const options = mac ? macOptions : crtOptions;
  const selected = (choice ?? options[0]).toLowerCase();
  const names = selected === 'all' ? options : options.filter(s => s.toLowerCase() === selected);
  if (!names.length) throw new Error(`Unknown configuration "${choice}". Choose ${options.join(', ')} or all.`);
  return names.map(name => {
    const arch = mac ? 'arm64' : 'x64';
    const debug = mac ? name === 'Debug' : name.endsWith('d');
    // Keep the original Windows Release /MT output for existing checkouts.
    const out = mac ? `Base-mac-${arch}-${name}` : name === 'MT' ? 'BaseRelease' : `Base-${name}`;
    const build = path.join(sourceRoot, 'out', out);
    const library = mac ? 'libbase.a' : 'base.lib';
    return {
      platform, arch, name, build, debug, library,
      crt: mac ? null : name,
      archive: path.join(build, 'lib', library),
      gn: path.join(sourceRoot, 'buildtools', platform, mac ? 'gn' : 'gn.exe'),
      ninja: path.join(sourceRoot, 'third_party', 'ninja', mac ? 'ninja' : 'ninja.exe'),
    };
  });
}

// Build individual CRTs, but always publish a complete Windows SDK per family.
export function sdkGroups(platform, choice) {
  const selected = variants(platform, choice);
  if (platform === 'mac') return selected.map(variant => [variant]);

  const families = new Set(selected.map(variant => variant.crt.slice(0, 2)));
  const all = variants(platform, 'all');
  return [...families].map(crt => all.filter(variant => variant.crt.startsWith(crt)));
}

export function rootArgs({ platform }) {
  const entry = projectRoot.replaceAll('\\', '/');
  const pattern = platform === 'mac' ? '*' : 'base_lib';
  return [`--root-target=${entry}`, `--root-pattern=${entry}:${pattern}`];
}
