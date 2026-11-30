// Live framing check for the camera viewfinder: is the whole body inside the
// frame, and does the athlete face the camera the way the analysis expects?
// Pure functions over MediaPipe pose landmarks (normalised 0–1 coordinates).

export type FramingView = "front" | "side";

export interface FramingLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type BodyStatus = "ok" | "no_person" | "cut" | "off_center";
/** "back" = facing away from the camera (a "front" view of the athlete's back). */
export type DetectedOrientation = FramingView | "back" | "unknown";

export interface FramingResult {
  body: BodyStatus;
  orientation: DetectedOrientation;
  /** null when the orientation can't be judged (body not detected). */
  orientationOk: boolean | null;
  /** Body fully visible and facing the expected way. */
  ok: boolean;
  bodyMessage: string;
  /** null when there is nothing to say about the orientation. */
  orientationMessage: string | null;
}

// MediaPipe Pose landmark indices.
export const LM = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
  leftAnkle: 27,
  rightAnkle: 28,
} as const;

export const MIN_VISIBILITY = 0.5;
/** Points closer than this to an edge count as cut off. */
export const EDGE_MARGIN = 0.02;
/** Body centre must stay within [CENTER_MIN, 1 - CENTER_MIN] horizontally. */
export const CENTER_MIN = 0.25;
/** shoulder width / torso height at or above → front; at or below SIDE_RATIO → side. */
export const FRONT_RATIO = 0.5;
export const SIDE_RATIO = 0.3;
/**
 * Signed width (left minus right shoulder/hip x, over the torso) at or below
 * this → the athlete has their back to the camera. MediaPipe labels the
 * body's own left/right: facing the camera the left shoulder appears on the
 * image right (positive). Detection runs on the raw, unmirrored video frame.
 * Same rule as the backend's facing check (apps/poomsae/sequence.py).
 */
export const BACK_RATIO = -0.3;

export const FRAMING_MESSAGES = {
  ok: "Cuerpo completo visible ✓",
  noPerson: "No te vemos: colócate dentro de la imagen",
  cut: "Aléjate: no se ve todo tu cuerpo",
  offCenter: "Muévete al centro",
  front: "De frente ✓",
  side: "De lado ✓",
  turnSide: "Gírate de lado",
  turnFront: "Ponte de frente a la cámara",
  turnAround: "Estás de espaldas: ponte de frente a la cámara",
} as const;

function visible(lm: FramingLandmark | undefined): lm is FramingLandmark {
  return !!lm && (lm.visibility ?? 1) > MIN_VISIBILITY;
}

function inFrame(lm: FramingLandmark): { x: boolean; y: boolean } {
  return {
    x: lm.x >= EDGE_MARGIN && lm.x <= 1 - EDGE_MARGIN,
    y: lm.y >= EDGE_MARGIN && lm.y <= 1 - EDGE_MARGIN,
  };
}

/**
 * Front vs side from the pose. `aspect` = video width / height (normalised x
 * and y use different pixel scales). Shoulder width relative to torso height
 * is wide facing the camera and narrow in profile; in between, the depth gap
 * between the shoulders (MediaPipe z, same scale as x) breaks the tie.
 */
export function detectOrientation(
  landmarks: readonly FramingLandmark[],
  aspect = 1,
): DetectedOrientation {
  const ls = landmarks[LM.leftShoulder];
  const rs = landmarks[LM.rightShoulder];
  const lh = landmarks[LM.leftHip];
  const rh = landmarks[LM.rightHip];
  if (!ls || !rs || !lh || !rh) return "unknown";
  if (!(visible(ls) || visible(rs)) || !(visible(lh) || visible(rh))) return "unknown";
  const dx = Math.abs(ls.x - rs.x) * aspect;
  const shoulderMid = { x: ((ls.x + rs.x) / 2) * aspect, y: (ls.y + rs.y) / 2 };
  const hipMid = { x: ((lh.x + rh.x) / 2) * aspect, y: (lh.y + rh.y) / 2 };
  const torso = Math.hypot(shoulderMid.x - hipMid.x, shoulderMid.y - hipMid.y);
  if (torso < 1e-3) return "unknown";
  const ratio = dx / torso;
  const signed = (((ls.x - rs.x + (lh.x - rh.x)) / 2) * aspect) / torso;
  if (signed <= BACK_RATIO) return "back";
  if (ratio >= FRONT_RATIO) return "front";
  if (ratio <= SIDE_RATIO) return "side";
  const dz = Math.abs(ls.z - rs.z) * aspect;
  return dz > dx ? "side" : "front";
}

function bodyStatus(landmarks: readonly FramingLandmark[], expected: FramingView): BodyStatus {
  const nose = landmarks[LM.nose];
  const pairs: [number, number][] = [
    [LM.leftShoulder, LM.rightShoulder],
    [LM.leftHip, LM.rightHip],
    [LM.leftAnkle, LM.rightAnkle],
  ];
  const anyVisible =
    visible(nose) || pairs.some(([a, b]) => visible(landmarks[a]) || visible(landmarks[b]));
  if (!anyVisible) return "no_person";

  // In profile the far side is often occluded: one landmark per pair is enough.
  const required: FramingLandmark[] = [];
  let missing = !visible(nose);
  if (visible(nose)) required.push(nose);
  for (const [a, b] of pairs) {
    const va = visible(landmarks[a]);
    const vb = visible(landmarks[b]);
    if (expected === "front" ? !(va && vb) : !(va || vb)) missing = true;
    if (va) required.push(landmarks[a]);
    if (vb) required.push(landmarks[b]);
  }

  const edges = required.map(inFrame);
  if (edges.some((e) => !e.y)) return "cut";
  const centre = required.reduce((sum, l) => sum + l.x, 0) / required.length;
  const offCentre = edges.some((e) => !e.x) || centre < CENTER_MIN || centre > 1 - CENTER_MIN;
  // Part of the body hidden past a side edge: stepping sideways fixes it.
  if (offCentre) return "off_center";
  return missing ? "cut" : "ok";
}

const BODY_MESSAGES: Record<BodyStatus, string> = {
  ok: FRAMING_MESSAGES.ok,
  no_person: FRAMING_MESSAGES.noPerson,
  cut: FRAMING_MESSAGES.cut,
  off_center: FRAMING_MESSAGES.offCenter,
};

/** Evaluate one pose frame against the expected camera view. */
export function evaluateFraming(
  landmarks: readonly FramingLandmark[] | null | undefined,
  expected: FramingView,
  aspect = 1,
): FramingResult {
  const lms = landmarks ?? [];
  const body = lms.length ? bodyStatus(lms, expected) : "no_person";
  const orientation = body === "no_person" ? "unknown" : detectOrientation(lms, aspect);
  // With the back to the camera the hands and turns can't be judged; for side
  // views it is just another non-profile position.
  const orientationOk = orientation === "unknown" ? null : orientation === expected;
  let orientationMessage: string | null = null;
  if (orientationOk === true) {
    orientationMessage = expected === "side" ? FRAMING_MESSAGES.side : FRAMING_MESSAGES.front;
  } else if (orientationOk === false) {
    orientationMessage =
      expected === "side"
        ? FRAMING_MESSAGES.turnSide
        : orientation === "back"
          ? FRAMING_MESSAGES.turnAround
          : FRAMING_MESSAGES.turnFront;
  }
  return {
    body,
    orientation,
    orientationOk,
    ok: body === "ok" && orientationOk === true,
    bodyMessage: BODY_MESSAGES[body],
    orientationMessage,
  };
}

/** Identity of a result for smoothing / change detection. */
export function framingKey(r: FramingResult): string {
  return `${r.body}|${r.orientation}|${String(r.orientationOk)}`;
}

/** Most frequent result of a short window (last one wins ties): avoids flicker. */
export function stableFraming(history: readonly FramingResult[]): FramingResult | null {
  if (history.length === 0) return null;
  const counts = new Map<string, { n: number; last: FramingResult; idx: number }>();
  history.forEach((r, idx) => {
    const k = framingKey(r);
    const prev = counts.get(k);
    counts.set(k, { n: (prev?.n ?? 0) + 1, last: r, idx });
  });
  let best: { n: number; last: FramingResult; idx: number } | null = null;
  for (const v of counts.values()) {
    if (!best || v.n > best.n || (v.n === best.n && v.idx > best.idx)) best = v;
  }
  return best ? best.last : null;
}
