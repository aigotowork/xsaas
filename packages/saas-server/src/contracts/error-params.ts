/** @aiPurpose Define serializable error parameters independently of any application's human message catalog. */

/** @aiPurpose Preserve error interpolation data across native transports. @aiUsage Share this parameter shape with typed ActionError messages and untranslated machine details. */
export type ActionErrorMessageParams = Record<string, string | number>;
