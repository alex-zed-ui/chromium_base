# Chromium base @CHROMIUM_VERSION@ · Windows x64 · /@CRT@

这个 SDK 提供 `@BUILD_TYPE@` 的 `lib/base.lib`。使用原生 base C++ 接口的项目须使用随包的 clang-cl、Chromium libc++ 头文件和 `/@CRT@` 运行库配置。消费端另需安装 Visual Studio 的 C++ 桌面工具（含 ATL）、Windows SDK `10.0.28000.0`、CMake 和 Ninja。

## 运行随包示例

复制整个 SDK 目录。在 x64 的 VS Developer PowerShell 中，将下面的路径换成 SDK 的实际位置，然后运行：

```powershell
$sdk = 'D:\sdk\chromium-base-@CHROMIUM_VERSION@-win-x64-@CRT@'
cmake -S "$sdk/example" -B build-@CRT@ -G Ninja "-DCMAKE_TOOLCHAIN_FILE=$sdk/clang-win-x64.cmake" "-DChromiumBase_DIR=$sdk" -DCMAKE_BUILD_TYPE=@BUILD_TYPE@
cmake --build build-@CRT@
.\build-@CRT@\base_example.exe
```

示例调用 `base::JSONReader`、`base::FilePath` 和 `base::NumberToString`，成功输出 `Chromium base: count=42`。

## 接入自己的项目

沿用上面的 CMake 配置命令，把 `-S` 指向自己的项目，并在目标定义后添加：

```cmake
find_package(ChromiumBase CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE ChromiumBase::base)
```

源码可以直接 `#include "base/files/file_path.h"`。如果自己的库在公开头中暴露 base 类型，用 `PUBLIC` 传递依赖。对外交换 C++ 标准库对象的模块也需要使用同一套 libc++ 和 CRT。切换 SDK 时使用单独的 CMake 构建目录，以便 CMake 重新识别工具链。
