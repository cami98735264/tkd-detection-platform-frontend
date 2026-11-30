// Pre-recording setup guide (Poomsae practice): pure data + camera-view
// fallbacks. Contract: docs/poomsae-review-video-contract.md §4.

import type { AttemptMode, CameraView, TechniqueElement } from "../types";

export type { CameraView };

/** Technique codes recorded from the side when the API omits `camera_view`. */
export const SIDE_VIEW_CODES: ReadonlySet<string> = new Set([
  "ap_seogi",
  "ap_kubi",
  "dwit_kubi",
  "beom_seogi",
  "kkoa_seogi",
  "hakdari_seogi",
  "ap_chagi",
  "yeop_chagi",
  "dollyo_chagi",
  "pyojeok_chagi",
  "ttwieo_ap_chagi",
  "mureup_chigi",
]);

export const CAMERA_VIEW_LABELS: Record<CameraView, string> = {
  front: "De frente a la cámara",
  side: "De lado (perfil) a la cámara",
};

function asView(value: unknown): CameraView | null {
  return value === "front" || value === "side" ? value : null;
}

function normalizeCode(code: unknown): string {
  return typeof code === "string"
    ? code
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_")
    : "";
}

interface TechniqueLike {
  code?: string | null;
  camera_view?: unknown;
}

interface SegmentLike {
  techniques?: TechniqueLike[] | null;
  camera_view?: unknown;
}

/** API value, else the seed mapping by technique code (default front). */
export function techniqueCameraView(technique: TechniqueLike | null | undefined): CameraView {
  if (!technique) return "front";
  return (
    asView(technique.camera_view) ??
    (SIDE_VIEW_CODES.has(normalizeCode(technique.code)) ? "side" : "front")
  );
}

/** API value, else front unless every technique of the segment is side. */
export function segmentCameraView(segment: SegmentLike | null | undefined): CameraView {
  if (!segment) return "front";
  const fromApi = asView(segment.camera_view);
  if (fromApi) return fromApi;
  const techniques = Array.isArray(segment.techniques) ? segment.techniques : [];
  if (techniques.length === 0) return "front";
  return techniques.every((t) => techniqueCameraView(t) === "side") ? "side" : "front";
}

/** Anything PracticeFlow can describe: a technique, a segment or a poomsae. */
export interface GuideSource {
  code?: string | null;
  element?: TechniqueElement | string | null;
  techniques?: TechniqueLike[] | null;
  camera_view?: unknown;
}

export type MovementPreview = "stance" | "block" | "punch" | "kick" | "steps";

export interface SetupGuideTarget {
  /** sessionStorage key part, e.g. "technique:12". */
  key: string;
  mode: AttemptMode;
  view: CameraView;
  element: TechniqueElement | null;
  preview: MovementPreview;
}

const ELEMENTS: readonly TechniqueElement[] = [
  "displacement",
  "stance",
  "block",
  "hand_attack",
  "kick",
];

function asElement(value: unknown): TechniqueElement | null {
  return ELEMENTS.includes(value as TechniqueElement) ? (value as TechniqueElement) : null;
}

function previewFor(mode: AttemptMode, element: TechniqueElement | null): MovementPreview {
  if (mode !== "technique") return "steps";
  switch (element) {
    case "stance":
      return "stance";
    case "block":
      return "block";
    case "hand_attack":
      return "punch";
    case "kick":
      return "kick";
    default:
      return "steps";
  }
}

export function guideTargetFor(
  mode: AttemptMode,
  id: number,
  source?: GuideSource | null,
): SetupGuideTarget {
  const element = mode === "technique" ? asElement(source?.element) : null;
  const view: CameraView =
    mode === "full"
      ? "front"
      : mode === "segment"
        ? segmentCameraView(source)
        : techniqueCameraView(source);
  return { key: `${mode}:${id}`, mode, view, element, preview: previewFor(mode, element) };
}

/** How long each step stays on screen while the guide loops. */
export const STEP_MS = 4000;

export type GuideStepId = "start" | "angle" | "distance" | "preview";

export interface GuideStep {
  id: GuideStepId;
  title: string;
  caption: string;
}

function startCaption(target: SetupGuideTarget): string {
  if (target.mode === "full") {
    return "Empieza en junbi en el centro del espacio, después del saludo: pies paralelos y puños frente al cinturón.";
  }
  if (target.mode === "segment") {
    return "Empieza en la posición con la que inicia el segmento (en junbi si es el primero): pies paralelos y puños frente al cinturón.";
  }
  switch (target.element) {
    case "stance":
      return "Empieza en junbi: pies juntos y paralelos, puños frente al cinturón. Desde ahí baja a la posición.";
    case "block":
      return "Empieza en junbi: puños frente al cinturón. El bloqueo sale desde la cadera del lado contrario.";
    case "hand_attack":
      return "Empieza en junbi: puños frente al cinturón. El puño que ataca sale desde la cadera.";
    case "kick":
      return "Empieza en guardia (ap kubi), con los puños arriba. La patada sale de la pierna de atrás.";
    case "displacement":
      return "Empieza en junbi: pies paralelos, puños frente al cinturón y la mirada al frente.";
    default:
      return "Empieza en junbi: pies juntos y paralelos, puños frente al cinturón.";
  }
}

const ANGLE_CAPTIONS: Record<CameraView, string> = {
  front: "Ponte de frente a la cámara: pecho y cara mirando al teléfono.",
  side: "Ponte de lado (de perfil) a la cámara: un hombro apunta al teléfono.",
};

const PREVIEW_CAPTIONS: Record<MovementPreview, string> = {
  stance: "Baja a la posición y mantenla 1–2 s.",
  block: "El antebrazo barre desde la cadera hasta la posición de bloqueo.",
  punch: "El brazo se extiende al frente mientras el otro vuelve a la cadera.",
  kick: "Sube la rodilla, extiende la pierna y recógela antes de apoyar.",
  steps: "Unos pasos y un giro: ejecuta los movimientos en orden, sin detenerte.",
};

/** The four steps of the guide, tailored to the target. */
export function buildGuideSteps(target: SetupGuideTarget): GuideStep[] {
  const full = target.mode === "full";
  return [
    { id: "start", title: "Posición inicial", caption: startCaption(target) },
    { id: "angle", title: "Ángulo de cámara", caption: ANGLE_CAPTIONS[target.view] },
    {
      id: "distance",
      title: "Distancia y encuadre",
      caption: full
        ? "Aléjate unos 4–5 m: la forma se desplaza, así que deja espacio para todo el recorrido y que se vea de la cabeza a los pies."
        : "Aléjate unos 3 m: que se vean de la cabeza a los pies, con espacio para moverte. Teléfono a la altura de la cadera.",
    },
    {
      id: "preview",
      title: "Vista previa del movimiento",
      caption: PREVIEW_CAPTIONS[target.preview],
    },
  ];
}

const STORAGE_PREFIX = "tkd.poomsae.setupGuide.";

export function isGuideAcknowledged(key: string): boolean {
  try {
    return window.sessionStorage.getItem(STORAGE_PREFIX + key) === "1";
  } catch {
    return false;
  }
}

export function rememberGuideAcknowledged(key: string): void {
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + key, "1");
  } catch {
    // Private mode / storage disabled: the guide just shows again next time.
  }
}
