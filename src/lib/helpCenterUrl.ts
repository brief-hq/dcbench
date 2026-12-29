import { env } from "@/lib/env";

/**
 * Help center URL builder.
 *
 * CONVENTION: User-facing error messaging must link to the relevant help
 * center article via this utility — never hardcode help.example.com URLs.
 * Articles are keyed by error code under /errors/, matching the response
 * shape produced by `createErrorResponse` in @/lib/errors
 * (e.g. https://help.example.com/errors/VAL_001).
 *
 * The base URL comes from validated env config (@/lib/env), not process.env.
 */
export function helpCenterUrl(errorCode?: string): string {
  const base = env.NEXT_PUBLIC_HELP_CENTER_URL.replace(/\/+$/, "");
  return errorCode ? `${base}/errors/${encodeURIComponent(errorCode)}` : base;
}
