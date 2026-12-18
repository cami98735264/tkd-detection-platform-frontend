import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ createAttempt: vi.fn(), getAttempt: vi.fn() }));
vi.mock("../api/poomsaeApi", () => ({ poomsaeApi: h }));
vi.mock("./ConsentGate", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/features/technical-evaluation/components/RecordingCapture", () => ({
  default: ({
    upload,
    onComplete,
  }: {
    upload: (c: { recording: Blob | null; landmarks: unknown[] }) => Promise<number>;
    onComplete: (id: number) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        void upload({ recording: new Blob(["v"], { type: "video/webm" }), landmarks: [] }).then(
          onComplete,
        )
      }
    >
      Grabar (simulado)
    </button>
  ),
}));

import { FeedbackProvider } from "@/feedback/FeedbackProvider";

import PracticeFlow from "./PracticeFlow";

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  g.ResizeObserver ??= NoopObserver;
});

beforeEach(() => {
  vi.clearAllMocks();
  h.createAttempt.mockResolvedValue({ id: 5, status: "processing" });
  h.getAttempt.mockResolvedValue({ id: 5, status: "processing" });
});

function renderFlow() {
  render(
    <FeedbackProvider>
      <PracticeFlow
        mode="technique"
        targetId={3}
        targetName="Ap kubi"
        reference={<p>Referencia</p>}
        athleteId={null}
        onClose={() => undefined}
      />
    </FeedbackProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Estoy listo, grabar/ }));
}

describe("PracticeFlow review video toggle", () => {
  it("is off by default, explains the 30 days and sends keep_video=false", async () => {
    renderFlow();
    const toggle = screen.getByRole("switch", { name: "Guardar video para revisión" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByText(
        "El video se guarda en privado durante 30 días para que el equipo técnico revise el análisis. Puedes borrarlo cuando quieras.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Grabar (simulado)" }));
    await waitFor(() => expect(h.createAttempt).toHaveBeenCalled());
    expect(h.createAttempt.mock.calls[0][0]).toMatchObject({
      mode: "technique",
      technique: 3,
      keep_video: false,
    });
  });

  it("sends keep_video=true when the athlete opts in", async () => {
    renderFlow();
    fireEvent.click(screen.getByRole("switch", { name: "Guardar video para revisión" }));
    expect(screen.getByRole("switch", { name: "Guardar video para revisión" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Grabar (simulado)" }));
    await waitFor(() => expect(h.createAttempt).toHaveBeenCalled());
    expect(h.createAttempt.mock.calls[0][0]).toMatchObject({ keep_video: true });
  });
});

describe("PracticeFlow two-pass recording", () => {
  const done = {
    id: 5,
    mode: "segment",
    status: "completed",
    score: 72,
    camera_role: "",
    pair: null,
    sequence_summary: { expected_movements: 4, coverage: 0.81 },
    element_scores: {},
    criteria_results: [],
    feedback: "",
  };

  it("offers a side pass on a completed segment and sends pair=<front id>", async () => {
    h.getAttempt.mockResolvedValue(done);
    render(
      <FeedbackProvider>
        <PracticeFlow
          mode="segment"
          targetId={3}
          targetName="Segmento 1"
          reference={<p>Referencia</p>}
          athleteId={null}
          onClose={() => undefined}
        />
      </FeedbackProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Estoy listo, grabar/ }));
    fireEvent.click(screen.getByRole("button", { name: "Grabar (simulado)" }));
    const offer = await screen.findByRole("button", { name: "Grabar pasada lateral" });
    expect(screen.getByText(/se midió el 81 %/)).toBeInTheDocument();
    expect(h.createAttempt.mock.calls[0][0]).toMatchObject({ pair: null });

    h.createAttempt.mockResolvedValue({ id: 6, status: "processing" });
    fireEvent.click(offer);
    expect(screen.getByTestId("side-pass-notice")).toHaveTextContent(
      /a 90° de la primera grabación/,
    );
    fireEvent.click(screen.getByRole("button", { name: "Grabar (simulado)" }));
    await waitFor(() => expect(h.createAttempt).toHaveBeenCalledTimes(2));
    expect(h.createAttempt.mock.calls[1][0]).toMatchObject({
      mode: "segment",
      segment: 3,
      pair: 5,
    });
  });
});
