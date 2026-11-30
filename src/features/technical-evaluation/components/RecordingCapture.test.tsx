import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/technical-evaluation/components/SkeletonOverlay", () => ({
  default: () => null,
}));

import RecordingCapture from "./RecordingCapture";

type Facing = "user" | "environment";

function fakeStream(facingMode: Facing | undefined, deviceId: string) {
  const track = {
    stop: vi.fn(),
    getSettings: () => ({ facingMode, deviceId }),
  };
  return {
    getTracks: () => [track],
    getVideoTracks: () => [track],
    track,
  } as unknown as MediaStream & { track: typeof track };
}

interface Device {
  deviceId: string;
  facing?: Facing;
}

function installMediaDevices(devices: Device[]) {
  const getUserMedia = vi.fn(async (c: MediaStreamConstraints) => {
    const v = c.video as MediaTrackConstraints;
    const fm = v.facingMode as { exact?: Facing; ideal?: Facing } | undefined;
    const id = (v.deviceId as { exact?: string } | undefined)?.exact;
    let dev: Device | undefined;
    if (id) dev = devices.find((d) => d.deviceId === id);
    else if (fm?.exact) dev = devices.find((d) => d.facing === fm.exact);
    else dev = devices.find((d) => d.facing === fm?.ideal) ?? devices[0];
    if (!dev) throw new DOMException("no camera", "OverconstrainedError");
    return fakeStream(dev.facing, dev.deviceId);
  });
  const enumerateDevices = vi.fn(async () =>
    devices.map((d) => ({ kind: "videoinput", deviceId: d.deviceId, label: d.deviceId })),
  );
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia, enumerateDevices },
  });
  return getUserMedia;
}

const renderCapture = () =>
  render(<RecordingCapture kickType="Dollyo Chagui" onComplete={vi.fn()} onError={vi.fn()} />);

async function grantAccess() {
  fireEvent.click(screen.getByRole("button", { name: /solicitar acceso a cámara/i }));
  await screen.findByRole("button", { name: /comenzar grabación/i });
}

describe("RecordingCapture camera selection", () => {
  beforeEach(() => {
    // Fresh in-memory storage (jsdom's may be missing under some Node builds).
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
    // jsdom: srcObject isn't implemented on <video>.
    Object.defineProperty(HTMLMediaElement.prototype, "srcObject", {
      configurable: true,
      set() {},
      get() {
        return null;
      },
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("lets a phone switch between front and back cameras", async () => {
    const gum = installMediaDevices([
      { deviceId: "front", facing: "user" },
      { deviceId: "back", facing: "environment" },
    ]);
    renderCapture();
    await grantAccess();

    const front = await screen.findByRole("button", { name: "Frontal" });
    const back = screen.getByRole("button", { name: "Trasera" });
    expect(front).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("camera-preview")).toHaveAttribute("data-facing", "user");

    await act(async () => {
      fireEvent.click(back);
    });
    await waitFor(() => expect(back).toHaveAttribute("aria-pressed", "true"));
    expect(gum).toHaveBeenLastCalledWith(
      expect.objectContaining({
        video: expect.objectContaining({ facingMode: { exact: "environment" } }),
      }),
    );
    expect(screen.getByTestId("camera-preview")).toHaveAttribute("data-facing", "environment");
    expect(window.localStorage.getItem("tkd.camera.facing")).toBe("environment");
  });

  it("hides the selector when the device has a single camera", async () => {
    installMediaDevices([{ deviceId: "only", facing: "user" }]);
    renderCapture();
    await grantAccess();
    expect(screen.queryByRole("group", { name: /seleccionar cámara/i })).toBeNull();
  });

  it("falls back to the other device when cameras report no facing mode", async () => {
    const gum = installMediaDevices([{ deviceId: "cam-a" }, { deviceId: "cam-b" }]);
    renderCapture();
    await grantAccess();
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Trasera" }));
    });
    await waitFor(() =>
      expect(gum).toHaveBeenLastCalledWith(
        expect.objectContaining({
          video: expect.objectContaining({ deviceId: { exact: "cam-b" } }),
        }),
      ),
    );
    expect(screen.getByRole("button", { name: "Trasera" })).toHaveAttribute("aria-pressed", "true");
  });

  it("opens the remembered camera on the next visit", async () => {
    window.localStorage.setItem("tkd.camera.facing", "environment");
    const gum = installMediaDevices([
      { deviceId: "front", facing: "user" },
      { deviceId: "back", facing: "environment" },
    ]);
    renderCapture();
    await grantAccess();
    expect(gum).toHaveBeenCalledWith(
      expect.objectContaining({
        video: expect.objectContaining({ facingMode: { ideal: "environment" } }),
      }),
    );
    expect(await screen.findByRole("button", { name: "Trasera" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("opens a full-screen viewfinder and closes it back to the card", async () => {
    installMediaDevices([
      { deviceId: "front", facing: "user" },
      { deviceId: "back", facing: "environment" },
    ]);
    renderCapture();
    await grantAccess();

    const dialog = screen.getByRole("dialog", { name: /cámara/i });
    expect(dialog.parentElement).toBe(document.body); // portal, outside the page layout
    expect(dialog.className).toContain("fixed");
    expect(document.body.style.overflow).toBe("hidden");
    expect(screen.getByRole("button", { name: "Cambiar a cámara trasera" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar cámara" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.body.style.overflow).toBe("");
    expect(screen.getByRole("button", { name: "Abrir cámara" })).toBeInTheDocument();
  });

  it("flip button toggles cameras and the countdown can be cancelled", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    installMediaDevices([
      { deviceId: "front", facing: "user" },
      { deviceId: "back", facing: "environment" },
    ]);
    renderCapture();
    await grantAccess();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cambiar a cámara trasera" }));
    });
    await waitFor(() =>
      expect(screen.getByTestId("camera-preview")).toHaveAttribute("data-facing", "environment"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Comenzar grabación" }));
    expect(screen.getByText("3")).toBeInTheDocument();
    // Camera switching is locked while counting down.
    expect(screen.queryByRole("group", { name: /seleccionar cámara/i })).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText("2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar grabación" }));
    expect(screen.getByRole("button", { name: "Comenzar grabación" })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText(/REC/)).toBeNull();
    vi.useRealTimers();
  });

  it("shows the take instructions before recording and during the countdown", async () => {
    installMediaDevices([{ deviceId: "only", facing: "user" }]);
    const text = "Ejecuta el segmento una sola vez, en orden.";
    render(
      <RecordingCapture
        title="Grabar segmento"
        label="Segmento 1"
        upload={vi.fn()}
        instructions={text}
        onComplete={vi.fn()}
        onError={vi.fn()}
      />,
    );
    await grantAccess();
    expect(screen.getByText(text)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Comenzar grabación" }));
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByText(/Prepárate para ejecutar el movimiento/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar grabación" }));
  });

  it("lets the user end the take early once the minimum length is recorded", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    installMediaDevices([{ deviceId: "only", facing: "user" }]);
    const upload = vi.fn().mockResolvedValue(7);
    const onComplete = vi.fn();
    render(
      <RecordingCapture
        title="Grabar técnica"
        label="Arae makki"
        upload={upload}
        recordSeconds={8}
        onComplete={onComplete}
        onError={vi.fn()}
      />,
    );
    await grantAccess();
    fireEvent.click(screen.getByRole("button", { name: "Comenzar grabación" }));
    act(() => {
      vi.advanceTimersByTime(3000); // 3-2-1
    });
    const stop = await screen.findByRole("button", { name: "Terminar grabación" });
    expect(stop).toBeDisabled(); // < 2 s recorded
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    await waitFor(() => expect(stop).toBeEnabled());
    fireEvent.click(stop);
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(7));
    vi.useRealTimers();
  });
});
