import { encodeValidationMessage, minMaxString } from "@xsaas/saas-server/contracts/validation.ts";

import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "../../policy/password";

export {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
};

export const newPasswordSchema = minMaxString({
  min: PASSWORD_MIN_LENGTH,
  max: PASSWORD_MAX_LENGTH,
  minMessage: encodeValidationMessage("passwordMinLength", { min: PASSWORD_MIN_LENGTH }),
  maxMessage: encodeValidationMessage("passwordMaxLength", { max: PASSWORD_MAX_LENGTH }),
});
