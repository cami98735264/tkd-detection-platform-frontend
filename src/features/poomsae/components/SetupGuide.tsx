import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  buildGuideSteps,
  type CameraView,
  type GuideStep,
  type MovementPreview,
  type SetupGuideTarget,
  STEP_MS,
} from "../lib/setupGuide";

interface Props {
  target: SetupGuideTarget;
  /** The athlete already went through the guide for this target. */
  acknowledged: boolean;
  onAcknowledge: () => void;
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(REDUCED_MOTION_QUERY).matches
    : false;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

// --- Illustrations (viewBox 0 0 160 120, stroke = currentColor) -------------

const STROKE = {
  stroke: "currentColor",
  strokeWidth: 4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  fill: "none",
};

function Ground() {
  return <line x1="20" y1="110" x2="140" y2="110" className="text-border" {...STROKE} />;
}

function Head({ cx = 80 }: { cx?: number }) {
  return <circle cx={cx} cy="18" r="8" fill="currentColor" />;
}

/** (a) Junbi: feet together, fists in front of the belt. */
function StartArt() {
  return (
    <>
      <Ground />
      <Head />
      <path d="M80 26 V60" {...STROKE} />
      <path d="M80 32 L68 46 L74 58 M80 32 L92 46 L86 58" {...STROKE} />
      <g className="sg-pulse text-highlight">
        <circle cx="75" cy="59" r="4" fill="currentColor" />
        <circle cx="85" cy="59" r="4" fill="currentColor" />
      </g>
      <path d="M80 60 L74 84 L74 108 M80 60 L86 84 L86 108" {...STROKE} />
    </>
  );
}

/** (b) Top-down: phone at the bottom, athlete's shoulders facing it or not. */
function AngleArt({ view }: { view: CameraView }) {
  const final = view === "side" ? 90 : 0;
  return (
    <>
      <polygon
        points="80,100 22,14 138,14"
        className="sg-pulse text-primary/15"
        fill="currentColor"
      />
      <rect x="70" y="100" width="20" height="12" rx="3" fill="currentColor" />
      <g
        className={view === "side" ? "sg-face-side" : "sg-face-front"}
        transform={`rotate(${final} 80 45)`}
      >
        <ellipse cx="80" cy="45" rx="24" ry="8" fill="currentColor" opacity="0.35" />
        <circle cx="80" cy="45" r="9" fill="currentColor" />
        {/* Nose: points where the athlete looks. */}
        <path d="M74 52 L80 62 L86 52 Z" className="text-highlight" fill="currentColor" />
      </g>
    </>
  );
}

/** (c) Phone frame with the whole body inside. */
function DistanceArt() {
  return (
    <>
      <rect x="52" y="4" width="56" height="104" rx="8" className="text-border" {...STROKE} />
      <g className="sg-zoom" transform="translate(0 0)">
        <circle cx="80" cy="26" r="5" fill="currentColor" />
        <path
          d="M80 31 V60 M80 37 L71 50 M80 37 L89 50 M80 60 L73 82 L73 96 M80 60 L87 82 L87 96"
          {...STROKE}
          strokeWidth={3}
        />
      </g>
      <path d="M58 100 H102" className="text-highlight" {...STROKE} strokeWidth={2} />
    </>
  );
}

function PreviewArt({ preview }: { preview: MovementPreview }) {
  switch (preview) {
    case "stance":
      return (
        <>
          <Ground />
          <g className="sg-stance-body" transform="translate(0 6)">
            <Head />
            <path d="M80 26 V60 M80 32 L70 46 L75 58 M80 32 L90 46 L85 58" {...STROKE} />
          </g>
          <g className="sg-stance-l" transform="translate(0 6) rotate(22 80 60)">
            <path d="M80 60 L80 84 L80 104" {...STROKE} />
          </g>
          <g className="sg-stance-r" transform="translate(0 6) rotate(-22 80 60)">
            <path d="M80 60 L80 84 L80 104" {...STROKE} />
          </g>
        </>
      );
    case "block":
      return (
        <>
          <Ground />
          <Head />
          <path d="M80 26 V60 M80 32 L70 46 L75 58" {...STROKE} />
          <g className="sg-block" transform="rotate(-110 80 32)">
            <path d="M80 32 L80 50 L94 56" {...STROKE} />
          </g>
          <path d="M80 60 L72 84 L70 108 M80 60 L88 84 L90 108" {...STROKE} />
        </>
      );
    case "punch":
      return (
        <>
          <Ground />
          <Head />
          <path d="M80 26 V60 M80 34 L72 48 L78 58" {...STROKE} />
          <g className="sg-punch">
            <path d="M80 34 H118" {...STROKE} />
            <circle cx="120" cy="34" r="4.5" className="text-highlight" fill="currentColor" />
          </g>
          <path d="M80 60 L70 84 L62 108 M80 60 L90 84 L96 108" {...STROKE} />
        </>
      );
    case "kick":
      return (
        <>
          <Ground />
          <Head />
          <path d="M80 26 V60 M80 32 L90 42 L86 50 M80 32 L72 44 L76 52" {...STROKE} />
          <path d="M80 60 L76 84 L74 108" {...STROKE} />
          <g className="sg-kick-thigh" transform="rotate(-80 80 60)">
            <path d="M80 60 V84" {...STROKE} />
            <g className="sg-kick-shin">
              <path d="M80 84 V106" {...STROKE} />
              <circle cx="80" cy="107" r="3.5" className="text-highlight" fill="currentColor" />
            </g>
          </g>
        </>
      );
    default:
      return (
        <>
          <Ground />
          <g className="sg-steps">
            <Head />
            <path d="M80 26 V60 M80 32 L90 46 L86 58 M80 32 L70 46 L74 58" {...STROKE} />
            <path d="M80 60 L72 84 L66 108 M80 60 L88 84 L94 108" {...STROKE} />
            <path d="M88 18 L94 18" className="text-highlight" {...STROKE} strokeWidth={3} />
          </g>
        </>
      );
  }
}

function StepArt({ step, target }: { step: GuideStep; target: SetupGuideTarget }) {
  switch (step.id) {
    case "start":
      return <StartArt />;
    case "angle":
      return <AngleArt view={target.view} />;
    case "distance":
      return <DistanceArt />;
    default:
      return <PreviewArt preview={target.preview} />;
  }
}

function Illustration({
  step,
  target,
  animated,
  className,
}: {
  step: GuideStep;
  target: SetupGuideTarget;
  animated: boolean;
  className?: string;
}): ReactNode {
  return (
    <svg
      viewBox="0 0 160 120"
      role="img"
      aria-label={`${step.title}: ${step.caption}`}
      data-step={step.id}
      className={`text-text ${animated ? "sg-anim" : ""} ${className ?? ""}`}
    >
      <StepArt step={step} target={target} />
    </svg>
  );
}

/**
 * Pre-recording setup guide: a short looping animation (pure SVG + CSS) with
 * the start position, camera angle, distance and a preview of the movement.
 * With prefers-reduced-motion it lists the four steps as static pictures.
 */
export default function SetupGuide({ target, acknowledged, onAcknowledge }: Props) {
  const steps = useMemo(() => buildGuideSteps(target), [target]);
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(!acknowledged);

  const looping = expanded && !reducedMotion && !paused;
  useEffect(() => {
    if (!looping) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % steps.length), STEP_MS);
    return () => clearInterval(id);
  }, [looping, steps.length]);

  if (!expanded) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-text">
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
          Guía de preparación revisada
        </span>
        <Button variant="ghost" size="sm" onClick={() => setExpanded(true)}>
          Ver guía otra vez
        </Button>
      </div>
    );
  }

  const finish = () => {
    onAcknowledge();
    setExpanded(false);
  };

  const step = steps[index];

  return (
    <section
      aria-labelledby="setup-guide-title"
      className="space-y-3 rounded-md border border-border bg-surface-2/50 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id="setup-guide-title" className="font-display text-sm font-semibold text-text">
          Antes de grabar
        </h3>
        {!reducedMotion && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Reanudar animación" : "Pausar animación"}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
        )}
      </div>

      {reducedMotion ? (
        <ol className="grid grid-cols-2 gap-2" data-testid="setup-guide-static">
          {steps.map((s, i) => (
            <li key={s.id} className="space-y-1 rounded-md bg-surface p-2">
              <Illustration step={s} target={target} animated={false} className="h-20 w-full" />
              <p className="text-xs font-semibold text-text">
                {i + 1}. {s.title}
              </p>
              <p className="text-xs text-muted">{s.caption}</p>
            </li>
          ))}
        </ol>
      ) : (
        <div className="space-y-2">
          <div className="flex justify-center rounded-md bg-surface p-2">
            <Illustration
              key={step.id}
              step={step}
              target={target}
              animated={!paused}
              className="h-32 w-full max-w-[220px] animate-fade-in"
            />
          </div>
          <div aria-live="polite">
            <p className="text-xs font-medium text-muted">
              Paso {index + 1} de {steps.length}
            </p>
            <p className="text-sm font-semibold text-text">{step.title}</p>
            <p className="text-sm text-muted">{step.caption}</p>
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label="Pasos de la guía">
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setIndex(i);
                  setPaused(true);
                }}
                aria-label={`Paso ${i + 1}: ${s.title}`}
                aria-current={i === index ? "step" : undefined}
                className={`h-2 rounded-full transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${
                  i === index ? "w-6 bg-primary" : "w-2 bg-border"
                }`}
              />
            ))}
          </div>
        </div>
      )}

      <Button size="sm" className="w-full sm:w-auto" onClick={finish}>
        <CheckCircle2 className="h-4 w-4" />
        Ya estoy listo
      </Button>
    </section>
  );
}
