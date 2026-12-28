export type OAuthRegistrationSource = "dcr" | "cimd" | "portal";

export interface OAuthAppSummary {
  id: string;
  clientId: string;
  name: string | null;
  logoUri: string | null;
  redirectUris: string[];
  registrationSource: OAuthRegistrationSource | null;
  verifiedAt: Date | null;
  lastRenewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertOAuthAppParams {
  clientId: string;
  name?: string | null;
  logoUri?: string | null;
  redirectUris?: string[] | null;
  tokenEndpointAuthMethod?: string | null;
  registrationSource: OAuthRegistrationSource;
}
