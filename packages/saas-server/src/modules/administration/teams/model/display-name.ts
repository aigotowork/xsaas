/** @aiPurpose Share the existing staff member name fallback across workspace projections. */
export function toDisplayName({ firstName, lastName }: { firstName: string | null; lastName: string | null }): string | null {
  return firstName && lastName ? `${firstName} ${lastName}` : (firstName || lastName || null);
}
