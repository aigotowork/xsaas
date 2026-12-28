"use client";

import { toast } from "sonner";
import { clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useManagedLoadingToast } from "./use-managed-loading-toast";
import { useAction, type HttpActionCallbacks, type HttpActionResult } from "../runtime/action";

/** Share HTTP operation feedback while retaining caller-owned form and navigation callbacks. */
export function useAppAction<Input, Data, ValidationErrors = unknown>({ action, feedback, onExecute, onSuccess, onError, onNavigation, onSettled }: HttpActionCallbacks<Input, Data, ValidationErrors> & {
  action: (input: Input) => Promise<HttpActionResult<Data, ValidationErrors> | undefined>;
  feedback?: { loading?: string; success?: string; error?: string | false };
}) {
  const { showLoadingToast, dismissLoadingToast } = useManagedLoadingToast();
  const tErrors = useMessages(clientErrorsMessages);
  return useAction(action, {
    onExecute: async (args) => {
      if (feedback?.loading) {
        showLoadingToast(feedback.loading);
      }
      await onExecute?.(args);
    },
    onSuccess: async (args) => {
      dismissLoadingToast();
      if (feedback?.success) {
        toast.success(feedback.success);
      }
      await onSuccess?.(args);
    },
    onError: async (args) => {
      dismissLoadingToast();
      if (feedback?.error !== false) {
        toast.error(args.error.serverError?.message || feedback?.error || tErrors.unexpected());
      }
      await onError?.(args);
    },
    onNavigation: async (args) => {
      dismissLoadingToast();
      await onNavigation?.(args);
    },
    onSettled,
  });
}
