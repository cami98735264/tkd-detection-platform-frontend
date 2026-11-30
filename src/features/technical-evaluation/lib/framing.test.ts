import { describe, expect, it } from "vitest";

import {
  FRAMING_MESSAGES,
  LM,
  detectOrientation,
  evaluateFraming,
  stableFraming,
  type FramingLandmark,
} from "./framing";

type Point = Partial<FramingLandmark> & { x: number; y: number };

/** 33 MediaPipe landmarks: everything hidden except the given points. */
function pose(points: Partial<Record<keyof typeof LM, Point>>): FramingLandmark[] {
  const lms: FramingLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.05,
  }));
  for (const [name, p] of Object.entries(points)) {
    lms[LM[name as keyof typeof LM]] = { z: 0, visibility: 0.95, ...p };
  }
  return lms;
}

const FRONT = {
  nose: { x: 0.5, y: 0.15 },
  leftShoulder: { x: 0.58, y: 0.25 },
  rightShoulder: { x: 0.42, y: 0.25 },
  leftHip: { x: 0.55, y: 0.5 },
  rightHip: { x: 0.45, y: 0.5 },
  leftAnkle: { x: 0.55, y: 0.9 },
  rightAnkle: { x: 0.45, y: 0.9 },
};

const SIDE = {
  nose: { x: 0.53, y: 0.15 },
  leftShoulder: { x: 0.51, y: 0.25, z: -0.15 },
  rightShoulder: { x: 0.49, y: 0.25, z: 0.15 },
  leftHip: { x: 0.505, y: 0.5 },
  rightHip: { x: 0.495, y: 0.5 },
  leftAnkle: { x: 0.52, y: 0.9 },
  rightAnkle: { x: 0.48, y: 0.9 },
};

function shift(points: Record<string, Point>, dx: number) {
  return Object.fromEntries(Object.entries(points).map(([k, p]) => [k, { ...p, x: p.x + dx }]));
}

describe("evaluateFraming", () => {
  it("accepts a full, centred body facing the camera", () => {
    const r = evaluateFraming(pose(FRONT), "front");
    expect(r).toMatchObject({
      body: "ok",
      orientation: "front",
      orientationOk: true,
      ok: true,
      bodyMessage: FRAMING_MESSAGES.ok,
      orientationMessage: FRAMING_MESSAGES.front,
    });
  });

  it("asks to step back when the ankles are cut off", () => {
    const r = evaluateFraming(
      pose({
        ...FRONT,
        leftAnkle: { x: 0.55, y: 1.08, visibility: 0.2 },
        rightAnkle: { x: 0.45, y: 1.08, visibility: 0.2 },
      }),
      "front",
    );
    expect(r.body).toBe("cut");
    expect(r.bodyMessage).toBe("Aléjate: no se ve todo tu cuerpo");
    expect(r.ok).toBe(false);
  });

  it("treats visible points beyond the bottom edge as cut", () => {
    const r = evaluateFraming(pose({ ...FRONT, leftAnkle: { x: 0.55, y: 0.995 } }), "front");
    expect(r.body).toBe("cut");
  });

  it("asks to move to the centre when the body is off to a side", () => {
    expect(evaluateFraming(pose(shift(FRONT, -0.33)), "front").body).toBe("off_center");
    const pastEdge = evaluateFraming(
      pose({ ...shift(FRONT, 0.42), leftShoulder: { x: 1.02, y: 0.25, visibility: 0.3 } }),
      "front",
    );
    expect(pastEdge.body).toBe("off_center");
    expect(pastEdge.bodyMessage).toBe("Muévete al centro");
  });

  it("reports nobody in the picture", () => {
    for (const r of [evaluateFraming(pose({}), "side"), evaluateFraming(null, "side")]) {
      expect(r).toMatchObject({ body: "no_person", orientation: "unknown", orientationOk: null });
      expect(r.orientationMessage).toBeNull();
    }
  });

  it("detects a side view and asks to turn when the front is expected", () => {
    const side = evaluateFraming(pose(SIDE), "front");
    expect(side.body).toBe("ok");
    expect(side.orientation).toBe("side");
    expect(side.orientationMessage).toBe("Ponte de frente a la cámara");
    expect(side.ok).toBe(false);

    const front = evaluateFraming(pose(FRONT), "side");
    expect(front.orientationMessage).toBe("Gírate de lado");

    const ok = evaluateFraming(pose(SIDE), "side");
    expect(ok.ok).toBe(true);
    expect(ok.orientationMessage).toBe(FRAMING_MESSAGES.side);
  });

  it("only needs one side of each pair in profile", () => {
    const farHidden = pose({
      ...SIDE,
      rightShoulder: { x: 0.49, y: 0.25, visibility: 0.2 },
      rightHip: { x: 0.5, y: 0.5, visibility: 0.2 },
      rightAnkle: { x: 0.5, y: 0.9, visibility: 0.2 },
    });
    expect(evaluateFraming(farHidden, "side").body).toBe("ok");
    expect(evaluateFraming(farHidden, "front").body).toBe("cut");
  });
});

describe("detectOrientation", () => {
  it("uses the shoulder depth gap when the width is ambiguous", () => {
    const base = {
      ...FRONT,
      leftShoulder: { x: 0.55, y: 0.25 },
      rightShoulder: { x: 0.45, y: 0.25 },
    };
    expect(detectOrientation(pose(base))).toBe("front");
    expect(
      detectOrientation(
        pose({
          ...base,
          leftShoulder: { x: 0.55, y: 0.25, z: -0.2 },
          rightShoulder: { x: 0.45, y: 0.25, z: 0.2 },
        }),
      ),
    ).toBe("side");
  });

  it("corrects normalised x by the video aspect ratio", () => {
    // Portrait video (9:16): 0.13 of the width is much less in pixels.
    const narrow = pose({
      ...FRONT,
      leftShoulder: { x: 0.565, y: 0.25 },
      rightShoulder: { x: 0.435, y: 0.25 },
    });
    expect(detectOrientation(narrow, 1)).toBe("front");
    expect(detectOrientation(narrow, 9 / 16)).toBe("side");
  });

  it("is unknown without shoulders and hips", () => {
    expect(detectOrientation(pose({ nose: FRONT.nose }))).toBe("unknown");
    expect(detectOrientation([])).toBe("unknown");
    expect(
      detectOrientation(
        pose({ ...FRONT, leftHip: { x: 0.5, y: 0.25 }, rightHip: { x: 0.5, y: 0.25 } }),
      ),
    ).toBe("unknown");
    const hidden = pose({
      ...FRONT,
      leftHip: { x: 0.55, y: 0.5, visibility: 0.1 },
      rightHip: { x: 0.45, y: 0.5, visibility: 0.1 },
    });
    expect(detectOrientation(hidden)).toBe("unknown");
  });
});

describe("stableFraming", () => {
  it("returns the most frequent result of the window (latest wins ties)", () => {
    const ok = evaluateFraming(pose(FRONT), "front");
    const cut = evaluateFraming(pose({ ...FRONT, leftAnkle: { x: 0.5, y: 1.1 } }), "front");
    expect(stableFraming([])).toBeNull();
    expect(stableFraming([ok, cut, ok])?.body).toBe("ok");
    expect(stableFraming([ok, cut])?.body).toBe("cut");
  });
});

describe("back to the camera", () => {
  const BACK = {
    nose: { x: 0.5, y: 0.15 },
    // facing away: the body's left shoulder/hip appear on the image LEFT
    leftShoulder: { x: 0.42, y: 0.25 },
    rightShoulder: { x: 0.58, y: 0.25 },
    leftHip: { x: 0.45, y: 0.5 },
    rightHip: { x: 0.55, y: 0.5 },
    leftAnkle: { x: 0.45, y: 0.9 },
    rightAnkle: { x: 0.55, y: 0.9 },
  };

  it("asks to face the camera when the athlete shows their back", () => {
    expect(detectOrientation(pose(BACK))).toBe("back");
    const r = evaluateFraming(pose(BACK), "front");
    expect(r).toMatchObject({ body: "ok", orientation: "back", orientationOk: false, ok: false });
    expect(r.orientationMessage).toBe("Estás de espaldas: ponte de frente a la cámara");
  });

  it("still accepts the front view and asks side views to turn", () => {
    expect(detectOrientation(pose(FRONT))).toBe("front");
    expect(evaluateFraming(pose(BACK), "side").orientationMessage).toBe(FRAMING_MESSAGES.turnSide);
  });

  it("does not call a slightly twisted profile a back view", () => {
    const twisted = {
      ...SIDE,
      leftShoulder: { x: 0.47, y: 0.25 },
      rightShoulder: { x: 0.53, y: 0.25 },
    };
    expect(detectOrientation(pose(twisted))).not.toBe("back");
  });
});
