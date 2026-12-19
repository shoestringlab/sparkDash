import { act } from "react";
import { describe, expect, it, vi } from "vitest";

const fetchLlmMgrStatus = vi.fn();
const fetchLlmMgrProfiles = vi.fn();
vi.mock("../../api/llmMgrClient", () => ({
  fetchLlmMgrStatus: (...a: unknown[]) => fetchLlmMgrStatus(...a),
  fetchLlmMgrProfiles: (...a: unknown[]) => fetchLlmMgrProfiles(...a),
  fetchLlmMgrLogs: vi.fn(),
  fetchLlmMgrCrashLogs: vi.fn(),
  fetchLlmMgrCrashLogTail: vi.fn(),
  fetchLlmMgrAction: vi.fn(async () => ({ ok: true, job: null })),
  startLlmMgrAction: vi.fn(),
}));

import { flush, render } from "../../testing/render";
import { LlmMgrPanel } from "./LlmMgrPanel";

describe("LlmMgrPanel host switching", () => {
  it("reloads profiles when the selected Spark changes while switch is open", async () => {
    fetchLlmMgrStatus.mockImplementation(async (id: string) => ({
      ok: true,
      present: true,
      status: {
        host: id,
        profile: `${id}-live`,
        unit_state: "active",
        uptime: "1m",
        engine: "vllm",
        port: 8888,
        ready: true,
        served_ids: [],
        crosscheck: "ok",
        descriptor: { approved_for: [] },
      },
    }));
    fetchLlmMgrProfiles.mockImplementation(async (id: string) => ({
      ok: true,
      profiles: [{ profile: `${id}-profile`, live: true }],
    }));

    const { container, root } = render(<LlmMgrPanel sparkId="spark-a" />);
    await flush();
    expect(fetchLlmMgrStatus).toHaveBeenCalledWith("spark-a");

    const switchButton = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Switch profile")
    );
    expect(switchButton).not.toBeNull();
    act(() => switchButton!.click());
    await flush();
    expect(fetchLlmMgrProfiles).toHaveBeenCalledWith("spark-a");
    expect(container.textContent).toContain("spark-a-profile");

    act(() => root.render(<LlmMgrPanel sparkId="spark-b" />));
    await flush();
    await flush();
    expect(fetchLlmMgrStatus).toHaveBeenCalledWith("spark-b");
    expect(fetchLlmMgrProfiles).toHaveBeenCalledWith("spark-b");
    expect(container.textContent).toContain("spark-b-profile");
    expect(container.textContent).not.toContain("spark-a-profile");
  });
});
