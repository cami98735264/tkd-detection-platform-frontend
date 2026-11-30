import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Camera, Info, Loader2, SwitchCamera, Video, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/common/EmptyState";
import SkeletonOverlay from "@/features/technical-evaluation/components/SkeletonOverlay";
import {
  useCameraAccess,
  type CameraFacing,
} from "@/features/technical-evaluation/hooks/useCameraAccess";
import { useRecordingTimer } from "@/features/technical-evaluation/hooks/useRecordingTimer";
import {
  evaluateFraming,
  framingKey,
  stableFraming,
  type FramingResult,
  type FramingView,
} from "@/features/technical-evaluation/lib/framing";
import {
  technicalEvaluationApi,
  type KickType,
} from "@/features/technical-evaluation/api/technicalEvaluationApi";

/** What a custom uploader receives once recording stops. */
export interface CapturedRecording {
  /** Recorded clip, or null when the browser cannot record video. */
  recording: Blob | null;
  /** Pose frames sampled by the live overlay while recording. */
  landmarks: { t: number; landmarks: { x: number; y: number; z: number; visibility?: number }[] }[];
}

interface RecordingCaptureProps {
  /** Kick module: what is recorded (also the default upload target). */
  kickType?: KickType;
  athleteId?: number;
  onComplete: (sessionId: number) => void;
  onError: (msg: string) => void;
  /**
   * Custom upload (e.g. Poomsae attempts). Resolves with the created id. When
   * omitted the clip is sent to the kick technical-evaluation endpoint.
   */
  upload?: (captured: CapturedRecording) => Promise<number>;
  /** Shown as "Técnica seleccionada" (defaults to the kick type). */
  label?: string;
  /** Card title in the idle state (default "Grabar patada"). */
  title?: string;
  /** Recording length in seconds (default 10). */
  recordSeconds?: number;
  /** Hint shown while recording. */
  recordingHint?: string;
  /**
   * Show a "Terminar grabación" button so the take can end before the timer
   * runs out (default true; enabled after MIN_TAKE_SECS).
   */
  allowEarlyStop?: boolean;
  /**
   * What to perform in this take (e.g. "una sola vez"). Shown before
   * recording starts and during the countdown.
   */
  instructions?: string;
  /**
   * Live framing check (Poomsae): while idle and counting down, the pose
   * overlay checks the whole body is in frame and facing the camera this way.
   * Advisory only; omitted = no badge (kick module).
   */
  framingTarget?: { view: FramingView };
  /** Extra content at the top of the pre-recording card (e.g. a setup guide). */
  prelude?: ReactNode;
  /** When set, the camera and shutter stay disabled and this reason is shown. */
  shutterLockedReason?: string | null;
}

const PRECOUNTDOWN_SECS = 3;
const DEFAULT_RECORD_SECS = 10;
/** Shortest take that can be stopped by hand (shorter clips can't be analysed). */
const MIN_TAKE_SECS = 2;
/** Keep the landmark fallback payload bounded (~15 fps). */
const LANDMARK_MIN_INTERVAL_MS = 66;
/** Framing badge: re-evaluate at most this often, over a short window. */
const FRAMING_UPDATE_MS = 300;
const FRAMING_WINDOW = 6;
/** No pose for this long → "no te vemos". */
const FRAMING_STALE_MS = 1200;

const CAMERA_OPTIONS: { value: CameraFacing; label: string }[] = [
  { value: "user", label: "Frontal" },
  { value: "environment", label: "Trasera" },
];

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  const supports = (t: string) =>
    typeof MediaRecorder.isTypeSupported !== "function" || MediaRecorder.isTypeSupported(t);
  return supports("video/webm") ? "video/webm" : supports("video/mp4") ? "video/mp4" : "video/webm";
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

/** Best effort: hide the browser chrome on phones (no-op where unsupported, e.g. iOS). */
function enterBrowserFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || typeof el.requestFullscreen !== "function") return;
  el.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
}

function exitBrowserFullscreen() {
  if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
    document.exitFullscreen().catch(() => undefined);
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function RecordingCapture({
  kickType,
  athleteId,
  onComplete,
  onError,
  upload,
  label,
  title: idleTitle = "Grabar patada",
  recordSeconds = DEFAULT_RECORD_SECS,
  recordingHint = "Ejecuta la patada con máxima fuerza y precisión. Al terminar, pulsa «Terminar grabación».",
  allowEarlyStop = true,
  instructions,
  framingTarget,
  prelude,
  shutterLockedReason = null,
}: RecordingCaptureProps) {
  const RECORD_SECS = recordSeconds;
  const subject = label ?? kickType ?? "";
  const what = upload ? "el movimiento" : "la patada";
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const framesRef = useRef<CapturedRecording["landmarks"]>([]);
  const capturingRef = useRef(false);
  const discardRef = useRef(false);
  const startedAtRef = useRef(0);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const shutterRef = useRef<HTMLButtonElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const framingTargetRef = useRef(framingTarget);
  const framingActiveRef = useRef(false);
  const framingHistoryRef = useRef<FramingResult[]>([]);
  const lastPoseAtRef = useRef(0);
  const lastFramingUpdateRef = useRef(0);
  const [framing, setFraming] = useState<FramingResult | null>(null);

  const updateFraming = useCallback((next: FramingResult | null) => {
    setFraming((prev) => (prev && next && framingKey(prev) === framingKey(next) ? prev : next));
  }, []);

  const checkFraming = useCallback(
    (landmarks: { x: number; y: number; z: number; visibility?: number }[]) => {
      const target = framingTargetRef.current;
      if (!target || !framingActiveRef.current) return;
      const now = performance.now();
      lastPoseAtRef.current = now;
      const v = videoElRef.current;
      const aspect = v && v.videoWidth > 0 && v.videoHeight > 0 ? v.videoWidth / v.videoHeight : 1;
      const history = framingHistoryRef.current;
      history.push(evaluateFraming(landmarks, target.view, aspect));
      if (history.length > FRAMING_WINDOW) history.shift();
      if (now - lastFramingUpdateRef.current < FRAMING_UPDATE_MS) return;
      lastFramingUpdateRef.current = now;
      updateFraming(stableFraming(history));
    },
    [updateFraming],
  );

  const handleFrame = useCallback(
    (landmarks: { x: number; y: number; z: number; visibility?: number }[], ts: number) => {
      checkFraming(landmarks);
      if (!capturingRef.current) return;
      const t = Math.round(ts - startedAtRef.current);
      const last = framesRef.current[framesRef.current.length - 1];
      if (last && t - last.t < LANDMARK_MIN_INTERVAL_MS) return;
      framesRef.current.push({
        t,
        landmarks: landmarks.map((l) => ({ x: l.x, y: l.y, z: l.z, visibility: l.visibility })),
      });
    },
    [checkFraming],
  );

  const {
    stream,
    error: camError,
    hasPermission,
    requestCamera,
    stopCamera,
    facing,
    canSwitchCamera,
    switching,
    selectCamera,
  } = useCameraAccess();

  const [phase, setPhase] = useState<"idle" | "countdown" | "recording" | "uploading">("idle");
  const [countdown, setCountdown] = useState(PRECOUNTDOWN_SECS);
  const [showTips, setShowTips] = useState(false);

  const {
    secondsLeft,
    progress,
    start: startTimer,
    reset: resetTimer,
  } = useRecordingTimer(recordSeconds, () => stopRecording());

  // The current <video> element. Tracked in state (rather than a ref) so the
  // SkeletonOverlay can react when the element changes.
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);

  // Callback ref: re-attach the live stream whenever the <video> element
  // mounts or the stream identity changes.
  const setVideoNode = useCallback(
    (node: HTMLVideoElement | null) => {
      if (node && stream) {
        node.srcObject = stream;
      }
      videoElRef.current = node;
      setVideoEl(node);
    },
    [stream],
  );

  // Keep the pose landmarker alive only while the camera is up — releases the
  // GPU/WASM resources the moment recording wraps up.
  const overlayEnabled = !!stream;

  // The full-screen viewfinder is open while the camera streams and nothing is
  // being uploaded.
  const viewfinderOpen = !!stream && phase !== "uploading";

  const clearCountdown = useCallback(() => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = null;
  }, []);

  // Upload what was captured (custom uploader or the kick endpoint).
  const finish = useCallback(
    async (blob: Blob | null) => {
      try {
        let id: number;
        if (upload) {
          id = await upload({ recording: blob, landmarks: framesRef.current });
        } else {
          if (!blob || !kickType) throw new Error("No se pudo grabar el video.");
          const base64 = await blobToDataUrl(blob);
          const session = await technicalEvaluationApi.createSession(kickType, base64, athleteId);
          id = session.id;
        }
        onComplete(id);
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? `Error al subir la grabación: ${err.message}`
            : "Error al subir la grabación.";
        onError(message);
        setPhase("idle");
        setCountdown(PRECOUNTDOWN_SECS);
      }
    },
    [upload, kickType, athleteId, onComplete, onError],
  );

  const stopRecording = useCallback(() => {
    capturingRef.current = false;
    discardRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop(); // onstop uploads
    } else if (!recorder) {
      void finish(null); // landmark-only fallback
    }
    stopCamera();
    setPhase("uploading");
  }, [stopCamera, finish]);

  const startRecording = useCallback(() => {
    if (!stream) return;
    chunksRef.current = [];
    framesRef.current = [];
    startedAtRef.current = performance.now();
    capturingRef.current = true;
    discardRef.current = false;
    mediaRecorderRef.current = null;

    if (typeof MediaRecorder === "undefined") {
      // No video recording in this browser: custom uploaders can still send
      // the pose frames collected by the overlay.
      if (!upload) {
        capturingRef.current = false;
        setPhase("idle");
        setCountdown(PRECOUNTDOWN_SECS);
        onError("Tu navegador no permite grabar video.");
        return;
      }
      setPhase("recording");
      startTimer();
      return;
    }

    // Cap the bitrate so a 10s clip lands around ~1.2 MB instead of the
    // browser default (often 2.5+ Mbps ≈ 3+ MB, which inflates ~33% more once
    // base64-encoded for the JSON upload). Smaller payloads are the difference
    // between an upload completing or stalling out (nginx 408 / client timeout)
    // on flaky mobile connections. 1 Mbps@720p stays well within MediaPipe's
    // accuracy needs.
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 1_000_000,
    });
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      if (discardRef.current) return; // cancelled take
      void finish(new Blob(chunksRef.current, { type: mimeType }));
    };

    recorder.start();
    setPhase("recording");
    startTimer();
  }, [stream, upload, startTimer, onError, finish]);

  const handleOpenCamera = async () => {
    if (shutterLockedReason) return;
    framingHistoryRef.current = [];
    lastPoseAtRef.current = 0;
    lastFramingUpdateRef.current = 0;
    setFraming(null);
    // Must run inside the click (user gesture) for the Fullscreen API.
    enterBrowserFullscreen();
    await requestCamera();
  };

  const handleBeginCountdown = () => {
    clearCountdown();
    setShowTips(false);
    setCountdown(PRECOUNTDOWN_SECS);
    setPhase("countdown");
    let left = PRECOUNTDOWN_SECS;
    countdownRef.current = setInterval(() => {
      left -= 1;
      setCountdown(left);
      if (left <= 0) {
        clearCountdown();
        startRecording();
      }
    }, 1000);
  };

  /** Abort the countdown / current take and go back to the live viewfinder. */
  const handleCancelTake = useCallback(() => {
    clearCountdown();
    resetTimer();
    capturingRef.current = false;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      discardRef.current = true;
      recorder.stop();
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    framesRef.current = [];
    setCountdown(PRECOUNTDOWN_SECS);
    setPhase("idle");
  }, [clearCountdown, resetTimer]);

  const handleCloseCamera = useCallback(() => {
    handleCancelTake();
    stopCamera();
    exitBrowserFullscreen();
  }, [handleCancelTake, stopCamera]);

  const handleEarlyStop = () => {
    resetTimer();
    stopRecording();
  };

  // Framing check runs while the viewfinder is idle or counting down.
  const framingActive =
    !!framingTarget && viewfinderOpen && (phase === "idle" || phase === "countdown");
  useEffect(() => {
    framingTargetRef.current = framingTarget;
    framingActiveRef.current = framingActive;
  }, [framingTarget, framingActive]);

  // The overlay only reports frames with a pose: no frames for a while means
  // nobody is in the picture.
  useEffect(() => {
    if (!framingActive || !framingTarget) return;
    const view = framingTarget.view;
    const id = setInterval(() => {
      const last = lastPoseAtRef.current;
      if (last > 0 && performance.now() - last > FRAMING_STALE_MS) {
        framingHistoryRef.current = [];
        updateFraming(evaluateFraming([], view));
      }
    }, 500);
    return () => clearInterval(id);
  }, [framingActive, framingTarget, updateFraming]);

  // While the viewfinder is open: lock page scroll, focus the shutter and let
  // Escape close (idle) or cancel the take.
  useEffect(() => {
    if (!viewfinderOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [viewfinderOpen]);

  useEffect(() => {
    if (viewfinderOpen && phase === "idle") shutterRef.current?.focus();
  }, [viewfinderOpen, phase]);

  useEffect(() => {
    if (!viewfinderOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (phase === "idle") handleCloseCamera();
      else handleCancelTake();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewfinderOpen, phase, handleCloseCamera, handleCancelTake]);

  // Leave browser full screen once the viewfinder closes (upload, unmount).
  useEffect(() => {
    if (!viewfinderOpen) exitBrowserFullscreen();
  }, [viewfinderOpen]);

  useEffect(
    () => () => {
      clearCountdown();
      exitBrowserFullscreen();
    },
    [clearCountdown],
  );

  // Phase: uploading — separate card, no video stage.
  if (phase === "uploading") {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Procesando
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center gap-4 py-12 text-center">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <div>
              <p className="font-display text-base font-semibold tracking-tight text-text">
                Subiendo y analizando…
              </p>
              <p className="mt-1 text-sm text-muted">Esto puede tardar unos segundos.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const tips = (
    <ul className="list-disc space-y-0.5 pl-4">
      <li>
        {framingTarget?.view === "front"
          ? "Ponte de frente a la cámara; teléfono a la altura de la cadera."
          : framingTarget?.view === "side"
            ? "Ponte de lado (de perfil) a la cámara; teléfono a la altura de la cadera."
            : "Coloca la cámara de costado al deportista, a la altura de la cadera."}
      </li>
      <li>Distancia de ~3 m, con el cuerpo completo (cabeza a pies) visible.</li>
      <li>Buena iluminación y fondo sin obstáculos.</li>
    </ul>
  );

  // In-page card: entry point to the camera (and what stays behind the
  // full-screen viewfinder).
  const card = (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
          <Video className="h-5 w-5 text-primary" />
          {idleTitle}
        </CardTitle>
        <p className="text-sm text-muted">
          Técnica seleccionada: <span className="font-medium text-text">{subject}</span>
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {prelude}
        {camError && !viewfinderOpen && (
          <div className="flex items-start gap-2 rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{camError}</span>
          </div>
        )}
        <EmptyState
          icon={Camera}
          title={
            viewfinderOpen
              ? "Cámara abierta"
              : hasPermission
                ? "Cámara lista"
                : "Acceso a la cámara requerido"
          }
          description={
            viewfinderOpen
              ? "La cámara está abierta en pantalla completa."
              : hasPermission
                ? `Abre la cámara en pantalla completa para grabar ${what}.`
                : `Para grabar ${what} necesitamos permiso para acceder a la cámara de tu dispositivo. Se abrirá en pantalla completa.`
          }
          action={
            viewfinderOpen ? undefined : (
              <div className="flex flex-col items-center gap-2">
                <Button onClick={handleOpenCamera} disabled={!!shutterLockedReason}>
                  <Camera className="h-4 w-4" />
                  {hasPermission ? "Abrir cámara" : "Solicitar acceso a cámara"}
                </Button>
                {shutterLockedReason && (
                  <p className="max-w-xs text-xs text-muted">{shutterLockedReason}</p>
                )}
              </div>
            )
          }
        />
        <div className="rounded-md border border-border bg-surface-2/50 p-3 text-xs text-muted">
          <p className="mb-1 font-medium text-text">Para un análisis preciso:</p>
          {tips}
        </div>
      </CardContent>
    </Card>
  );

  if (!viewfinderOpen) return card;

  const recording = phase === "recording";
  const canStopNow = recording && RECORD_SECS - secondsLeft >= Math.min(MIN_TAKE_SECS, RECORD_SECS);
  const counting = phase === "countdown";
  const idle = phase === "idle";

  const viewfinder = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cámara · ${idleTitle}`}
      className="fixed inset-0 z-[100] flex h-dvh w-screen flex-col overflow-hidden bg-black text-white select-none"
    >
      {/* Live feed. Front camera previews mirrored (like a selfie); the
          recording itself is never flipped. Video + skeleton flip together. */}
      <div
        className={`absolute inset-0 ${facing === "user" ? "-scale-x-100" : ""}`}
        data-testid="camera-preview"
        data-facing={facing}
      >
        <video
          ref={setVideoNode}
          autoPlay
          muted
          playsInline
          className="h-full w-full object-cover"
        />
        <SkeletonOverlay video={videoEl} enabled={overlayEnabled} onFrame={handleFrame} />
      </div>

      {recording && (
        <div
          className="absolute inset-x-0 top-0 z-20 h-1 bg-white/20"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso de grabación"
        >
          <div
            className="h-full bg-error transition-all duration-1000 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Top bar */}
      <div className="relative z-10 flex items-center gap-3 bg-linear-to-b from-black/75 to-transparent px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10 [@media(max-height:500px)]:pb-4">
        <button
          type="button"
          onClick={idle ? handleCloseCamera : handleCancelTake}
          aria-label={idle ? "Cerrar cámara" : "Cancelar grabación"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm transition-colors hover:bg-black/65 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          {recording ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-error px-3 py-1 font-display text-sm font-semibold tabular-nums">
              <span
                className="h-2 w-2 animate-pulse-soft rounded-full bg-white"
                aria-hidden="true"
              />
              REC {formatClock(RECORD_SECS - secondsLeft)} / {formatClock(RECORD_SECS)}
            </span>
          ) : (
            <>
              <p className="truncate font-display text-base leading-tight font-semibold">
                {idleTitle}
              </p>
              <p className="truncate text-xs text-white/75">{subject}</p>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowTips((v) => !v)}
          aria-label="Consejos de encuadre"
          aria-expanded={showTips}
          disabled={!idle}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full backdrop-blur-sm transition-colors focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:invisible ${
            showTips ? "bg-white text-black" : "bg-black/45 hover:bg-black/65"
          }`}
        >
          <Info className="h-5 w-5" />
        </button>
      </div>

      {idle && showTips && (
        <div className="relative z-10 mx-4 rounded-xl bg-black/70 p-4 text-sm text-white/90 backdrop-blur-md">
          <p className="mb-1 font-medium text-white">Para un análisis preciso:</p>
          {tips}
        </div>
      )}

      {camError && (
        <div
          role="alert"
          className="relative z-10 mx-4 mt-2 flex items-start gap-2 rounded-xl bg-error/90 p-3 text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{camError}</span>
        </div>
      )}

      {framingActive && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Encuadre"
          className="relative z-10 mx-4 mt-2 flex flex-wrap justify-center gap-2"
        >
          {framing && (
            <>
              <span
                className={`rounded-full px-3 py-1 text-sm font-semibold shadow ${
                  framing.body === "ok" ? "bg-success text-white" : "bg-warning text-black"
                }`}
              >
                {framing.bodyMessage}
              </span>
              {framing.orientationMessage && (
                <span
                  className={`rounded-full px-3 py-1 text-sm font-semibold shadow ${
                    framing.orientationOk ? "bg-success text-white" : "bg-warning text-black"
                  }`}
                >
                  {framing.orientationMessage}
                </span>
              )}
            </>
          )}
        </div>
      )}

      {/* Countdown */}
      {counting && (
        <div className="absolute inset-0 z-[5] flex flex-col items-center justify-center gap-3 bg-black/35">
          <span
            className="font-display text-[9rem] leading-none font-semibold tabular-nums drop-shadow-lg"
            aria-live="assertive"
          >
            {countdown}
          </span>
          <span className="rounded-full bg-black/50 px-4 py-1.5 text-sm">
            Prepárate para ejecutar {what}
          </span>
          {instructions && (
            <span className="mx-6 max-w-md rounded-lg bg-black/55 px-3 py-2 text-center text-sm font-medium">
              {instructions}
            </span>
          )}
        </div>
      )}

      {switching && (
        <div className="absolute inset-0 z-[5] flex items-center justify-center bg-black/50">
          <Loader2 className="h-10 w-10 animate-spin" aria-label="Cambiando cámara" />
        </div>
      )}

      <div className="flex-1" />

      {/* Bottom controls */}
      <div className="relative z-10 space-y-4 bg-linear-to-t from-black/85 via-black/55 to-transparent px-4 pt-12 pb-[max(1.25rem,env(safe-area-inset-bottom))] [@media(max-height:500px)]:space-y-2 [@media(max-height:500px)]:pt-4">
        {idle && instructions && (
          <p className="mx-auto max-w-md rounded-lg bg-black/55 px-3 py-2 text-center text-sm font-medium text-white backdrop-blur-sm">
            {instructions}
          </p>
        )}
        {!counting && (
          <p className="text-center text-sm text-white/90 drop-shadow [@media(max-height:500px)]:hidden">
            {recording
              ? recordingHint
              : framingTarget?.view === "front"
                ? "De frente, a ~3 m y con el cuerpo completo dentro de la imagen."
                : framingTarget?.view === "side"
                  ? "De lado (perfil), a ~3 m y con el cuerpo completo dentro de la imagen."
                  : "De costado, a ~3 m y con el cuerpo completo dentro de la imagen."}
          </p>
        )}

        {idle && canSwitchCamera && (
          <div className="flex justify-center">
            <div
              role="group"
              aria-label="Seleccionar cámara"
              className="inline-flex rounded-full bg-black/45 p-1 backdrop-blur-sm"
            >
              {CAMERA_OPTIONS.map((opt) => {
                const active = facing === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    disabled={switching}
                    onClick={() => void selectCamera(opt.value)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors disabled:opacity-60 ${
                      active ? "bg-highlight text-highlight-foreground" : "text-white/80"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 items-center">
          <div />
          <div className="flex justify-center">
            {idle ? (
              <button
                ref={shutterRef}
                type="button"
                onClick={handleBeginCountdown}
                disabled={switching || !!shutterLockedReason}
                aria-label="Comenzar grabación"
                className="group flex h-20 w-20 items-center justify-center rounded-full border-4 border-white! transition-transform focus-visible:ring-4 focus-visible:ring-white/50 focus-visible:outline-none active:scale-95 disabled:opacity-50"
              >
                <span className="h-[3.75rem] w-[3.75rem] rounded-full bg-error transition-transform group-hover:scale-95" />
              </button>
            ) : recording && allowEarlyStop ? (
              <button
                type="button"
                onClick={handleEarlyStop}
                disabled={!canStopNow}
                aria-label="Terminar grabación"
                className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white! transition-[transform,opacity] focus-visible:ring-4 focus-visible:ring-white/50 focus-visible:outline-none active:scale-95 disabled:opacity-50"
              >
                <span className="h-8 w-8 rounded-md bg-error" />
              </button>
            ) : (
              <div
                aria-hidden="true"
                className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/60!"
              >
                <span
                  className={`h-8 w-8 rounded-md bg-error ${recording ? "animate-pulse-soft" : "opacity-60"}`}
                />
              </div>
            )}
          </div>
          <div className="flex justify-center">
            {idle && canSwitchCamera && (
              <button
                type="button"
                onClick={() => void selectCamera(facing === "user" ? "environment" : "user")}
                disabled={switching}
                aria-label={`Cambiar a cámara ${facing === "user" ? "trasera" : "frontal"}`}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm transition-colors hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-50"
              >
                <SwitchCamera className="h-6 w-6" />
              </button>
            )}
          </div>
        </div>

        {recording && allowEarlyStop && (
          <p className="text-center text-xs font-medium text-white/80">
            {canStopNow ? "Toca para terminar" : "Grabando…"}
          </p>
        )}

        {idle && (
          <p className="text-center text-xs text-white/70 [@media(max-height:500px)]:hidden">
            Tendrás {PRECOUNTDOWN_SECS} s para colocarte y hasta {RECORD_SECS} s para ejecutar{" "}
            {what}
            {allowEarlyStop ? "; puedes terminar antes." : "."}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <>
      {card}
      {createPortal(viewfinder, document.body)}
    </>
  );
}
