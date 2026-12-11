# Chromium base · Windows x64 静态 SDK

项目固定使用 Chromium `159.0.8154.59`。分发目录按版本和 CRT 命名，每个目录都提供同名的 **`lib/base.lib`**、匹配的头文件、Chromium libc++、clang-cl、lld-link 和 CMake 配置。四种构建均使用 `is_component_build=false`。

## 常用命令

在含 `base.mjs` 的项目目录运行。已同步过当前版本的机器可以直接执行第二条。

```powershell
node base.mjs sync
node base.mjs package all
```

只需要常用的 Release `/MD` 包时，运行 `node base.mjs package MD`。也可以单独执行编译和导出：

| 命令 | 作用 |
|---|---|
| `node base.mjs sync` | 稀疏检出固定提交，同步依赖和工具，最后应用项目补丁 |
| `node base.mjs build MD` | 增量构建该配置的 `lib/base.lib` |
| `node base.mjs export MD` | 把该配置已经编好的静态库、头文件及工具链导出成 SDK |
| `node base.mjs package all` | 依次构建并导出四个独立的 SDK |

`build`、`export`、`package` 支持 `MD`、`MT`、`MDd`、`MTd` 和 `all`，省略参数时使用 `MD`。中断构建后可重新运行同一命令，Ninja 会复用该配置已有的对象文件。

## 首次安装环境

1. 安装 Visual Studio 和 Windows SDK

1. 安装 **Visual Studio 2026（18.0 或更高版本）**。在 Visual Studio Installer 中勾选「使用 C++ 的桌面开发」，在安装详细信息中选上 MSVC x64/x86 生成工具，以及对应的 C++ MFC 和 ATL 组件。[Visual Studio 下载](https://visualstudio.microsoft.com/downloads/)
2. 安装 **Windows 11 SDK 10.0.28000.2270**。这个版本的头文件和库安装在 `10.0.28000.0` 目录，两个版本号对应同一套 SDK。可以通过 Visual Studio Installer 安装，也可以使用独立安装包。[Windows SDK 下载](https://developer.microsoft.com/windows/downloads/windows-sdk/)
3. 在 SDK 安装器中勾选 **Debugging Tools for Windows**。已安装 SDK 的机器可以在「控制面板 → 程序和功能 → Windows Software Development Kit → 更改」中补装。此 Chromium 版本要求调试工具为 `10.0.26100.3323` 或更新版本。[该版本的 Chromium Windows 构建说明](https://chromium.googlesource.com/chromium/src/+/refs/tags/159.0.8154.59/docs/windows_build_instructions.md)

4. 安装 Git for Windows 和 Node.js 22 或更新的 LTS 版本。脚本只用 Node.js 标准库。[Git for Windows](https://git-scm.com/downloads/win) · [Node.js](https://nodejs.org/zh-cn/download)

在 PowerShell 中安装和初始化 depot_tools。示例安装路径可替换，后续终端也需要把这个目录加到 PATH。

```powershell
git clone https://chromium.googlesource.com/chromium/tools/depot_tools.git D:\depot_tools
$env:Path = "D:\depot_tools;$env:Path"
$env:DEPOT_TOOLS_WIN_TOOLCHAIN = '0'
cmd.exe /d /c gclient
```

在项目根目录执行 `node base.mjs sync`。Git 先获取固定提交和目录树，再按稀疏规则取文件内容。`.gclient` 引用 `DEPS.base`，由 gclient 下载选定的第三方源码和工具链，并运行 hooks。脚本使用本机 Visual Studio。同步失败后可以重跑同一条命令。[稀疏规则](sparse-checkout.txt) · [依赖清单](DEPS.base)

### 管理对 Chromium 源码的修改

项目 Git 管理 `gn/windows-crt.patch`，`src/` 由同步脚本生成。依赖和 hooks 成功后，脚本用 `git apply` 将补丁应用到 `src/build/config/win/BUILD.gn`。已应用时会跳过；遇到与本地修改冲突的补丁时会报错，保留现场。直接在旧工作区运行 `build` 或 `package` 也会执行同一检查。[CRT 补丁](gn/windows-crt.patch)

在项目根目录运行 `git -C src diff HEAD -- build/config/win/BUILD.gn` 可以查看当前源码相对上游的修改。升级 Chromium 时，请随固定提交一起核对和更新补丁。

## 产物与分发

| CRT | 配置 | 构建产物 | 分发目录（位于 `dist/`） |
|---|---|---|---|
| `/MD` | Release，动态 CRT | `src/out/Base-MD/lib/base.lib` | `chromium-base-159.0.8154.59-win-x64-MD/` |
| `/MT` | Release，静态 CRT | `src/out/BaseRelease/lib/base.lib` | `chromium-base-159.0.8154.59-win-x64-MT/` |
| `/MDd` | Debug，动态 CRT | `src/out/Base-MDd/lib/base.lib` | `chromium-base-159.0.8154.59-win-x64-MDd/` |
| `/MTd` | Debug，静态 CRT | `src/out/Base-MTd/lib/base.lib` | `chromium-base-159.0.8154.59-win-x64-MTd/` |

`/MT` 沿用已有的 `BaseRelease` 构建目录。CRT 补丁让静态 base 能独立选择动态或静态 CRT。`/MD` 和 `/MDd` 使用动态 CRT 的内存分配器，并关闭依赖全局 PartitionAlloc 分配器的 BackupRefPtr、指针压缩和 alloc-token 配置。请使用同一包内的头文件和库。项目根目录的 GN 目标负责将 C/C++、汇编、Rust、libc++ 和 Clang 内置函数归档。[GN 归档目标](BUILD.gn)

复制所需的**整个分发目录**到目标机器。以 `/MD` 为例，在 x64 VS Developer PowerShell 中运行：

```powershell
$sdk = 'D:\sdk\chromium-base-159.0.8154.59-win-x64-MD'
cmake -S "$sdk/example" -B build-MD -G Ninja "-DCMAKE_TOOLCHAIN_FILE=$sdk/clang-win-x64.cmake" "-DChromiumBase_DIR=$sdk" -DCMAKE_BUILD_TYPE=Release
cmake --build build-MD
.\build-MD\base_example.exe
```

在自己的 CMake 项目中使用 `find_package(ChromiumBase CONFIG REQUIRED)` 和 `target_link_libraries(my_app PRIVATE ChromiumBase::base)`。消费项目使用所选 SDK 的编译器、libc++ 和 CRT；目标机提供 Visual Studio C++ 工具及 Windows SDK。每个分发目录自带该 CRT 的 README 和可运行示例。
