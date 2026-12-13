import { hostPlatform, variants } from './scripts/config.mjs';

const help = `Chromium base · Windows x64 / macOS arm64

  node base.mjs sync               下载源码、同步所需依赖和工具链
  node base.mjs build   [config|all]  编译静态库
  node base.mjs export  [config|all]  导出已编译的库、头文件和 CMake 配置
  node base.mjs package [config|all]  编译并导出 SDK

  macOS arm64 默认 Release，可选 Release、Debug。
  Windows x64 默认 MD，可选 MD、MDd、MT、MTd。all 依次处理本平台的所有配置。`;

async function runVariant(command, variant) {
  console.log(`\n[${command}] ${variant.platform}-${variant.arch} ${variant.name}`);
  if (command !== 'export') {
    const { buildVariant } = await import('./scripts/build.mjs');
    const library = await buildVariant(variant);
    console.log(`静态库：${library}`);
  }
  if (command !== 'build') {
    const { exportVariant } = await import('./scripts/export.mjs');
    const sdk = await exportVariant(variant);
    console.log(`SDK：${sdk}`);
  }
}

async function main(args) {
  const [command, choice] = args;
  if (!command || ['help', '-h', '--help'].includes(command)) {
    console.log(help);
    return;
  }
  const platform = hostPlatform();
  if (command === 'sync' && args.length === 1) {
    const { syncSource } = await import('./scripts/sync.mjs');
    await syncSource();
    return;
  }
  if (!['build', 'export', 'package'].includes(command) || args.length > 2) {
    throw new Error(help);
  }
  for (const variant of variants(platform, choice)) await runVariant(command, variant);
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
