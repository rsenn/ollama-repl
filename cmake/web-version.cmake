# web-version.cmake: writes <DEST>/version.json {"build": N, "hash": "...", "notes": "..."}.
#
#   cmake -DSRC=<source root> -DDEST=<installed web dir> -P web-version.cmake
#
# N is the previous N + 1 when the web files (as installed in DEST) differ from the ones hashed last time, else it
# stays; the notes are <SRC>/web/update-notes.txt for a new build, unchanged for the same one.
file(GLOB _files "${DEST}/*.html" "${DEST}/*.js" "${DEST}/*.css" "${DEST}/*.webmanifest" "${DEST}/*.svg" "${DEST}/*.png")
list(SORT _files)

set(_all "")
foreach(_f IN LISTS _files)
  file(SHA256 "${_f}" _h)
  string(APPEND _all "${_h}")
endforeach()
string(SHA256 _hash "${_all}")

set(_build 1)
set(_notes "")
set(_json "${DEST}/version.json")

if(EXISTS "${_json}")
  file(READ "${_json}" _old)
  string(JSON _ob ERROR_VARIABLE _e GET "${_old}" build)
  string(JSON _oh ERROR_VARIABLE _e GET "${_old}" hash)
  string(JSON _on ERROR_VARIABLE _e GET "${_old}" notes)
  if(_ob MATCHES "^[0-9]+$")
    if(_oh STREQUAL _hash)
      set(_build ${_ob})
      set(_notes "${_on}")
    else()
      math(EXPR _build "${_ob} + 1")
    endif()
  endif()
endif()

if(NOT EXISTS "${_json}" OR NOT _hash STREQUAL "${_oh}")
  if(EXISTS "${SRC}/web/update-notes.txt")
    file(READ "${SRC}/web/update-notes.txt" _notes)
    string(STRIP "${_notes}" _notes)
  endif()
endif()

string(JSON _out SET "{}" build ${_build})
string(JSON _out SET "${_out}" hash "\"${_hash}\"")
string(JSON _out SET "${_out}" notes "\"${_notes}\"")
file(WRITE "${_json}" "${_out}\n")
message(STATUS "web build ${_build}")
