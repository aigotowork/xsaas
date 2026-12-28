// createRequire loads this module through Node, so Vite cannot bind import() to its temporary config runner.
module.exports = function importNativePackage({ specifier }) {
  return import(specifier);
};
