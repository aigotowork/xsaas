/** Trusted bounded retention capabilities; each sweep settles independently in the scheduler. */
export interface RetentionService {
  purgeExpiredApiKeys(input: { now: Date }): Promise<number>;
  purgeExpiredTeamInvitations(input: { now: Date }): Promise<number>;
  purgeExcessCmsEntryVersions(): Promise<number>;
  purgeOrphanedR2Objects(input: { now: Date }): Promise<number>;
}
