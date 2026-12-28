// Preview boundary: no GitHub requests, KV, secrets or Worker bindings in the browser catalogue.
// oxlint-disable-next-line project/no-unused-module-exports -- Vite loads this export through the stats alias in main.ts.
export async function getGithubStars() {
  return 1234;
}
