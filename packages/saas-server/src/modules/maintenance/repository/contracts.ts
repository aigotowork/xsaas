export interface RetentionRepo {
  findDeadApiKeys(input: { now: Date }): Promise<string[]>;
  purgeExpiredTeamInvitations(input: { now: Date }): Promise<number>;
  findCmsVersionBacklog(): Promise<Array<{ entryId: string }>>;
  findReferencedObjectKeys(keys: string[]): Promise<string[]>;
}
