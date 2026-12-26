import type { Difficulty, EvaluationStatus, Question, QuestionType } from "../types";

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  basic: "Básica",
  intermediate: "Intermedia",
  advanced: "Avanzada",
};

export const STATUS_LABEL: Record<EvaluationStatus, string> = {
  draft: "Borrador",
  published: "Publicada",
  archived: "Archivada",
};

export const TYPE_LABEL: Record<QuestionType, string> = {
  single: "Selección única",
  multiple: "Selección múltiple",
  true_false: "Verdadero o falso",
};

/** "10 KUP - Blanco", or both ends when the evaluation covers a range. */
export function beltRange(e: { belt_min_name: string; belt_max_name: string }): string {
  return e.belt_min_name === e.belt_max_name
    ? e.belt_min_name
    : `${e.belt_min_name} a ${e.belt_max_name}`;
}

export function formatScore(score: number): string {
  return `${Number(score.toFixed(1)).toLocaleString("es-CO")} %`;
}

export function defaultOptions(type: QuestionType): Question["options"] {
  return type === "true_false"
    ? [
        { text: "Verdadero", is_correct: true },
        { text: "Falso", is_correct: false },
      ]
    : [
        { text: "", is_correct: type === "single" },
        { text: "", is_correct: false },
      ];
}

/** Same rules the server applies; null when the question can be saved. */
export function questionError(q: Pick<Question, "type" | "text" | "options">): string | null {
  if (!q.text.trim()) return "Escribe la pregunta.";
  if (q.options.length < 2) return "Agrega al menos dos opciones.";
  const texts = q.options.map((o) => o.text.trim().toLowerCase());
  if (texts.some((t) => !t)) return "Todas las opciones deben tener texto.";
  if (new Set(texts).size !== texts.length) return "Hay opciones repetidas.";
  const correct = q.options.filter((o) => o.is_correct).length;
  if (q.type === "multiple") return correct > 0 ? null : "Marca al menos una opción correcta.";
  return correct === 1 ? null : "Marca exactamente una opción correcta.";
}
