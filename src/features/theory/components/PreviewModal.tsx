import { useEffect, useState } from "react";

import FormModal from "@/components/common/FormModal";
import { Button } from "@/components/ui/button";

import type { AttemptQuestion, Question } from "../types";
import { QuestionView } from "./QuestionView";

interface Props {
  title: string;
  questions: Question[] | null;
  onClose: () => void;
}

/** The evaluation as the athlete sees it, with the answers one click away. */
export default function PreviewModal({ title, questions, onClose }: Props) {
  const [answers, setAnswers] = useState<Record<number, string[]>>({});
  const [showAnswers, setShowAnswers] = useState(false);

  useEffect(() => {
    setAnswers({});
    setShowAnswers(false);
  }, [questions]);

  const toView = (q: Question, index: number): AttemptQuestion => {
    const options = q.options.map((o, i) => ({
      id: `o${i}`,
      text: o.text,
      is_correct: o.is_correct,
    }));
    const chosen = answers[index] ?? [];
    const base = { id: index, type: q.type, text: q.text, image_url: q.image_url ?? null, options };
    if (!showAnswers) return base;
    const right = options.filter((o) => o.is_correct).map((o) => o.id);
    return {
      ...base,
      is_right: right.length === chosen.length && right.every((id) => chosen.includes(id)),
      explanation: q.explanation,
      source: q.source,
    };
  };

  return (
    <FormModal
      open={questions !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title || "Vista previa"}
      description="Así verá la evaluación el deportista. Aquí no se guarda ninguna respuesta."
    >
      <div className="space-y-8">
        {(questions ?? []).map((q, i) => (
          <QuestionView
            key={i}
            index={i}
            question={toView(q, i)}
            chosen={answers[i] ?? []}
            onChange={
              showAnswers ? undefined : (chosen) => setAnswers((a) => ({ ...a, [i]: chosen }))
            }
          />
        ))}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setShowAnswers((v) => !v)}>
            {showAnswers ? "Ocultar respuestas" : "Ver respuestas"}
          </Button>
          <Button onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </FormModal>
  );
}
