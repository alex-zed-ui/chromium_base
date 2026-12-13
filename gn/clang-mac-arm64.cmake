# Configure compilers before project() so CMake probes the packaged Clang.
set(CMAKE_C_COMPILER "${CMAKE_CURRENT_LIST_DIR}/toolchain/bin/clang")
set(CMAKE_CXX_COMPILER "${CMAKE_CURRENT_LIST_DIR}/toolchain/bin/clang++")
set(CMAKE_OBJC_COMPILER "${CMAKE_C_COMPILER}")
set(CMAKE_OBJCXX_COMPILER "${CMAKE_CXX_COMPILER}")
set(CMAKE_LINKER "${CMAKE_CURRENT_LIST_DIR}/toolchain/bin/ld64.lld")
set(CMAKE_EXE_LINKER_FLAGS_INIT "-fuse-ld=lld")
set(CMAKE_SHARED_LINKER_FLAGS_INIT "-fuse-ld=lld")
set(CMAKE_MODULE_LINKER_FLAGS_INIT "-fuse-ld=lld")
set(CMAKE_OSX_ARCHITECTURES "arm64" CACHE STRING "Target architecture")
set(CMAKE_OSX_DEPLOYMENT_TARGET "@MACOS_MIN@" CACHE STRING "Minimum macOS version")

if(NOT CMAKE_OSX_SYSROOT)
  execute_process(COMMAND xcrun --sdk macosx --show-sdk-path
    OUTPUT_VARIABLE _base_sysroot OUTPUT_STRIP_TRAILING_WHITESPACE
    COMMAND_ERROR_IS_FATAL ANY)
  set(CMAKE_OSX_SYSROOT "${_base_sysroot}" CACHE PATH "Local macOS SDK")
  unset(_base_sysroot)
endif()

get_property(_base_multi_config GLOBAL PROPERTY GENERATOR_IS_MULTI_CONFIG)
if(_base_multi_config)
  set(CMAKE_CONFIGURATION_TYPES "@BUILD_TYPE@" CACHE STRING "SDK configuration")
else()
  set(CMAKE_BUILD_TYPE "@BUILD_TYPE@" CACHE STRING "SDK configuration")
endif()
unset(_base_multi_config)
