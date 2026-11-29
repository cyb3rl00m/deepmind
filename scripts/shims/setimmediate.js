// Safe replacement for the "setimmediate" polyfill used by JSZip.
// The original package falls back to `new Function(string)` for string
// callbacks, which extension reviewers (and web-ext lint) flag as eval.
// JSZip only ever passes functions, so a setTimeout-based shim is sufficient.
"use strict";
var g = typeof globalThis !== "undefined" ? globalThis : self;
if (typeof g.setImmediate !== "function") {
  g.setImmediate = function (fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    return setTimeout(function () {
      fn.apply(null, args);
    }, 0);
  };
  g.clearImmediate = function (id) {
    clearTimeout(id);
  };
}
