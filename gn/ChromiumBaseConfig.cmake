# Usage: find_package(ChromiumBase CONFIG REQUIRED)
if(TARGET ChromiumBase::base)
  return()
endif()

if(NOT WIN32 OR NOT CMAKE_CXX_COMPILER_ARCHITECTURE_ID STREQUAL "x64" OR
   NOT CMAKE_CXX_COMPILER_ID STREQUAL "Clang" OR
   NOT CMAKE_CXX_COMPILER_FRONTEND_VARIANT STREQUAL "MSVC")
  set(ChromiumBase_FOUND FALSE)
  set(ChromiumBase_NOT_FOUND_MESSAGE
      "Use the Windows x64 clang-cl.exe supplied with this ChromiumBase SDK.")
  return()
endif()

set(ChromiumBase_VERSION "@CHROMIUM_VERSION@")
add_library(ChromiumBase::base STATIC IMPORTED)
set_target_properties(ChromiumBase::base PROPERTIES
  IMPORTED_CONFIGURATIONS "Release;Debug"
  IMPORTED_LOCATION_RELEASE "${CMAKE_CURRENT_LIST_DIR}/Release/lib/base.lib"
  IMPORTED_LOCATION_DEBUG "${CMAKE_CURRENT_LIST_DIR}/Debug/lib/base.lib"
  MAP_IMPORTED_CONFIG_RELWITHDEBINFO Release
  MAP_IMPORTED_CONFIG_MINSIZEREL Release
  SYSTEM FALSE
  IMPORTED_NO_SYSTEM TRUE)

# Each configuration carries its own generated headers and libc++ overrides.
function(_chromium_base_headers config condition)
  set(inc "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/${config}/include")
  target_include_directories(ChromiumBase::base INTERFACE
    "$<${condition}:${inc}/buildtools/third_party/libc++>"
    "$<${condition}:${inc}/third_party/libc++/src/include>"
    "$<${condition}:${inc}>"
    "$<${condition}:${inc}/gen>")
  foreach(dir IN ITEMS
      base/allocator/partition_allocator/src
      gen/base/allocator/partition_allocator/src
      third_party/abseil-cpp
      third_party/boringssl/src/include
      third_party/perfetto/include
      gen/third_party/perfetto/build_config
      gen/third_party/perfetto
      third_party/protobuf/src
      third_party/protobuf/third_party/utf8_range
      third_party/zlib)
    if(IS_DIRECTORY "${inc}/${dir}")
      target_include_directories(ChromiumBase::base INTERFACE "$<${condition}:${inc}/${dir}>")
    endif()
  endforeach()
endfunction()
_chromium_base_headers(Debug "$<CONFIG:Debug>")
_chromium_base_headers(Release "$<NOT:$<CONFIG:Debug>>")

target_compile_definitions(ChromiumBase::base INTERFACE
  "$<$<CONFIG:Debug>:@DEBUG_DEFINES@>"
  "$<$<NOT:$<CONFIG:Debug>>:@RELEASE_DEFINES@>"
  _LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_EXTENSIVE
  _LIBCPP_DISABLE_VISIBILITY_ANNOTATIONS _LIBCPP_INSTRUMENTED_WITH_ASAN=0
  WIN32 _WINDOWS NOMINMAX WIN32_LEAN_AND_MEAN UNICODE _UNICODE
  WINVER=0x0A00 _WIN32_WINNT=0x0A00 NTDDI_VERSION=NTDDI_WIN11_BR
  WINAPI_FAMILY=WINAPI_FAMILY_DESKTOP_APP PSAPI_VERSION=2 WINCRYPT_USE_SYMBOL_PREFIX
  CERT_CHAIN_PARA_HAS_EXTRA_FIELDS _SECURE_ATL _ATL_NO_OPENGL
  __WRL_ENABLE_FUNCTION_STATICS__ _CRT_RAND_S USE_AURA=1
  PROTOBUF_MESSAGE_GLOBALS_TEMPORARY_OPTOUT)
target_compile_options(ChromiumBase::base INTERFACE
  /utf-8 -fmsc-version=1934
  "$<$<COMPILE_LANGUAGE:CXX>:/std:c++23preview;/GR-;/EHs-c-;-fcomplete-member-pointers>")

# Libraries from //base:base and //build/config:default_libs in this build.
target_link_libraries(ChromiumBase::base INTERFACE
  advapi32 bcrypt cfgmgr32 comdlg32 crypt32 dbghelp delayimp dnsapi gdi32
  kernel32 legacy_stdio_definitions msimg32 ntdll odbc32 odbccp32 ole32
  oleaut32 onecore pdh powrprof propsys setupapi shcore shell32 shlwapi
  synchronization tbs user32 userenv usp10 uuid version wbemuuid wininet
  winmm winspool wintrust ws2_32)
target_link_options(ChromiumBase::base INTERFACE
  "/DEFAULTLIB:@CRT_CXX_LIB@$<$<CONFIG:Debug>:d>.lib" /alternatename:hypotf=_hypotf
  /DELAYLOAD:api-ms-win-shcore-scaling-l1-1-1.dll
  /DELAYLOAD:api-ms-win-core-realtime-l1-1-1.dll
  /DELAYLOAD:api-ms-win-power-base-l1-1-0.dll
  /DELAYLOAD:api-ms-win-power-setting-l1-1-0.dll
  /DELAYLOAD:cfgmgr32.dll /DELAYLOAD:powrprof.dll /DELAYLOAD:setupapi.dll
  /DELAYLOAD:shcore.dll /DELAYLOAD:tbs.dll)
