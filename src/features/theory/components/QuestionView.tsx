import { CheckCircle2, XCircle } from "lucide-react";

import { ProtectedImage } from "@/components/common/ProtectedImage";
import { cn } from "@/lib/utils";

import type { AttemptQuestion } from "../types";

interface Props {
  index: number;
  question: AttemptQuestion;
  chosen: string[];
  /** Omit to show the question read-only. */
  onChange?: (chosen: string[]) => void;
}

/** A source ends in its address when it has one: show the name as a link. */
function Source({ value }: { value: string }) {
  const match = /^(.*?):?\s*(https?:\/\/\S+)$/.exec(value);
  return (
    <p className="break-words text-xs text-muted">
      Fuente:{" "}
      {match ? (
        <a
          href={match[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-2"
        >
          {match[1] || match[2]}
        </a>
      ) : (
        value
      )}
    </p>
  );
}

/** One question: to answer, to preview, or graded with its explanation. */
export function QuestionView({ index, question, chosen, onChange }: Props) {
  const multiple = question.type === "multiple";
  const graded = question.is_right !== undefined;

  const toggle = (id: string) => {
    if (!onChange) return;
    if (!multiple) onChange([id]);
    else onChange(chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id]);
  };

  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="float-left mb-3 w-full font-medium text-text">
        {index + 1}. {question.text}
        {multiple && (
          <span className="block text-sm font-normal text-muted">Marca todas las correctas.</span>
        )}
      </legend>
      {question.image_url && (
        <ProtectedImage
          url={question.image_url}
          alt={`Imagen de la pregunta ${index + 1}`}
          className="clear-both max-h-72 min-h-32 w-full rounded-md object-contain"
        />
      )}
      <div className="clear-both space-y-2">
        {question.options.map((option) => {
          const selected = chosen.includes(option.id);
          const correct = option.is_correct === true;
          return (
            <label
              key={option.id}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-md border border-border px-3 py-2.5 text-sm text-text",
                onChange && "cursor-pointer hover:bg-surface-2",
                selected && !graded && "border-primary! bg-primary/5",
                graded && correct && "border-success! bg-success/10",
                graded && selected && !correct && "border-error! bg-error/10",
              )}
            >
              <input
                type={multiple ? "checkbox" : "radio"}
                name={`question-${question.id}`}
                checked={selected}
                disabled={!onChange}
                onChange={() => toggle(option.id)}
                className="h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1 break-words">{option.text}</span>
              {graded && correct && (
                <span className="shrink-0 text-xs font-medium text-success">Correcta</span>
              )}
              {graded && selected && !correct && (
                <span className="shrink-0 text-xs font-medium text-error">Tu respuesta</span>
              )}
            </label>
          );
        })}
      </div>
      {graded && (
        <div className="space-y-1 text-sm">
          <p
            className={cn(
              "flex items-center gap-1.5 font-medium",
              question.is_right ? "text-success" : "text-error",
            )}
          >
            {question.is_right ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            {question.is_right
              ? "Respuesta correcta"
              : chosen.length === 0
                ? "Sin responder"
                : "Respuesta incorrecta"}
          </p>
          {question.explanation && <p className="text-text">{question.explanation}</p>}
          {question.source && <Source value={question.source} />}
        </div>
      )}
    </fieldset>
  );
}
