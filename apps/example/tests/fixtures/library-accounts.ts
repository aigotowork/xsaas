/** Local isolated acceptance accounts; central fixture preparation must provision these through native identity storage. */
export const libraryTestAccounts = {
  member: { email: "test@test.com", password: "password" },
  staff: { email: "library-staff@test.com", password: "password" },
  other: { email: "library-other@test.com", password: "password" },
  recovery: { email: "library-recovery@test.com", password: "password" },
} as const;
