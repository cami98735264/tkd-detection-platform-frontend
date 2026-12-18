import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MinusCircle,
  Play,
  Trash2,
  VideoOff,
  XCircle,
} from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";
import { ApiError } from "@/types/api";

import { poomsaeApi } from "../api/poomsaeApi";
import {
  asAttempt,
  attemptTarget,
  attemptVideoSrc,
  cameraViewLabel,
  criteriaForMovement,
  formatDateTime,
  formatNumber,
  formatRate,
  isVideoAvailable,
  MODE_LABEL,
  normalizeAnalysisQuality,
  normalizeCriteria,
} from "../lib/reviewVideo";
import { CheckBadge, HandShapeLine } from "../components/SequenceResults";
import {
  FACING_LABEL,
  formatClipTime,
  normalizeMovementResults,
  notEvaluableText,
  observabilityLabel,
} from "../lib/sequence";
import type { AnalysisQuality, CriterionResult, PoomsaeAttempt } from "../types";

function Passed({ ok }: { ok: boolean }) {
  return ok ? (
    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label="Cumplido" />
  ) : (
    <XCircle className="h-4 w-4 shrink-0 text-error" aria-label="No cumplido" />
  );
}

function CriteriaList({ criteria }: { criteria: CriterionResult[] }) {
  if (criteria.length === 0) return null;
  return (
    <ul className="space-y-1">
      {criteria.map((c) => (
        <li key={c.key} className="flex items-start gap-2 text-xs">
          {c.evaluable === false ? (
            <MinusCircle className="h-4 w-4 shrink-0 text-muted" aria-label="No evaluable" />
          ) : (
            <Passed ok={c.passed} />
          )}
          <span className="text-text">
            {c.label}
            <span className="text-muted">
              {" "}
              · Esperado: {c.expected ?? "—"} ·{" "}
              {c.evaluable === false ? notEvaluableText(c.reason) : `Detectado: ${c.value ?? "—"}`}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function QualitySummary({ q }: { q: AnalysisQuality }) {
  const viewMismatch = q.view && q.expected_view && q.view !== q.expected_view;
  const items: [string, string][] = [
    ["Detección del cuerpo", formatRate(q.detection_rate)],
    ["Puntos visibles (de 33)", formatNumber(q.avg_landmarks)],
    ["Cuadros por segundo", formatNumber(q.fps)],
    ["Cuerpo completo visible", formatRate(q.full_body_rate)],
    ["Vista detectada", cameraViewLabel(q.view)],
    ["Vista esperada", cameraViewLabel(q.expected_view)],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Calidad del análisis</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {items.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="font-medium tabular-nums text-text">{value}</dd>
            </div>
          ))}
        </dl>
        {viewMismatch && <Badge variant="warning">La vista de la cámara no es la esperada</Badge>}
        {q.warnings.length > 0 && (
          <ul className="space-y-1">
            {q.warnings.map((w) => (
              <li key={w} className="flex items-start gap-2 text-text">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                {w}
              </li>
            ))}
          </ul>
        )}
        {q.rejection && (
          <p role="alert" className="text-error">
            Análisis rechazado: {q.rejection.message || q.rejection.code}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** /dashboard/poomsae-admin/revision/:attemptId — video next to the analysis. */
export default function PoomsaeReviewDetailPage() {
  const { attemptId } = useParams();
  const id = Number(attemptId);
  const { handleError } = useApiErrorHandler();
  const { confirm, showToast } = useFeedback();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState<PoomsaeAttempt | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [videoError, setVideoError] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    if (!Number.isInteger(id) || id <= 0) {
      setState("missing");
      return;
    }
    poomsaeApi
      .getAttempt(id)
      .then((body) => {
        const a = asAttempt(body);
        setAttempt(a);
        setState(a ? "ready" : "missing");
      })
      .catch((err) => {
        setState("missing");
        if (!(err instanceof ApiError && err.status === 404)) handleError(err);
      });
  }, [id, handleError]);

  useEffect(() => {
    load();
  }, [load]);

  const seek = (time: number | null) => {
    const video = videoRef.current;
    if (!video || time == null) return;
    video.currentTime = Math.max(0, time);
    const played = video.play();
    if (played && typeof played.catch === "function") played.catch(() => undefined);
  };

  const removeVideo = async () => {
    if (!attempt) return;
    const ok = await confirm({
      title: "Borrar video",
      description: "¿Borrar el video de este intento? El resultado del análisis se conserva.",
      variant: "warning",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await poomsaeApi.deleteAttemptVideo(attempt.id);
      showToast({ title: "Video borrado", variant: "success" });
      load();
    } catch (err) {
      handleError(err);
    } finally {
      setDeleting(false);
    }
  };

  const back = (
    <div>
      <Button asChild variant="ghost" size="sm">
        <Link to="/dashboard/poomsae-admin/revision">
          <ArrowLeft className="h-4 w-4" />
          Revisión de videos
        </Link>
      </Button>
    </div>
  );

  if (state === "loading") {
    return (
      <div className="space-y-6">
        {back}
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (state === "missing" || !attempt) {
    return (
      <div className="space-y-6">
        {back}
        <Card>
          <EmptyState
            icon={VideoOff}
            title="Intento no encontrado"
            description="El intento no existe o ya no está disponible."
          />
        </Card>
      </div>
    );
  }

  const available = isVideoAvailable(attempt) && !videoError;
  const movements = normalizeMovementResults(attempt.movement_results);
  const criteria = normalizeCriteria(attempt.criteria_results);
  const quality = normalizeAnalysisQuality(attempt.analysis_quality);

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        eyebrow="Revisión de videos"
        title={attemptTarget(attempt)}
        description={`${attempt.athlete_name || "Deportista"} · ${MODE_LABEL[attempt.mode] ?? attempt.mode} · ${formatDateTime(attempt.created_at)}`}
        actions={
          isVideoAvailable(attempt) ? (
            <Button variant="outline" onClick={() => void removeVideo()} disabled={deleting}>
              <Trash2 className="h-4 w-4" />
              Borrar video
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-2 py-4">
              {available ? (
                <>
                  <video
                    ref={videoRef}
                    src={attemptVideoSrc(attempt.id)}
                    controls
                    playsInline
                    preload="metadata"
                    className="aspect-video w-full rounded-md bg-black"
                    data-testid="review-video"
                    onError={() => setVideoError(true)}
                  />
                  <p className="text-xs text-muted">
                    Disponible hasta {formatDateTime(attempt.video_expires_at)}
                  </p>
                </>
              ) : (
                <EmptyState
                  icon={VideoOff}
                  title="Video no disponible"
                  description="El video expiró o fue borrado. El resultado del análisis se conserva."
                />
              )}
            </CardContent>
          </Card>
          {quality && <QualitySummary q={quality} />}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <span>Resultado del análisis</span>
              <Badge variant="outline">
                Puntaje {attempt.score != null ? Math.round(attempt.score) : "—"}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {attempt.status === "failed" && (
              <p className="text-sm text-error">{attempt.feedback || "El análisis falló."}</p>
            )}
            {movements.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-muted">
                    <tr>
                      <th className="py-1 pr-2">N.º</th>
                      <th className="py-1 pr-2">Movimiento</th>
                      <th className="py-1 pr-2">Puntaje</th>
                      <th className="py-1">Tiempo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {movements.map((m) => (
                      <tr key={m.number} className="align-top">
                        <td className="py-2 pr-2 tabular-nums">{m.number}</td>
                        <td className="space-y-1 py-2 pr-2">
                          <p className="flex items-center gap-2 font-medium text-text">
                            {m.performed && !m.verified ? (
                              <MinusCircle
                                className="h-4 w-4 shrink-0 text-muted"
                                aria-label="No verificable"
                              />
                            ) : (
                              <Passed ok={m.matched} />
                            )}
                            {m.name}
                            {!m.performed && <Badge variant="warning">No reconocido</Badge>}
                            {observabilityLabel(m.observability) && (
                              <Badge variant="outline-muted">
                                {observabilityLabel(m.observability)}
                              </Badge>
                            )}
                          </p>
                          {(m.turn || m.step || m.lead || m.facing) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                              {m.turn && <CheckBadge kind="turn" check={m.turn} />}
                              {m.step && <CheckBadge kind="step" check={m.step} />}
                              {m.lead && <CheckBadge kind="lead" check={m.lead} />}
                              {m.facing && (
                                <span>Orientación: {FACING_LABEL[m.facing] ?? m.facing}</span>
                              )}
                            </div>
                          )}
                          {m.hand && <HandShapeLine hand={m.hand} />}
                          {m.issues.length > 0 && (
                            <ul className="list-disc pl-5 text-xs text-muted">
                              {m.issues.map((issue) => (
                                <li key={issue}>{issue}</li>
                              ))}
                            </ul>
                          )}
                          <CriteriaList criteria={criteriaForMovement(criteria, m.number)} />
                        </td>
                        <td className="py-2 pr-2 tabular-nums">
                          {m.score != null ? Math.round(m.score) : "—"}
                        </td>
                        <td className="py-2">
                          {m.time_s != null && available ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => seek(m.time_s)}
                              aria-label={`Ver movimiento ${m.number} en el video`}
                            >
                              <Play className="h-3.5 w-3.5" />
                              {formatClipTime(m.time_s)}
                            </Button>
                          ) : (
                            <span className="tabular-nums text-muted">
                              {formatClipTime(m.time_s)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : criteria.length > 0 ? (
              <CriteriaList criteria={criteria} />
            ) : (
              <p className="text-sm text-muted">Este intento no tiene criterios evaluados.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
