import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

import { FieldErrorText } from "@/components/common/FieldErrorText";
import { ProtectedImage } from "@/components/common/ProtectedImage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { IMAGE_ACCEPT } from "@/lib/imageFile";

import { defaultOptions, TYPE_LABEL } from "../lib/evaluations";
import type { Question, QuestionType } from "../types";

export interface EditableQuestion extends Question {
  /** Stable React key; new questions have no id yet. */
  key: string;
  file: File | null;
  removeImage: boolean;
}

interface Props {
  index: number;
  total: number;
  question: EditableQuestion;
  error: string | null;
  onChange: (changes: Partial<EditableQuestion>) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}

export function QuestionEditor({
  index,
  total,
  question: q,
  error,
  onChange,
  onMove,
  onRemove,
}: Props) {
  const id = (name: string) => `${q.key}-${name}`;
  const number = index + 1;

  const setType = (type: QuestionType) => {
    if (type === "true_false" || q.type === "true_false") {
      onChange({ type, options: defaultOptions(type) });
      return;
    }
    // From several correct answers to one: keep only the first.
    const first = q.options.findIndex((o) => o.is_correct);
    onChange({
      type,
      options:
        type === "single"
          ? q.options.map((o, i) => ({ ...o, is_correct: i === first }))
          : q.options,
    });
  };

  const setCorrect = (at: number, checked: boolean) =>
    onChange({
      options: q.options.map((o, i) =>
        q.type === "multiple"
          ? i === at
            ? { ...o, is_correct: checked }
            : o
          : { ...o, is_correct: i === at },
      ),
    });

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-text">Pregunta {number}</h3>
          <div className="flex">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={index === 0}
              aria-label={`Subir la pregunta ${number}`}
              onClick={() => onMove(-1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={index === total - 1}
              aria-label={`Bajar la pregunta ${number}`}
              onClick={() => onMove(1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Eliminar la pregunta ${number}`}
              onClick={onRemove}
            >
              <Trash2 />
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
          <div className="space-y-1.5">
            <Label htmlFor={id("text")}>Pregunta</Label>
            <Textarea
              id={id("text")}
              value={q.text}
              onChange={(e) => onChange({ text: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={id("type")}>Tipo</Label>
            <NativeSelect
              id={id("type")}
              value={q.type}
              onChange={(e) => setType(e.target.value as QuestionType)}
            >
              {Object.entries(TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-text">
            {q.type === "multiple"
              ? "Opciones: marca todas las correctas"
              : "Opciones: marca la correcta"}
          </legend>
          {q.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type={q.type === "multiple" ? "checkbox" : "radio"}
                name={id("correct")}
                checked={o.is_correct}
                onChange={(e) => setCorrect(i, e.target.checked)}
                aria-label={`La opción ${i + 1} es correcta`}
                className="mx-1 h-5 w-5 shrink-0 accent-primary"
              />
              <Input
                value={o.text}
                readOnly={q.type === "true_false"}
                aria-label={`Opción ${i + 1} de la pregunta ${number}`}
                onChange={(e) =>
                  onChange({
                    options: q.options.map((x, j) =>
                      j === i ? { ...x, text: e.target.value } : x,
                    ),
                  })
                }
              />
              {q.type !== "true_false" && q.options.length > 2 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Quitar la opción ${i + 1}`}
                  onClick={() => onChange({ options: q.options.filter((_, j) => j !== i) })}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}
          {q.type !== "true_false" && q.options.length < 8 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onChange({ options: [...q.options, { text: "", is_correct: false }] })}
            >
              <Plus />
              Agregar opción
            </Button>
          )}
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor={id("explanation")}>Explicación (opcional)</Label>
          <Textarea
            id={id("explanation")}
            value={q.explanation}
            onChange={(e) => onChange({ explanation: e.target.value })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={id("source")}>Fuente (opcional)</Label>
            <Input
              id={id("source")}
              value={q.source}
              maxLength={500}
              onChange={(e) => onChange({ source: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={id("image")}>Imagen (opcional; máximo 5 MB)</Label>
            {q.image_url && !q.file && !q.removeImage && (
              <div className="space-y-2">
                <ProtectedImage
                  url={q.image_url}
                  alt={`Imagen de la pregunta ${number}`}
                  className="h-32 w-full rounded-md object-contain"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onChange({ removeImage: true })}
                >
                  Quitar imagen
                </Button>
              </div>
            )}
            <Input
              id={id("image")}
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => onChange({ file: e.target.files?.[0] ?? null })}
            />
          </div>
        </div>
        {error && <FieldErrorText>{error}</FieldErrorText>}
      </CardContent>
    </Card>
  );
}
