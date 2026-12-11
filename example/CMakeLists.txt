cmake_minimum_required(VERSION 3.22)
project(base_example LANGUAGES CXX)

find_package(ChromiumBase CONFIG REQUIRED)
add_executable(base_example main.cc)
target_link_libraries(base_example PRIVATE ChromiumBase::base)
