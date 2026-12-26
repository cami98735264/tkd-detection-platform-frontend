import { useEffect, useState } from "react";

import FormModal from "@/components/common/FormModal";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";

import { eventsApi } from "../api/eventsApi";
import type { ClubEvent, EventAttendance } from "../types";

const GROUPS = [
  { key: "yes", label: "Asistirán" },
  { key: "no", label: "No asistirán" },
  { key: "pending", label: "Sin responder" },
] as const;

export default function AttendanceModal({
  event,
  onClose,
}: {
  event: ClubEvent | null;
  onClose: () => void;
}) {
  const { handleError } = useApiErrorHandler();
  const [data, setData] = useState<EventAttendance | null>(null);
  const eventId = event?.id ?? null;

  useEffect(() => {
    if (eventId == null) return;
    let alive = true;
    setData(null);
    eventsApi
      .attendance(eventId)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        handleError(err);
        onClose();
      });
    return () => {
      alive = false;
    };
  }, [eventId, handleError, onClose]);

  return (
    <FormModal
      open={event !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Asistencia"
      description={event?.title}
    >
      {!data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="space-y-6">
          {GROUPS.map(({ key, label }) => (
            <section key={key}>
              <h3 className="text-sm font-semibold text-text">
                {label} ({data[key].length})
              </h3>
              {data[key].length === 0 ? (
                <p className="mt-1 text-sm text-muted">Nadie por ahora.</p>
              ) : (
                <ul className="mt-1 divide-y divide-divider">
                  {data[key].map((row) => (
                    <li key={row.athlete} className="py-2 text-sm">
                      <span className="text-text">{row.athlete_name}</span>
                      {row.answered_by_name && row.answered_by_name !== row.athlete_name && (
                        <span className="block text-xs text-muted">
                          Respondió {row.answered_by_name}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </FormModal>
  );
}
