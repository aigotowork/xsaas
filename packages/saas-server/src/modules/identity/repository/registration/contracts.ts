/** @aiPurpose Contract for the uncached registration and invitation blocklist read. */
export interface RegistrationRepo {
  isEmailBlocked(input: { email: string }): Promise<boolean>;
}
