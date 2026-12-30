# Chromium base · macOS arm64 和 Windows x64 静态 SDK

项目固定使用 Chromium `159.0.8154.59`，通过 GN 构建完整的 `//base:base` 和传递依赖，使用 `is_component_build=false`。每个预编译 SDK 都包含静态库、匹配的头文件、Chromium libc++、Clang、LLD 和 CMake 配置。

在项目根目录执行 `node base.mjs sync`。脚本优先使用 PATH 中的 depot_tools，其次查找项目内的 `.tools/depot_tools`，两处均不存在时会从官方仓库下载到后者。依赖不变时可跳过同步。`build` 编译，`export` 导出已编译的库，`package` 依次执行两步，`all` 仅处理本机平台的配置。

### Chromium 源码补丁

`node base.mjs sync` 在依赖和 hooks 同步成功后用 `git apply` 应用以下补丁。`build` 和 `package` 在生成构建文件前也会检查补丁，已应用的会跳过，遇到冲突时会报错并保留本地修改。

- Windows 和 macOS 共用 [skip-angle.patch](gn/skip-angle.patch)，移除 `src/.gn` 对 ANGLE 脚本白名单的引用。Base 不使用 ANGLE，[DEPS.base](DEPS.base) 已省去该仓库。旧工作区中已有的 ANGLE 目录不会被脚本主动删除。
- Windows 额外应用 [windows-crt.patch](gn/windows-crt.patch)，让静态库可以独立选择 CRT。

在项目根目录运行 `git -C src diff HEAD -- .gn build/config/win/BUILD.gn` 可查看补丁产生的修改。升级 Chromium 时，请随固定提交一起核对补丁。

## macOS arm64

构建机使用 Apple Silicon、原生 arm64 Node.js 22 或更新版本、Git 和完整 Xcode。首次启动 Xcode 时完成许可和组件安装。可用 `DEVELOPER_DIR` 指定 Xcode，默认优先使用 `/Applications/Xcode.app`。本版本在 Xcode 27.2 上验证。暂不提供 Intel 和 Universal 2 构建。

```sh
node base.mjs sync
node base.mjs package all
```

仅需要 Release 时运行 `node base.mjs package`，仅需要 Debug 时运行 `node base.mjs package Debug`。中间产物分别位于 `src/out/Base-mac-arm64-Release` 和 `src/out/Base-mac-arm64-Debug`。分发目录为 `dist/chromium-base-159.0.8154.59-mac-arm64-Release` 和对应的 `-Debug`。

消费端需要本机 macOS SDK（Xcode 或 Command Line Tools）、CMake 3.22+ 和 Ninja。保留整个 SDK 目录的可执行权限和相对符号链接。用随包工具链配置一个空构建目录，示例如下。

```sh
sdk="$PWD/dist/chromium-base-159.0.8154.59-mac-arm64-Release"
cmake -S "$sdk/example" -B /tmp/base-example-release -G Ninja \
  "-DCMAKE_TOOLCHAIN_FILE=$sdk/clang-mac-arm64.cmake" \
  "-DChromiumBase_DIR=$sdk" -DCMAKE_BUILD_TYPE=Release
cmake --build /tmp/base-example-release
/tmp/base-example-release/base_example
```

预期输出为 `Chromium base: count=42`。目标最低部署版本为 macOS 13.0。使用 Debug 包时相应切换目录和 `CMAKE_BUILD_TYPE`。自己的项目使用同一配置命令，把 `-S` 指向自己的源目录，在目标定义后添加以下两行。

```cmake
find_package(ChromiumBase CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE Chromium::base)
```

SDK 提供 `lib/libbase.a`，CMake 目标传递 C++23、Chromium libc++ 的 ABI 配置、禁用异常和 RTTI 的选项以及 macOS 系统库和框架。详见 [macOS 使用说明模板](gn/USAGE.mac.md)。在项目根目录运行 `node tests/sdk.mjs "$sdk" Release` 可验证搬迁后的 SDK。

## Windows x64

### 常用命令

在含 `base.mjs` 的项目目录运行。已同步过当前版本的机器可以直接执行第二条。

```powershell
node base.mjs sync
node base.mjs package all
```

按项目使用的 C 运行库（CRT）选择 SDK。动态 CRT 用 `node base.mjs package MD`，静态 CRT 用 `node base.mjs package MT`。每个 SDK 都包含 Debug 和 Release 两套静态库及配套头文件。

| 命令 | 作用 |
|---|---|
| `node base.mjs sync` | 稀疏检出固定提交，同步依赖和工具，最后应用项目补丁 |
| `node base.mjs build MD` | 只编译 `/MD` 的 Release 静态库 |
| `node base.mjs build MDd` | 只编译 `/MDd` 的 Debug 静态库 |
| `node base.mjs export MD` | 用已编好的 `/MD` 和 `/MDd` 两套产物导出动态 CRT SDK |
| `node base.mjs package all` | 编译四种 CRT 配置，导出 MD 和 MT 两个 SDK |

配置名不区分大小写，默认 `MD`。`build` 可单独选择 `MD`、`MDd`、`MT`、`MTd`，或用 `all` 编译全部配置。`package` 和 `export` 按 `MD`、`MT` 或 `all` 处理整包，兼容旧参数 `MDd` 和 `MTd`，分别等同于 `MD` 和 `MT`。`export` 需要两套配置都已编译完成。中断构建后可重新运行同一命令，Ninja 会复用已有对象文件。

### 首次安装环境

1. 安装 **Visual Studio 2026（18.0 或更高版本）**。在 Visual Studio Installer 中勾选「使用 C++ 的桌面开发」，在安装详细信息中选上 MSVC x64/x86 生成工具，以及对应的 C++ MFC 和 ATL 组件。[Visual Studio 下载](https://visualstudio.microsoft.com/downloads/)
2. 安装 **Windows 11 SDK 10.0.28000.2270**。这个版本的头文件和库安装在 `10.0.28000.0` 目录，两个版本号对应同一套 SDK。可以通过 Visual Studio Installer 安装，也可以使用独立安装包。[Windows SDK 下载](https://developer.microsoft.com/windows/downloads/windows-sdk/)
3. 在 SDK 安装器中勾选 **Debugging Tools for Windows**。已安装 SDK 的机器可以在「控制面板 → 程序和功能 → Windows Software Development Kit → 更改」中补装。此 Chromium 版本要求调试工具为 `10.0.26100.3323` 或更新版本。[该版本的 Chromium Windows 构建说明](https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.59/docs/windows_build_instructions.md)

4. 安装 Git for Windows 和 Node.js 22 或更新的 LTS 版本。脚本只用 Node.js 标准库。[Git for Windows](https://git-scm.com/downloads/win) · [Node.js](https://nodejs.org/zh-cn/download)

如需自行管理 depot_tools，可在 PowerShell 中安装和初始化。示例安装路径可替换，后续终端也需要把这个目录加到 PATH。

```powershell
git clone https://chromium.googlesource.com/chromium/tools/depot_tools.git D:\depot_tools
$env:Path = "D:\depot_tools;$env:Path"
$env:DEPOT_TOOLS_WIN_TOOLCHAIN = '0'
cmd.exe /d /c gclient
```

在项目根目录执行 `node base.mjs sync`。Git 先获取固定提交和目录树，再按稀疏规则取文件内容。`.gclient` 引用 `DEPS.base`，由 gclient 下载选定的第三方源码和工具链，并运行 hooks。脚本使用本机 Visual Studio。同步失败后可以重跑同一条命令。[稀疏规则](sparse-checkout.txt) · [依赖清单](DEPS.base)

### 产物与分发

| 分发目录 | Release | Debug |
|---|---|---|
| `dist/chromium-base-win-x64-md/` | `/MD` · `src/out/Base-MD` | `/MDd` · `src/out/Base-MDd` |
| `dist/chromium-base-win-x64-mt/` | `/MT` · `src/out/BaseRelease` | `/MTd` · `src/out/Base-MTd` |

每个构建目录的静态库位于 `lib/base.lib`。导出时，脚本为每种配置收集完整的头文件，包括 `include/gen/` 下的 GN 生成头。两个配置共用 SDK 根目录下的工具链、许可证、示例和 CMake 文件。

```text
chromium-base-win-x64-md/
├── Debug/
│   ├── include/
│   └── lib/base.lib
├── Release/
│   ├── include/
│   └── lib/base.lib
├── toolchain/
├── licenses/
├── example/
├── ChromiumBaseConfig.cmake
├── clang-win-x64.cmake
└── README.md
```

`/MT` 沿用已有的 `BaseRelease` 构建目录。CRT 补丁让静态 base 能独立选择动态或静态 CRT。`/MD` 和 `/MDd` 使用动态 CRT 的内存分配器，并关闭依赖全局 PartitionAlloc 分配器的 BackupRefPtr、指针压缩和 alloc-token 配置。请使用同一包内的头文件和库。项目根目录的 GN 目标负责将 C/C++、汇编、Rust、libc++ 和 Clang 内置函数归档。[GN 归档目标](BUILD.gn)

### 使用预编译 SDK

复制所需的**整个分发目录**到目标机器，安装 Visual Studio C++ 桌面工具（含 ATL）、Windows SDK、CMake 3.22+ 和 Ninja。以 MD 包为例，在 x64 VS Developer PowerShell 中用 Ninja Multi-Config 配置一次，即可在同一构建目录切换 Release 和 Debug。

```powershell
$sdk = 'D:\sdk\chromium-base-win-x64-md'
cmake -S "$sdk/example" -B build-md -G "Ninja Multi-Config" `
  "-DCMAKE_TOOLCHAIN_FILE=$sdk/clang-win-x64.cmake" "-DChromiumBase_DIR=$sdk"
cmake --build build-md --config Release
.\build-md\Release\base_example.exe
cmake --build build-md --config Debug
.\build-md\Debug\base_example.exe
```

两个示例都应输出 `Chromium base: count=42`。切换到 MT 包时将 `$sdk` 指向 `chromium-base-win-x64-mt`，并换用新的构建目录（如 `build-mt`）。

接入自己的项目时，将 `-S` 指向项目源码目录，在目标定义后添加以下两行。

```cmake
find_package(ChromiumBase CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE Chromium::base)
```

将 `ChromiumBase_DIR` 指向 SDK 根目录。CMake 自动匹配头文件、静态库和 CRT。`Debug` 使用 `Debug/`，`Release`、`RelWithDebInfo` 和 `MinSizeRel` 使用 `Release/`。使用随包编译器和 libc++，避免手动覆盖 CRT 编译选项。详见 [Windows 使用说明模板](gn/USAGE.md)。
