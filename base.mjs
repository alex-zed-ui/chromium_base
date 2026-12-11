import { crtOptions } from './scripts/config.mjs';

const help = `Chromium base · Windows x64

  node base.mjs sync               下载源码、同步所需依赖和工具链
  node base.mjs build   [CRT|all]  编译静态库
  node base.mjs export  [CRT|all]  导出已编译的库、头文件和 CMake 配置
  node base.mjs package [CRT|all]  编译并导出 SDK

  CRT 默认 MD，可选 MD、MDd、MT、MTd，all 依次处理四种配置。`;

function selectVariants(choice = 'MD') {
  if (choice.toLowerCase() === 'all') return crtOptions;
  const variant = crtOptions.find(crt => crt.toLowerCase() === choice.toLowerCase());
  if (!variant) throw new Error(`未知 CRT「${choice}」。可选 ${crtOptions.join('、')}、all。`);
  return [variant];
}

async function runVariant(command, crt) {
  console.log(`\n[${command}] Windows x64 /${crt}`);
  if (command !== 'export') {
    const { buildVariant } = await import('./scripts/build.mjs');
    const library = await buildVariant(crt);
    console.log(`静态库：${library}`);
  }
  if (command !== 'build') {
    const { exportVariant } = await import('./scripts/export.mjs');
    const sdk = await exportVariant(crt);
    console.log(`SDK：${sdk}`);
  }
}

async function main(args) {
  const [command, choice] = args;
  if (!command || ['help', '-h', '--help'].includes(command)) {
    console.log(help);
    return;
  }
  if (command === 'sync' && args.length === 1) {
    const { syncSource } = await import('./scripts/sync.mjs');
    await syncSource();
    return;
  }
  if (!['build', 'export', 'package'].includes(command) || args.length > 2) {
    throw new Error(help);
  }
  for (const crt of selectVariants(choice)) await runVariant(command, crt);
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
