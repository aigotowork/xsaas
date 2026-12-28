/** @aiPurpose Query the real user collection with URL filters, server pagination and retained failures. */
"use client";
import { clientAdminUsersMessages, clientDataTableMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect } from "react";
import { ProTable } from "@ant-design/pro-components";
import { Alert, App, Button, Checkbox, Flex, Input, Space } from "antd";
import { parseAsBoolean, parseAsString, useQueryStates } from "nuqs";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { ADMIN_TABLE_PAGE_SIZE_OPTIONS, EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getUsersAction } from "@xsaas/app/generated/browser/administration.ts";
import { useAdminTablePagination } from "../use-admin-table-pagination";
import { useUsersColumns } from "./columns";
import { userListQuery } from "./user-list-scope";

/** @aiPurpose Locate one account and return to the same collection scope. @aiUsage Mount beneath AdminPage and NuqsAdapter; the service owns filtering and totals. */
export function UsersTable() {
  const t = useMessages(clientAdminUsersMessages);
  const tableT = useMessages(clientDataTableMessages);
  const { message } = App.useApp();
  const { page, pageSize, onPageChange, onPageSizeChange, resetToFirstPage } = useAdminTablePagination();
  const [{ email: emailFilter, banned: bannedOnly }, setFilters] = useQueryStates({
    email: parseAsString.withDefault(""),
    banned: parseAsBoolean.withDefault(false),
  });
  const columns = useUsersColumns({ listQuery: userListQuery({ page, pageSize, emailFilter, bannedOnly }) });
  const { execute: fetchUsers, result, status } = useAction(getUsersAction, {
    onError: ({ error }) => {
      void message.error(error.serverError?.message || t.fetchError());
    },
  });
  const hasError = Boolean(result.serverError || result.validationErrors || status === "hasErrored");

  useEffect(() => {
    fetchUsers({ page, pageSize, emailFilter, bannedOnly });
  }, [fetchUsers, page, pageSize, emailFilter, bannedOnly]);

  function changeFilter(values: { email?: string; banned?: boolean }) {
    void setFilters(values);
    void resetToFirstPage();
  }

  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      <Flex wrap gap="middle" align="center">
        <Input
          aria-label={t.filterEmails()}
          placeholder={t.filterEmails()}
          type="search"
          allowClear
          maxLength={EMAIL_MAX_LENGTH}
          value={emailFilter}
          onChange={(event) => changeFilter({ email: event.target.value })}
          style={{ width: 280, maxWidth: "100%" }}
        />
        <Checkbox checked={bannedOnly} onChange={(event) => changeFilter({ banned: event.target.checked })}>
          {t.bannedOnly()}
        </Checkbox>
      </Flex>
      {hasError ? <Alert type="error" showIcon message={result.serverError?.message || t.fetchError()} /> : null}
      <ProTable
        rowKey="id"
        columns={columns}
        dataSource={result.data?.users ?? []}
        loading={status === "executing" || status === "idle"}
        search={false}
        options={{ reload: false, density: true, fullScreen: false, setting: { children: <Button htmlType="button">{tableT.columns()}</Button> } }}
        locale={{ emptyText: hasError ? t.fetchError() : t.empty() }}
        scroll={{ x: "max-content" }}
        pagination={{
          current: page,
          pageSize,
          total: result.data?.totalCount ?? 0,
          showSizeChanger: true,
          pageSizeOptions: ADMIN_TABLE_PAGE_SIZE_OPTIONS,
          onChange: (nextPage, nextPageSize) => {
            if (nextPageSize !== pageSize) {
              onPageSizeChange(nextPageSize);
            } else {
              void onPageChange(nextPage - 1);
            }
          },
        }}
      />
    </Space>
  );
}
