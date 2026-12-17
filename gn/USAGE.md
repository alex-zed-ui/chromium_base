# Chromium base @CHROMIUM_VERSION@ · Windows x64 · /@CRT@ 和 /@CRT@d

这个预编译 SDK 包含两套静态库和头文件，共用随包的 clang-cl 和 lld-link。CMake 按构建配置自动选择对应的文件和运行库。

| CMake 配置 | CRT | 头文件 | 静态库 |
|---|---|---|---|
| Debug | `/@CRT@d` | `Debug/include/` | `Debug/lib/base.lib` |
| Release、RelWithDebInfo、MinSizeRel | `/@CRT@` | `Release/include/` | `Release/lib/base.lib` |

本机还需安装 Visual Studio 的 C++ 桌面工具（含 ATL）、Windows SDK `10.0.28000.0`、CMake 3.22+ 和 Ninja。

## 运行随包示例

复制整个 SDK 目录。在 x64 VS Developer PowerShell 中，将 `$sdk` 改为 SDK 根目录的实际路径。使用 Ninja Multi-Config 配置一次，即可分别构建两个版本。

```powershell
$sdk = 'D:\sdk\@SDK_NAME@'
cmake -S "$sdk/example" -B build-@CRT@ -G "Ninja Multi-Config" `
  "-DCMAKE_TOOLCHAIN_FILE=$sdk/clang-win-x64.cmake" "-DChromiumBase_DIR=$sdk"
cmake --build build-@CRT@ --config Release
.\build-@CRT@\Release\base_example.exe
cmake --build build-@CRT@ --config Debug
.\build-@CRT@\Debug\base_example.exe
```

示例调用 `base::JSONReader`、`base::FilePath` 和 `base::NumberToString`，成功输出 `Chromium base: count=42`。

## 接入自己的项目

沿用上面的 CMake 配置命令，把 `-S` 指向自己的项目，保留指向 SDK 根目录的 `ChromiumBase_DIR`。在目标定义后添加以下两行。

```cmake
find_package(ChromiumBase CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE ChromiumBase::base)
```

源码可以直接 `#include "base/files/file_path.h"`。如果自己的库在公开头中暴露 base 类型，用 `PUBLIC` 传递依赖。对外交换 C++ 标准库对象的模块也需要使用同一套 libc++ 和 CRT。切换 SDK 时使用单独的 CMake 构建目录，以便 CMake 重新识别工具链。
