import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Lm = { x: number; y: number; z: number; visibility?: number };

// The overlay reports whatever pose the test puts here (no MediaPipe in jsdom).
const pose = vi.hoisted(() => ({ current: null as Lm[] | null }));

vi.mock("@/features/technical-evaluation/components/SkeletonOverlay", () => ({
  default: function MockOverlay({
    enabled,
    onFrame,
  }: {
    enabled: boolean;
    onFrame?: (l: Lm[], ts: number) => void;
  }) {
    useEffect(() => {
      if (!enabled) return;
      const id = setInterval(() => {
        if (pose.current) onFrame?.(pose.current, performance.now());
      }, 100);
      return () => clearInterval(id);
    }, [enabled, onFrame]);
    return null;
  },
}));

import RecordingCapture from "./RecordingCapture";

function body(overrides: Record<number, Partial<Lm>> = {}): Lm[] {
  const lms: Lm[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.05 }));
  const set = (i: number, x: number, y: number) => (lms[i] = { x, y, z: 0, visibility: 0.95 });
  set(0, 0.5, 0.15);
  set(11, 0.58, 0.25);
  set(12, 0.42, 0.25);
  set(23, 0.55, 0.5);
  set(24, 0.45, 0.5);
  set(27, 0.55, 0.9);
  set(28, 0.45, 0.9);
  for (const [i, o] of Object.entries(overrides)) lms[Number(i)] = { ...lms[Number(i)], ...o };
  return lms;
}

function installCamera() {
  const track = { stop: vi.fn(), getSettings: () => ({ facingMode: "user", deviceId: "only" }) };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => stream),
      enumerateDevices: vi.fn(async () => [{ kind: "videoinput", deviceId: "only", label: "" }]),
    },
  });
}

async function openCamera() {
  fireEvent.click(screen.getByRole("button", { name: /solicitar acceso a cámara/i }));
  await screen.findByRole("button", { name: /comenzar grabación/i });
}

describe("RecordingCapture framing check", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
        clear: () => store.clear(),
      },
    });
    Object.defineProperty(HTMLMediaElement.prototype, "srcObject", {
      configurable: true,
      set() {},
      get() {
        return null;
      },
    });
    installCamera();
    pose.current = body();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const renderWith = (view?: "front" | "side") =>
    render(
      <RecordingCapture
        title="Grabar técnica"
        label="Arae makki"
        upload={vi.fn()}
        framingTarget={view ? { view } : undefined}
        onComplete={vi.fn()}
        onError={vi.fn()}
      />,
    );

  it("shows a polite badge when the whole body is visible and facing the right way", async () => {
    renderWith("front");
    await openCamera();
    const status = await screen.findByRole("status", { name: "Encuadre" });
    expect(status).toHaveAttribute("aria-live", "polite");
    await waitFor(() => expect(status).toHaveTextContent("Cuerpo completo visible ✓"));
    expect(status).toHaveTextContent("De frente ✓");
    // Advisory only: recording can still start.
    expect(screen.getByRole("button", { name: "Comenzar grabación" })).toBeEnabled();
    expect(
      screen.getByText("De frente, a ~3 m y con el cuerpo completo dentro de la imagen."),
    ).toBeInTheDocument();
  });

  it("asks to turn sideways and to step back, also during the countdown", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pose.current = body({ 27: { y: 1.1, visibility: 0.2 }, 28: { y: 1.1, visibility: 0.2 } });
    renderWith("side");
    await openCamera();
    const status = await screen.findByRole("status", { name: "Encuadre" });
    await waitFor(() => expect(status).toHaveTextContent("Aléjate: no se ve todo tu cuerpo"));
    expect(status).toHaveTextContent("Gírate de lado");

    fireEvent.click(screen.getByRole("button", { name: "Comenzar grabación" }));
    expect(screen.getByRole("status", { name: "Encuadre" })).toBeInTheDocument();

    // Nobody in the picture any more: the overlay stops reporting poses.
    pose.current = null;
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "Encuadre" })).toHaveTextContent(
        "No te vemos: colócate dentro de la imagen",
      ),
    );

    // Hidden while recording.
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    await waitFor(() => expect(screen.getByText(/REC/)).toBeInTheDocument());
    expect(screen.queryByRole("status", { name: "Encuadre" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar grabación" }));
  });

  it("says to move to the centre when off to a side", async () => {
    pose.current = body().map((l) => (l.visibility! > 0.5 ? { ...l, x: l.x - 0.34 } : l));
    renderWith("front");
    await openCamera();
    const status = await screen.findByRole("status", { name: "Encuadre" });
    await waitFor(() => expect(status).toHaveTextContent("Muévete al centro"));
  });

  it("shows no badge without a framing target (kick module)", async () => {
    renderWith();
    await openCamera();
    expect(screen.queryByRole("status", { name: "Encuadre" })).toBeNull();
    expect(
      screen.getByText("De costado, a ~3 m y con el cuerpo completo dentro de la imagen."),
    ).toBeInTheDocument();
  });
});
