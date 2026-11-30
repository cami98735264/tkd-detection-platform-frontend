import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/env", () => ({ config: { apiUrl: "", apiPrefix: "api/v1" } }));

const h = vi.hoisted(() => ({
  getAttempt: vi.fn(),
  listAttempts: vi.fn(),
  deleteAttemptVideo: vi.fn(),
}));
vi.mock("../api/poomsaeApi", () => ({ poomsaeApi: h }));

import { MemoryRouter, Route, Routes } from "react-router-dom";

import { FeedbackProvider } from "@/feedback/FeedbackProvider";
import { ApiError } from "@/types/api";

import type { PoomsaeAttempt } from "../types";
import PoomsaeReviewDetailPage from "./PoomsaeReviewDetailPage";
import PoomsaeReviewListPage from "./PoomsaeReviewListPage";

const segmentAttempt: PoomsaeAttempt = {
  id: 21,
  user: 9,
  athlete: 3,
  athlete_name: "Ana Pérez",
  segment: 2,
  segment_name: "Inicio",
  poomsae_name: "Taegeuk Il Jang",
  technique: null,
  mode: "segment",
  status: "completed",
  score: 76.4,
  element_scores: null,
  criteria_results: [
    {
      key: "1.ap_seogi.knee",
      label: "Rodilla delantera",
      value: 168,
      expected: "160–180°",
      passed: true,
    },
    {
      key: "2.arae_makki.arm",
      label: "Brazo de defensa",
      value: 40,
      expected: "≥ 60",
      passed: false,
    },
  ],
  movement_results: [
    { number: 1, name: "Ap seogi · Arae makki", matched: true, time_s: 2.5, score: 90, issues: [] },
    {
      number: 2,
      name: "Ap seogi · Momtong jireugi",
      matched: false,
      time_s: 6,
      score: 40,
      issues: ["El puño no llegó a la altura del plexo."],
    },
  ],
  feedback: "",
  created_at: "2026-11-30T15:00:00Z",
  keep_video: true,
  video_available: true,
  video_expires_at: "2099-12-30T15:00:00Z",
  analysis_quality: {
    version: 2,
    detection_rate: 0.97,
    avg_landmarks: 30.4,
    fps: 29.8,
    view: "front",
    expected_view: "side",
    warnings: ["Se grabó de frente; esta técnica se evalúa mejor de lado."],
    rejection: null,
  },
};

const playSpy = vi.fn(() => Promise.resolve());
const originalPlay = HTMLMediaElement.prototype.play;

beforeAll(() => {
  // jsdom lacks HTMLMediaElement.play.
  Object.defineProperty(HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: playSpy,
  });
});

afterAll(() => {
  Object.defineProperty(HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: originalPlay,
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  h.getAttempt.mockResolvedValue(segmentAttempt);
  h.deleteAttemptVideo.mockResolvedValue(undefined);
  h.listAttempts.mockResolvedValue({
    count: 1,
    next: null,
    previous: null,
    results: [segmentAttempt],
  });
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <FeedbackProvider>
        <Routes>
          <Route path="/dashboard/poomsae-admin/revision" element={<PoomsaeReviewListPage />} />
          <Route
            path="/dashboard/poomsae-admin/revision/:attemptId"
            element={<PoomsaeReviewDetailPage />}
          />
        </Routes>
      </FeedbackProvider>
    </MemoryRouter>,
  );
}

describe("PoomsaeReviewListPage", () => {
  it("lists attempts with a review video", async () => {
    renderAt("/dashboard/poomsae-admin/revision");
    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
    expect(h.listAttempts).toHaveBeenCalledWith({ hasVideo: true, page: 1 });
    expect(screen.getByText("Taegeuk Il Jang · Inicio")).toBeInTheDocument();
    expect(screen.getByText("Segmento")).toBeInTheDocument();
    expect(screen.getByText("76")).toBeInTheDocument();
    expect(screen.getByText("30/11/2026 10:00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Revisar intento 21" })).toHaveAttribute(
      "href",
      "/dashboard/poomsae-admin/revision/21",
    );
  });

  it("shows an empty state", async () => {
    h.listAttempts.mockResolvedValue({ count: 0, results: [] });
    renderAt("/dashboard/poomsae-admin/revision");
    expect(await screen.findByText("No hay videos para revisar")).toBeInTheDocument();
  });
});

describe("PoomsaeReviewDetailPage", () => {
  it("renders the video, movements with their criteria and the analysis quality", async () => {
    renderAt("/dashboard/poomsae-admin/revision/21");
    const video = (await screen.findByTestId("review-video")) as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe("/api/v1/poomsae/attempts/21/video/");
    expect(video).toHaveAttribute("controls");
    expect(screen.getByText("Ap seogi · Arae makki")).toBeInTheDocument();
    expect(screen.getByText("No reconocido")).toBeInTheDocument();
    expect(screen.getByText("El puño no llegó a la altura del plexo.")).toBeInTheDocument();
    expect(screen.getByText(/Rodilla delantera/)).toHaveTextContent(
      "Rodilla delantera · Esperado: 160–180° · Detectado: 168",
    );
    expect(screen.getByText(/Brazo de defensa/)).toHaveTextContent(
      "Esperado: ≥ 60 · Detectado: 40",
    );
    expect(screen.getByText("Calidad del análisis")).toBeInTheDocument();
    expect(screen.getByText("97 %")).toBeInTheDocument();
    expect(screen.getByText("La vista de la cámara no es la esperada")).toBeInTheDocument();
    expect(
      screen.getByText("Se grabó de frente; esta técnica se evalúa mejor de lado."),
    ).toBeInTheDocument();
  });

  it("seeks the video to the movement time and plays it", async () => {
    renderAt("/dashboard/poomsae-admin/revision/21");
    const video = (await screen.findByTestId("review-video")) as HTMLVideoElement;
    fireEvent.click(screen.getByRole("button", { name: "Ver movimiento 2 en el video" }));
    expect(video.currentTime).toBe(6);
    expect(playSpy).toHaveBeenCalled();
  });

  it("shows technique criteria directly", async () => {
    h.getAttempt.mockResolvedValue({
      ...segmentAttempt,
      mode: "technique",
      technique_name: "Ap kubi",
      movement_results: null,
      criteria_results: [
        { key: "knee", label: "Rodilla adelantada", value: 100, expected: "90–120°", passed: true },
      ],
      analysis_quality: null,
    });
    renderAt("/dashboard/poomsae-admin/revision/21");
    expect(await screen.findByText(/Rodilla adelantada/)).toBeInTheDocument();
    expect(screen.queryByText("Calidad del análisis")).not.toBeInTheDocument();
  });

  it("deletes the video after confirming and reloads the attempt", async () => {
    renderAt("/dashboard/poomsae-admin/revision/21");
    await screen.findByTestId("review-video");
    h.getAttempt.mockResolvedValue({
      ...segmentAttempt,
      keep_video: false,
      video_available: false,
      video_expires_at: null,
    });
    fireEvent.click(screen.getByRole("button", { name: /Borrar video/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(h.deleteAttemptVideo).toHaveBeenCalledWith(21));
    expect(await screen.findByText("Video no disponible")).toBeInTheDocument();
    expect(screen.queryByTestId("review-video")).not.toBeInTheDocument();
  });

  it("handles an expired video (stream 404) gracefully", async () => {
    renderAt("/dashboard/poomsae-admin/revision/21");
    const video = await screen.findByTestId("review-video");
    fireEvent.error(video);
    expect(await screen.findByText("Video no disponible")).toBeInTheDocument();
    // The analysis stays visible.
    expect(screen.getByText("Ap seogi · Arae makki")).toBeInTheDocument();
  });

  it("shows not-found for a missing attempt", async () => {
    h.getAttempt.mockRejectedValue(new ApiError(404, { detail: "No encontrado." }));
    renderAt("/dashboard/poomsae-admin/revision/999");
    expect(await screen.findByText("Intento no encontrado")).toBeInTheDocument();
  });

  it("treats a non-attempt body as missing", async () => {
    h.getAttempt.mockResolvedValue({ count: 0, results: [] });
    renderAt("/dashboard/poomsae-admin/revision/1");
    expect(await screen.findByText("Intento no encontrado")).toBeInTheDocument();
  });
});
