/** @aiPurpose Project the explicitly selected application's relations and D1 binding into typed database access. */
import "server-only";

import { env as workerEnv } from "cloudflare:workers";
import { relations } from "@xsaas/app/db/schema.ts";
import { createDatabaseAccess } from "./access.ts";

const access = createDatabaseAccess({ database: () => workerEnv.D1_DB, relations });

/** @aiPurpose Bind an already selected session without acquiring another resource. @aiUsage Use for native batched operations with explicit session ownership. */
export const createDatabaseClient = access.createDatabaseClient;

/** @aiPurpose Read the selected primary database in the current request. @aiUsage Use for identity, mutations and read-your-writes. */
export const getDB = access.getDB;

/** @aiPurpose Read the selected replica within this request. @aiUsage Only for cached data that tolerates replica delay. */
export const getReadReplicaDB = access.getReadReplicaDB;
