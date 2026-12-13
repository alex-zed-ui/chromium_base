import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { hostPlatform, projectRoot, sourceRoot, variants } from './config.mjs';
import { exportHeaders } from './headers.mjs';
import { macSettings } from './mac.mjs';

const dist = path.join(projectRoot, 'dist');
const llvm = path.join(sourceRoot, 'third_party/llvm-build/Release+Asserts');

function chromiumVersion() {
  const file = fs.readFileSync(path.join(sourceRoot, 'chrome/VERSION'), 'utf8');
  const parts = new Map([...file.matchAll(/^(\w+)=(\d+)\s*$/gm)].map(m => [m[1], m[2]]));
  return ['MAJOR', 'MINOR', 'BUILD', 'PATCH'].map(key => {
    if (!parts.has(key)) throw new Error('Missing ' + key + ' in chrome/VERSION');
    return parts.get(key);
  }).join('.');
}

function copy(source, output) {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.copyFileSync(source, output, fs.constants.COPYFILE_FICLONE);
}

// The librarian embeds the full member names in its COFF long-name table.
// Inspect a base compilation unit itself so stale archives cannot be relabeled.
function verifyArchiveRuntime(archive, runtime) {
  const fd = fs.openSync(archive, 'r');
  function read(offset, size) {
    const bytes = Buffer.alloc(size);
    if (fs.readSync(fd, bytes, 0, size, offset) !== size) throw new Error('Incomplete archive: ' + archive);
    return bytes;
  }
  try {
    if (read(0, 8).toString() !== '!<arch>\n') throw new Error('Expected a regular COFF archive: ' + archive);
    let names = Buffer.alloc(0);
    const length = fs.fstatSync(fd).size;
    for (let offset = 8; offset < length;) {
      const header = read(offset, 60).toString('ascii');
      const field = header.slice(0, 16).trim();
      const size = Number(header.slice(48, 58).trim());
      offset += 60;
      if (!Number.isSafeInteger(size) || size < 0 || offset + size > length) throw new Error('Invalid archive member');
      if (field === '//') names = read(offset, size);
      if (/^\/\d+$/.test(field)) {
        const start = Number(field.slice(1));
        const name = names.toString('utf8', start, names.indexOf(0, start)).replaceAll('\\', '/');
        if (name === 'obj/base/base/file_path.obj') {
          const object = read(offset, size).toString('latin1');
          const directive = '/defaultlib:' + runtime + '.lib';
          if (!object.toLowerCase().includes(directive)) throw new Error('FilePath object does not specify ' + directive);
          return;
        }
      }
      offset += size + (size % 2);
    }
    throw new Error('Missing FilePath object in ' + archive);
  } finally {
    fs.closeSync(fd);
  }
}

function compileSettings(build, crt) {
  const file = fs.readFileSync(path.join(build, 'obj/base/base.ninja'), 'utf8');
  const flags = file.match(/^cflags = (.+)$/m)?.[1].trim().split(/\s+/) ?? [];
  const runtimes = flags.filter(f => /^\/M[DT]d?$/.test(f));
  if (runtimes.join() !== '/' + crt || !flags.includes('-m64')) throw new Error('Expected x64 /' + crt + ' in ' + build);
  const names = /^-D(?:DCHECK_ALWAYS_ON|NDEBUG|_DEBUG|_HAS_ITERATOR_DEBUGGING|_ITERATOR_DEBUG_LEVEL|DYNAMIC_ANNOTATIONS_ENABLED|NVALGRIND)(?:=|$)/;
  return file.match(/^defines = (.+)$/m)[1].trim().split(/\s+/).filter(f => names.test(f)).map(f => f.slice(2)).join(' ');
}

function renderTemplates(stage, values, mac) {
  for (const [source, dest] of [
    [mac ? 'ChromiumBaseConfig.mac.cmake' : 'ChromiumBaseConfig.cmake', 'ChromiumBaseConfig.cmake'],
    [mac ? 'clang-mac-arm64.cmake' : 'clang-win-x64.cmake'],
    [mac ? 'USAGE.mac.md' : 'USAGE.md', 'README.md'],
  ]) {
    const template = fs.readFileSync(path.join(projectRoot, 'gn', source), 'utf8');
    const output = template.replace(/@([A-Z_]+)@/g, (token, name) => {
      if (!(name in values)) throw new Error('Unknown SDK template variable ' + token);
      return values[name];
    });
    fs.writeFileSync(path.join(stage, dest ?? source), output);
  }
}

function directories(root) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);
}

function collectLicenses(stage, build) {
  const licenses = path.join(stage, 'licenses');
  copy(path.join(sourceRoot, 'LICENSE'), path.join(licenses, 'Chromium-LICENSE'));
  copy(path.join(sourceRoot, 'third_party/llvm-libc/src/LICENSE.TXT'), path.join(licenses, 'LLVM-LICENSE.txt'));
  const rust = path.join(sourceRoot, 'third_party/rust-toolchain/share/doc/rustc');
  copy(path.join(rust, 'COPYRIGHT-library.html'), path.join(licenses, 'rust/COPYRIGHT-library.html'));
  fs.cpSync(path.join(rust, 'licenses'), path.join(licenses, 'rust/licenses'), { recursive: true });

  const components = new Set();
  for (const parent of ['third_party', 'base/third_party']) {
    for (const root of [path.join(stage, 'include'), path.join(build, 'obj')]) {
      for (const name of directories(path.join(root, parent))) components.add(path.join(parent, name));
    }
  }
  const crates = path.join(build, 'obj/third_party/rust');
  for (const crate of directories(crates)) {
    for (const version of directories(path.join(crates, crate))) components.add(path.join('third_party/rust', crate, version));
  }
  for (const component of components) copyLicenseMetadata(licenses, component);
}

function copyLicenseMetadata(licenses, component) {
  const metadata = path.join(component, 'README.chromium');
  const readme = path.join(sourceRoot, metadata);
  if (!fs.existsSync(readme)) return;
  copy(readme, path.join(licenses, metadata));
  const contents = fs.readFileSync(readme, 'utf8');
  for (const match of contents.matchAll(/^License File:[ \t]*(.+)$/gm)) {
    for (const entry of match[1].split(',').map(name => name.trim())) {
      const relative = entry.startsWith('//') ? entry.slice(2) : path.join(component, entry);
      const source = path.join(sourceRoot, relative);
      if (fs.statSync(source, { throwIfNoEntry: false })?.isFile()) copy(source, path.join(licenses, relative));
    }
  }
}

function copyTools(stage, mac) {
  for (const exe of mac ? ['clang', 'ld64.lld'] : ['clang-cl.exe', 'lld-link.exe']) {
    copy(path.join(llvm, 'bin', exe), path.join(stage, 'toolchain/bin', exe));
  }
  if (mac) fs.symlinkSync('clang', path.join(stage, 'toolchain/bin/clang++'));
  const resource = path.join(llvm, 'lib/clang');
  const versions = directories(resource).filter(name => /^\d+$/.test(name));
  if (versions.length !== 1) throw new Error('Expected one Clang resource version under ' + resource);
  const from = path.join(resource, versions[0]);
  const to = path.join(stage, 'toolchain/lib/clang', versions[0]);
  fs.cpSync(path.join(from, 'include'), path.join(to, 'include'), { recursive: true });
  if (mac) {
    const runtime = 'lib/darwin/libclang_rt.osx.a';
    copy(path.join(from, runtime), path.join(to, runtime));
    return;
  }
  const builtins = 'lib/windows/clang_rt.builtins-x86_64.lib';
  copy(path.join(from, builtins), path.join(to, builtins));
}

async function renameDirectory(source, destination) {
  // Windows may briefly hold newly copied binaries open to scan them.
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.promises.rename(source, destination);
      return;
    } catch (error) {
      if (attempt === 6 || !['EBUSY', 'EACCES', 'EPERM'].includes(error.code)) throw error;
      await delay(200 * (attempt + 1));
    }
  }
}

async function publish(stage, sdk) {
  const backup = sdk + '.previous';
  for (const folder of [sdk, backup]) {
    if (fs.existsSync(folder) && !fs.existsSync(path.join(folder, 'ChromiumBaseConfig.cmake'))) {
      throw new Error('Refusing to replace unrecognized directory ' + folder);
    }
  }
  if (fs.existsSync(backup) && !fs.existsSync(sdk)) await renameDirectory(backup, sdk);
  if (fs.existsSync(backup)) fs.rmSync(backup, { recursive: true, maxRetries: 4 });
  if (fs.existsSync(sdk)) await renameDirectory(sdk, backup);
  try {
    await renameDirectory(stage, sdk);
  } catch (error) {
    if (!fs.existsSync(sdk) && fs.existsSync(backup)) await renameDirectory(backup, sdk);
    throw error;
  }
  if (fs.existsSync(backup)) fs.rmSync(backup, { recursive: true, maxRetries: 4 });
}

function windowsSettings({ crt, debug, build, archive }) {
  const dynamic = crt.startsWith('MD');
  const suffix = debug ? 'd' : '';
  verifyArchiveRuntime(archive, (dynamic ? 'msvcrt' : 'libcmt') + suffix);
  return {
    CRT: crt,
    CMAKE_RUNTIME: 'MultiThreaded' + (debug ? 'Debug' : '') + (dynamic ? 'DLL' : ''),
    CRT_CXX_LIB: (dynamic ? 'msvcprt' : 'libcpmt') + suffix,
    BUILD_DEFINES: compileSettings(build, crt),
  };
}

export async function exportVariant(variant) {
  const { build, archive, library, name, platform, arch, debug } = variant;
  const mac = platform === 'mac';
  const version = chromiumVersion();
  fs.mkdirSync(dist, { recursive: true });
  const sdk = path.join(dist, `chromium-base-${version}-${platform}-${arch}-${name}`);
  const stage = fs.mkdtempSync(path.join(dist, '.export-' + name + '-'));
  try {
    const include = path.join(stage, 'include');
    const count = exportHeaders(variant, include);
    const settings = mac ? macSettings(variant, include) : windowsSettings(variant);
    copy(archive, path.join(stage, 'lib', library));
    renderTemplates(stage, {
      ...settings, CHROMIUM_VERSION: version, BUILD_TYPE: debug ? 'Debug' : 'Release',
    }, mac);
    const files = ['CMakeLists.txt', 'main.cc'];
    if (mac) files.push('apple.mm');
    for (const file of files) copy(path.join(projectRoot, 'example', file), path.join(stage, 'example', file));
    copyTools(stage, mac);
    collectLicenses(stage, build);
    await publish(stage, sdk);
    console.log(`Exported ${count} headers and lib/${library} to ${sdk}`);
    return sdk;
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/export.mjs <config>');
  for (const variant of variants(hostPlatform(), process.argv[2])) await exportVariant(variant);
}
