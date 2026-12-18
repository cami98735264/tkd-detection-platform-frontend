import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { PoomsaeAttempt } from "../types";
import AttemptResult from "./AttemptResult";

const attempt: PoomsaeAttempt = {
  id: 4,
  segment: 2,
  technique: null,
  mode: "segment",
  status: "completed",
  score: 82.4,
  element_scores: { stance: 90, block: 70 },
  criteria_results: [
    {
      key: "knee",
      label: "Rodilla adelantada flexionada",
      value: 105,
      expected: "90–120°",
      passed: true,
    },
    {
      key: "arm",
      label: "Brazo de defensa a la altura",
      value: 40,
      expected: "≥ 60",
      passed: false,
    },
  ],
  feedback: "Mantén la espalda recta.\n- Baja más la cadera en ap kubi.",
  created_at: "2026-10-31T10:00:00Z",
};

describe("AttemptResult", () => {
  it("shows score, element scores, criteria and feedback", () => {
    const onRepeat = vi.fn();
    render(<AttemptResult attempt={attempt} onRepeat={onRepeat} repeatLabel="Repetir segmento" />);
    expect(screen.getByLabelText("Puntaje 82.4")).toHaveTextContent("82");
    expect(screen.getByText("Segmento superado")).toBeInTheDocument();
    expect(screen.getByText("Posiciones")).toBeInTheDocument();
    expect(screen.getByText("Defensas")).toBeInTheDocument();
    expect(screen.getByLabelText("Cumplido")).toBeInTheDocument();
    expect(screen.getByLabelText("No cumplido")).toBeInTheDocument();
    expect(screen.getByText("Baja más la cadera en ap kubi.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Repetir segmento/ }));
    expect(onRepeat).toHaveBeenCalled();
  });

  it("renders legacy attempts without a movement timeline, with the hand-shape note", () => {
    render(<AttemptResult attempt={attempt} />);
    expect(screen.queryByText("Movimiento a movimiento")).not.toBeInTheDocument();
    expect(screen.queryByText("Secuencia")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "La forma de la mano se evalúa cuando la mano se ve con claridad; para mejores resultados graba más cerca o con buena luz.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the movement timeline, sequence summary and new element scores", () => {
    render(
      <AttemptResult
        attempt={{
          ...attempt,
          element_scores: { stance: 80, sequence: 75, direction: 60 },
          movement_results: [
            {
              number: 1,
              name: "Ap seogi · Arae makki",
              matched: true,
              time_s: 2.4,
              score: 88,
              turn: { expected: 90, measured: 84, passed: true },
              step: { expected: "forward", measured: "forward", passed: true },
              hand: {
                expected: "fist",
                detected: "knife",
                confidence: 0.9,
                evaluable: true,
                passed: false,
              },
              issues: [],
            },
            {
              number: 2,
              name: "Ap seogi · Momtong jireugi",
              matched: false,
              time_s: null,
              score: null,
              turn: { expected: -90, measured: 10, passed: false },
              step: null,
              hand: {
                expected: "fist",
                detected: null,
                confidence: 0.2,
                evaluable: false,
                passed: null,
              },
              issues: ["No se detectó el puño a la altura del plexo."],
            },
          ],
          sequence_summary: {
            expected_movements: 2,
            detected_movements: 1,
            matched_in_order: 1,
            missing: [2],
            extra: 0,
            order_ok: true,
          },
        }}
      />,
    );
    expect(screen.getByText("Orden y número de movimientos")).toBeInTheDocument();
    expect(screen.getByText("Giros y desplazamientos")).toBeInTheDocument();
    expect(screen.getByText("Secuencia")).toBeInTheDocument();
    expect(screen.getByText(/Faltan: 2\./)).toBeInTheDocument();
    expect(screen.getByText("1. Ap seogi · Arae makki")).toBeInTheDocument();
    expect(screen.getByLabelText("Detectado")).toBeInTheDocument();
    expect(screen.getByLabelText("No detectado")).toBeInTheDocument();
    expect(screen.getByText("En 0:02")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Giro: esperado Giro 90° a la derecha, medido Giro 10° a la izquierda/),
    ).toHaveTextContent("✗");
    expect(screen.getByText("No se detectó el puño a la altura del plexo.")).toBeInTheDocument();
    expect(
      screen.getByText("Mano: esperado Puño · detectado Mano de cuchillo"),
    ).toBeInTheDocument();
    expect(screen.getByText("Forma de la mano ✗")).toBeInTheDocument();
    expect(screen.getByText("Mano: esperado Puño · detectado No evaluable")).toBeInTheDocument();
  });

  it("shows the technique hand shape, translated criteria and the provisional badge", () => {
    render(
      <AttemptResult
        attempt={{
          ...attempt,
          mode: "technique",
          script_provisional: true,
          hand: {
            expected: "knife",
            detected: "knife",
            confidence: 0.8,
            evaluable: true,
            passed: true,
          },
          criteria_results: [
            {
              key: "hand_shape",
              label: "Forma de la mano",
              value: "knife",
              expected: "knife",
              passed: true,
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("Guion provisional")).toBeInTheDocument();
    expect(screen.getByText("Forma de la mano ✓")).toBeInTheDocument();
    expect(
      screen.getByText("Medido: Mano de cuchillo · Esperado: Mano de cuchillo"),
    ).toBeInTheDocument();
  });

  it("shows per-segment scores and the certification badge for a full attempt", () => {
    render(
      <AttemptResult
        attempt={{
          ...attempt,
          mode: "full",
          segment: null,
          score: 74,
          segment_results: [
            { segment: 1, segment_name: "Inicio", score: 80, matched: 6, expected: 6 },
            { segment: 2, segment_name: "Final", score: 62, matched: 4, expected: 6 },
          ],
        }}
      />,
    );
    expect(screen.getByText("Resultado de la forma completa")).toBeInTheDocument();
    expect(screen.getByText("Forma certificada")).toBeInTheDocument();
    expect(screen.getByText("Resultado por segmento")).toBeInTheDocument();
    expect(screen.getByLabelText("Puntaje de Final")).toHaveAttribute("aria-valuenow", "62");
    expect(screen.getByText("4/6 mov.")).toBeInTheDocument();
  });

  it("shows unmeasurable checks as neutral, the front-foot check and why a hand wasn't evaluated", () => {
    render(
      <AttemptResult
        attempt={{
          ...attempt,
          movement_results: [
            {
              number: 6,
              name: "Ap kubi · Momtong baro jireugi (derecha)",
              matched: true,
              time_s: 4.6,
              score: 90,
              turn: { expected: 0, measured: null, passed: null },
              step: { expected: "in_place", measured: "in_place", passed: true },
              lead: { expected: "left", measured: "right", passed: false },
              hand: {
                expected: "fist",
                detected: null,
                confidence: 0,
                evaluable: false,
                passed: null,
                reason: "too_small",
              },
              issues: [],
            },
          ],
        }}
      />,
    );
    expect(screen.getByLabelText(/Giro: no se pudo medir/)).toHaveTextContent("Giro —");
    expect(screen.getByLabelText(/Desplazamiento: esperado/)).toHaveTextContent("Paso ✓");
    expect(
      screen.getByLabelText(
        "Pie adelante: esperado Pie izquierdo adelante, medido Pie derecho adelante",
      ),
    ).toHaveTextContent("Pie adelante ✗");
    expect(screen.getByText(/Mano muy pequeña en el video/)).toBeInTheDocument();
  });

  it("shows what a single camera could not measure as neutral, never as a fail", () => {
    render(
      <AttemptResult
        attempt={{
          ...attempt,
          mode: "full",
          criteria_results: [
            {
              key: "2.ap_kubi.front_knee",
              label: "Mov. 2 · Ap kubi: Rodilla delantera flexionada",
              value: null,
              expected: "95–135°",
              passed: false,
              evaluable: false,
              reason: "depth",
            },
          ],
          movement_results: [
            {
              number: 2,
              name: "Ap kubi · Momtong jireugi",
              matched: true,
              performed: true,
              verified: true,
              time_s: 4,
              score: 90,
              observability: {
                status: "partial",
                view: "away",
                coverage: 0.5,
                not_evaluable: [
                  { label: "Mov. 2 · Ap kubi: Rodilla delantera flexionada", reason: "depth" },
                ],
              },
            },
            {
              number: 3,
              name: "Ap kubi · Momtong jireugi",
              matched: false,
              performed: true,
              verified: false,
              time_s: 6,
              score: null,
              observability: { status: "not_verifiable", view: "away", coverage: 0 },
            },
          ],
          sequence_summary: {
            expected_movements: 2,
            detected_movements: 2,
            matched_in_order: 2,
            verified: 1,
            not_verifiable: [3],
            coverage: 0.5,
            missing: [],
            extra: 0,
            order_ok: true,
          },
        }}
      />,
    );
    expect(screen.getAllByLabelText("No evaluable").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/No evaluable \(en profundidad respecto a la cámara\)/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("No cumplido")).not.toBeInTheDocument();
    expect(screen.getByText("Evaluado parcialmente (50 %)")).toBeInTheDocument();
    expect(screen.getByText("No verificable con una cámara")).toBeInTheDocument();
    expect(screen.getByLabelText("Ejecutado, no verificable")).toBeInTheDocument();
    expect(screen.getByTestId("single-camera-note")).toHaveTextContent(
      "se pudo medir el 50 % de los criterios",
    );
  });

  it("explains a failed analysis", () => {
    render(<AttemptResult attempt={{ ...attempt, status: "failed", feedback: "" }} />);
    expect(screen.getByText("No se pudo analizar el intento")).toBeInTheDocument();
  });

  it("shows the combined front + side evaluation", () => {
    render(
      <AttemptResult
        attempt={{
          ...attempt,
          camera_role: "side",
          pair: 3,
          fusion: {
            passes: [
              { attempt: 3, role: "front", score: 71, coverage: 0.78 },
              { attempt: 4, role: "side", score: 69, coverage: 0.74 },
            ],
            coverage: 0.97,
            sources: { front: 30, side: 12 },
          },
        }}
        onSidePass={() => undefined}
      />,
    );
    expect(screen.getByText("Frente + lateral")).toBeInTheDocument();
    expect(screen.getByTestId("fusion-summary")).toHaveTextContent("Criterios medidos: 97 %");
    expect(screen.getByTestId("fusion-summary")).toHaveTextContent(
      "solo de lado 74 % (puntaje 69)",
    );
    // already a side pass: no further side-pass offer
    expect(screen.queryByRole("button", { name: "Grabar pasada lateral" })).not.toBeInTheDocument();
  });

  it("does not offer a side pass for a single technique", () => {
    render(
      <AttemptResult attempt={{ ...attempt, mode: "technique" }} onSidePass={() => undefined} />,
    );
    expect(screen.queryByRole("button", { name: "Grabar pasada lateral" })).not.toBeInTheDocument();
  });
});
