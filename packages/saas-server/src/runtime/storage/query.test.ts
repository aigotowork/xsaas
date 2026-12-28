/** @aiPurpose Verify native query provenance changes with SQL and unsupported constructs stay explicit. */
import { and, eq, exists, or, sql } from "drizzle-orm";
import { alias, integer, QueryBuilder, sqliteTable, sqliteTableCreator, text } from "drizzle-orm/sqlite-core";
import { expect, test, vi } from "vitest";
import { describeRepositorySelect } from "./graph";
import { decodeRepositoryRow, repositoryProjection } from "./select";

vi.mock("server-only", () => ({}));

const users = sqliteTable("query_fixture_user", { id: text().primaryKey(), inviterId: text(), active: integer({ mode: "boolean" }), date: integer({ mode: "timestamp_ms" }), payload: text({ mode: "json" }) });

test("one native projection supplies aliases, joins, primary keys, filters and ordering", () => {
  const inviter = alias(users, "inviter");
  const columns = { owner: users.id, invitedBy: inviter.id };
  const query = new QueryBuilder().select(repositoryProjection(columns)).from(users)
    .leftJoin(inviter, eq(users.inviterId, inviter.id)).where(eq(users.id, "synthetic-owner")).orderBy(users.id);
  const graph = describeRepositorySelect({ select: { query, columns } });
  expect(graph.coverage).toBe("complete");
  expect(graph.occurrences.map((item) => [item.entityId, item.alias, item.identityColumns])).toEqual([
    ["query_fixture_user", "query_fixture_user", ["id"]], ["query_fixture_user", "inviter", ["id"]],
  ]);
  expect(graph.outputs).toEqual([
    { key: "owner", kind: "column", sources: [{ occurrenceId: "query_fixture_user", column: "id" }] },
    { key: "invitedBy", kind: "column", sources: [{ occurrenceId: "inviter", column: "id" }] },
  ]);
  expect(graph.joins[0]).toMatchObject({ type: "left", fieldPairs: [{ from: "inviterId", to: "id" }] });
  expect(graph.conditions).toEqual([{ sql: '"query_fixture_user"."id" = ?', sources: [{ occurrenceId: "query_fixture_user", column: "id" }] }]);
  expect(JSON.stringify(graph)).not.toContain("synthetic-owner");
  expect(graph.ordering?.[0].sources).toEqual([{ occurrenceId: "query_fixture_user", column: "id" }]);
});

test("changing the actual projection or connection changes the graph without a parallel declaration", () => {
  const inviter = alias(users, "inviter");
  const columns = { renamedOwner: users.id, parent: inviter.id };
  const query = new QueryBuilder().select(repositoryProjection(columns)).from(users)
    .innerJoin(inviter, eq(users.id, inviter.inviterId));
  const graph = describeRepositorySelect({ select: { query, columns } });
  expect(graph.outputs.map((output) => output.key)).toEqual(["renamedOwner", "parent"]);
  expect(graph.joins[0]).toMatchObject({ type: "inner", fieldPairs: [{ from: "id", to: "inviterId" }] });
});

test("composite equality connections are preserved while OR connections never pretend to be conjunctions", () => {
  const inviter = alias(users, "inviter");
  const columns = { id: users.id };
  const build = (on: ReturnType<typeof eq>) => ({ columns, query: new QueryBuilder().select(repositoryProjection(columns)).from(users).leftJoin(inviter, on) });
  const complete = describeRepositorySelect({ select: build(and(eq(users.inviterId, inviter.id), eq(users.id, inviter.inviterId))!) });
  expect(complete.coverage).toBe("complete");
  expect(complete.joins[0].fieldPairs).toHaveLength(2);
  const partial = describeRepositorySelect({ select: build(or(eq(users.inviterId, inviter.id), eq(users.id, inviter.inviterId))!) });
  expect(partial.coverage).toBe("partial");
  expect(partial.joins).toEqual([]);
});

test("subqueries and computed projections retain partial rather than invented direct lineage", () => {
  const columns = { id: users.id };
  const query = new QueryBuilder().select({ id: sql`upper(${users.id})`.as("id") }).from(users);
  const graph = describeRepositorySelect({ select: { query, columns } });
  expect(graph.coverage).toBe("partial");
  expect(graph.outputs[0]).toMatchObject({ kind: "computed", sources: [{ occurrenceId: "query_fixture_user", column: "id" }] });
  const subquery = new QueryBuilder().select({ id: users.id }).from(users).as("nested");
  const nested = new QueryBuilder().select({ id: subquery.id }).from(subquery);
  expect(describeRepositorySelect({ select: { query: nested, columns } }).coverage).toBe("partial");
});

test("native codecs retain dates, JSON, booleans and null and reject missing aliases", () => {
  const columns = { date: users.date, payload: users.payload, active: users.active, absent: users.inviterId };
  expect(decodeRepositoryRow({ columns, row: { date: 1000, payload: '{"synthetic":true}', active: 1, absent: null } }))
    .toEqual({ date: new Date(1000), payload: { synthetic: true }, active: true, absent: null });
  expect(() => decodeRepositoryRow({ columns, row: { date: 1000 } })).toThrow("explicit projected alias");
});

test("aliased prefixed tables retain physical identity", () => {
  const table = sqliteTableCreator((name) => `fixture_${name}`)("prefixed", { id: text().primaryKey() });
  const owner = alias(table, "owner");
  const columns = { id: owner.id };
  const query = new QueryBuilder().select(repositoryProjection(columns)).from(owner);
  expect(describeRepositorySelect({ select: { query, columns } }).occurrences[0])
    .toMatchObject({ entityId: "fixture_prefixed", alias: "owner" });
});

test("opaque filter SQL and nested reads never claim complete provenance", () => {
  const columns = { id: users.id };
  const nested = new QueryBuilder().select({ id: users.id }).from(users);
  for (const condition of [exists(nested), sql.raw('"query_fixture_user"."inviterId" is not null')]) {
    const query = new QueryBuilder().select(repositoryProjection(columns)).from(users).where(condition);
    expect(describeRepositorySelect({ select: { query, columns } }).coverage).toBe("partial");
  }
});
