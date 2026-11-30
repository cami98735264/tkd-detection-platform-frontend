import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/technical-evaluation/components/SkeletonOverlay", () => ({
  default: () => null,
}));

import RecordingCapture from "@/features/technical-evaluation/components/RecordingCapture";

import { useSetupGuide } from "../hooks/useSetupGuide";
import { guideTargetFor, STEP_MS, type GuideSource } from "../lib/setupGuide";
import type { AttemptMode } from "../types";
import SetupGuide from "./SetupGuide";

function stubMatchMedia(reduced: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: reduced && query.includes("reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
}

function installSessionStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    },
  });
}

const kick = guideTargetFor("technique", 1, { code: "ap_chagi", element: "kick" });
const block = guideTargetFor("technique", 2, { code: "arae_makki", element: "block" });

describe("SetupGuide", () => {
  beforeEach(() => stubMatchMedia(false));
  afterEach(() => vi.useRealTimers());

  it("loops through the four steps with captions and step indicators", () => {
    vi.useFakeTimers();
    render(<SetupGuide target={kick} acknowledged={false} onAcknowledge={vi.fn()} />);
    const steps = screen.getAllByRole("button", { name: /^Paso \d:/ });
    expect(steps.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Paso 1: Posición inicial",
      "Paso 2: Ángulo de cámara",
      "Paso 3: Distancia y encuadre",
      "Paso 4: Vista previa del movimiento",
    ]);
    expect(steps[0]).toHaveAttribute("aria-current", "step");
    expect(screen.getByText("Paso 1 de 4")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^Posición inicial:/ })).toHaveClass("sg-anim");

    act(() => {
      vi.advanceTimersByTime(STEP_MS);
    });
    expect(screen.getByText("Paso 2 de 4")).toBeInTheDocument();
    expect(
      screen.getByText("Ponte de lado (de perfil) a la cámara: un hombro apunta al teléfono."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /^Ángulo de cámara: Ponte de lado/ }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(STEP_MS * 2);
    });
    expect(screen.getByText("Vista previa del movimiento")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(STEP_MS);
    });
    expect(screen.getByText("Paso 1 de 4")).toBeInTheDocument(); // loops
  });

  it("tells front techniques to face the camera; dots jump and pause", () => {
    vi.useFakeTimers();
    render(<SetupGuide target={block} acknowledged={false} onAcknowledge={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Paso 2: Ángulo de cámara" }));
    expect(
      screen.getByText("Ponte de frente a la cámara: pecho y cara mirando al teléfono."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reanudar animación" })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(STEP_MS * 3);
    });
    expect(screen.getByText("Paso 2 de 4")).toBeInTheDocument(); // paused
    fireEvent.click(screen.getByRole("button", { name: "Reanudar animación" }));
    act(() => {
      vi.advanceTimersByTime(STEP_MS);
    });
    expect(screen.getByText("Paso 3 de 4")).toBeInTheDocument();
  });

  it("shows static steps when the user prefers reduced motion", () => {
    stubMatchMedia(true);
    render(<SetupGuide target={kick} acknowledged={false} onAcknowledge={vi.fn()} />);
    const list = screen.getByTestId("setup-guide-static");
    const imgs = screen.getAllByRole("img");
    expect(imgs).toHaveLength(4);
    for (const img of imgs) expect(img).not.toHaveClass("sg-anim");
    expect(list).toHaveTextContent("1. Posición inicial");
    expect(list).toHaveTextContent("Ponte de lado (de perfil) a la cámara");
    expect(screen.queryByRole("button", { name: /pausar animación/i })).toBeNull();
  });

  it("renders every movement preview", () => {
    stubMatchMedia(true);
    const sources: [AttemptMode, GuideSource][] = [
      ["technique", { element: "stance" }],
      ["technique", { element: "hand_attack" }],
      ["segment", {}],
    ];
    for (const [mode, source] of sources) {
      const { unmount } = render(
        <SetupGuide
          target={guideTargetFor(mode, 1, source)}
          acknowledged
          onAcknowledge={vi.fn()}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Ver guía otra vez" }));
      expect(screen.getAllByRole("img")).toHaveLength(4);
      unmount();
    }
  });

  it("collapses after «Ya estoy listo» and can be reopened", () => {
    const onAcknowledge = vi.fn();
    render(<SetupGuide target={kick} acknowledged={false} onAcknowledge={onAcknowledge} />);
    fireEvent.click(screen.getByRole("button", { name: "Ya estoy listo" }));
    expect(onAcknowledge).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Guía de preparación revisada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver guía otra vez" }));
    expect(screen.getByRole("heading", { name: "Antes de grabar" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pausar animación" }));
    expect(screen.getByRole("img", { name: /^Posición inicial:/ })).not.toHaveClass("sg-anim");
  });
});

function GuidedCapture({ source }: { source: GuideSource }) {
  const guide = useSetupGuide("technique", 7, source);
  return (
    <RecordingCapture
      {...guide}
      title="Grabar técnica"
      label="Ap chagi"
      upload={vi.fn()}
      onComplete={vi.fn()}
      onError={vi.fn()}
    />
  );
}

describe("useSetupGuide + RecordingCapture", () => {
  beforeEach(() => {
    stubMatchMedia(true);
    installSessionStorage();
  });

  it("keeps the camera locked until the guide is acknowledged, once per target", () => {
    const source = { code: "ap_chagi", element: "kick" as const };
    const { unmount } = render(<GuidedCapture source={source} />);
    const open = screen.getByRole("button", { name: /solicitar acceso a cámara/i });
    expect(open).toBeDisabled();
    expect(screen.getByText(/pulsa «Ya estoy listo» para grabar/)).toBeInTheDocument();
    expect(
      screen.getByText(/Ponte de lado \(de perfil\) a la cámara; teléfono/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ya estoy listo" }));
    expect(screen.getByRole("button", { name: /solicitar acceso a cámara/i })).toBeEnabled();
    expect(window.sessionStorage.getItem("tkd.poomsae.setupGuide.technique:7")).toBe("1");
    unmount();

    render(<GuidedCapture source={source} />);
    expect(screen.getByRole("button", { name: /solicitar acceso a cámara/i })).toBeEnabled();
    expect(screen.getByText("Guía de preparación revisada")).toBeInTheDocument();
  });
});
