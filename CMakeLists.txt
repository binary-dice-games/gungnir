# https://cliutils.gitlab.io/modern-cmake/
# CMake is the entry point; the code is TypeScript built with npm.

cmake_minimum_required(VERSION 3.21...3.28)

project(
  Gungnir
  VERSION 0.1.0
  LANGUAGES NONE)

option(GUNGNIR_BUILD_TESTS "Register the gungnir tests with ctest" ${PROJECT_IS_TOP_LEVEL})

list(APPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake")
include(GungnirNode)
include(GungnirTests)

# Lint, typecheck and format check.
add_custom_target(
  check
  COMMAND "${GUNGNIR_NPM}" run check
  WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}"
  COMMENT "gungnir: lint, typecheck, format check"
  VERBATIM)

if(GUNGNIR_BUILD_TESTS)
  enable_testing()
  add_subdirectory(tests)
endif()
