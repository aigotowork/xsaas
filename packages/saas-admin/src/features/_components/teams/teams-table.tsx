/** @aiPurpose Coordinate URL-scoped workspace search, selection and native server pagination. */
"use client";
import { clientAdminTeamsMessages, clientDataTableMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Input, Space } from "antd";
import { ProTable } from "@ant-design/pro-components";
import { useEffect, useState } from "react";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useQueryState } from "nuqs";

import { ADMIN_TABLE_PAGE_SIZE_OPTIONS, EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getTeamsAction } from "@xsaas/app/generated/browser/administration.ts";
import { teamListHref } from "../../teams/navigation";
import { useAdminTablePagination } from "../use-admin-table-pagination";
import { AdminTableBody } from "../console/admin-table-body";
import { useTeamColumns, type Team } from "./columns";
import { TeamsBulkActions } from "./teams-bulk-actions";

/** @aiPurpose Coordinate URL-scoped workspace search, selection and native server pagination. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function TeamsTable() {
  const t = useMessages(clientAdminTeamsMessages);
  const { message } = App.useApp();
  const { page, pageSize, onPageChange, onPageSizeChange, resetToFirstPage } = useAdminTablePagination();
  const [search, setSearch] = useQueryState("search", { defaultValue: "" });
  const scope = teamListHref({ page, pageSize, search });
  const columns = useTeamColumns({ returnTo: scope });
  const [selection, setSelection] = useState<{ scope: string; teams: Team[] }>({ scope, teams: [] });
  const selected = selection.scope === scope ? selection.teams : [];
  const { execute: fetchTeams, result, status } = useAction(getTeamsAction, {
    onError: ({ error }) => {
      void message.error(error.serverError?.message || t.toastFetchError());
    },
  });
  const hasError = Boolean(result.serverError || result.validationErrors);
  useEffect(() => {
    fetchTeams({ page, pageSize, search });
  }, [fetchTeams, page, pageSize, search]);

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <Input.Search
        aria-label={t.searchPlaceholder()}
        placeholder={t.searchPlaceholder()}
        value={search}
        maxLength={EMAIL_MAX_LENGTH}
        allowClear
        onChange={(event) => {
          void setSearch(event.target.value);
          void resetToFirstPage();
        }}
      />
      {hasError ? <Alert type="error" showIcon message={result.serverError?.message || t.toastFetchError()} /> : null}
      {selected.length ? <TeamsBulkActions teams={selected} onClear={() => setSelection({ scope, teams: [] })} /> : null}
      {!hasError || result.data ? (
        <TeamsRows data={result.data} columns={columns} selected={selected} loading={status === "executing" || status === "idle"}
          pagination={{ page, pageSize, onPageChange, onPageSizeChange }} onSelect={(teams) => setSelection({ scope, teams })} />
      ) : null}
    </Space>
  );
}

function TeamsRows({ data, columns, selected, loading, pagination, onSelect }: {
  data: NonNullable<Awaited<ReturnType<typeof getTeamsAction>>>["data"];
  columns: ReturnType<typeof useTeamColumns>;
  selected: Team[];
  loading: boolean;
  pagination: Pick<ReturnType<typeof useAdminTablePagination>, "page" | "pageSize" | "onPageChange" | "onPageSizeChange">;
  onSelect: (teams: Team[]) => void;
}) {
  const t = useMessages(clientAdminTeamsMessages);
  const dataTableT = useMessages(clientDataTableMessages);
  const { page, pageSize, onPageChange, onPageSizeChange } = pagination;
  return (
    <ProTable<Team>
      rowKey="id"
      components={{ body: { wrapper: AdminTableBody } }}
      search={false}
      options={{
        reload: false,
        density: true,
        fullScreen: false,
        setting: { children: <Button htmlType="button">{dataTableT.columns()}</Button> },
      }}
      tableAlertRender={false}
      tableAlertOptionRender={false}
      columns={columns}
      dataSource={data?.teams ?? []}
      loading={{ spinning: loading, tip: t.loading() }}
      locale={{ emptyText: t.empty() }}
      scroll={{ x: 1200 }}
      rowSelection={{
        getTitleCheckboxProps: () => ({ "aria-label": t.selectPage() }),
        selectedRowKeys: selected.map((team) => team.id),
        onChange: (_, teams) => onSelect(teams),
        getCheckboxProps: (team) => ({
          name: `workspace-selection-${team.id}`,
          "aria-label": t.selectTeam( { name: team.name }),
        }),
      }}
      pagination={{
        current: page,
        pageSize,
        total: data?.totalCount ?? 0,
        showSizeChanger: true,
        pageSizeOptions: ADMIN_TABLE_PAGE_SIZE_OPTIONS,
        onChange: (nextPage, nextSize) => {
          if (nextSize !== pageSize) {
            onPageSizeChange(nextSize);
          } else {
            void onPageChange(nextPage - 1);
          }
        },
      }}
    />
  );
}
