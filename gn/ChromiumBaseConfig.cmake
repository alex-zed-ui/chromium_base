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

set(_base_sdk "${CMAKE_CURRENT_LIST_DIR}")
set(_base_include "${_base_sdk}/include")
add_library(ChromiumBase::base STATIC IMPORTED)
set_target_properties(ChromiumBase::base PROPERTIES
  IMPORTED_LOCATION "${_base_sdk}/lib/base.lib"
  SYSTEM FALSE
  IMPORTED_NO_SYSTEM TRUE)

# Keep libc++ and Chromium's __config_site ahead of the system STL.
target_include_directories(ChromiumBase::base BEFORE INTERFACE
  "${_base_include}/buildtools/third_party/libc++"
  "${_base_include}/third_party/libc++/src/include"
  "${_base_include}"
  "${_base_include}/gen")
foreach(_base_dir IN ITEMS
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
  if(IS_DIRECTORY "${_base_include}/${_base_dir}")
    target_include_directories(ChromiumBase::base INTERFACE "${_base_include}/${_base_dir}")
  endif()
endforeach()

target_compile_definitions(ChromiumBase::base INTERFACE
  @BUILD_DEFINES@
  _LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_EXTENSIVE
  _LIBCPP_DISABLE_VISIBILITY_ANNOTATIONS _LIBCPP_INSTRUMENTED_WITH_ASAN=0
  WIN32 _WINDOWS NOMINMAX WIN32_LEAN_AND_MEAN UNICODE _UNICODE
  WINVER=0x0A00 _WIN32_WINNT=0x0A00 NTDDI_VERSION=NTDDI_WIN11_BR
  WINAPI_FAMILY=WINAPI_FAMILY_DESKTOP_APP PSAPI_VERSION=2 WINCRYPT_USE_SYMBOL_PREFIX
  CERT_CHAIN_PARA_HAS_EXTRA_FIELDS _SECURE_ATL _ATL_NO_OPENGL
  __WRL_ENABLE_FUNCTION_STATICS__ _CRT_RAND_S USE_AURA=1
  PROTOBUF_MESSAGE_GLOBALS_TEMPORARY_OPTOUT)
target_compile_options(ChromiumBase::base INTERFACE
  /@CRT@ /utf-8 -fmsc-version=1934
  "$<$<COMPILE_LANGUAGE:CXX>:/std:c++23preview;/GR-;/EHs-c-;-fcomplete-member-pointers>")

# Libraries from //base:base and //build/config:default_libs in this build.
target_link_libraries(ChromiumBase::base INTERFACE
  advapi32 bcrypt cfgmgr32 comdlg32 crypt32 dbghelp delayimp dnsapi gdi32
  kernel32 legacy_stdio_definitions msimg32 ntdll odbc32 odbccp32 ole32
  oleaut32 onecore pdh powrprof propsys setupapi shcore shell32 shlwapi
  synchronization tbs user32 userenv usp10 uuid version wbemuuid wininet
  winmm winspool wintrust ws2_32)
target_link_options(ChromiumBase::base INTERFACE
  /DEFAULTLIB:@CRT_CXX_LIB@.lib /alternatename:hypotf=_hypotf
  /DELAYLOAD:api-ms-win-shcore-scaling-l1-1-1.dll
  /DELAYLOAD:api-ms-win-core-realtime-l1-1-1.dll
  /DELAYLOAD:api-ms-win-power-base-l1-1-0.dll
  /DELAYLOAD:api-ms-win-power-setting-l1-1-0.dll
  /DELAYLOAD:cfgmgr32.dll /DELAYLOAD:powrprof.dll /DELAYLOAD:setupapi.dll
  /DELAYLOAD:shcore.dll /DELAYLOAD:tbs.dll)

unset(_base_include)
unset(_base_sdk)
