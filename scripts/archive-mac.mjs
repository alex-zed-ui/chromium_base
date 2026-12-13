import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import path from 'node:path';

// Ninja's response file contains both newline-separated objects and
// space-separated Rust libraries. Preserve quoted and backslash-escaped paths.
function* linkInputs(response) {
  let word = '';
  let quote = '';
  let escaped = false;
  for (const char of fs.readFileSync(response, 'utf8')) {
    if (escaped) {
      word += char;
      escaped = false;
    } else if (char === '\\' && quote !== "'") {
      escaped = true;
    } else if (quote) {
      if (char === quote) quote = '';
      else word += char;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (/\s/.test(char)) {
      if (word) yield word;
      word = '';
    } else {
      word += char;
    }
  }
  if (quote || escaped) throw new Error('Unterminated path in ' + response);
  if (word) yield word;
}

function members(archive) {
  return execFileSync('xcrun', ['ar', 't', archive], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    .split('\n').filter(name => name && !name.startsWith('__.SYMDEF'));
}

function rustObjects(archive, directory) {
  // libtool can silently skip an entire rlib if lib.rmeta comes first.
  // Extract each crate separately so equal member names cannot collide.
  const names = members(archive).filter(name => !/\.rmeta(?:-link)?$/.test(name));
  if (new Set(names).size !== names.length ||
      names.some(name => path.basename(name) !== name || !name.endsWith('.o'))) {
    throw new Error('Unexpected Rust archive members in ' + archive);
  }
  if (!names.length) return [];
  fs.mkdirSync(directory);
  execFileSync('xcrun', ['ar', 'x', path.resolve(archive), ...names], { cwd: directory });
  return names.map(name => path.join(directory, name));
}

function build(output, response) {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const work = fs.mkdtempSync(path.join(path.dirname(output), '.archive-'));
  try {
    const inputs = [];
    let count = 0;
    for (const file of linkInputs(response)) {
      if (file.endsWith('.rlib')) {
        const objects = rustObjects(file, path.join(work, String(inputs.length)));
        inputs.push(...objects);
        count += objects.length;
      } else if (file.endsWith('.o') || file.endsWith('.a')) {
        inputs.push(file);
        count += file.endsWith('.o') ? 1 : members(file).length;
      } else {
        throw new Error('Unexpected GN link input: ' + file);
      }
    }
    const list = path.join(work, 'inputs');
    const archive = path.join(work, 'libbase.a');
    fs.writeFileSync(list, inputs.join('\n') + '\n');
    execFileSync('xcrun', ['libtool', '-static', '-D', '-no_warning_for_no_symbols',
      '-filelist', list, '-o', archive], { stdio: 'inherit' });
    const arch = execFileSync('xcrun', ['lipo', '-archs', archive], { encoding: 'utf8' }).trim();
    if (arch !== 'arm64') throw new Error('Expected arm64 archive, found ' + arch);
    const actual = members(archive).length;
    if (!count || actual !== count) throw new Error('Expected ' + count + ' object files, archived ' + actual);
    fs.renameSync(archive, output);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

build(process.argv[2], process.argv[3]);
