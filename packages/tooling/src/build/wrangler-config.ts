import { parse, printParseErrorCode, type ParseError } from "jsonc-parser";
import fs from "node:fs";
import { resolveApplicationContext, type ApplicationContext } from "../application/context.mjs";

interface WranglerConfig {
  queues?: {
    producers?: Array<{
      binding?: string;
      queue?: string;
    }>;
    consumers?: Array<{
      queue?: string;
      max_retries?: number;
    }>;
  };
}

function parseWranglerConfig(context: ApplicationContext): WranglerConfig {
  const errors: ParseError[] = [];
  const config = parse(fs.readFileSync(context.wranglerConfigPath, "utf8"), errors, {
    allowTrailingComma: true,
  }) as WranglerConfig;

  if (errors.length > 0) {
    const message = errors
      .map((error) => `${printParseErrorCode(error.error)} at offset ${error.offset}`)
      .join(", ");

    throw new Error(`Unable to parse wrangler.jsonc: ${message}`);
  }

  return config;
}

export function getSchedulerQueueName({ context = resolveApplicationContext() }: { context?: ApplicationContext } = {}): string {
  const config = parseWranglerConfig(context);
  const queueName = config.queues?.producers
    ?.find((producer) => producer.binding === "SCHEDULER_QUEUE")
    ?.queue
    ?.trim();

  if (!queueName) {
    throw new Error("No Queue producer name was found in wrangler.jsonc.");
  }

  return queueName;
}

export function getSchedulerMaxRetries({ context = resolveApplicationContext() }: { context?: ApplicationContext } = {}): number {
  const config = parseWranglerConfig(context);
  const queueName = getSchedulerQueueName({ context });
  const configured = config.queues?.consumers
    ?.find((consumer) => consumer.queue?.trim() === queueName)
    ?.max_retries;

  return typeof configured === "number" && Number.isInteger(configured) && configured >= 0 ? configured : 5;
}
