/** @aiPurpose Verify schema graph identities, declared constraints and conservative logical cardinalities. */
import { defineRelations, getTableColumns, getTableName, is, sql, type AnyRelations } from "drizzle-orm";
import { foreignKey, getTableConfig, index, integer, primaryKey, SQLiteTable, sqliteTable, text, unique, uniqueIndex } from "drizzle-orm/sqlite-core";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import * as schema from "../schema";
import { buildDatabaseSchemaGraph, getDatabaseSchemaGraph } from "./graph";
import { getDatabaseDictionary } from "./index";
import type { FieldDescription, TableMetadata } from "./types";

describe("database schema graph", () => {
  it("adapts the pinned Drizzle public relation shape", () => {
    const member = schema.relations.teamMembershipTable.relations;
    expect(member.user.sourceColumns).toEqual([schema.teamMembershipTable.userId]);
    expect(member.user.targetColumns).toEqual([schema.userTable.id]);
    expect(member.user.relationType).toBe("one");
    expect(member.user.optional).toBe(false);
    expect(member.invitedByUser.sourceColumns).toEqual([schema.teamMembershipTable.invitedBy]);
    expect(member.invitedByUser.optional).toBe(true);
    expect(schema.relations.userTable.relations.teamMemberships.relationType).toBe("many");
  });

  it.each(LOCALES)("reuses complete dictionary descriptions and stable machine formats in %s", async (locale) => {
    const graph = await getDatabaseSchemaGraph({ locale });
    const dictionary = await getDatabaseDictionary({ locale });
    const tableNames = Object.values(schema).filter((table) => is(table, SQLiteTable)).map(getTableName).sort();
    expect(graph.entities.map((entity) => entity.id).sort()).toEqual(tableNames);
    expect(graph.entities.map(({ id: __id, keys: __keys, columns, ...entity }) => ({
      ...entity, columns: columns.map(({ formatId: __formatId, ...column }) => column),
    }))).toEqual(dictionary);
    const columns = (table: string) => graph.entities.find((entity) => entity.id === table)!.columns;
    expect(columns("user").find((column) => column.name === "createdAt")!.formatId).toBe("unixSeconds");
    expect(columns("billing_receipt").find((column) => column.name === "createdAt")!.formatId).toBe("unixMilliseconds");
    expect(columns("feature_override").find((column) => column.name === "updatedAt")!.formatId).toBe("iso");
    expect(columns("team_membership").find((column) => column.name === "isActive")!.formatId).toBe("boolean");
    expect(columns("team_role").find((column) => column.name === "permissions")!.formatId).toBe("json");
    expect(columns("team").find((column) => column.name === "settings")!.formatId).toBeUndefined();
    expect(columns("user").find((column) => column.name === "id")!.formatId).toBeUndefined();
    expect(new Set(graph.relations.map((relation) => relation.id)).size).toBe(graph.relations.length);
    expect(JSON.parse(JSON.stringify(graph))).toEqual(graph);
  });

  it("keeps member and inviter roles separate and does not mistake ORM one for one-to-one", async () => {
    const graph = await getDatabaseSchemaGraph({ locale: "en" });
    expect(graph.relations.filter((relation) => relation.fromEntityId === "team_membership" && relation.toEntityId === "user"))
      .toEqual([
        {
          id: "team_membership.invitedBy->user.id", role: "invitedByUser",
          fromEntityId: "team_membership", fromColumns: ["invitedBy"], toEntityId: "user", toColumns: ["id"],
          toPerFrom: { min: 0, max: 1 }, fromPerTo: { min: 0, max: "many" }, evidence: ["foreign-key", "orm"],
        },
        {
          id: "team_membership.userId->user.id", role: "user",
          fromEntityId: "team_membership", fromColumns: ["userId"], toEntityId: "user", toColumns: ["id"],
          toPerFrom: { min: 1, max: 1 }, fromPerTo: { min: 0, max: "many" }, evidence: ["foreign-key", "orm"],
        },
      ]);
    expect(graph.relations.find((relation) => relation.id === "team_trial_reservation.teamId->team.id"))
      .toMatchObject({ role: "team", toPerFrom: { min: 1, max: 1 }, fromPerTo: { min: 0, max: 1 } });
  });

  it("merges a self-reference without inventing a physical foreign key", async () => {
    const graph = await getDatabaseSchemaGraph({ locale: "en" });
    expect(graph.relations.filter((relation) => relation.fromEntityId === "cms_navigation_item" && relation.toEntityId === "cms_navigation_item"))
      .toEqual([{
        id: "cms_navigation_item.parentId->cms_navigation_item.id", role: "parent",
        fromEntityId: "cms_navigation_item", fromColumns: ["parentId"], toEntityId: "cms_navigation_item", toColumns: ["id"],
        toPerFrom: { min: 0, max: 1 }, fromPerTo: { min: 0, max: "many" }, evidence: ["orm", "dictionary"],
      }]);
  });

  it("retains logical existence uncertainty and complete composite primary keys", async () => {
    const graph = await getDatabaseSchemaGraph({ locale: "en" });
    expect(graph.relations.find((relation) => relation.id === "team.personalOwnerId->user.id"))
      .toMatchObject({ toPerFrom: { min: 0, max: 1 }, fromPerTo: { min: 0, max: 1 }, evidence: ["dictionary"] });
    expect(graph.relations.find((relation) => relation.id === "feature_override_change.key->feature_override.key"))
      .toMatchObject({ toPerFrom: { min: "unknown", max: 1 }, fromPerTo: { min: 0, max: "many" }, evidence: ["dictionary"] });
    expect(graph.entities.find((entity) => entity.id === "notification_receipt")!.keys)
      .toEqual([{ name: "notification_receipt_notificationId_userId_pk", kind: "primary", columns: ["notificationId", "userId"], conditional: false }]);
  });

  it("normalizes nullable compound pairs together and deduplicates reverse declarations independently of order", () => {
    const parent = sqliteTable("compound_parent", { left: text().notNull(), right: text().notNull() }, (table) => [
      primaryKey({ name: "compound_identity", columns: [table.left, table.right] }),
    ]);
    const child = sqliteTable("compound_child", { id: text().primaryKey(), zRef: text("z_ref"), aRef: text("a_ref").notNull() }, (table) => [
      foreignKey({ columns: [table.zRef, table.aRef], foreignColumns: [parent.left, parent.right] }),
      uniqueIndex("compound_child_pair").on(table.zRef, table.aRef),
    ]);
    const relations = defineRelations({ parent, child }, (r) => ({
      parent: { children: r.many.child({ from: [r.parent.left, r.parent.right], to: [r.child.zRef, r.child.aRef] }) },
      child: { parent: r.one.parent({ from: [r.child.zRef, r.child.aRef], to: [r.parent.left, r.parent.right], optional: false }) },
    }));
    const graph = buildDatabaseSchemaGraph(fixtureInput({ tables: [parent, child], relations }));
    expect(graph.relations).toEqual([{
      id: "compound_child.a_ref+z_ref->compound_parent.right+left", role: "parent",
      fromEntityId: "compound_child", fromColumns: ["a_ref", "z_ref"], toEntityId: "compound_parent", toColumns: ["right", "left"],
      toPerFrom: { min: 0, max: 1 }, fromPerTo: { min: 0, max: 1 }, evidence: ["foreign-key", "orm"],
    }]);
    expect(graph.entities.find((entity) => entity.id === "compound_parent")!.keys)
      .toEqual([{ name: "compound_identity", kind: "primary", columns: ["left", "right"], conditional: false }]);
    const reordered = defineRelations({ child, parent }, (r) => ({
      child: { parent: r.one.parent({ from: [r.child.aRef, r.child.zRef], to: [r.parent.right, r.parent.left], optional: false }) },
      parent: { children: r.many.child({ from: [r.parent.right, r.parent.left], to: [r.child.aRef, r.child.zRef] }) },
    }));
    expect(buildDatabaseSchemaGraph(fixtureInput({ tables: [child, parent], relations: reordered }))).toEqual(graph);
  });

  it("does not project composite, partial or expression uniqueness onto a single joined column", () => {
    const parent = sqliteTable("unique_parent", { id: text().primaryKey() });
    const child = sqliteTable("unique_child", {
      id: text().primaryKey(), ownerId: text().notNull().references(() => parent.id), scope: text().notNull(), active: integer().notNull(),
    }, (table) => [
      uniqueIndex("owner_scope").on(table.ownerId, table.scope),
      uniqueIndex("active_owner").on(table.ownerId).where(sql`${table.active} = 1`),
      uniqueIndex("normalized_scope_owner").on(sql`lower(${table.scope})`, table.ownerId),
      index("owner_lookup").on(table.ownerId),
    ]);
    const relations = defineRelations({ parent, child }, (r) => ({
      child: { owner: r.one.parent({ from: r.child.ownerId, to: r.parent.id, optional: false }) },
      parent: { child: r.one.child({ from: r.parent.id, to: r.child.ownerId }) },
    }));
    const graph = buildDatabaseSchemaGraph(fixtureInput({ tables: [parent, child], relations }));
    expect(graph.relations[0]).toMatchObject({ toPerFrom: { min: 1, max: 1 }, fromPerTo: { min: 0, max: "many" } });
    expect(graph.entities.find((entity) => entity.id === "unique_child")!.keys).toEqual([
      { name: "active_owner", kind: "unique", columns: ["ownerId"], conditional: true },
      { name: "owner_scope", kind: "unique", columns: ["ownerId", "scope"], conditional: false },
      { name: "unique_child_id_pk", kind: "primary", columns: ["id"], conditional: false },
    ]);
  });

  it("preserves nullable foreign keys and includes every source of the same reference", () => {
    const parent = sqliteTable("nullable_parent", { id: text().primaryKey(), scope: text().notNull() });
    const child = sqliteTable("nullable_child", { id: text().primaryKey(), parentId: text().references(() => parent.id) });
    const relations = defineRelations({ parent, child }, (r) => ({
      child: { parent: r.one.parent({ from: r.child.parentId, to: r.parent.id, optional: false }) },
      parent: { children: r.many.child({ from: r.parent.id, to: r.child.parentId }) },
    }));
    const graph = buildDatabaseSchemaGraph(fixtureInput({
      tables: [parent, child], relations, metadata: { nullable_child: { parentId: { message: "id", references: "nullable_parent.id" } } },
    }));
    expect(graph.relations).toEqual([{
      id: "nullable_child.parentId->nullable_parent.id", role: "parent",
      fromEntityId: "nullable_child", fromColumns: ["parentId"], toEntityId: "nullable_parent", toColumns: ["id"],
      toPerFrom: { min: 0, max: 1 }, fromPerTo: { min: 0, max: "many" }, evidence: ["foreign-key", "orm", "dictionary"],
    }]);
  });

  it("requires complete target keys and never treats required ORM one as enforced existence", () => {
    const parent = sqliteTable("logical_parent", { owner: text().notNull(), scope: text().notNull() }, (table) => [
      uniqueIndex("logical_parent_pair").on(table.owner, table.scope),
    ]);
    const child = sqliteTable("logical_child", { owner: text().notNull(), optionalOwner: text() });
    const relations = defineRelations({ parent, child }, (r) => ({
      child: {
        required: r.one.parent({ from: r.child.owner, to: r.parent.owner, optional: false }),
        optional: r.one.parent({ from: r.child.optionalOwner, to: r.parent.owner }),
      },
    }));
    const graph = buildDatabaseSchemaGraph(fixtureInput({ tables: [parent, child], relations }));
    expect(graph.relations.find((relation) => relation.role === "required"))
      .toMatchObject({ toPerFrom: { min: "unknown", max: "many" }, fromPerTo: { min: 0, max: "many" }, evidence: ["orm"] });
    expect(graph.relations.find((relation) => relation.role === "optional"))
      .toMatchObject({ toPerFrom: { min: 0, max: "many" }, evidence: ["orm"] });
    expect(graph.entities.find((entity) => entity.id === "logical_child")!.keys).toEqual([]);
  });

  it("recognizes column and composite unique constraints without inferring relations from shared names", () => {
    const table = sqliteTable("declared_unique", { token: text().unique("token_identity"), left: text(), right: text() }, (columns) => [
      unique("pair_identity").on(columns.left, columns.right),
    ]);
    const unrelated = sqliteTable("unrelated", { token: text() });
    const graph = buildDatabaseSchemaGraph(fixtureInput({ tables: [table, unrelated] }));
    expect(graph.entities.find((entity) => entity.id === "declared_unique")!.keys).toEqual([
      { name: "pair_identity", kind: "unique", columns: ["left", "right"], conditional: false },
      { name: "token_identity", kind: "unique", columns: ["token"], conditional: false },
    ]);
    expect(graph.relations).toEqual([]);
  });
});

function fixtureInput({ tables, relations = {}, metadata = {} }: {
  tables: SQLiteTable[];
  relations?: AnyRelations;
  metadata?: Record<string, Record<string, FieldDescription>>;
}): Parameters<typeof buildDatabaseSchemaGraph>[0] {
  const entries = tables.map((table) => ({
    table,
    metadata: {
      source: "graph.test.ts",
      columns: Object.fromEntries(Object.keys(getTableColumns(table)).map((key) => [key, metadata[getTableName(table)]?.[key] ?? "id"])),
    } satisfies TableMetadata,
  }));
  return {
    tables: entries, relations,
    dictionary: tables.map((table) => {
      const config = getTableConfig(table);
      const primaryColumns = new Set(config.primaryKeys.flatMap((key) => key.columns));
      return {
        name: config.name, label: config.name, description: "Fixture description", lifecycle: "Fixture lifecycle", source: "graph.test.ts",
        columns: config.columns.map((column) => ({
          name: column.name, label: column.name, description: "Fixture field", dataType: column.getSQLType(),
          primaryKey: column.primary || primaryColumns.has(column), nullable: !column.notNull && !column.primary && !primaryColumns.has(column),
        })),
      };
    }),
  };
}
