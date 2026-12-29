"use client";

import { toast } from "sonner";
import { helpCenterUrl } from "@/lib/helpCenterUrl";

/**
 * Save-flow toast helpers — thin wrappers around sonner (the app-wide
 * toast convention; see @/components/ui/toast-provider).
 *
 * Three distinct, non-blocking variants that auto-dismiss via the
 * Toaster's default duration:
 *  - success: immediate confirmation that the save took effect
 *  - validation warning: the user's input needs fixing (amber, "check
 *    your input" framing)
 *  - server error: the backend failed, input was fine (red, "our end"
 *    framing)
 *
 * Error variants always include a help center link built with
 * helpCenterUrl() so users have a next step, never a dead-end message.
 */

function HelpCenterLink({ errorCode }: { errorCode?: string }) {
  return (
    <a
      href={helpCenterUrl(errorCode)}
      target="_blank"
      rel="noreferrer"
      className="font-medium underline underline-offset-2"
    >
      Get help in the Help Center
    </a>
  );
}

export function toastSaveSuccess(message: string, description?: string) {
  toast.success(message, description ? { description } : undefined);
}

export function toastValidationError(message: string, errorCode = "VAL_001") {
  toast.warning("Couldn't save — check your input", {
    description: (
      <span>
        {message} Fix the highlighted value and try again.{" "}
        <HelpCenterLink errorCode={errorCode} />
      </span>
    ),
  });
}

export function toastServerError(errorCode?: string) {
  toast.error("Couldn't save — something went wrong on our end", {
    description: (
      <span>
        Your changes weren&apos;t saved. Try again in a moment.{" "}
        <HelpCenterLink errorCode={errorCode} />
      </span>
    ),
  });
}
