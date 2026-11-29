import path from "node:path";

/**
 * Bundle JSZip from its CommonJS sources instead of its prebuilt dist file, so
 * the "setimmediate" polyfill (which contains `new Function`) is replaced by a
 * safe shim and the Node "stream" module by an empty object.
 */
export function jszipSourcePlugin(root) {
  return {
    name: "jszip-source",
    setup(b) {
      b.onResolve({ filter: /^jszip$/ }, () => ({ path: path.join(root, "node_modules/jszip/lib/index.js") }));
      b.onResolve({ filter: /^setimmediate$/ }, () => ({ path: path.join(root, "scripts/shims/setimmediate.js") }));
      b.onResolve({ filter: /^(readable-stream|stream)$/ }, () => ({ path: path.join(root, "scripts/shims/empty-stream.js") }));
    },
  };
}
