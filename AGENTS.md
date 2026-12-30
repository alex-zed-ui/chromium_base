# Chromium Base 静态 SDK 维护指南

本项目稀疏检出固定版本的 Chromium，编译完整的 `//base:base` 及其传递依赖，将静态库、配套头文件、编译器和链接器导出给独立 CMake 项目。保持各平台对外接口一致。

```cmake
find_package(ChromiumBase CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE Chromium::base)
```

## 项目结构

```text
chromium_base/
├── AGENTS.md                        # 维护约定与验证流程
├── README.md                        # 平台环境、构建和接入说明
├── base.mjs                         # 统一入口，按宿主选择配置
├── .gclient                         # 固定 Chromium 提交，指向 DEPS.base
├── DEPS.base                        # 精简的外部依赖、工具链及 hooks
├── sparse-checkout.txt              # Chromium 主仓库的稀疏检出规则
├── BUILD.gn                         # 两阶段归档与 macOS 链接对照目标
├── gn/
│   ├── args.gn                      # 各平台共用的 GN 参数
│   ├── skip-angle.patch             # 移除 Chromium .gn 对 ANGLE 脚本白名单的引用
│   ├── windows-crt.patch            # 允许 Windows 静态库独立选择 CRT
│   ├── clang-win-x64.cmake          # Windows 工具链模板
│   ├── clang-mac-arm64.cmake        # macOS 工具链模板
│   ├── ChromiumBaseConfig.cmake     # Windows 的 CMake 包配置模板
│   ├── ChromiumBaseConfig.mac.cmake # macOS 的 CMake 包配置模板
│   ├── USAGE.md                     # Windows 随包说明
│   └── USAGE.mac.md                 # macOS 随包说明
├── scripts/
│   ├── config.mjs                   # 平台、配置、输出目录、GN 入口参数
│   ├── depot.mjs                    # 查找 depot_tools，设置子进程环境
│   ├── sync.mjs                     # 稀疏检出、依赖同步、工具初始化
│   ├── patch.mjs                    # 幂等应用通用补丁和 Windows CRT 补丁
│   ├── build.mjs                    # 生成 GN 参数，调用 GN 和 Ninja
│   ├── archive-mac.mjs              # 合并 Darwin 对象，校验架构与数量
│   ├── headers.mjs                  # 收集公共头、生成头及传递依赖
│   ├── mac.mjs                      # 从 GN 提取 macOS 编译与链接设置
│   └── export.mjs                   # 组装 SDK、收集许可证、发布及回滚
├── example/
│   ├── CMakeLists.txt               # 独立消费项目
│   ├── main.cc                      # 跨平台 JSON、文件路径与数字转换
│   └── apple.mm                     # NSString、线程池与临时文件读写
├── tests/
│   ├── config.test.mjs              # 平台配置与工具选择测试
│   └── sdk.mjs                      # 搬迁 SDK 后重新配置、编译和运行
├── .tools/                          # 可选的本地 depot_tools，自动生成
├── src/                             # Chromium 独立检出，自动生成
│   └── out/                         # 按平台和配置隔离的增量构建目录
└── dist/                            # 可分发的 SDK，自动生成
```

## 维护约定

- 项目自维护的自动化脚本和测试统一使用 **Node.js 22+ 的 `.mjs` 和内置模块**。不新增 Python 或 Shell 脚本。保留 GN 和 CMake 原生构建文件。Chromium 和 depot_tools 自带的上游脚本照常运行。
- 在仓库根目录工作。先看 `git status`，保留用户修改。不要提交 `src/`、`dist/`、`.tools/` 或依赖缓存，也不要靠手工修改生成目录修复构建。必要的上游改动以补丁保存在 `gn/`，只在对应平台幂等应用。
- 主仓库文件缺失时检查 `sparse-checkout.txt`。外部 Git 仓库、CIPD、GCS 工具包及 hooks 缺失时检查 `DEPS.base`。保持精简检出，保留现有提交校验。升级时一起核对 `.gclient`、该提交的 `src/DEPS`、工具哈希、GN 参数、`gn/*.patch`、模板和文档中的版本。
- 工具和 SDK 路径应当可搬迁。在 CMake 中使用 `CMAKE_CURRENT_LIST_DIR` 和本机 SDK 探测，禁止写入开发机绝对路径。发布时保留暂存目录和失败回滚机制，逐配置配套分发库、头文件、工具链和许可证。

### AI 协作署名

凡使用 AI 大模型或 AI Agent 工具完成的修改，提交时必须在 commit 消息末尾添加 `Co-authored-by:` 署名。署名与正文之间空一行，按实际使用的模型名称、版本和提供方邮箱填写。

示例: `Co-authored-by: Agent工具(可选) 大模型名称及版本 <github关联邮箱>`

比如使用 Codex 6.3 Astra 时写作

```text
Co-authored-by: Codex 6.3 Astra <noreply@openai.com>
```

使用 Claude Code 的 Opus 4.8 时写作

```text
Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>
```

## 构建入口

从 `node base.mjs help` 查看命令。首次构建或依赖变更时执行 `node base.mjs sync`。优先使用 PATH 中的 depot_tools，其次使用 `.tools/depot_tools`，都没有时自动下载。首次同步需能访问 Chromium 的源码、工具包和上游依赖服务。

| 宿主 | 支持的配置 | 快速构建并导出 |
| --- | --- | --- |
| macOS arm64，完整 Xcode | Release（默认）、Debug | `node base.mjs package Release` |
| Windows x64，VS 开发者终端 | MD（默认）、MDd、MT、MTd | `node base.mjs package MD` |

`build` 只编译，`export` 只导出已有产物，`package` 顺序执行两步。`all` 只覆盖当前平台。Windows MT 沿用 `src/out/BaseRelease`。CRT 选项、补丁和 Windows 工具链环境变量仅用于 Windows。

## 静态归档流程

```text
       //base:base + //build/config:executable_deps
                           │
                           ▼
       base_native（complete_static_lib，关闭薄归档）
                           │
                           ▼
         archive（GN 提供原生对象和 Rust rlibs）
                 ┌─────────┴─────────┐
                 ▼                   ▼
            Windows x64          macOS arm64
             lld-link          archive-mac.mjs
                 │              ar + libtool
                 ▼                   ▼
            lib/base.lib         lib/libbase.a
```

- GN 从 `src/` 加载项目根目录的 `BUILD.gn`。生成与查询目标共用 `scripts/config.mjs` 中的 `rootArgs`。保留 `is_component_build=false` 和完整归档，确保静态库脱离 `src/out/` 后仍然可用。
- macOS 按 crate 解开 `.rlib`，过滤 `.rmeta` 和 `.rmeta-link`，校验合并后的对象数和架构。默认工具链下的 `base_probe` 提供链接对照，供 `scripts/mac.mjs` 提取最低部署版本、ABI 选项、系统库和框架。调整参数后核对真实链接命令，避免导出 Chromium 私有插件或模块缓存路径。
- `scripts/headers.mjs` 从 GN 公共头、生成头、libc++ 和传递引用收集文件。两平台最终都导出 `ChromiumBaseConfig.cmake`。macOS 使用随包 Clang、LLD 和本机 Apple SDK，Windows 使用随包 clang-cl、lld-link 和本机 VS、Windows SDK。

## 验证流程

1. 运行 `node --test tests/config.test.mjs` 和 `git diff --check`。
2. 修改构建或打包后，在受影响的原生平台执行 `node base.mjs package all`。再次执行，检查 Ninja 是否复用已有对象。
3. 将 CMake 3.22+ 和 Ninja 加入 PATH，逐包运行搬迁测试。下面的版本号随项目升级更新。

```sh
node tests/sdk.mjs dist/chromium-base-159.0.8154.59-mac-arm64-Release Release
node tests/sdk.mjs dist/chromium-base-159.0.8154.59-mac-arm64-Debug Debug
```

Windows 测试传入对应的 `win-x64-*` 目录，MD 和 MT 使用 `Release`，MDd 和 MTd 使用 `Debug`。脚本将 SDK 复制到含空格的临时路径，用全新的构建目录编译和运行示例，预期输出 `Chromium base: count=42`。交付时注明实际验证的平台和配置，以及未跑的测试。
