import { useState } from "react";
import { CheckCircle2, Hand, MinusCircle, RefreshCw, SwitchCamera, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressBar } from "@/features/gamification/components/ProgressBar";
import { cn } from "@/lib/utils";

import {
  HAND_SHAPE_NOTE,
  handShapeLabel,
  hasSequenceResults,
  isHandShapeKey,
  canAddSidePass,
  formatCoverage,
  normalizeFusion,
  normalizeHandCheck,
  normalizeSequenceSummary,
  notEvaluableText,
} from "../lib/sequence";
import { isVideoAvailable } from "../lib/reviewVideo";
import { elementLabel, SEGMENT_PASS_SCORE } from "../lib/video";
import type { PoomsaeAttempt } from "../types";
import ReviewVideoNotice from "./ReviewVideoNotice";
import SequenceResults, { HandShapeLine } from "./SequenceResults";

interface Props {
  attempt: PoomsaeAttempt;
  onRepeat?: () => void;
  repeatLabel?: string;
  onClose?: () => void;
  /** Two-pass recording: record the same form/segment again from the side. */
  onSidePass?: () => void;
}

/** Score, per-element scores, criteria (passed/failed) and Spanish feedback. */
export default function AttemptResult({
  attempt: initial,
  onRepeat,
  repeatLabel,
  onClose,
  onSidePass,
}: Props) {
  // Local copy refreshed after "Borrar video" (the parent keeps the polled one).
  const [refreshed, setRefreshed] = useState<PoomsaeAttempt | null>(null);
  const attempt = refreshed && refreshed.id === initial.id ? refreshed : initial;
  const videoNotice = isVideoAvailable(attempt) ? (
    <ReviewVideoNotice attempt={attempt} onDeleted={setRefreshed} />
  ) : null;

  if (attempt.status === "failed") {
    return (
      <Card>
        <CardContent className="space-y-4 py-8 text-center">
          <XCircle className="mx-auto h-10 w-10 text-error" />
          <p className="font-display text-lg font-semibold text-text">
            No se pudo analizar el intento
          </p>
          <p className="mx-auto max-w-md text-sm text-muted">
            {attempt.feedback ||
              "Asegúrate de que el cuerpo completo sea visible, con buena luz, e inténtalo de nuevo."}
          </p>
          <div className="mx-auto max-w-md text-left">{videoNotice}</div>
          <div className="flex justify-center gap-2">
            {onRepeat && (
              <Button onClick={onRepeat}>
                <RefreshCw className="h-4 w-4" />
                {repeatLabel ?? "Repetir"}
              </Button>
            )}
            {onClose && (
              <Button variant="outline" onClick={onClose}>
                Volver
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  const score = attempt.score ?? 0;
  const passed = score >= SEGMENT_PASS_SCORE;
  const elements = Object.entries(attempt.element_scores ?? {});
  const criteria = attempt.criteria_results ?? [];
  const feedback = (attempt.feedback ?? "").split(/\n+/).filter((l) => l.trim());
  const isFull = attempt.mode === "full";
  const techniqueHand = normalizeHandCheck(attempt.hand);
  const shown = (key: string, v: string | number | null) =>
    isHandShapeKey(key) && typeof v === "string" ? handShapeLabel(v) : v;
  // Sequence attempts list many per-movement criteria: keep them collapsed.
  const sequence = hasSequenceResults(attempt);
  const passedLabel = isFull
    ? "Forma certificada"
    : attempt.mode === "technique"
      ? "Técnica superada"
      : "Segmento superado";
  const fusion = normalizeFusion(attempt.fusion);
  const singleCoverage = normalizeSequenceSummary(attempt.sequence_summary)?.coverage ?? null;
  const offerSidePass = !!onSidePass && canAddSidePass(attempt);
  const pendingLabel = isFull
    ? `Necesitas ${SEGMENT_PASS_SCORE} para certificar la forma`
    : `Necesitas ${SEGMENT_PASS_SCORE} para superarlo`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <div className="flex flex-wrap items-center gap-2">
            <span>{isFull ? "Resultado de la forma completa" : "Resultado del intento"}</span>
            {attempt.script_provisional && <Badge variant="outline">Guion provisional</Badge>}
            {fusion && <Badge variant="outline">Frente + lateral</Badge>}
          </div>
          <Badge variant={passed ? (isFull ? "highlight" : "success") : "warning"}>
            {passed ? passedLabel : pendingLabel}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center gap-6">
          <div
            className={cn(
              "grid h-24 w-24 shrink-0 place-items-center rounded-full border-4 font-display text-3xl font-semibold tabular-nums",
              passed ? "border-success text-success" : "border-warning text-text",
            )}
            aria-label={`Puntaje ${score}`}
          >
            {Math.round(score)}
          </div>
          {elements.length > 0 && (
            <ul className="flex-1 space-y-2">
              {elements.map(([el, val]) => (
                <li key={el} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-text">{elementLabel(el)}</span>
                    <span className="tabular-nums text-muted">{Math.round(val)}</span>
                  </div>
                  <ProgressBar percent={val} label={`Puntaje de ${elementLabel(el)}`} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <SequenceResults attempt={attempt} />

        {techniqueHand && (
          <div className="rounded-md border border-border p-3">
            <p className="text-sm font-semibold text-text">Forma de la mano</p>
            <HandShapeLine hand={techniqueHand} />
          </div>
        )}

        {criteria.length > 0 && (
          <details open={!sequence}>
            <summary className="mb-2 cursor-pointer text-sm font-semibold text-text">
              Criterios evaluados ({criteria.length})
            </summary>
            <ul className="divide-y divide-divider rounded-md border border-border">
              {criteria.map((c) => (
                <li key={c.key} className="flex items-start gap-3 px-3 py-2 text-sm">
                  {c.evaluable === false ? (
                    <MinusCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-muted"
                      aria-label="No evaluable"
                    />
                  ) : c.passed ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-success"
                      aria-label="Cumplido"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-error"
                      aria-label="No cumplido"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-text">{c.label}</p>
                    <p className="text-xs text-muted">
                      {c.evaluable === false
                        ? notEvaluableText(c.reason)
                        : `Medido: ${shown(c.key, c.value) ?? "—"}`}
                      {c.expected != null && c.expected !== "" && (
                        <> · Esperado: {shown(c.key, c.expected)}</>
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}

        {feedback.length > 0 && (
          <div className="rounded-md border border-primary/20 bg-primary/5 p-4">
            <p className="mb-1 text-sm font-semibold text-text">Recomendaciones</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              {feedback.map((line, i) => (
                <li key={i}>{line.replace(/^[-•]\s*/, "")}</li>
              ))}
            </ul>
          </div>
        )}

        {fusion && (
          <div className="rounded-md border border-border p-3 text-sm" data-testid="fusion-summary">
            <p className="font-semibold text-text">Evaluación combinada (dos grabaciones)</p>
            <p className="mt-1 text-xs text-muted">
              Criterios medidos: {formatCoverage(fusion.coverage)}
              {fusion.passes.map((p) => (
                <span key={p.role}>
                  {" "}
                  · solo {p.role === "front" ? "de frente" : "de lado"} {formatCoverage(p.coverage)}
                  {p.score != null ? ` (puntaje ${Math.round(p.score)})` : ""}
                </span>
              ))}
              . {fusion.sources.side} criterios vienen de la grabación lateral y{" "}
              {fusion.sources.front} de la frontal.
            </p>
          </div>
        )}

        {offerSidePass && (
          <div className="flex flex-wrap items-start gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
            <SwitchCamera className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium text-text">Mejora la evaluación con una pasada lateral</p>
              <p className="text-xs text-muted">
                {singleCoverage != null &&
                  `Con una sola cámara se midió el ${formatCoverage(singleCoverage)} de los criterios. `}
                Graba otra vez {isFull ? "la forma" : "el segmento"} con la cámara a un costado (a
                90° de esta grabación): las líneas que van hacia la cámara se verán de perfil y se
                combinan ambas grabaciones movimiento por movimiento.
              </p>
            </div>
            <Button size="sm" onClick={onSidePass}>
              Grabar pasada lateral
            </Button>
          </div>
        )}

        {videoNotice}

        <p className="flex items-start gap-2 text-xs text-muted">
          <Hand className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{HAND_SHAPE_NOTE}</span>
        </p>

        {(onRepeat || onClose) && (
          <div className="flex flex-wrap gap-2">
            {onRepeat && (
              <Button onClick={onRepeat}>
                <RefreshCw className="h-4 w-4" />
                {repeatLabel ?? "Repetir"}
              </Button>
            )}
            {onClose && (
              <Button variant="outline" onClick={onClose}>
                Volver
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
