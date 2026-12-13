import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import path from 'node:path';
import { rootArgs, sourceRoot } from './config.mjs';
import { depotEnvironment } from './depot.mjs';

export function describe(variant, label) {
  const args = ['desc', variant.build, label, '--format=json', ...rootArgs(variant)];
  const json = execFileSync(variant.gn, args, {
    cwd: sourceRoot,
    env: depotEnvironment(),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(json);
}

function* generatedHeaders(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const name = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* generatedHeaders(name);
    else if (entry.name.endsWith('.h')) yield name;
  }
}

function checkoutRelative(root, file) {
  const name = path.relative(root, file);
  if (name === '..' || name.startsWith('..' + path.sep) || path.isAbsolute(name)) return null;
  return name;
}

function gnHeaders(targets) {
  const headers = [];
  for (const target of Object.values(targets)) {
    if (target.testonly) continue;
    // GN documents '*' when the target exposes all of its source headers.
    const entries = target.public?.includes('*') ? target.sources : target.public;
    for (const file of entries ?? []) {
      if (/\.(?:h|hh|hpp|inc|inl|def)$/.test(file)) headers.push(file);
    }
  }
  return headers;
}

function includeResolver(roots) {
  const cache = new Map();
  return (name, local) => {
    const candidate = local && path.resolve(local, name);
    if (candidate && fs.statSync(candidate, { throwIfNoEntry: false })?.isFile()) return candidate;
    if (!cache.has(name)) {
      const found = roots.map(root => path.resolve(root, name))
        .find(file => fs.statSync(file, { throwIfNoEntry: false })?.isFile());
      cache.set(name, found);
    }
    return cache.get(name);
  };
}

export function exportHeaders(variant, destination) {
  const source = sourceRoot;
  const { build } = variant;
  const gnPath = name => name.startsWith('//') ? path.resolve(source, name.slice(2)) : path.resolve(name);
  const targets = describe(variant, '//base/*');
  if (!targets['//base:base']) throw new Error('GN did not describe //base:base');
  const gen = path.join(build, 'gen');
  const libcxx = path.join(source, 'third_party/libc++/src/include');
  const roots = [...targets['//base:base'].include_dirs.map(gnPath), libcxx];
  const findInclude = includeResolver(roots);
  const headers = new Set(gnHeaders(targets).map(gnPath));

  // Include extensionless libc++ headers as well as Chromium's ABI overrides.
  const manifest = fs.readFileSync(path.join(source, 'buildtools/third_party/libc++/libcxx_headers.gni'), 'utf8');
  for (const match of manifest.matchAll(/^\s*"(\/\/third_party\/libc\+\+\/src\/include\/[^"]+)"/gm)) {
    headers.add(gnPath(match[1]));
  }
  for (const name of ['__config_site', '__assertion_handler']) {
    headers.add(path.join(source, 'buildtools/third_party/libc++', name));
  }
  if (variant.platform === 'mac') {
    for (const file of generatedHeaders(path.join(source, 'third_party/libc++abi/src/include'))) headers.add(file);
  }
  for (const name of ['base', 'build']) {
    for (const file of generatedHeaders(path.join(gen, name))) headers.add(file);
  }

  // Set iterators visit newly inserted headers. This follows literal includes
  // in inline definitions even if the base build never instantiated them.
  for (const file of headers) {
    if (checkoutRelative(libcxx, file) !== null) continue;
    const content = fs.readFileSync(file, 'utf8');
    const includes = /^[\t ]*#[\t ]*(?:include|import)[\t ]*([<"])([^>"\r\n]+)[>"]/gm;
    for (const match of content.matchAll(includes)) {
      const name = findInclude(match[2], match[1] === '"' ? path.dirname(file) : null);
      if (name) headers.add(name);
    }
  }

  for (const file of headers) {
    const generated = checkoutRelative(gen, file);
    const relative = generated === null ? checkoutRelative(source, file) : path.join('gen', generated);
    if (relative === null) throw new Error('Unexpected external header: ' + file);
    const output = path.join(destination, relative);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(file, output);
  }
  return headers.size;
}
