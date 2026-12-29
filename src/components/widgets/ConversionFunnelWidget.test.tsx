import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { posthog } from "@/lib/posthog";
import { ConversionFunnelWidget } from "./ConversionFunnelWidget";

vi.mock("@/lib/posthog", () => ({
  posthog: {
    isFeatureEnabled: vi.fn(),
    onFeatureFlags: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const mockedPosthog = vi.mocked(posthog);

const stages = [
  {
    eventType: "page_view",
    label: "Visited",
    count: 1000,
    conversionRate: 100,
    stepConversionRate: 100,
  },
  {
    eventType: "login",
    label: "Signed in",
    count: 400,
    conversionRate: 40,
    stepConversionRate: 40,
  },
  {
    eventType: "feature_used",
    label: "Activated",
    count: 200,
    conversionRate: 20,
    stepConversionRate: 50,
  },
  {
    eventType: "api_call",
    label: "Integrated",
    count: 50,
    conversionRate: 5,
    stepConversionRate: 25,
  },
];

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  mockedPosthog.onFeatureFlags.mockImplementation(() => () => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function mockFunnelResponse() {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ stages }),
  });
}

describe("ConversionFunnelWidget", () => {
  it("renders nothing and executes no funnel query when the flag is disabled", () => {
    mockedPosthog.isFeatureEnabled.mockReturnValue(false);

    const { container } = render(<ConversionFunnelWidget />);

    expect(container).toBeEmptyDOMElement();
    expect(
      screen.queryByTestId("conversion-funnel-widget")
    ).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks the conversion-funnel-widget PostHog flag", () => {
    mockedPosthog.isFeatureEnabled.mockReturnValue(false);

    render(<ConversionFunnelWidget />);

    expect(mockedPosthog.isFeatureEnabled).toHaveBeenCalledWith(
      "conversion-funnel-widget"
    );
  });

  it("renders funnel stages when the flag is enabled", async () => {
    mockedPosthog.isFeatureEnabled.mockReturnValue(true);
    mockFunnelResponse();

    render(<ConversionFunnelWidget />);

    expect(await screen.findByText("Conversion Funnel")).toBeInTheDocument();
    expect(await screen.findByText("Visited")).toBeInTheDocument();
    expect(screen.getByText("Signed in")).toBeInTheDocument();
    expect(screen.getByText("Activated")).toBeInTheDocument();
    expect(screen.getByText("Integrated")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/analytics/funnel");
  });

  it("supports keyboard navigation: arrows move focus, Enter selects, Escape deselects", async () => {
    mockedPosthog.isFeatureEnabled.mockReturnValue(true);
    mockFunnelResponse();

    render(<ConversionFunnelWidget />);

    const options = await screen.findAllByRole("option");
    expect(options).toHaveLength(4);

    act(() => {
      options[0].focus();
    });
    expect(options[0]).toHaveFocus();

    fireEvent.keyDown(options[0], { key: "ArrowDown" });
    expect(options[1]).toHaveFocus();

    fireEvent.keyDown(options[1], { key: "Enter" });
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(/40% of the previous stage reached/)
    ).toBeInTheDocument();

    fireEvent.keyDown(options[1], { key: "Escape" });
    expect(options[1]).toHaveAttribute("aria-selected", "false");

    fireEvent.keyDown(options[1], { key: "ArrowUp" });
    expect(options[0]).toHaveFocus();
  });

  it("shows an error message with a help center link and a sonner toast when loading fails", async () => {
    const { toast } = await import("sonner");
    mockedPosthog.isFeatureEnabled.mockReturnValue(true);
    fetchMock.mockRejectedValue(new Error("network down"));

    render(<ConversionFunnelWidget />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/couldn't load your conversion funnel/i);

    const link = screen.getByRole("link", { name: /visit the help center/i });
    expect(link).toHaveAttribute(
      "href",
      expect.stringContaining("help.example.com")
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Couldn't load the conversion funnel"
      );
    });
  });
});
