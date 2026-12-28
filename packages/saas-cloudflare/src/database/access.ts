/** @aiPurpose Bind selected D1 resources and relations without sharing database sessions across requests. */
import "server-only";

import { drizzle } from "drizzle-orm/d1";
import type { AnyRelations } from "drizzle-orm/relations";
import { cache } from "react";
import { readInRequestScope } from "../runtime/request-read-scope.ts";

const PRIMARY_SESSION_CONSTRAINT = "first-primary" satisfies D1SessionConstraint;
const REPLICA_SESSION_CONSTRAINT = "first-unconstrained" satisfies D1SessionConstraint;

/**
 * @aiPurpose Compose typed database access for one application with request-local sessions.
 * @aiUsage Supply its D1 binding or lazy binding reader and canonical Drizzle relations; constructing access performs no I/O.
 * @aiBehavior Primary reads retain read-your-writes; replica access is only for reads that tolerate stale data. Mutations bypass the outer read scope.
 */
export function createDatabaseAccess<TRelations extends AnyRelations>({ database, relations }: {
  database: D1Database | (() => D1Database);
  relations: TRelations;
}) {
  const primaryClientKey = Symbol("primary-database-client");
  const replicaClientKey = Symbol("replica-database-client");

  function createDatabaseClient({ session }: { session: D1DatabaseSession }) {
    return drizzle(session, { relations, logger: false });
  }

  function createClient(constraint: D1SessionConstraint) {
    const binding = typeof database === "function" ? database() : database;
    if (!binding) {
      throw new Error("D1 database not found");
    }
    return createDatabaseClient({ session: binding.withSession(constraint) });
  }

  const getRenderDB = cache(() => createClient(PRIMARY_SESSION_CONSTRAINT));
  const getRenderReadReplicaDB = cache(() => createClient(REPLICA_SESSION_CONSTRAINT));

  function getDB() {
    return readInRequestScope({ key: primaryClientKey, read: getRenderDB });
  }

  function getReadReplicaDB() {
    return readInRequestScope({ key: replicaClientKey, read: getRenderReadReplicaDB });
  }

  return { createDatabaseClient, getDB, getReadReplicaDB };
}
