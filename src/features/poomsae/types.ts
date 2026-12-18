// Req 8 — Poomsae learning & segmented evaluation (apps.poomsae).

export type TechniqueElement = "displacement" | "stance" | "block" | "hand_attack" | "kick";

export interface TechniqueCriterion {
  key: string;
  label: string;
  joint?: string;
  min?: number | null;
  max?: number | null;
  unit?: string;
}

export interface Technique {
  id: number;
  code: string;
  name: string;
  korean_name?: string;
  element: TechniqueElement;
  description?: string;
  criteria?: TechniqueCriterion[];
  difficulty?: number;
  /** Expected hand shape (C.8); "" = not evaluated. */
  hand_shape?: HandShape | "" | null;
  /** Camera view the technique is best evaluated from (review-video contract §4). */
  camera_view?: CameraView | null;
}

/** "front" = de frente a la cámara, "side" = de lado (perfil). */
export type CameraView = "front" | "side";

export type HandShape = "fist" | "knife" | "fingertips" | "palm" | "unknown";

/** Expected vs detected hand shape of a movement / technique (C.8). */
export interface HandCheck {
  expected: string | null;
  detected: string | null;
  confidence: number | null;
  evaluable: boolean;
  passed: boolean | null;
  /** Why it wasn't evaluable: not_detected | off_wrist | too_small (null when evaluable / legacy). */
  reason: string | null;
}

export interface PoomsaeProgress {
  segments_completed: number;
  segments_total: number;
  best_score: number | null;
  /** Best score of a full run-through (Addendum C.3). */
  best_full_score?: number | null;
  /** A full attempt scored ≥ 70 ("Forma certificada"). */
  full_completed?: boolean;
}

export type VideoSource = "club" | "youtube" | "external";

export interface Poomsae {
  id: number;
  name: string;
  korean_name?: string;
  order: number;
  belt: number | null;
  belt_name: string | null;
  description: string;
  video_url: string | null;
  video_source?: VideoSource | null;
  video_credit?: string | null;
  video_license_note?: string | null;
  /** youtube-nocookie embed URL, or null. */
  video_embed_url: string | null;
  active?: boolean;
  segments_count: number;
  my_progress?: PoomsaeProgress | null;
  /** Club-hosted reference video (C.5). */
  has_reference_video?: boolean;
  /** Endpoint path of the club-hosted video, or null. */
  reference_video_url?: string | null;
  reference_video_type?: string | null;
  reference_video_size?: number | null;
  /** Script verification by the maestro (C.9). */
  script_reviewed?: boolean;
  script_reviewed_by_name?: string | null;
  script_reviewed_at?: string | null;
  script_notes?: string | null;
  /** Derived, read-only: a full form is always recorded from the front. */
  camera_view?: CameraView | null;
}

export interface PoomsaeSegment {
  id: number;
  order: number;
  name: string;
  description: string;
  video_start_s: number | null;
  video_end_s: number | null;
  techniques: Technique[];
  expected_movements?: number | null;
  /** Numbers of the script movements in this segment (C.4). */
  movement_numbers?: number[] | null;
  /** Derived, read-only: "side" only when every technique is judged in profile. */
  camera_view?: CameraView | null;
  /** Athlete's best completed score on this segment (name varies by serializer). */
  best_score?: number | null;
  my_best_score?: number | null;
}

export interface PoomsaeDetail extends Poomsae {
  segments: PoomsaeSegment[];
  /** Movement script summaries (C.4). */
  movements?: unknown[] | null;
  completed?: boolean;
  /** = my_progress.full_completed. */
  certified?: boolean;
}

export type StepKind = "forward" | "backward" | "in_place" | "side";

/** One row of the Kukkiwon movement script (C.1), normalised. */
export interface PoomsaeMovement {
  id: number | null;
  number: number;
  name: string;
  description: string;
  segment: number | null;
  stance: number | null;
  stance_name: string | null;
  hand: number | null;
  hand_name: string | null;
  kick: number | null;
  kick_name: string | null;
  turn_deg: number;
  step: StepKind | string | null;
  kihap: boolean;
  hold: boolean;
}

export interface MovementCheck {
  expected: number | string | null;
  measured: number | string | null;
  /** null = couldn't be measured reliably (never counts as a fail). */
  passed: boolean | null;
}

/** Per expected movement result of a sequence analysis (C.2). */
export interface MovementResult {
  number: number;
  name: string;
  matched: boolean;
  time_s: number | null;
  score: number | null;
  turn: MovementCheck | null;
  step: MovementCheck | null;
  /** Front foot of ap kubi / ap seogi ("left" | "right"). */
  lead: MovementCheck | null;
  /** Camera-relative facing of the hold: camera | away | left | right (null = not measurable). */
  facing: string | null;
  hand: HandCheck | null;
  /** Done in order (verified by its shape, or not verifiable with one camera). */
  performed: boolean;
  /** Recognised by its shape (same as `matched`). */
  verified: boolean;
  /** What a single camera could measure of the movement (null when not performed). */
  observability: MovementObservability | null;
  issues: string[];
}

/** `full` = every criterion measured, `partial` = some not measurable, `not_verifiable` = none. */
export type ObservabilityStatus = "full" | "partial" | "not_verifiable";

export interface MovementObservability {
  status: ObservabilityStatus;
  /** Camera-relative facing: camera | away | left | right (null = unknown/diagonal). */
  view: string | null;
  /** Share (0–1) of the movement's criteria that could be measured. */
  coverage: number | null;
  notEvaluable: { label: string; reason: string | null }[];
}

export interface SequenceSummary {
  expected_movements: number;
  detected_movements: number;
  matched_in_order: number;
  missing: number[];
  extra: number;
  order_ok: boolean;
  /** Another position was held after the last movement ("una sola vez"). */
  trailing: boolean;
  /** Movements recognised by their shape (≤ matched_in_order); null on legacy attempts. */
  verified: number | null;
  /** Done in order but not verifiable with one camera (back to the camera…). */
  not_verifiable: number[];
  /** Recognised, but some criteria could not be measured. */
  partially_evaluated: number[];
  /** Share (0–1) of the criteria of the performed movements that could be measured. */
  coverage: number | null;
}

export interface SegmentResult {
  segment: number | null;
  segment_name: string;
  score: number | null;
  matched: number | null;
  expected: number | null;
}

export type AttemptMode = "segment" | "technique" | "full";
export type AttemptStatus = "processing" | "completed" | "failed";

export interface CriterionResult {
  key: string;
  label: string;
  value: number | string | null;
  expected: string | number | null;
  passed: boolean;
  /** false = the camera could not measure it (no points taken off). */
  evaluable?: boolean;
  /** Why it was not evaluable: "depth" | "occluded". */
  reason?: string | null;
}

export interface PoomsaeAttempt {
  id: number;
  user?: number | null;
  user_name?: string | null;
  poomsae?: number | null;
  athlete?: number;
  athlete_name?: string;
  segment: number | null;
  segment_name?: string | null;
  poomsae_name?: string | null;
  technique: number | null;
  technique_name?: string | null;
  mode: AttemptMode;
  status: AttemptStatus;
  score: number | null;
  element_scores: Record<string, number> | null;
  criteria_results: CriterionResult[] | null;
  feedback: string;
  created_at: string;
  /** Sequence modes only (C.2); absent on legacy attempts. */
  movement_results?: unknown;
  sequence_summary?: unknown;
  /** Full mode only (C.3). */
  segment_results?: unknown;
  /** Technique mode hand-shape result (C.8). */
  hand?: unknown;
  /** The script wasn't reviewed by the maestro when analysed (C.9). */
  script_provisional?: boolean;
  /** Opt-in review video ("Guardar video para revisión"). */
  keep_video?: boolean;
  /** A kept recording exists and has not expired. */
  video_available?: boolean;
  /** ISO datetime when the kept video is purged, or null. */
  video_expires_at?: string | null;
  /** Analysis diagnostics (raw; see lib/reviewVideo normalizeAnalysisQuality). */
  analysis_quality?: unknown;
  has_recording?: boolean;
  /** Two-pass recording: "front" | "side" | "" (single pass). */
  camera_role?: string;
  /** Side pass: id of the front pass it was fused with. */
  pair?: number | null;
  /** Side pass once fused (raw; see lib/sequence normalizeFusion). */
  fusion?: unknown;
}

export interface FusionPass {
  attempt: number | null;
  role: "front" | "side";
  score: number | null;
  /** Share (0–1) of the criteria that pass could measure on its own. */
  coverage: number | null;
}

export interface FusionInfo {
  passes: FusionPass[];
  coverage: number | null;
  sources: { front: number; side: number };
}

export type CameraViewDetected = CameraView | "oblique" | "unknown";

/** Analysis diagnostics written by the backend (contract §3), normalised. */
export interface AnalysisQuality {
  version: number | null;
  source: string | null;
  decoded_frames: number | null;
  pose_frames: number | null;
  /** 0–1. */
  detection_rate: number | null;
  avg_landmarks: number | null;
  fps: number | null;
  duration_s: number | null;
  container_fps: number | null;
  full_body_rate: number | null;
  view: CameraViewDetected | null;
  expected_view: CameraView | null;
  holds: { start_s: number; end_s: number }[];
  warnings: string[];
  rejection: { code: string; message: string } | null;
}

export type ScriptMismatchKind =
  "missing" | "turn" | "step" | "stance" | "hand" | "kick" | "hand_shape";

export interface ScriptMismatch {
  number: number;
  name: string;
  kind: ScriptMismatchKind | string;
  expected: string | number | null;
  measured: string | number | null;
  suggestion: string;
}

export interface ScriptCheckResult {
  attempt: number | null;
  mismatches: ScriptMismatch[];
  ok: boolean;
}

/** One pose sample sent when the browser can't record video (fallback). */
export interface LandmarkFrame {
  /** Milliseconds since recording started. */
  t: number;
  landmarks: { x: number; y: number; z: number; visibility?: number }[];
}

export interface AttemptUpload {
  mode: AttemptMode;
  segment?: number;
  technique?: number;
  /** Full mode (C.3). */
  poomsae?: number;
  athlete?: number | null;
  recording?: Blob | null;
  landmarks?: LandmarkFrame[] | null;
  /** "Guardar video para revisión" (default false). */
  keep_video?: boolean;
  /** Two-pass recording: id of the front pass this side recording pairs with. */
  pair?: number | null;
}

// --- Calibration tools (C.4) -------------------------------------------------

export interface CriterionStats {
  key: string;
  label: string;
  min: number | null;
  max: number | null;
  unit: string;
  n: number;
  mean: number | null;
  p10: number | null;
  p50: number | null;
  p90: number | null;
  /** 0–1 (or 0–100 from some serializers; see lib). */
  pass_rate: number | null;
}

export interface TechniqueStats {
  technique: number | null;
  attempts: number;
  criteria: CriterionStats[];
}

export type CalibrationTolerance = "normal" | "strict" | "lenient";

export interface ProposedRange {
  key: string;
  label: string;
  unit: string;
  current: [number | null, number | null];
  proposed: [number | null, number | null];
  samples: number;
}

export interface CalibrationProposal {
  proposed: ProposedRange[];
  applied: boolean;
}

export interface TechniqueCalibration {
  id: number;
  created_at: string | null;
  created_by_name: string | null;
  attempt_ids: number[];
  previous_criteria: TechniqueCriterion[];
  new_criteria: TechniqueCriterion[];
  reverted: boolean;
  /** This entry is itself the undo of an earlier calibration. */
  is_revert: boolean;
}
