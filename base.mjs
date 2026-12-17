import { hostPlatform, sdkGroups, variants } from './scripts/config.mjs';

const help = `Chromium base · Windows x64 / macOS arm64

  node base.mjs sync               下载源码、同步所需依赖和工具链
  node base.mjs build   [config|all]  编译静态库
  node base.mjs export  [config|all]  导出已编译的库、头文件和 CMake 配置
  node base.mjs package [config|all]  编译并导出 SDK

  macOS arm64 默认 Release，可选 Release、Debug。
  Windows x64 默认 MD。build 可选 MD、MDd、MT、MTd。
  Windows 的 export 和 package 按 MD 或 MT 分包，每包包含 Release 和 Debug。
  MDd、MTd 也可用于选择对应的整包。all 依次处理本平台的所有配置。`;

async function runGroup(command, group) {
  const { platform, arch } = group[0];
  console.log(`\n[${command}] ${platform}-${arch} ${group.map(v => v.name).join(', ')}`);
  if (command !== 'export') {
    const { buildVariant } = await import('./scripts/build.mjs');
    for (const variant of group) {
      console.log(`[${variant.name}] ${await buildVariant(variant)}`);
    }
  }
  if (command !== 'build') {
    const { exportSdk } = await import('./scripts/export.mjs');
    const sdk = await exportSdk(group);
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
  const groups = command === 'build' ? [variants(platform, choice)] : sdkGroups(platform, choice);
  for (const group of groups) await runGroup(command, group);
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
