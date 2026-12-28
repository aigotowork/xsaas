/** @aiPurpose Select structural context independently from business record execution. */
"use client";
import { clientAdminDatabaseExplorerMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Checkbox, Input, Popover, Space, Typography } from "antd";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { GraphScopeProps } from "./workspace-contract";
import { QuestionDocumentIcon } from "@xsaas/ui/assets/families/icons/subjects.ts";

/** @aiPurpose Search and expand the local entity catalogue. @aiUsage onChange only changes visible schema entities; it must not issue a data query. */
export function GraphScopeBlock({ schema, queryGraph, visibleIds, onChange, onSelect }: GraphScopeProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const [search, setSearch] = useState("");
  const queryIds = [...new Set(queryGraph.occurrences.map((occurrence) => occurrence.entityId))];
  const needle = search.toLocaleLowerCase();
  const matches = schema.entities.filter((entity) => `${entity.name} ${entity.label} ${entity.description}`.toLocaleLowerCase().includes(needle))
    .sort((left, right) => Number(queryIds.includes(right.id)) - Number(queryIds.includes(left.id))
      || Number(visibleIds.includes(right.id)) - Number(visibleIds.includes(left.id)));
  function expandOneHop() {
    const ids = new Set(visibleIds);
    for (const relation of schema.relations) {
      if (visibleIds.includes(relation.fromEntityId) || visibleIds.includes(relation.toEntityId)) {
        ids.add(relation.fromEntityId);
        ids.add(relation.toEntityId);
      }
    }
    onChange([...ids]);
  }
  return (
    <section className="explorer-scope" aria-label={t.entities()}>
      <div className="explorer-scope-heading"><Typography.Title level={5}>{t.entities()}</Typography.Title><Popover trigger="click" content={t.scopeHint()}><Button type="text" aria-label={t.scopeHint()} icon={<QuestionDocumentIcon className="explorer-icon" aria-hidden="true" />} /></Popover></div>
      <Input.Search aria-label={t.searchEntities()} placeholder={t.searchEntities()} value={search} onChange={(event) => {
        setSearch(event.target.value);
      }} allowClear />
      <Space wrap>
        <Button size="small" onClick={() => {
          onChange(queryIds);
        }}>{t.queryOnly()}</Button>
        <Button size="small" onClick={expandOneHop}>{t.oneHop()}</Button>
      </Space>
      <div className="explorer-entity-list">
        {matches.map((entity) => <div key={entity.id} className="explorer-entity-option" data-query-related={queryIds.includes(entity.id)}>
          <Checkbox aria-label={t.toggleEntity( { entity: entity.name })} checked={visibleIds.includes(entity.id)} onChange={(event) => {
            onChange(event.target.checked ? [...visibleIds, entity.id] : visibleIds.filter((id) => id !== entity.id));
          }} />
          <Button type="text" size="small" onClick={() => {
            onSelect(entity.id);
          }}><span>{entity.label}<code>{entity.name}</code></span></Button>
        </div>)}
      </div>
    </section>
  );
}

