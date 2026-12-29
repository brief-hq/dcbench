import { describe, it, expect, vi, afterEach } from "vitest";
import {
  saveProfileSettings,
  saveNotificationSettings,
} from "@/lib/api/settings";

function mockFetchResponse(status: number, body?: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
      })
    )
  );
}

const validProfile = {
  name: "Sarah Chen",
  email: "sarah@acme.com",
  timezone: "UTC",
};

describe("settings save client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("classifies 2xx as success", async () => {
    mockFetchResponse(200, validProfile);
    const result = await saveProfileSettings(validProfile);
    expect(result).toEqual({ outcome: "success" });
  });

  it("classifies 400 with error body as a validation error", async () => {
    mockFetchResponse(400, {
      error: "Validation error — check request body",
      code: "VAL_001",
      help: "https://help.example.com/errors/VAL_001",
      details: "Invalid email address",
    });
    const result = await saveProfileSettings({
      ...validProfile,
      email: "not-an-email",
    });
    expect(result).toEqual({
      outcome: "validation-error",
      message: "Invalid email address",
      code: "VAL_001",
    });
  });

  it("classifies 5xx as a server error", async () => {
    mockFetchResponse(500);
    const result = await saveNotificationSettings({
      digestFrequency: "weekly",
      emailEnabled: true,
      alertTypes: ["digest"],
    });
    expect(result).toEqual({ outcome: "server-error", code: undefined });
  });

  it("classifies non-validation 4xx (auth) as a server-side failure with its code", async () => {
    mockFetchResponse(401, {
      error: "Unauthorized — session expired or missing",
      code: "AUTH_001",
      help: "https://help.example.com/errors/AUTH_001",
    });
    const result = await saveProfileSettings(validProfile);
    expect(result).toEqual({ outcome: "server-error", code: "AUTH_001" });
  });

  it("classifies a network failure as a server error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch"))
    );
    const result = await saveProfileSettings(validProfile);
    expect(result).toEqual({ outcome: "server-error" });
  });

  it("sends a PUT with a JSON body to the settings endpoint", async () => {
    mockFetchResponse(200, {});
    await saveNotificationSettings({
      digestFrequency: "daily",
      emailEnabled: true,
      alertTypes: ["digest", "alert"],
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/settings/notifications",
      expect.objectContaining({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
      })
    );
  });
});
