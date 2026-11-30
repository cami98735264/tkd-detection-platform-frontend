import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildGuideSteps,
  guideTargetFor,
  isGuideAcknowledged,
  rememberGuideAcknowledged,
  segmentCameraView,
  techniqueCameraView,
} from "./setupGuide";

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

describe("camera view fallbacks", () => {
  it("prefers the API value and falls back to the seed mapping by code", () => {
    expect(techniqueCameraView({ code: "ap_kubi" })).toBe("side");
    expect(techniqueCameraView({ code: "Dollyo-Chagi" })).toBe("side");
    expect(techniqueCameraView({ code: "arae_makki" })).toBe("front");
    expect(techniqueCameraView({ code: "ap_kubi", camera_view: "front" })).toBe("front");
    expect(techniqueCameraView({ code: "momtong_jireugi", camera_view: "side" })).toBe("side");
    expect(techniqueCameraView({ code: null, camera_view: "bogus" })).toBe("front");
    expect(techniqueCameraView(null)).toBe("front");
  });

  it("derives a segment view: side only when every technique is side", () => {
    expect(segmentCameraView({ techniques: [{ code: "ap_kubi" }, { code: "ap_chagi" }] })).toBe(
      "side",
    );
    expect(segmentCameraView({ techniques: [{ code: "ap_kubi" }, { code: "arae_makki" }] })).toBe(
      "front",
    );
    expect(segmentCameraView({ techniques: [] })).toBe("front");
    expect(segmentCameraView({ techniques: null })).toBe("front");
    expect(segmentCameraView({ camera_view: "side", techniques: [] })).toBe("side");
    expect(segmentCameraView(undefined)).toBe("front");
  });
});

describe("guideTargetFor", () => {
  it("maps technique elements to movement previews", () => {
    expect(guideTargetFor("technique", 1, { code: "ap_kubi", element: "stance" })).toEqual({
      key: "technique:1",
      mode: "technique",
      view: "side",
      element: "stance",
      preview: "stance",
    });
    expect(guideTargetFor("technique", 2, { element: "block" }).preview).toBe("block");
    expect(guideTargetFor("technique", 3, { element: "hand_attack" }).preview).toBe("punch");
    expect(guideTargetFor("technique", 4, { element: "kick" }).preview).toBe("kick");
    expect(guideTargetFor("technique", 5, { element: "displacement" }).preview).toBe("steps");
    expect(guideTargetFor("technique", 6, { element: "weird" }).element).toBeNull();
  });

  it("always films the full form from the front", () => {
    const t = guideTargetFor("full", 9, { camera_view: "side" });
    expect(t).toMatchObject({ key: "full:9", view: "front", element: null, preview: "steps" });
    expect(guideTargetFor("segment", 3, { techniques: [{ code: "beom_seogi" }] }).view).toBe(
      "side",
    );
  });
});

describe("buildGuideSteps", () => {
  it("builds the four steps tailored to the target", () => {
    const side = buildGuideSteps(
      guideTargetFor("technique", 1, { code: "ap_chagi", element: "kick" }),
    );
    expect(side.map((s) => s.id)).toEqual(["start", "angle", "distance", "preview"]);
    expect(side[0].caption).toMatch(/guardia/);
    expect(side[1].caption).toMatch(/^Ponte de lado \(de perfil\) a la cámara/);
    expect(side[2].caption).toMatch(/unos 3 m/);
    expect(side[3].caption).toMatch(/rodilla/);

    const front = buildGuideSteps(guideTargetFor("technique", 2, { element: "block" }));
    expect(front[1].caption).toMatch(/^Ponte de frente a la cámara/);
    expect(front[0].caption).toMatch(/junbi/);

    const full = buildGuideSteps(guideTargetFor("full", 3));
    expect(full[2].caption).toMatch(/4–5 m/);
    expect(full[0].caption).toMatch(/saludo/);

    const segment = buildGuideSteps(guideTargetFor("segment", 4));
    expect(segment[0].caption).toMatch(/segmento/);

    for (const element of ["stance", "hand_attack", "displacement", null] as const) {
      const steps = buildGuideSteps(guideTargetFor("technique", 5, { element }));
      expect(steps[0].caption).toMatch(/^Empieza en junbi/);
    }
  });
});

describe("acknowledgement storage", () => {
  beforeEach(installSessionStorage);
  afterEach(() => vi.restoreAllMocks());

  it("remembers per target", () => {
    expect(isGuideAcknowledged("technique:1")).toBe(false);
    rememberGuideAcknowledged("technique:1");
    expect(isGuideAcknowledged("technique:1")).toBe(true);
    expect(isGuideAcknowledged("technique:2")).toBe(false);
  });

  it("survives storage being unavailable", () => {
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() {
        throw new Error("denied");
      },
    });
    expect(() => rememberGuideAcknowledged("x")).not.toThrow();
    expect(isGuideAcknowledged("x")).toBe(false);
    installSessionStorage();
  });
});
