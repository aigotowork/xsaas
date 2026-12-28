/** @aiPurpose Verify application/resource isolation and primary/replica request lifetimes without database I/O. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createDatabaseAccess } from "./access.ts";
import { runWithRequestReadScope } from "../runtime/request-read-scope.ts";

vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(read: T) => read }));
const fixtures = vi.hoisted(() => ({
  drizzle: vi.fn((session: unknown, options: { relations: unknown }) => ({ $client: session, relations: options.relations })),
}));
vi.mock("drizzle-orm/d1", () => ({ drizzle: fixtures.drizzle }));

beforeEach(() => vi.clearAllMocks());

describe("selected D1 access", () => {
  test("construction is lazy and an explicit session is bound without acquiring another", () => {
    const binding = fakeDatabase();
    const readDatabase = vi.fn(() => binding);
    const access = createDatabaseAccess({ database: readDatabase, relations: {} });
    expect(readDatabase).not.toHaveBeenCalled();
    expect(binding.withSession).not.toHaveBeenCalled();
    const session = { marker: "already-selected" } as unknown as D1DatabaseSession;
    expect(access.createDatabaseClient({ session })).toMatchObject({ $client: session });
    expect(readDatabase).not.toHaveBeenCalled();
    expect(binding.withSession).not.toHaveBeenCalled();
  });

  test("a readonly request shares each constraint, while the next request creates fresh sessions", () => {
    const binding = fakeDatabase();
    const access = createDatabaseAccess({ database: binding, relations: {} });
    const first = runWithRequestReadScope({ method: "GET", run: () => {
      const primary = access.getDB();
      expect(access.getDB()).toBe(primary);
      const replica = access.getReadReplicaDB();
      expect(access.getReadReplicaDB()).toBe(replica);
      expect(replica).not.toBe(primary);
      return primary;
    } });
    const next = runWithRequestReadScope({ method: "HEAD", run: access.getDB });
    expect(next).not.toBe(first);
    expect(binding.withSession).toHaveBeenNthCalledWith(1, "first-primary");
    expect(binding.withSession).toHaveBeenNthCalledWith(2, "first-unconstrained");
    expect(binding.withSession).toHaveBeenNthCalledWith(3, "first-primary");
  });

  test("two composed applications cannot reuse each other's cached client in the same request", () => {
    const left = createDatabaseAccess({ database: fakeDatabase(), relations: {} });
    const right = createDatabaseAccess({ database: fakeDatabase(), relations: {} });
    runWithRequestReadScope({ method: "GET", run: () => {
      const leftClient = left.getDB();
      const rightClient = right.getDB();
      expect(leftClient).not.toBe(rightClient);
      expect(left.getDB()).toBe(leftClient);
      expect(right.getDB()).toBe(rightClient);
    } });
  });

  test("a mutation masks page memoization and reacquires the primary client between reads", () => {
    const binding = fakeDatabase();
    const access = createDatabaseAccess({ database: binding, relations: {} });
    runWithRequestReadScope({ method: "GET", run: () => {
      const pageClient = access.getDB();
      runWithRequestReadScope({ method: "POST", run: () => {
        const beforeWrite = access.getDB();
        const afterWrite = access.getDB();
        expect(beforeWrite).not.toBe(pageClient);
        expect(afterWrite).not.toBe(beforeWrite);
      } });
      expect(access.getDB()).toBe(pageClient);
    } });
    expect(binding.withSession).toHaveBeenCalledTimes(3);
  });
});

function fakeDatabase(): D1Database {
  function unexpectedQuery(): never {
    throw new Error("Database access fixture must not execute queries");
  }
  return {
    prepare: unexpectedQuery,
    batch: unexpectedQuery,
    exec: unexpectedQuery,
    dump: unexpectedQuery,
    withSession: vi.fn((constraint?: D1SessionConstraint | D1SessionBookmark) => ({
      constraint,
      prepare: unexpectedQuery,
      batch: unexpectedQuery,
      getBookmark: () => null,
    })),
  };
}
