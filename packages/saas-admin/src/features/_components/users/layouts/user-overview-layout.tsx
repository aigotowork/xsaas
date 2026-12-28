/** @aiPurpose Arrange identity facts and authentication evidence without owning account data. */

import type { ReactNode } from "react";
import { Col, Row, Space } from "antd";

/** @aiPurpose Keep account facts side by side on wide screens and ordered on narrow screens. @aiUsage Supply the independent identity, contact, account and passkey regions. */
export function UserOverviewLayout({ identity, contact, account, passkeys }: UserOverviewLayoutProps) {
  return (
    <Space direction="vertical" size="middle" style={{ width: "100%" }}>
      {identity}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>{contact}</Col>
        <Col xs={24} lg={12}>{account}</Col>
      </Row>
      {passkeys}
    </Space>
  );
}

interface UserOverviewLayoutProps {
  identity: ReactNode;
  contact: ReactNode;
  account: ReactNode;
  passkeys: ReactNode;
}
