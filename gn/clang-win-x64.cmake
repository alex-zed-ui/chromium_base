# Use with CMake's Ninja generator in an x64 Visual Studio developer shell.
set(CMAKE_C_COMPILER "${CMAKE_CURRENT_LIST_DIR}/toolchain/bin/clang-cl.exe")
set(CMAKE_CXX_COMPILER "${CMAKE_CURRENT_LIST_DIR}/toolchain/bin/clang-cl.exe")
set(CMAKE_LINKER "${CMAKE_CURRENT_LIST_DIR}/toolchain/bin/lld-link.exe")
set(CMAKE_MSVC_RUNTIME_LIBRARY @CMAKE_RUNTIME@)
