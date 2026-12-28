import type { SeoPageService } from "../pages/contracts";
import type { SeoCheckTransport } from "./contracts";

export interface SeoCheckDependencies {
  pages: Pick<SeoPageService, "readAdminDirectoryBasis">;
  requireAdmin(): Promise<{ userId: string }>;
  checkRateLimit(input: { key: string; options: { identifier: string; limit: number; windowInSeconds: number } }): Promise<{ success: boolean; reset: number }>;
  now(): number;
  rateLimitExceeded(input: { retryAfterSeconds: number }): Error;
  transport: SeoCheckTransport;
}
