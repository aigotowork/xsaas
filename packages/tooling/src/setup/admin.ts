import { and, eq, exists, inArray, isNotNull, isNull, ne, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { drizzle } from "drizzle-orm/sqlite-proxy";

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/policy/password.ts";
import { accountTable, passKeyCredentialTable, userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { emailString, normalizeEmail, z } from "@xsaas/saas-server/contracts/validation.ts";
import { hashPassword } from "@xsaas/saas-server/runtime/utils/password-hasher.ts";
import type { ConfigEnvironment } from "@xsaas/app/config/contracts.ts";
import { resolveConfig } from "@xsaas/app/config/resolve.ts";
import { selectAuthProviders } from "@xsaas/saas-server/modules/configuration/policy/public.ts";
import { completeAdministrator, decideAdministrator, inspection, type AdministratorInspection } from "./admin-model.ts";
import { administratorDiagnosticMessage, diagnoseAdministratorFailure } from "./admin-diagnostics.ts";
import type { SetupChanges, SetupQueryDatabase, SetupSqlQuery } from "./contracts.ts";

// This Drizzle instance only compiles SQL; every execution goes through the injected transport.
const database = drizzle(async () => {
  throw new Error("Administrator SQL must use the setup database transport.");
});
const binary = z.union([z.literal(0), z.literal(1)]);
const stateSchema = z.tuple([
  z.object({ results: z.tuple([z.object({ hasAdministrator: binary, hasUsableAdministrator: binary })]) }),
  z.object({ results: z.array(z.object({ id: z.string(), role: z.string(), eligible: binary })) }),
]);
const mutationSchema = z.tuple([
  z.object({ results: z.array(z.unknown()) }),
  z.object({ results: z.tuple([z.object({ applied: binary })]) }),
]).rest(z.object({ results: z.array(z.unknown()) }));
const emailSchema = emailString();

export async function inspectAdministrator({ email, query, environment = process.env }: {
  email?: string;
  query: SetupQueryDatabase;
  environment?: ConfigEnvironment;
}): Promise<AdministratorInspection> {
  const canonicalEmail = email?.trim() ? normalizeEmail(email) : undefined;
  if (canonicalEmail !== undefined && !emailSchema.safeParse(canonicalEmail).success) {
    return inspection({
      status: "blocked",
      code: "invalid-email",
      manualActions: ["Supply a valid --admin-email or SETUP_ADMIN_EMAIL for the initial platform administrator."],
    });
  }

  const providerIds = selectAuthProviders({ config: resolveConfig({ environment }) }).map((provider) => provider.id);
  const administrators = database.select({ id: userTable.id }).from(userTable)
    .where(eq(userTable.role, ROLES_ENUM.ADMIN));
  const usableAdministrators = database.select({ id: userTable.id }).from(userTable)
    .where(and(eq(userTable.role, ROLES_ENUM.ADMIN), eligibleAccount({ providerIds }), uniqueEmail()));
  const summary = database.select({
    hasAdministrator: exists(administrators).as("hasAdministrator"),
    hasUsableAdministrator: exists(usableAdministrators).as("hasUsableAdministrator"),
  }).from(sql`(select 1)`).toSQL();
  const targets = database.select({
    id: userTable.id,
    role: userTable.role,
    eligible: eligibleAccount({ providerIds }).as("eligible"),
  }).from(userTable).where(emailMatches(canonicalEmail ?? "")).limit(2).toSQL();
  let raw;
  try {
    raw = await query([summary, targets]);
  } catch (error) {
    const code = diagnoseAdministratorFailure(error);
    return inspection({ status: "unknown", code, email: canonicalEmail, manualActions: [administratorDiagnosticMessage(code)] });
  }
  const parsed = stateSchema.safeParse(raw);
  if (!parsed.success) {
    return inspection({ status: "unknown", code: "result-shape", email: canonicalEmail, manualActions: [administratorDiagnosticMessage("result-shape")] });
  }
  const [summaryResult, targetResult] = parsed.data;
  const state = summaryResult.results[0];
  return decideAdministrator({
    email: canonicalEmail,
    hasAdministrator: state.hasAdministrator === 1,
    hasUsableAdministrator: state.hasUsableAdministrator === 1,
    targets: targetResult.results,
  });
}

export async function applyAdministrator({ inspection: previous, email, password, query, environment = process.env }: {
  inspection: AdministratorInspection;
  email?: string;
  password?: string;
  query: SetupQueryDatabase;
  environment?: ConfigEnvironment;
}): Promise<SetupChanges & { administrator: AdministratorInspection }> {
  // Inspection is a preview, never authority to mutate a database that may since have changed.
  const current = await inspectAdministrator({ email: email ?? previous.email, query, environment });
  if (current.status === "ready" || current.status === "blocked" || current.status === "unknown") {
    return changes(current);
  }
  const selectedEmail = current.email;
  if (!selectedEmail || (current.status === "promote" && !current.userId)) {
    throw new Error("Administrator inspection is missing the selected identity; no bootstrap write was attempted.");
  }
  let mutations: SetupSqlQuery[];
  if (current.status === "create") {
    if (password === undefined || password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
      return changes(inspection({ status: "blocked", code: "password-required", email: selectedEmail, manualActions: [`A new administrator requires an explicit password of ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters through the hidden prompt or SETUP_ADMIN_PASSWORD. No default password is provided.`] }));
    }
    mutations = await newAdministratorQueries({ email: selectedEmail, password });
  } else {
    const providerIds = selectAuthProviders({ config: resolveConfig({ environment }) }).map((provider) => provider.id);
    mutations = [database.update(userTable).set({ role: ROLES_ENUM.ADMIN })
      .where(and(
        eq(userTable.id, current.userId ?? ""),
        emailMatches(selectedEmail),
        eq(userTable.role, ROLES_ENUM.USER),
        eligibleAccount({ providerIds }),
        uniqueEmail(),
        noAdministrator(),
      )).toSQL()];
  }
  const applied = await executeBootstrap({ mutations, query });
  const verified = await inspectAdministrator({ email: selectedEmail, query, environment });
  return changes(completeAdministrator({ current, verified, applied }));
}

async function newAdministratorQueries({ email, password }: { email: string; password: string }): Promise<SetupSqlQuery[]> {
  const passwordHash = await hashPassword({ password }).catch(() => {
    throw new Error("Administrator password hashing failed; private details were withheld.");
  });
  const userInsert = database.insert(userTable).values({
    email,
    role: ROLES_ENUM.ADMIN,
    emailVerified: true,
    emailVerifiedAt: new Date(),
  }).toSQL();
  const existingIdentity = database.select({ id: userTable.id }).from(userTable)
    .where(or(eq(userTable.role, ROLES_ENUM.ADMIN), emailMatches(email))).toSQL();
  const userId = sql`(${database.select({ id: userTable.id }).from(userTable).where(emailMatches(email))})`;
  const accountInsert = database.insert(accountTable).values({
    userId,
    accountId: userId,
    providerId: "credential",
    password: passwordHash,
  }).toSQL();
  // The read-only receipt preserves changes() until the credential insert checks who won.
  return [
    guardedInsert({ insert: userInsert, guard: `not exists (${existingIdentity.sql})`, params: existingIdentity.params }),
    guardedInsert({ insert: accountInsert, guard: "changes() = 1", params: [] }),
  ];
}

async function executeBootstrap({ mutations, query }: { mutations: SetupSqlQuery[]; query: SetupQueryDatabase }): Promise<boolean> {
  // changes() must run in the same atomic D1 batch to identify the winning setup attempt.
  const receipt = database.select({ applied: sql<number>`changes()`.as("applied") })
    .from(sql`(select 1)`).toSQL();
  const result = await query([mutations[0], receipt, ...mutations.slice(1)]).catch(() => {
    throw new Error("Administrator bootstrap could not be confirmed. Rerun setup --check before retrying; database and credential details were withheld.");
  });
  const parsed = mutationSchema.safeParse(result);
  if (!parsed.success) {
    throw new Error("Administrator bootstrap returned an invalid database result. Rerun setup --check; private details were withheld.");
  }
  return parsed.data[1].results[0].applied === 1;
}

function guardedInsert({ insert, guard, params }: {
  insert: SetupSqlQuery;
  guard: string;
  params: SetupSqlQuery["params"];
}): SetupSqlQuery {
  // Preserve Drizzle's complete VALUES row, including runtime ID/timestamp defaults. SQLite's
  // SELECT-from-VALUES adds an atomic guard without copying columns or default generation.
  const parts = insert.sql.split(" values ");
  if (parts.length !== 2) {
    throw new Error("Administrator insert SQL is unsupported; no bootstrap write was attempted.");
  }
  return {
    sql: `${parts[0]} select * from (values ${parts[1]}) where ${guard}`,
    params: [...insert.params, ...params],
  };
}

function eligibleAccount({ providerIds }: { providerIds: string[] }) {
  const passkey = database.select({ id: passKeyCredentialTable.id }).from(passKeyCredentialTable)
    .where(eq(passKeyCredentialTable.userId, userTable.id));
  const account = database.select({ id: accountTable.id }).from(accountTable)
    .where(and(eq(accountTable.userId, userTable.id), or(
      and(eq(accountTable.providerId, "credential"), isNotNull(accountTable.password), ne(accountTable.password, "")),
      and(inArray(accountTable.providerId, providerIds), ne(accountTable.accountId, "")),
    )));
  return sql<number>`${and(
    isNotNull(userTable.email),
    ne(userTable.email, ""),
    eq(userTable.emailVerified, true),
    isNull(userTable.bannedAt),
    or(
      exists(account),
      exists(passkey),
    ),
  )}`;
}

function emailMatches(email: string) {
  return sql`lower(${userTable.email}) = ${email}`;
}

function uniqueEmail() {
  const other = alias(userTable, "same_identity");
  return notExists(database.select({ id: other.id }).from(other).where(and(
    ne(other.id, userTable.id),
    sql`lower(${other.email}) = lower(${userTable.email})`,
  )));
}

function noAdministrator() {
  return notExists(database.select({ id: userTable.id }).from(userTable)
    .where(eq(userTable.role, ROLES_ENUM.ADMIN)));
}

function changes(result: AdministratorInspection): SetupChanges & { administrator: AdministratorInspection } {
  return { wrangler: [], env: {}, messages: result.messages, manualActions: result.manualActions, administrator: result };
}
