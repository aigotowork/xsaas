import fs from 'node:fs';
import { parse, printParseErrorCode } from 'jsonc-parser';
import { resolveApplicationContext } from '../application/context.mjs';

export function parseWranglerConfig({ context = resolveApplicationContext() } = {}) {
  const wranglerPath = context.wranglerConfigPath;
  const wranglerContent = fs.readFileSync(wranglerPath, 'utf8');

  try {
    const errors = [];
    const config = parse(wranglerContent, errors, { allowTrailingComma: true });
    if (errors.length > 0) {
      throw new Error(errors.map((error) => `${printParseErrorCode(error.error)} at ${error.offset}`).join(', '));
    }
    return config;
  } catch (error) {
    throw new Error(`Failed to parse wrangler.jsonc: ${error.message}`, { cause: error });
  }
}

export function getD1Database(options) {
  const config = parseWranglerConfig(options);
  const d1Config = config.d1_databases?.[0];

  if (!d1Config) {
    return null;
  }

  return {
    name: d1Config.database_name,
    id: d1Config.database_id
  };
}
