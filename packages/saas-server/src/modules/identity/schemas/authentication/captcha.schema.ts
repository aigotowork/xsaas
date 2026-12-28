import { CAPTCHA_TOKEN_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { maxString } from "@xsaas/saas-server/contracts/validation.ts";

export const captchaSchema = (maxString(CAPTCHA_TOKEN_MAX_LENGTH)).optional()
