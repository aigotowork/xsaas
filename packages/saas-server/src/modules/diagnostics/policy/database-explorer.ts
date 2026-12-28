/** @aiPurpose Shared observation and rendering budgets for the database explorer. */
export const DATABASE_EXPLORER_LIMITS = {
  nodes: 100,
  edges: 200,
  statements: 100,
  planNodes: 500,
} as const;
