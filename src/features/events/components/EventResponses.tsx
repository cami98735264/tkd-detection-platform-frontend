import { useState } from "react";
import { Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";

import { eventsApi } from "../api/eventsApi";
import type { ClubEvent, EventAnswer, EventResponse } from "../types";

const ANSWER_LABEL: Record<EventAnswer, string> = { yes: "Asistirá", no: "No asistirá" };

interface Props {
  event: ClubEvent;
  isParent: boolean;
  onChange: (event: ClubEvent) => void;
}

/** Answer per athlete: parents see one row for each child. */
export function EventResponses({ event, isParent, onChange }: Props) {
  const { handleError } = useApiErrorHandler();
  const { showToast } = useFeedback();
  const [saving, setSaving] = useState<number | null>(null);

  const respond = async (row: EventResponse, answer: EventAnswer) => {
    if (row.answer === answer) return;
    setSaving(row.athlete);
    try {
      onChange(await eventsApi.respond(event.id, row.athlete, answer));
      showToast({ title: "Respuesta guardada", variant: "success" });
    } catch (err) {
      handleError(err);
    } finally {
      setSaving(null);
    }
  };

  const readOnlyText = (row: EventResponse) => {
    if (row.answer) return ANSWER_LABEL[row.answer];
    if (event.is_past) return "Sin respuesta";
    return "Tu acudiente aún no ha respondido";
  };

  return (
    <ul className="space-y-3 border-t border-divider pt-4">
      {event.responses.map((row) => (
        <li key={row.athlete} className="space-y-2">
          {isParent && <p className="text-sm font-medium text-text">{row.athlete_name}</p>}
          {row.can_answer ? (
            <div
              role="group"
              aria-label={`Asistencia de ${row.athlete_name}`}
              className="grid grid-cols-2 gap-2"
            >
              <Button
                variant={row.answer === "yes" ? "default" : "outline"}
                aria-pressed={row.answer === "yes"}
                disabled={saving === row.athlete}
                onClick={() => void respond(row, "yes")}
              >
                <Check className="h-4 w-4" />
                Asistiré
              </Button>
              <Button
                variant="outline"
                className={row.answer === "no" ? "bg-text text-bg hover:bg-text/90" : undefined}
                aria-pressed={row.answer === "no"}
                disabled={saving === row.athlete}
                onClick={() => void respond(row, "no")}
              >
                <X className="h-4 w-4" />
                No asistiré
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted">
              {readOnlyText(row)}
              {row.answer && row.answered_by_name && ` (respondió ${row.answered_by_name})`}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
