if(TARGET ChromiumBase::base)
  return()
endif()

set(_base_sdk "${CMAKE_CURRENT_LIST_DIR}")
file(REAL_PATH "${_base_sdk}/toolchain/bin/clang++" _base_compiler)
file(REAL_PATH "${CMAKE_CXX_COMPILER}" _base_selected_compiler)
if(NOT CMAKE_SYSTEM_NAME STREQUAL "Darwin" OR
   NOT CMAKE_OSX_ARCHITECTURES STREQUAL "arm64" OR
   NOT _base_selected_compiler STREQUAL _base_compiler)
  set(ChromiumBase_FOUND FALSE)
  set(ChromiumBase_NOT_FOUND_MESSAGE
      "Configure a new macOS arm64 build with -DCMAKE_TOOLCHAIN_FILE=${_base_sdk}/clang-mac-arm64.cmake")
  return()
endif()
if(NOT CMAKE_OSX_DEPLOYMENT_TARGET VERSION_GREATER_EQUAL "@MACOS_MIN@")
  set(ChromiumBase_FOUND FALSE)
  set(ChromiumBase_NOT_FOUND_MESSAGE "ChromiumBase requires macOS @MACOS_MIN@ or later.")
  return()
endif()
if((CMAKE_CONFIGURATION_TYPES AND NOT CMAKE_CONFIGURATION_TYPES STREQUAL "@BUILD_TYPE@") OR
   (NOT CMAKE_CONFIGURATION_TYPES AND NOT CMAKE_BUILD_TYPE STREQUAL "@BUILD_TYPE@"))
  set(ChromiumBase_FOUND FALSE)
  set(ChromiumBase_NOT_FOUND_MESSAGE "Use this ChromiumBase SDK with @BUILD_TYPE@ only.")
  return()
endif()

add_library(ChromiumBase::base STATIC IMPORTED)
set_target_properties(ChromiumBase::base PROPERTIES
  IMPORTED_LOCATION "${_base_sdk}/lib/libbase.a"
  SYSTEM FALSE
  IMPORTED_NO_SYSTEM TRUE)

# Preserve GN's include order, including the libc++ configuration headers.
foreach(_base_dir IN ITEMS @INCLUDE_DIRS@)
  target_include_directories(ChromiumBase::base INTERFACE "${_base_sdk}/include/${_base_dir}")
endforeach()
target_compile_definitions(ChromiumBase::base INTERFACE @BUILD_DEFINES@)
set(_base_cxx_flags @CXX_FLAGS@)
target_compile_options(ChromiumBase::base INTERFACE
  "$<$<COMPILE_LANGUAGE:CXX,OBJCXX>:${_base_cxx_flags}>"
  "$<$<COMPILE_LANGUAGE:OBJCXX>:-fobjc-arc>")
target_link_libraries(ChromiumBase::base INTERFACE @MAC_LIBS@)
target_link_options(ChromiumBase::base INTERFACE @MAC_LINK_OPTIONS@)

unset(_base_cxx_flags)
unset(_base_compiler)
unset(_base_selected_compiler)
unset(_base_sdk)
