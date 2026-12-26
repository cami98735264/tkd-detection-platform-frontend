import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, FileQuestion } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";

import { theoryApi } from "../api/theoryApi";
import { QuestionView } from "../components/QuestionView";
import { formatScore } from "../lib/evaluations";
import type { Attempt } from "../types";

type Answers = Record<string, string[]>;

// Unsent answers survive a reload: attempts are limited.
const draftKey = (id: number) => `tkd.theory.attempt.${id}`;

function readDraft(id: number): Answers {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(draftKey(id)) ?? "{}");
    return saved && typeof saved === "object" ? (saved as Answers) : {};
  } catch {
    return {};
  }
}

function writeDraft(id: number, answers: Answers | null) {
  try {
    if (answers) sessionStorage.setItem(draftKey(id), JSON.stringify(answers));
    else sessionStorage.removeItem(draftKey(id));
  } catch {
    // Storage unavailable (private mode): answers just stay in memory.
  }
}

/** Take an evaluation, then see the graded answers. */
export default function AttemptPage() {
  const attemptId = Number(useParams().attemptId);
  const role = useAuthStore((s) => s.user?.role);
  const isAthlete = role === "sportsman";
  const { handleError } = useApiErrorHandler();
  const { confirm } = useFeedback();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    setAttempt(null);
    setFailed(false);
    theoryApi
      .attempt(attemptId)
      .then((d) => {
        if (!alive) return;
        setAttempt(d);
        setAnswers(d.finished ? {} : readDraft(attemptId));
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setFailed(true);
        handleError(err);
      });
    return () => {
      alive = false;
    };
  }, [attemptId, handleError]);

  const back = (
    <Button asChild variant="outline">
      <Link to={`/dashboard/retos?seccion=${isAthlete ? "evaluaciones" : "resultados"}`}>
        <ArrowLeft className="h-4 w-4" />
        Volver
      </Link>
    </Button>
  );

  if (failed || (attempt && attempt.questions.length === 0)) {
    return (
      <Card>
        <EmptyState
          icon={FileQuestion}
          title="No encontramos esta evaluación"
          description="Vuelve a la lista e inténtalo de nuevo."
          action={back}
        />
      </Card>
    );
  }
  if (!attempt) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const total = attempt.questions.length;
  const answered = attempt.questions.filter((q) => (answers[q.id] ?? []).length > 0).length;
  const right = attempt.questions.filter((q) => q.is_right).length;

  const choose = (questionId: number, chosen: string[]) => {
    const next = { ...answers, [questionId]: chosen };
    setAnswers(next);
    writeDraft(attemptId, next);
  };

  const submit = async () => {
    const missing = total - answered;
    const ok = await confirm({
      title: "Terminar evaluación",
      description:
        missing > 0
          ? `Tienes ${missing} ${missing === 1 ? "pregunta" : "preguntas"} sin responder. Al terminar no podrás cambiar tus respuestas.`
          : "Al terminar no podrás cambiar tus respuestas.",
    });
    if (!ok) return;
    setSending(true);
    try {
      setAttempt(await theoryApi.submit(attemptId, answers));
      writeDraft(attemptId, null);
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (err) {
      handleError(err);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        eyebrow={isAthlete ? `Intento ${attempt.number}` : attempt.athlete_name}
        title={attempt.title}
        description={
          attempt.finished
            ? undefined
            : `Necesitas ${attempt.passing_score} % para aprobar. No hay límite de tiempo.`
        }
        actions={back}
      />

      {attempt.finished && attempt.score !== undefined && (
        <Card ref={resultRef} tabIndex={-1} className="focus-visible:outline-none">
          <CardContent className="flex flex-col gap-1 p-6">
            <p className="font-display text-4xl font-semibold tabular-nums text-text">
              {formatScore(attempt.score)}
            </p>
            <p className={attempt.passed ? "font-medium text-success" : "font-medium text-error"}>
              {attempt.passed ? "Aprobada" : "No aprobada"}
            </p>
            <p className="text-sm text-muted">
              {right} de {total} correctas. Se aprueba con {attempt.passing_score} %.
              {attempt.xp_awarded ? ` Sumaste ${attempt.xp_awarded} XP.` : ""}
            </p>
          </CardContent>
        </Card>
      )}

      {!attempt.finished && !isAthlete ? (
        <Card>
          <EmptyState
            icon={FileQuestion}
            title="Evaluación en curso"
            description={`Verás el resultado cuando ${attempt.athlete_name} la termine.`}
          />
        </Card>
      ) : (
        attempt.questions.map((q, i) => (
          <Card key={q.id}>
            <CardContent className="p-5">
              <QuestionView
                index={i}
                question={q}
                chosen={attempt.finished ? (q.chosen ?? []) : (answers[q.id] ?? [])}
                onChange={attempt.finished ? undefined : (chosen) => choose(q.id, chosen)}
              />
            </CardContent>
          </Card>
        ))
      )}

      {!attempt.finished && isAthlete && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted" aria-live="polite">
            Respondiste {answered} de {total}.
          </p>
          <Button size="lg" onClick={() => void submit()} disabled={sending}>
            {sending ? "Calificando…" : "Terminar evaluación"}
          </Button>
        </div>
      )}
    </div>
  );
}
