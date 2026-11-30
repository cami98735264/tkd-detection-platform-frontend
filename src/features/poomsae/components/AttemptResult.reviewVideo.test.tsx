import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ deleteAttemptVideo: vi.fn(), getAttempt: vi.fn() }));
vi.mock("../api/poomsaeApi", () => ({ poomsaeApi: h }));

import { useAuthStore } from "@/features/auth/store/authStore";
import { FeedbackProvider } from "@/feedback/FeedbackProvider";
import type { AuthUser } from "@/types/entities";

import type { PoomsaeAttempt } from "../types";
import AttemptResult from "./AttemptResult";

const attempt: PoomsaeAttempt = {
  id: 4,
  user: 9,
  segment: 2,
  technique: null,
  mode: "segment",
  status: "completed",
  score: 82,
  element_scores: null,
  criteria_results: [],
  feedback: "",
  created_at: "2026-11-30T10:00:00Z",
  keep_video: true,
  video_available: true,
  video_expires_at: "2099-12-30T15:00:00Z",
};

function signIn(id: number, role: string) {
  useAuthStore.setState({
    status: "ready",
    isAuthenticated: true,
    user: { id, role, full_name: "Usuario" } as AuthUser,
  });
}

function renderResult(a: PoomsaeAttempt = attempt) {
  return render(
    <FeedbackProvider>
      <AttemptResult attempt={a} />
    </FeedbackProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.deleteAttemptVideo.mockResolvedValue(undefined);
  h.getAttempt.mockResolvedValue({
    ...attempt,
    keep_video: false,
    video_available: false,
    video_expires_at: null,
  });
});

describe("AttemptResult review video", () => {
  it("shows the expiry and lets the owner delete the video after confirming", async () => {
    signIn(9, "sportsman");
    renderResult();
    expect(screen.getByText("Video guardado para revisión hasta 30/12/2099")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Borrar video/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(h.deleteAttemptVideo).toHaveBeenCalledWith(4));
    await waitFor(() =>
      expect(screen.queryByText(/Video guardado para revisión/)).not.toBeInTheDocument(),
    );
    expect(h.getAttempt).toHaveBeenCalledWith(4);
  });

  it("does nothing when the confirmation is cancelled", async () => {
    signIn(1, "administrator");
    renderResult();
    fireEvent.click(screen.getByRole("button", { name: /Borrar video/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar" }));
    await new Promise((r) => setTimeout(r, 0));
    expect(h.deleteAttemptVideo).not.toHaveBeenCalled();
  });

  it("hides the delete button from other users and the notice when no video", () => {
    signIn(50, "sportsman");
    const { unmount } = renderResult();
    expect(screen.getByText(/Video guardado para revisión/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Borrar video/ })).not.toBeInTheDocument();
    unmount();
    renderResult({ ...attempt, video_available: false });
    expect(screen.queryByText(/Video guardado para revisión/)).not.toBeInTheDocument();
  });

  it("falls back to a cleared attempt when the refresh fails and works on failed attempts", async () => {
    signIn(9, "sportsman");
    h.getAttempt.mockRejectedValue(new Error("offline"));
    renderResult({ ...attempt, status: "failed", video_expires_at: null });
    expect(screen.getByText("Video guardado para revisión")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Borrar video/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(screen.queryByText(/Video guardado para revisión/)).not.toBeInTheDocument(),
    );
  });
});
