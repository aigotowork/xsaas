/** Identify server ownership independent of import spelling; pure domain rules retain one source. */
export function browserServerPath(filename) {
  const source = filename.replaceAll("\\", "/").replace(/\.[cm]?[jt]sx?$/, "");
  return /\/apps\/[^/]+\/(?:host|server|db|generated\/(?:actions|composition)|config\/server)(?:\/|$)/.test(source)
    || /\/packages\/saas-cloudflare\/src\//.test(source)
    || (/\/packages\/saas-vinext\/src\//.test(source) && !source.includes("/saas-vinext/src/browser/"))
    || /\/packages\/saas-server\/src\/(?:composition|runtime\/(?:http|mcp)|modules\/.*\/(?:repository|storage))(?:\/|$)/.test(source);
}
