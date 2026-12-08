# ollama-repl: installs the harness (repl.js, ctl.js, lib/).
#
#   cmake -S . -B build && cmake --install build        # prefix /usr/local: bin/ollama-repl, bin/lib/
#
# lib/ imports qjs-lws's own JS by a source-tree path (../../../quickjs/qjs-lws/lib/...);
# installed, those modules sit in the qjsm module dir ('lws/context.js', 'logger.js'), so the
# copies in bin/lib/ get that prefix stripped. Rewritten at configure time, so re-run cmake
# after an edit under lib/.
cmake_minimum_required(VERSION 3.16)
project(ollama-repl NONE)

if(NOT CMAKE_INSTALL_BINDIR)
  set(CMAKE_INSTALL_BINDIR "bin")
endif()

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
