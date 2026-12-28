/** @aiPurpose Delegate robots.txt user-agent and path policy to the installed parser. */
import robotsParser from "robots-parser";

const MAX_ROBOTS_CHARS = 512_000;
const MAX_ROBOTS_LINES = 20_000;

/**
 * @aiPurpose Read robots.txt permission for one final page URL and crawler identity.
 * @aiUsage Pass a complete robots body; allowed is undefined for invalid inputs or parser limits.
 */
export function readSeoRobots({ text, url, userAgent }: { text: string; url: string; userAgent: string }): SeoRobotsResult {
  if (text.length > MAX_ROBOTS_CHARS || text.split(/\r\n|\r|\n/u).length > MAX_ROBOTS_LINES) {
    return { allowed: undefined, error: "robots_limit" };
  }
  const target = URL.parse(url);
  if (!target || !["https:", "http:"].includes(target.protocol) || target.username || target.password || userAgent.length > 1024 || !userAgent.trim()) {
    return { allowed: undefined, error: "invalid_robots_input" };
  }
  const parser = robotsParser(new URL("/robots.txt", target).href, text);
  return { allowed: parser.isAllowed(target.href, userAgent) };
}

export interface SeoRobotsResult {
  allowed: boolean | undefined;
  error?: string;
}
