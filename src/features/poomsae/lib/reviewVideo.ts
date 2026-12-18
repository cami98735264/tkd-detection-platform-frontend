// Opt-in review video, analysis diagnostics and camera view
// (docs/poomsae-review-video-contract.md). Defensive normalisers: legacy
// attempts and the pages smoke test send partial or unexpected shapes.

import { config } from "@/config/env";

import type {
  AnalysisQuality,
  CameraView,
  CameraViewDetected,
  CriterionResult,
  PoomsaeAttempt,
} from "../types";

/** Days a kept review video lives on the server (POOMSAE_REVIEW_VIDEO_DAYS). */
export const REVIEW_VIDEO_DAYS = 30;

export const REVIEW_VIDEO_LABEL = "Guardar video para revisión";
export const REVIEW_VIDEO_HELP = `El video se guarda en privado durante ${REVIEW_VIDEO_DAYS} días para que el equipo técnico revise el análisis. Puedes borrarlo cuando quieras.`;

export const CAMERA_VIEW_LABEL: Record<CameraViewDetected, string> = {
  front: "De frente a la cámara",
  side: "De lado (perfil) a la cámara",
  oblique: "En diagonal a la cámara",
  unknown: "No determinada",
};

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export function normalizeCameraView(v: unknown): CameraView | null {
  return v === "front" || v === "side" ? v : null;
}

function detectedView(v: unknown): CameraViewDetected | null {
  return v === "front" || v === "side" || v === "oblique" || v === "unknown" ? v : null;
}

export function cameraViewLabel(v: unknown): string {
  const view = detectedView(v);
  return view ? CAMERA_VIEW_LABEL[view] : "—";
}

/** `analysis_quality` → typed object, or null when absent / not an object. */
export function normalizeAnalysisQuality(raw: unknown): AnalysisQuality | null {
  if (!isObj(raw)) return null;
  const holds = Array.isArray(raw.holds)
    ? raw.holds
        .filter(isObj)
        .map((h) => ({ start_s: num(h.start_s), end_s: num(h.end_s) }))
        .filter(
          (h): h is { start_s: number; end_s: number } => h.start_s != null && h.end_s != null,
        )
    : [];
  const rejection =
    isObj(raw.rejection) && (str(raw.rejection.code) || str(raw.rejection.message))
      ? { code: str(raw.rejection.code), message: str(raw.rejection.message) }
      : null;
  return {
    version: num(raw.version),
    source: str(raw.source) || null,
    decoded_frames: num(raw.decoded_frames),
    pose_frames: num(raw.pose_frames),
    detection_rate: num(raw.detection_rate),
    avg_landmarks: num(raw.avg_landmarks),
    fps: num(raw.fps),
    duration_s: num(raw.duration_s),
    container_fps: num(raw.container_fps),
    full_body_rate: num(raw.full_body_rate),
    view: detectedView(raw.view),
    expected_view: normalizeCameraView(raw.expected_view),
    holds,
    warnings: Array.isArray(raw.warnings) ? raw.warnings.map(str).filter(Boolean) : [],
    rejection,
  };
}

/** True when the server says the kept video exists and it has not expired yet. */
export function isVideoAvailable(
  attempt: Pick<PoomsaeAttempt, "video_available" | "video_expires_at"> | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!attempt || attempt.video_available !== true) return false;
  const expires = attempt.video_expires_at ? Date.parse(attempt.video_expires_at) : NaN;
  return Number.isNaN(expires) || expires > now.getTime();
}

/**
 * Same-origin URL of the admin review stream (Range-capable). Built like
 * referenceVideoSrc: keeps the auth cookie first-party and within CSP
 * media-src 'self'.
 */
export function attemptVideoSrc(id: number): string {
  const prefix = config.apiPrefix ? `/${config.apiPrefix}` : "";
  return `${config.apiUrl || ""}${prefix}/poomsae/attempts/${id}/video/`;
}

const BOGOTA = "America/Bogota";

function parts(iso: string | null | undefined, withTime: boolean) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const fmt = new Intl.DateTimeFormat("es-CO", {
    timeZone: BOGOTA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  });
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
  return p;
}

/** ISO datetime → "dd/mm/aaaa" in Bogotá time ("—" when missing/invalid). */
export function formatDateTimeDay(iso: string | null | undefined): string {
  const p = parts(iso, false);
  return p ? `${p.day}/${p.month}/${p.year}` : "—";
}

/** ISO datetime → "dd/mm/aaaa hh:mm" in Bogotá time. */
export function formatDateTime(iso: string | null | undefined): string {
  const p = parts(iso, true);
  if (!p) return "—";
  const hour = p.hour === "24" ? "00" : p.hour;
  return `${p.day}/${p.month}/${p.year} ${hour}:${p.minute}`;
}

/** criteria_results normalised (keys/labels as strings, passed boolean). */
export function normalizeCriteria(raw: unknown): CriterionResult[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isObj).map((c) => ({
    key: str(c.key),
    label: str(c.label) || str(c.key),
    value: typeof c.value === "string" ? c.value : num(c.value),
    expected: typeof c.expected === "string" ? c.expected : num(c.expected),
    passed: c.passed === true,
    evaluable: c.evaluable !== false,
    reason: typeof c.reason === "string" ? c.reason : null,
  }));
}

/** Segment/full criteria are keyed "{movement}.{technique}.{criterion}". */
export function criteriaForMovement(criteria: CriterionResult[], number: number) {
  const prefix = `${number}.`;
  return criteria.filter((c) => c.key.startsWith(prefix));
}

export function formatRate(v: number | null | undefined): string {
  if (v == null) return "—";
  const pct = v <= 1 ? v * 100 : v;
  return `${Math.round(pct)} %`;
}

export function formatNumber(v: number | null | undefined, digits = 1): string {
  if (v == null) return "—";
  return v.toLocaleString("es-CO", { maximumFractionDigits: digits });
}

export const MODE_LABEL: Record<string, string> = {
  technique: "Técnica",
  segment: "Segmento",
  full: "Forma completa",
};

/** What was practised: segment, full form or technique name. */
export function attemptTarget(
  a: Pick<PoomsaeAttempt, "mode" | "segment_name" | "poomsae_name" | "technique_name">,
): string {
  if (a.mode === "full") return a.poomsae_name ? `${a.poomsae_name} (completa)` : "Forma completa";
  if (a.mode === "segment") {
    return [a.poomsae_name, a.segment_name].filter(Boolean).join(" · ") || "Segmento";
  }
  return a.technique_name || "Técnica";
}

/** A GET body that is really an attempt (the smoke mock answers paginated-empty). */
export function asAttempt(data: unknown): PoomsaeAttempt | null {
  if (!isObj(data) || num(data.id) == null || typeof data.mode !== "string") return null;
  return data as unknown as PoomsaeAttempt;
}
