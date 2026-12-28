import { resolveDeployZoneId } from "../utils/deploy-site-url.mjs";

/** The release plan supplies the same origin/zone used by the fixed candidate and diagnostics. */
export async function purgeReleaseCache({ accountId, apiToken, siteUrl, zoneId, fetchImpl = fetch }) {
  const target = await resolveDeployZoneId({ accountId, apiToken, siteUrl, configuredZoneId: zoneId, fetchImpl });
  if (target.problem) {
    throw new Error(target.problem);
  }
  if (!target.zoneId) {
    console.log(target.noZone);
    return;
  }
  const response = await fetchImpl(`https://api.cloudflare.com/client/v4/zones/${target.zoneId}/purge_cache`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ purge_everything: true }),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(`Selected release cache purge failed with HTTP ${response.status}.`);
  }
  console.log("Selected release CDN cache purge requested.");
}
