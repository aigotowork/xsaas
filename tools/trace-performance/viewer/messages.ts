/** @aiPurpose Keep standalone engineering-tool copy independent of application message payloads. */
import en from "./messages/en.json";
import zh from "./messages/zh.json";
import es from "./messages/es.json";

/** @aiPurpose Select the viewer's local catalog. @aiUsage Pass the controlled language selector value. */
export function viewerMessages(locale: ViewerLocale): ViewerMessages {
  return catalogs[locale];
}

const catalogs = { en, zh, es };

export type ViewerLocale = keyof typeof catalogs;
export type ViewerMessages = typeof en;
