/* eslint-disable @typescript-eslint/no-require-imports -- Node's CommonJS test harness. */
// Minimal TypeScript loader for Node's test runner. External services are mocked.
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
exports.load = function load(entry, overrides = {}) {
  const cache = new Map();
  const resolve = (name, parent) => {
    const base = name.startsWith("@/") ? path.join(root, "src", name.slice(2))
      : name.startsWith(".") ? path.resolve(path.dirname(parent), name) : null;
    if (!base) return null;
    return fs.existsSync(base + ".ts") ? base + ".ts" : fs.existsSync(base + ".tsx") ? base + ".tsx" : base;
  };
  const mocks = new Map(Object.entries(overrides).map(([key, value]) => [key.startsWith("src/") ? path.join(root, key) : key, value]));
  function read(file) {
    if (mocks.has(file)) return mocks.get(file);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} };
    cache.set(file, mod);
    const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      fileName: file,
    }).outputText;
    const localRequire = (name) => {
      if (mocks.has(name)) return mocks.get(name);
      const target = resolve(name, file);
      return target ? read(target) : require(name);
    };
    new Function("require", "module", "exports", "__filename", "__dirname", source)(localRequire, mod, mod.exports, file, path.dirname(file));
    return mod.exports;
  }
  return read(path.join(root, entry));
};
