import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpenCheck, Lock, UserRound } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";

import { theoryApi, type AthleteEvaluations } from "../api/theoryApi";
import { beltRange, DIFFICULTY_LABEL, formatScore } from "../lib/evaluations";
import type { Access, AthleteEvaluation } from "../types";

interface Props {
  /** The child on screen for guardians; undefined for the athlete's own view. */
  athleteId?: number | null;
  /** Only the athlete answers; guardians just look. */
  canAnswer: boolean;
}

const SECTIONS: { access: Access; title: string }[] = [
  { access: "current", title: "De tu cinturón" },
  { access: "review", title: "Para repasar" },
  { access: "locked", title: "Próximos niveles" },
];

export default function AthleteEvaluationsPanel({ athleteId, canAnswer }: Props) {
  const navigate = useNavigate();
  const { handleError } = useApiErrorHandler();
  const [data, setData] = useState<AthleteEvaluations | null>(null);
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setFailed(false);
    theoryApi
      .listForAthlete(athleteId)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setFailed(true);
        handleError(err);
      });
    return () => {
      alive = false;
    };
  }, [athleteId, handleError]);

  const start = async (e: AthleteEvaluation) => {
    setStarting(e.id);
    try {
      const attempt = await theoryApi.start(e.id);
      navigate(`/dashboard/retos/intentos/${attempt.id}`);
    } catch (err) {
      handleError(err);
      setStarting(null);
    }
  };

  if (failed) {
    return (
      <Card>
        <EmptyState
          icon={BookOpenCheck}
          title="No pudimos cargar las evaluaciones"
          description="Revisa tu conexión y vuelve a abrir esta sección."
        />
      </Card>
    );
  }
  if (!data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-44 w-full" />
      </div>
    );
  }
  if (data.noBeltMessage !== null) {
    return (
      <Card>
        <EmptyState
          icon={UserRound}
          title="Falta registrar el cinturón"
          description={
            canAnswer
              ? data.noBeltMessage
              : "Habla con el maestro para que registre el cinturón del deportista."
          }
        />
      </Card>
    );
  }
  if (data.evaluations.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={BookOpenCheck}
          title="Aún no hay evaluaciones"
          description="Aparecerán aquí cuando el maestro las publique."
        />
      </Card>
    );
  }

  const status = (e: AthleteEvaluation) => {
    if (e.access === "locked") return `Se habilita en ${e.belt_min_name}.`;
    if (e.best_score != null) {
      return `Mejor resultado: ${formatScore(e.best_score)}. Intentos restantes: ${e.attempts_left}.`;
    }
    return `Apruebas con ${e.passing_score} %. Intentos disponibles: ${e.attempts_left}.`;
  };

  return (
    <div className="space-y-8">
      {SECTIONS.map(({ access, title }) => {
        const items = data.evaluations.filter((e) => e.access === access);
        if (items.length === 0) return null;
        return (
          <section key={access} className="space-y-3">
            <h2 className="font-display text-lg font-semibold tracking-tight text-text">
              {access === "current" && !canAnswer ? "De su cinturón" : title}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((e) => (
                <li key={e.id}>
                  <Card className={access === "locked" ? "h-full bg-surface-2" : "h-full"}>
                    <CardContent className="flex h-full flex-col gap-2 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-medium text-text">{e.title}</h3>
                        {access === "locked" ? (
                          <Lock className="h-4 w-4 shrink-0 text-muted" aria-label="Bloqueada" />
                        ) : (
                          e.passed && <Badge variant="success">Aprobada</Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted">
                        {beltRange(e)}. Dificultad {DIFFICULTY_LABEL[e.difficulty].toLowerCase()},{" "}
                        {e.question_count} preguntas
                        {!e.passed && e.xp_reward > 0 ? `, ${e.xp_reward} XP` : ""}.
                      </p>
                      {access !== "locked" && e.description && (
                        <p className="text-sm text-text">{e.description}</p>
                      )}
                      <p className="text-sm text-muted">{status(e)}</p>
                      {canAnswer &&
                        access !== "locked" &&
                        (e.open_attempt || e.attempts_left > 0) && (
                          <div className="mt-auto pt-2">
                            <Button
                              variant={e.passed ? "outline" : "default"}
                              disabled={starting !== null}
                              onClick={() => void start(e)}
                            >
                              {e.open_attempt
                                ? "Continuar"
                                : e.attempts_used > 0
                                  ? "Intentar de nuevo"
                                  : "Comenzar"}
                            </Button>
                          </div>
                        )}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
