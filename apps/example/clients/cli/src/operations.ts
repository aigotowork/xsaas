// Generated from this surface's OpenAPI operation metadata.
import * as sdk from "../../sdk/src/index.js";
export const sdkRuntime = { createApiClient: sdk.createApiClient, normalizeEndpoint: sdk.normalizeEndpoint };
export const operations = [
  { ...{"id":"listExampleArticles","command":["operations","listExampleArticles"],"method":"get","path":"/api/v1/articles","summary":"List published library articles","description":"Returns this application's published library articles and the observation time. Drafts and unserved routes are excluded by the shared content service.","fields":[],"security":[]}, invoke: sdk.listExampleArticles },
];
