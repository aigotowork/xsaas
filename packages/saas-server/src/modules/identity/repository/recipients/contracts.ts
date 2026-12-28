/** @aiPurpose Define exact verified-address facts for delivery without normalization or authorization. */
export interface IdentityEmailRepo {
  verifiedRecipient(input: { userId: string }): Promise<string | null>;
  /** Return an ID only for exactly one verified, exact-address match; inspect at most two rows. */
  matchVerifiedAddress(input: { address: string }): Promise<string | null>;
}
