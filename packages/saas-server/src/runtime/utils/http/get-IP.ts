import "server-only";

import ipaddr from "ipaddr.js";
import { readRequestTransportHeaders } from "./request-transport";

import { __INTERNAL_TRUSTED_CLIENT_IP_HEADER } from "./trusted-client-ip";

export async function getIP(requestHeaders?: Headers) {
  const headersList = requestHeaders ?? await readRequestTransportHeaders();
  const ip = headersList.get(__INTERNAL_TRUSTED_CLIENT_IP_HEADER);

  if (!ip || !ipaddr.isValid(ip)) {
    return null;
  }

  return ip;
}
