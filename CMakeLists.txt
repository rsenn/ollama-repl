# ollama-repl: installs the harness (repl.js, ctl.js, lib/) and bootstraps its dependency qjs-lws.
#
#   cmake -S . -B build && cmake --install build       # bin/ollama-repl, bin/lib/ (prefix /usr/local)
#
# qjs-lws (lws.so, the JS wrappers lws/*.js, fetch, serve, ...) is found, else cloned and built:
#   1. QJS_LWS_ROOT (cache, or the environment), then ../quickjs/qjs-lws, ../qjs-lws, third_party/qjs-lws
#   2. BUILD_QJS_LWS=AUTO (default): none found -> ExternalProject clones it into third_party/qjs-lws and
#      builds + installs it into <build>/qjs-lws-install, which `cmake --install` copies along with this project.
#      ON: always build it. OFF: never, an installed qjs-lws is required.
# The nested qjs-lws finds or builds quickjs itself (its cmake/FindQuickJS.cmake + BuildQuickJS.cmake, the
# quickjs-native-bindings layer); BUILD_QUICKJS, QUICKJS_ENGINE and QUICKJS_GIT_URL are passed through.
#
# lib/ imports qjs-lws by a source-tree path (../../../quickjs/qjs-lws/lib/...); installed, those modules sit in
# the qjsm module dir ('lws/context.js', 'logger.js'), so the copies in bin/lib/ get that prefix stripped.
# Rewritten at configure time: re-run cmake after an edit under lib/.
cmake_minimum_required(VERSION 3.16)
project(ollama-repl NONE)

include(ExternalProject)
include(${CMAKE_CURRENT_SOURCE_DIR}/cmake/Functions.cmake) # toolchain_cache_args: -D options for a nested cross build

if(NOT CMAKE_INSTALL_BINDIR)
  set(CMAKE_INSTALL_BINDIR "bin")
endif()

# ---- qjs-lws -----------------------------------------------------------------------------------------------

set(QJS_LWS_ROOT "" CACHE PATH "qjs-lws source tree to use; empty: search the usual places")
set(BUILD_QJS_LWS AUTO CACHE STRING "clone and build qjs-lws: ON always, AUTO when no source tree is found, OFF never")
set_property(CACHE BUILD_QJS_LWS PROPERTY STRINGS ON OFF AUTO)
set(QJS_LWS_GIT_URL "git@github.com:rsenn/qjs-lws.git" CACHE STRING "qjs-lws repository cloned by BUILD_QJS_LWS")
set(QJS_LWS_GIT_URL_FALLBACK "https://github.com/rsenn/qjs-lws.git" CACHE STRING "used when QJS_LWS_GIT_URL cannot be reached")
set(QJS_LWS_GIT_TAG "main" CACHE STRING "branch, tag or commit of qjs-lws to clone (pin a commit for reproducible builds)")

set(_qjs_lws_candidates "${QJS_LWS_ROOT}" "$ENV{QJS_LWS_ROOT}" "${CMAKE_CURRENT_SOURCE_DIR}/../quickjs/qjs-lws"
                        "${CMAKE_CURRENT_SOURCE_DIR}/../qjs-lws" "${CMAKE_CURRENT_SOURCE_DIR}/third_party/qjs-lws")
set(_qjs_lws_found "")

foreach(_dir ${_qjs_lws_candidates})
  if(_dir AND EXISTS "${_dir}/lib/lws/context.js")
    get_filename_component(_qjs_lws_found "${_dir}" REALPATH)
    break()
  endif()
endforeach()

string(TOUPPER "${BUILD_QJS_LWS}" _qjs_lws_mode)

if(_qjs_lws_found AND NOT _qjs_lws_mode STREQUAL "ON")
  message(STATUS "qjs-lws: ${_qjs_lws_found}")
elseif(_qjs_lws_mode STREQUAL "OFF")
  message(STATUS "qjs-lws: not found, not building it (BUILD_QJS_LWS=OFF): an installed qjs-lws is required")
else()
  set(_qjs_lws_src "${CMAKE_CURRENT_SOURCE_DIR}/third_party/qjs-lws")
  set(_qjs_lws_prefix "${CMAKE_CURRENT_BINARY_DIR}/qjs-lws-install")
  set(_qjs_lws_url "${QJS_LWS_GIT_URL}")

  # an unreachable ssh url (no key) falls back to https, as BuildQuickJS.cmake does for quickjs
  if(NOT EXISTS "${_qjs_lws_src}/lib/lws/context.js")
    find_program(GIT_EXECUTABLE git REQUIRED)
    execute_process(COMMAND ${GIT_EXECUTABLE} ls-remote --heads "${_qjs_lws_url}" RESULT_VARIABLE _rc OUTPUT_QUIET ERROR_QUIET TIMEOUT 20)
    if(NOT _rc EQUAL 0 AND QJS_LWS_GIT_URL_FALLBACK)
      set(_qjs_lws_url "${QJS_LWS_GIT_URL_FALLBACK}")
    endif()
  endif()

  toolchain_cache_args(_qjs_lws_toolchain)

  # settings of the quickjs layer that the nested qjs-lws reads (BUILD_QUICKJS=AUTO builds quickjs when no installation is found)
  set(_qjs_lws_pass)
  foreach(_var BUILD_QUICKJS QUICKJS_ENGINE QUICKJS_GIT_URL QUICKJS_GIT_URL_FALLBACK QUICKJS_ROOT QUICKJS_SOURCES_ROOT CMAKE_TOOLCHAIN_FILE CMAKE_BUILD_TYPE)
    if(DEFINED ${_var} AND NOT "${${_var}}" STREQUAL "")
      list(APPEND _qjs_lws_pass "-D${_var}=${${_var}}")
    endif()
  endforeach()

  # CMP0097 NEW so GIT_SUBMODULES means what it says: only libwebsockets (the one submodule), not a recursive clone
  cmake_policy(PUSH)
  cmake_policy(SET CMP0097 NEW)

  # one-time source prep: clone if missing, never updated behind a pinned GIT_TAG
  ExternalProject_Add(
    qjs_lws_source
    GIT_REPOSITORY "${_qjs_lws_url}"
    GIT_TAG "${QJS_LWS_GIT_TAG}"
    GIT_SUBMODULES libwebsockets
    GIT_SHALLOW OFF
    UPDATE_DISCONNECTED ON
    SOURCE_DIR "${_qjs_lws_src}"
    BINARY_DIR "${CMAKE_CURRENT_BINARY_DIR}/qjs-lws-source"
    CONFIGURE_COMMAND ""
    BUILD_COMMAND ""
    INSTALL_COMMAND "")

  # configure + build + install out of that source dir; own BINARY_DIR, nothing is downloaded here
  ExternalProject_Add(
    qjs_lws
    DOWNLOAD_COMMAND ""
    UPDATE_COMMAND ""
    DEPENDS qjs_lws_source
    SOURCE_DIR "${_qjs_lws_src}"
    BINARY_DIR "${CMAKE_CURRENT_BINARY_DIR}/qjs-lws"
    INSTALL_DIR "${_qjs_lws_prefix}"
    CMAKE_ARGS ${_qjs_lws_toolchain} ${_qjs_lws_pass} -DCMAKE_INSTALL_PREFIX=${_qjs_lws_prefix} -DCMAKE_POLICY_VERSION_MINIMUM=3.5
               -DBUILD_SHARED=ON)

  cmake_policy(POP)

  add_custom_target(deps ALL DEPENDS qjs_lws)
  # what the nested build installed goes along with this project
  install(DIRECTORY "${_qjs_lws_prefix}/" DESTINATION "." USE_SOURCE_PERMISSIONS OPTIONAL)
  message(STATUS "qjs-lws: not found, will be cloned from ${_qjs_lws_url} (${QJS_LWS_GIT_TAG}) into ${_qjs_lws_src} and built; run: cmake --build <build>")
endif()

# ---- the harness -------------------------------------------------------------------------------------------

install(PROGRAMS repl.js DESTINATION "${CMAKE_INSTALL_BINDIR}" RENAME ollama-repl)
install(PROGRAMS ctl.js DESTINATION "${CMAKE_INSTALL_BINDIR}" RENAME ollama-repl-ctl)

set(LIB_BUILD_DIR "${CMAKE_CURRENT_BINARY_DIR}/lib")
# wiped each configure: a renamed or removed source file must not leave a stale copy behind
file(REMOVE_RECURSE "${LIB_BUILD_DIR}")
file(MAKE_DIRECTORY "${LIB_BUILD_DIR}")

set(LIB_DIR "${CMAKE_CURRENT_SOURCE_DIR}/lib")
file(GLOB_RECURSE LIB_FILES CONFIGURE_DEPENDS "${LIB_DIR}/*.js")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS ${LIB_FILES})

foreach(LIB_FILE ${LIB_FILES})
  file(RELATIVE_PATH LIB_FILE_REL "${LIB_DIR}" "${LIB_FILE}")
  file(READ "${LIB_FILE}" CONTENTS)
  string(REGEX REPLACE "(\\.\\./)+quickjs/qjs-lws/lib/lws/" "lws/" CONTENTS "${CONTENTS}")
  string(REGEX REPLACE "(\\.\\./)+quickjs/qjs-lws/lib/" "" CONTENTS "${CONTENTS}")
  file(WRITE "${LIB_BUILD_DIR}/${LIB_FILE_REL}" "${CONTENTS}")
endforeach()

install(DIRECTORY "${LIB_BUILD_DIR}/" DESTINATION "${CMAKE_INSTALL_BINDIR}/lib" FILES_MATCHING PATTERN "*.js")
