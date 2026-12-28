export const AUTH_VERIFICATION_STORAGE = { storeIdentifier: "hashed" } as const;
export const AUTH_USER_FIELDS = { image: "avatar" } as const;

export function requireAuthSecret(secret: string | undefined): string {
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must contain at least 32 characters");
  }
  return secret;
}
