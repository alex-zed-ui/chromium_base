cmake_minimum_required(VERSION 3.22)
project(base_example LANGUAGES CXX)

if(APPLE)
  enable_language(OBJCXX)
endif()

find_package(ChromiumBase CONFIG REQUIRED)
add_executable(base_example main.cc)
if(APPLE)
  target_sources(base_example PRIVATE apple.mm)
  target_compile_definitions(base_example PRIVATE CHECK_APPLE_SDK)
endif()
target_link_libraries(base_example PRIVATE ChromiumBase::base)
