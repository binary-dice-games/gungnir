# Finds Node.js and npm and installs the npm dependencies on first configure, and again when
# package-lock.json is newer than what was installed (a pull or a branch switch that changed the
# dependencies), like updating submodules.
#
# Sets GUNGNIR_NODE and GUNGNIR_NPM.

find_program(GUNGNIR_NODE node)
# On Windows npm is a .cmd file; the extensionless `npm` next to it is a shell script that
# CreateProcess cannot run, so ask for npm.cmd first.
find_program(GUNGNIR_NPM NAMES npm.cmd npm)
if(NOT GUNGNIR_NODE OR NOT GUNGNIR_NPM)
  message(FATAL_ERROR "gungnir needs Node.js 22.12+ and npm on PATH (see docs/building.md)")
endif()

set(_gungnir_installed "${CMAKE_CURRENT_SOURCE_DIR}/node_modules/.package-lock.json")
set(_gungnir_lock "${CMAKE_CURRENT_SOURCE_DIR}/package-lock.json")
# Configure again when the lock file changes, so a build after a pull installs what it needs.
if(EXISTS "${_gungnir_lock}")
  set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${_gungnir_lock}")
endif()
if(NOT EXISTS "${_gungnir_installed}"
   OR (EXISTS "${_gungnir_lock}" AND "${_gungnir_lock}" IS_NEWER_THAN "${_gungnir_installed}"))
  if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/package-lock.json")
    set(_gungnir_npm_install ci)
  else()
    set(_gungnir_npm_install install)
  endif()
  message(STATUS "gungnir: npm ${_gungnir_npm_install}")
  execute_process(
    COMMAND "${GUNGNIR_NPM}" ${_gungnir_npm_install} --no-audit --no-fund
    WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}"
    RESULT_VARIABLE _gungnir_npm_result
    OUTPUT_VARIABLE _gungnir_npm_output
    ERROR_VARIABLE _gungnir_npm_output)
  if(NOT _gungnir_npm_result EQUAL 0)
    message(FATAL_ERROR "gungnir: npm ${_gungnir_npm_install} failed (${_gungnir_npm_result}):\n${_gungnir_npm_output}")
  endif()
endif()

# Electron downloads itself on first use, and tests that run in parallel must not do that at the
# same time: download it now. Without internet only the tests that start the app fail.
set(_gungnir_electron "${CMAKE_CURRENT_SOURCE_DIR}/node_modules/electron")
if(GUNGNIR_BUILD_TESTS AND NOT EXISTS "${_gungnir_electron}/path.txt")
  message(STATUS "gungnir: downloading Electron")
  execute_process(
    COMMAND "${GUNGNIR_NODE}" "${_gungnir_electron}/install.js"
    RESULT_VARIABLE _gungnir_electron_result
    OUTPUT_VARIABLE _gungnir_electron_output
    ERROR_VARIABLE _gungnir_electron_output)
  if(NOT _gungnir_electron_result EQUAL 0)
    message(WARNING "gungnir: Electron was not downloaded:\n${_gungnir_electron_output}")
  endif()
endif()
