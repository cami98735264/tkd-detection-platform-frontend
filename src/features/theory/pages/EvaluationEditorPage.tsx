import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Eye, FileQuestion, Plus } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { BeltSelect } from "@/features/promotions/components/BeltSelect";
import { useBelts } from "@/features/promotions/hooks/useBelts";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";
import { imageFileError } from "@/lib/imageFile";

import { theoryApi } from "../api/theoryApi";
import PreviewModal from "../components/PreviewModal";
import { QuestionEditor, type EditableQuestion } from "../components/QuestionEditor";
import { defaultOptions, DIFFICULTY_LABEL, questionError } from "../lib/evaluations";
import type { AdminEvaluation, Difficulty, EvaluationStatus, Question } from "../types";

const LIST = "/dashboard/retos?seccion=evaluaciones";

const BLANK = {
  title: "",
  description: "",
  belt_min: null as number | null,
  belt_max: null as number | null,
  difficulty: "basic" as Difficulty,
  passing_score: 70,
  max_attempts: 3,
  xp_reward: 30,
};

let lastKey = 0;
const editable = (q: Question): EditableQuestion => ({
  ...q,
  key: `q${(lastKey += 1)}`,
  file: null,
  removeImage: false,
});

/** Create or edit a theory evaluation with its questions. */
export default function EvaluationEditorPage() {
  const { evaluationId } = useParams();
  const id = evaluationId ? Number(evaluationId) : null;
  const navigate = useNavigate();
  const belts = useBelts();
  const { handleError } = useApiErrorHandler();
  const { showToast, confirm } = useFeedback();

  const [form, setForm] = useState(BLANK);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [status, setStatus] = useState<EvaluationStatus>("draft");
  const [loading, setLoading] = useState(id !== null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [preview, setPreview] = useState<Question[] | null>(null);

  useEffect(() => {
    if (id === null) return;
    let alive = true;
    const fill = (e: AdminEvaluation) => {
      setForm({
        title: e.title ?? "",
        description: e.description ?? "",
        belt_min: e.belt_min ?? null,
        belt_max: e.belt_max === e.belt_min ? null : (e.belt_max ?? null),
        difficulty: e.difficulty ?? "basic",
        passing_score: e.passing_score ?? 70,
        max_attempts: e.max_attempts ?? 3,
        xp_reward: e.xp_reward ?? 30,
      });
      setStatus(e.status ?? "draft");
      setQuestions(e.questions.map(editable));
    };
    setLoading(true);
    theoryApi
      .get(id)
      .then((e) => {
        if (alive) fill(e);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setFailed(true);
        handleError(err);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id, handleError]);

  const set = <K extends keyof typeof BLANK>(key: K, value: (typeof BLANK)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const change = (key: string, changes: Partial<EditableQuestion>) =>
    setQuestions((list) => list.map((q) => (q.key === key ? { ...q, ...changes } : q)));

  const move = (index: number, step: -1 | 1) =>
    setQuestions((list) => {
      const next = [...list];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });

  const add = () =>
    setQuestions((list) => [
      ...list,
      editable({
        type: "single",
        text: "",
        explanation: "",
        source: "",
        options: [...defaultOptions("single"), { text: "", is_correct: false }],
      }),
    ]);

  const remove = async (q: EditableQuestion, index: number) => {
    const ok = await confirm({
      title: "Eliminar pregunta",
      description: `Se quitará la pregunta ${index + 1} al guardar.`,
    });
    if (ok) setQuestions((list) => list.filter((x) => x.key !== q.key));
  };

  const errorOf = (q: EditableQuestion) =>
    questionError(q) ?? (q.file ? imageFileError(q.file) : null);

  const grade = (beltId: number | null) => belts.find((b) => b.id === beltId)?.grado ?? 0;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const publish = button?.value === "publish";
    if (form.belt_min == null) return;
    if (form.belt_max != null && grade(form.belt_max) < grade(form.belt_min)) {
      showToast({
        title: "El cinturón final no puede ser inferior al inicial",
        variant: "warning",
      });
      return;
    }
    const invalid = questions.findIndex((q) => errorOf(q) !== null);
    if (invalid >= 0) {
      setShowErrors(true);
      showToast({
        title: `Revisa la pregunta ${invalid + 1}`,
        description: errorOf(questions[invalid]) ?? undefined,
        variant: "warning",
      });
      return;
    }
    if (questions.length === 0 && (publish || status === "published")) {
      showToast({ title: "Agrega al menos una pregunta", variant: "warning" });
      return;
    }

    setSaving(true);
    let savedId = id;
    try {
      const payload = {
        ...form,
        belt_min: form.belt_min,
        belt_max: form.belt_max ?? form.belt_min,
        questions: questions.map((q) => ({
          ...(q.id ? { id: q.id } : {}),
          type: q.type,
          text: q.text.trim(),
          explanation: q.explanation,
          source: q.source,
          options: q.options.map((o) => ({ text: o.text, is_correct: o.is_correct })),
        })),
      };
      const saved = id ? await theoryApi.update(id, payload) : await theoryApi.create(payload);
      savedId = saved.id;
      // The server answers in the order that was sent, so images match by position.
      for (const [i, q] of questions.entries()) {
        const questionId = saved.questions[i]?.id;
        if (!questionId) continue;
        if (q.file) await theoryApi.uploadImage(questionId, q.file);
        else if (q.removeImage && q.image_url) await theoryApi.removeImage(questionId);
      }
      if (publish) await theoryApi.setStatus(saved.id, "published");
      showToast({
        title: publish ? "Evaluación publicada" : "Evaluación guardada",
        variant: "success",
      });
      navigate(LIST);
    } catch (err) {
      handleError(err);
      // Already created: continue on its own page so a retry does not duplicate it.
      if (id === null && savedId !== null) {
        navigate(`/dashboard/retos/evaluaciones/${savedId}`, { replace: true });
      }
    } finally {
      setSaving(false);
    }
  };

  const back = (
    <Button asChild variant="outline">
      <Link to={LIST}>
        <ArrowLeft className="h-4 w-4" />
        Volver
      </Link>
    </Button>
  );

  if (failed) {
    return (
      <Card>
        <EmptyState icon={FileQuestion} title="No encontramos esta evaluación" action={back} />
      </Card>
    );
  }
  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const numberField = (
    key: "passing_score" | "max_attempts" | "xp_reward",
    label: string,
    min: number,
    max: number,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`evaluation-${key}`}>{label}</Label>
      <Input
        id={`evaluation-${key}`}
        type="number"
        min={min}
        max={max}
        value={form[key]}
        onChange={(e) => set(key, Number(e.target.value))}
        required
      />
    </div>
  );

  return (
    <form onSubmit={submit} className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Retos y evaluaciones"
        title={id ? "Editar evaluación" : "Nueva evaluación"}
        description={
          status === "published"
            ? "Está publicada: los cambios aplican a los próximos intentos. Los resultados anteriores no cambian."
            : "Los deportistas la verán cuando la publiques."
        }
        actions={back}
      />

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="evaluation-title">Título</Label>
            <Input
              id="evaluation-title"
              value={form.title}
              maxLength={160}
              onChange={(e) => set("title", e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="evaluation-description">Descripción</Label>
            <Textarea
              id="evaluation-description"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="evaluation-belt-min">Cinturón</Label>
              <BeltSelect
                id="evaluation-belt-min"
                value={form.belt_min}
                onChange={(v) => set("belt_min", v)}
                belts={belts}
                emptyLabel="Seleccionar…"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="evaluation-belt-max">Hasta (opcional)</Label>
              <BeltSelect
                id="evaluation-belt-max"
                value={form.belt_max}
                onChange={(v) => set("belt_max", v)}
                belts={belts}
                emptyLabel="Solo ese cinturón"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="evaluation-difficulty">Dificultad</Label>
              <NativeSelect
                id="evaluation-difficulty"
                value={form.difficulty}
                onChange={(e) => set("difficulty", e.target.value as Difficulty)}
              >
                {Object.entries(DIFFICULTY_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {numberField("passing_score", "Puntaje para aprobar (%)", 1, 100)}
            {numberField("max_attempts", "Intentos permitidos", 1, 50)}
            {numberField("xp_reward", "XP al aprobar", 0, 1000)}
          </div>
        </CardContent>
      </Card>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold tracking-tight text-text">
          Preguntas ({questions.length})
        </h2>
        {questions.map((q, i) => (
          <QuestionEditor
            key={q.key}
            index={i}
            total={questions.length}
            question={q}
            error={showErrors ? errorOf(q) : null}
            onChange={(changes) => change(q.key, changes)}
            onMove={(step) => move(i, step)}
            onRemove={() => void remove(q, i)}
          />
        ))}
        <Button type="button" variant="tonal" onClick={add}>
          <Plus className="h-4 w-4" />
          Agregar pregunta
        </Button>
      </section>

      <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-4">
        <Button
          type="button"
          variant="ghost"
          disabled={questions.length === 0}
          onClick={() =>
            setPreview(questions.map((q) => (q.removeImage ? { ...q, image_url: null } : q)))
          }
        >
          <Eye className="h-4 w-4" />
          Vista previa
        </Button>
        <Button
          type="submit"
          value="save"
          variant={status === "published" ? "default" : "outline"}
          disabled={saving}
        >
          {saving ? "Guardando…" : status === "draft" ? "Guardar borrador" : "Guardar cambios"}
        </Button>
        {status !== "published" && (
          <Button type="submit" value="publish" disabled={saving}>
            Guardar y publicar
          </Button>
        )}
      </div>

      <PreviewModal title={form.title} questions={preview} onClose={() => setPreview(null)} />
    </form>
  );
}
