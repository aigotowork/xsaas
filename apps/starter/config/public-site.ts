/** @aiPurpose Keep public contact and status destinations explicit and safe for machine discovery. */

/** @aiPurpose Share operator-owned public destinations without inventing contact details. @aiUsage Configure real addresses and a status service here before publishing them. */
export const publicSiteConfig: PublicSiteConfig = {
  contactEmail: null,
  securityEmail: null,
  securityTxtExpires: "2027-06-01T00:00:00.000Z",
  statusUrl: null,
};

interface PublicSiteConfig {
  contactEmail: string | null;
  securityEmail: string | null;
  securityTxtExpires: string;
  statusUrl: string | null;
}
