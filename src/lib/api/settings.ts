import type {
  NotificationSettings,
  ProfileSettings,
} from "@/lib/validators/settings";

/**
 * Client helpers for the settings save endpoints.
 *
 * Classifies every outcome into one of three buckets so the forms can show
 * the matching toast:
 *  - "success": 2xx
 *  - "validation-error": 400 (Zod rejection from the API) — the user's
 *    input needs fixing
 *  - "server-error": 5xx, unexpected 4xx (auth, rate limit), or a network
 *    failure — not an input problem
 *
 * Error responses follow the createErrorResponse shape from @/lib/errors
 * ({ error, code, help, details? }); `code` feeds helpCenterUrl() on the
 * toast side.
 */

export type SaveSettingsResult =
  | { outcome: "success" }
  | { outcome: "validation-error"; message: string; code: string }
  | { outcome: "server-error"; code?: string };

interface ApiErrorBody {
  error?: string;
  code?: string;
  details?: string;
}

async function parseErrorBody(response: Response): Promise<ApiErrorBody> {
  try {
    const body = await response.json();
    return typeof body === "object" && body !== null ? body : {};
  } catch {
    return {};
  }
}

async function putSettings(
  url: string,
  payload: unknown
): Promise<SaveSettingsResult> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Network failure — indistinguishable from a backend outage to the user.
    return { outcome: "server-error" };
  }

  if (response.ok) {
    return { outcome: "success" };
  }

  const body = await parseErrorBody(response);

  if (response.status === 400) {
    return {
      outcome: "validation-error",
      message: body.details || body.error || "One of the fields is invalid.",
      code: body.code || "VAL_001",
    };
  }

  return { outcome: "server-error", code: body.code };
}

export function saveProfileSettings(
  settings: ProfileSettings
): Promise<SaveSettingsResult> {
  return putSettings("/api/settings/profile", settings);
}

export function saveNotificationSettings(
  settings: NotificationSettings
): Promise<SaveSettingsResult> {
  return putSettings("/api/settings/notifications", settings);
}
