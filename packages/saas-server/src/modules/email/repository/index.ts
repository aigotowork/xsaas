/** @aiPurpose Expose email persistence through its unique semantic contract. */
export { createEmailRepo } from "./client";
export type { EmailRepo, InboundEmailAcceptance, InboundParseCommit, OutboundEmailAcceptance } from "./contracts";
