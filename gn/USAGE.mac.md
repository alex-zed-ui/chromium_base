# Chromium base @CHROMIUM_VERSION@ · macOS arm64 · @BUILD_TYPE@

本包提供 `lib/libbase.a`、配套头文件、Chromium Clang 和 LLD，最低部署版本为 macOS @MACOS_MIN@。请在 Apple Silicon Mac 上安装 Xcode 或 Command Line Tools、CMake 3.22 及以上版本和 Ninja。工具链通过 `xcrun` 查找本机 macOS SDK。

## 运行示例

复制整个 SDK 目录并保留工具链的可执行权限和符号链接。在 SDK 根目录运行下列命令。

```sh
sdk="$PWD"
cmake -S "$sdk/example" -B build-@BUILD_TYPE@ -G Ninja \
  "-DCMAKE_TOOLCHAIN_FILE=$sdk/clang-mac-arm64.cmake" \
  "-DChromiumBase_DIR=$sdk" -DCMAKE_BUILD_TYPE=@BUILD_TYPE@
cmake --build build-@BUILD_TYPE@
./build-@BUILD_TYPE@/base_example
```

示例验证 JSON 解析、文件路径处理、数字格式化、线程池文件读写和 Objective-C++ 的 `NSString` 转换。成功时输出 `Chromium base: count=42`。

## 接入自己的项目

沿用上述配置命令，把 `-S` 指向自己的项目。在 CMake 中启用 C++，使用 `.mm` 文件时也启用 `OBJCXX`。在定义目标后添加以下两行。

```cmake
find_package(ChromiumBase CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE ChromiumBase::base)
```

公开头文件中使用 base 类型的库应通过 `PUBLIC` 传递依赖。跨模块传递标准库对象时，各模块须使用相同的 libc++ 配置。切换 SDK 或构建类型时，请使用新的 CMake 构建目录。
