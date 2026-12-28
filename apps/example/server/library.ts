import "server-only";
import type { ContentService } from "@xsaas/saas-server/modules/content/contracts.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { DEFAULT_LOCALE } from "../config/i18n/config.ts";

/** Use a narrow native capability in process; transport and storage remain outside this business use case. */
export function createExampleLibrary({ content, now }: { content: Pick<ContentService, "listCollection">; now(): Date }) {
  return {
    async listArticles() {
      const collection = await content.listCollection({ collection: "docs", locale: DEFAULT_LOCALE });
      if (collection.kind !== "ready") {
        throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Errors.unexpected" });
      }
      return {
        application: "example", observedAt: now(),
        articles: collection.items.flatMap(({ facts }) => facts.route.state === "served"
          ? [{ id: facts.candidate.source.recordId, title: facts.title ?? "", description: facts.description ?? "", pathname: facts.route.key.pathname }] : []),
      };
    },
  };
}

