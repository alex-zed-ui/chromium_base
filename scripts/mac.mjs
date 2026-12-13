import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { projectRoot, sourceRoot } from './config.mjs';
import { depotEnvironment } from './depot.mjs';
import { describe } from './headers.mjs';

// Use the ordinary executable target to obtain the public compile settings
// and system link requirements without exporting Chromium's private flags.
export function macSettings(variant, include) {
  const arch = execFileSync('xcrun', ['lipo', '-archs', variant.archive],
    { encoding: 'utf8', env: depotEnvironment() }).trim();
  if (arch !== variant.arch) throw new Error('Unexpected architecture: ' + arch);
  const label = projectRoot + ':base_probe';
  const [probe] = Object.values(describe(variant, label));
  const flags = [...probe.cflags, ...probe.cflags_cc];
  const minimum = flags.find(f => /^-mmacosx?-version-min=/.test(f))?.split('=')[1];
  const settings = flags.filter(f => /^(-std=|-fno-exceptions$|-fno-rtti$|-nostdinc\+\+$)/.test(f));
  if (!minimum || !settings.includes('-nostdinc++') || !probe.ldflags.includes('-nostdlib++') ||
      probe.defines.includes('NDEBUG') === variant.debug) {
    throw new Error('Unexpected macOS build configuration in ' + variant.build);
  }
  const dirs = new Set(['buildtools/third_party/libc++', 'third_party/libc++/src/include',
    'third_party/libc++abi/src/include', '.', 'gen']);
  for (const dir of probe.include_dirs) {
    const absolute = dir.startsWith('//') ? path.join(sourceRoot, dir.slice(2)) : dir;
    const base = absolute.startsWith(variant.build + '/') ? variant.build : sourceRoot;
    const relative = path.relative(base, absolute);
    if (relative && !relative.startsWith('..') && existsSync(path.join(include, relative))) dirs.add(relative);
  }
  const defines = probe.defines.filter(d =>
    /^(_LIBCPP|_LIBCXXABI|DCHECK_ALWAYS_ON|NDEBUG|_DEBUG|DYNAMIC_ANNOTATIONS_ENABLED|NVALGRIND|PROTOBUF_)/.test(d));
  // The packaged Clang driver locates libclang_rt.osx.a in its resource dir.
  const libs = probe.libs.filter(lib => !lib.endsWith('/libclang_rt.osx.a'));
  if (libs.some(lib => lib.includes('/'))) throw new Error('Unexpected macOS link inputs: ' + libs);
  const options = probe.ldflags.filter(f => ['-nostdlib++', '-Wl,-ObjC', '-Wl,-dead_strip'].includes(f));
  for (const [name, option] of [['frameworks', '-framework'], ['weak_frameworks', '-weak_framework']]) {
    for (const framework of probe[name] ?? []) {
      options.push(`"SHELL:${option} ${framework.replace(/\.framework$/, '')}"`);
    }
  }
  return {
    MACOS_MIN: minimum,
    BUILD_DEFINES: defines.join(' '),
    CXX_FLAGS: settings.join(' '),
    INCLUDE_DIRS: [...dirs].join(' '),
    MAC_LIBS: libs.join(' '),
    MAC_LINK_OPTIONS: options.join(' '),
  };
}
