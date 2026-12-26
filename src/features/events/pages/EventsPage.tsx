import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Pencil, Plus, Send, Trash2, Users } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import Pagination from "@/components/common/Pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";

import { eventsApi } from "../api/eventsApi";
import AttendanceModal from "../components/AttendanceModal";
import { EventCard } from "../components/EventCard";
import EventFormModal from "../components/EventFormModal";
import { EventResponses } from "../components/EventResponses";
import type { ClubEvent } from "../types";

type When = "upcoming" | "past";

export default function EventsPage() {
  const { handleError } = useApiErrorHandler();
  const { showToast, confirm } = useFeedback();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === "administrator";

  const [when, setWhen] = useState<When>("upcoming");
  const [page, setPage] = useState(1);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ClubEvent | null>(null);
  const [attendance, setAttendance] = useState<ClubEvent | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    eventsApi
      .list({ when, page })
      .then((res) => {
        setEvents(res?.results ?? []);
        setCount(res?.count ?? 0);
      })
      .catch((err: unknown) => {
        setFailed(true);
        handleError(err);
      })
      .finally(() => setLoading(false));
  }, [when, page, handleError]);

  useEffect(() => {
    load();
  }, [load]);

  const closeAttendance = useCallback(() => setAttendance(null), []);

  const openForm = (event: ClubEvent | null) => {
    setEditing(event);
    setFormOpen(true);
  };

  const publish = async (event: ClubEvent) => {
    const ok = await confirm({
      title: "Publicar evento",
      description: `Deportistas y acudientes verán «${event.title}» y recibirán un aviso.`,
    });
    if (!ok) return;
    try {
      await eventsApi.setStatus(event.id, "published");
      showToast({ title: "Evento publicado", variant: "success" });
      load();
    } catch (err) {
      handleError(err);
    }
  };

  const remove = async (event: ClubEvent) => {
    const ok = await confirm({
      title: "Eliminar evento",
      description: `Se eliminará «${event.title}» con sus respuestas de asistencia.`,
    });
    if (!ok) return;
    try {
      await eventsApi.delete(event.id);
      showToast({ title: "Evento eliminado", variant: "success" });
      load();
    } catch (err) {
      handleError(err);
    }
  };

  const newButton = (
    <Button onClick={() => openForm(null)}>
      <Plus className="h-4 w-4" />
      Nuevo evento
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Comunicaciones"
        title="Eventos"
        description={
          isAdmin
            ? "Publica los eventos del club y consulta quién asistirá."
            : "Consulta los eventos del club y responde si habrá asistencia."
        }
        actions={isAdmin ? newButton : undefined}
      />

      <Tabs
        value={when}
        onValueChange={(v) => {
          setWhen(v as When);
          setPage(1);
        }}
      >
        <TabsList aria-label="Eventos por fecha">
          <TabsTrigger value="upcoming">Próximos</TabsTrigger>
          <TabsTrigger value="past">Pasados</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : failed ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="No pudimos cargar los eventos"
            description="Revisa tu conexión y vuelve a intentarlo."
            action={<Button onClick={load}>Reintentar</Button>}
          />
        </Card>
      ) : events.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title={when === "upcoming" ? "No hay eventos próximos" : "No hay eventos pasados"}
            description={
              when === "past"
                ? "Los eventos aparecerán aquí cuando terminen."
                : isAdmin
                  ? "Crea un evento y publícalo cuando esté listo."
                  : "Te avisaremos cuando el club publique uno."
            }
            action={isAdmin && when === "upcoming" ? newButton : undefined}
          />
        </Card>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event}>
              {isAdmin ? (
                <div className="space-y-3 border-t border-divider pt-4">
                  {event.counts && event.status === "published" && (
                    <dl className="grid grid-cols-3 gap-2 text-center">
                      {(
                        [
                          ["Asistirán", event.counts.yes],
                          ["No asistirán", event.counts.no],
                          ["Sin responder", event.counts.pending],
                        ] as const
                      ).map(([label, value]) => (
                        <div key={label} className="flex flex-col-reverse">
                          <dt className="text-xs text-muted">{label}</dt>
                          <dd className="font-display text-xl font-semibold tabular-nums text-text">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {event.status === "draft" ? (
                      <Button size="sm" onClick={() => void publish(event)}>
                        <Send className="h-4 w-4" />
                        Publicar
                      </Button>
                    ) : (
                      <Button size="sm" variant="tonal" onClick={() => setAttendance(event)}>
                        <Users className="h-4 w-4" />
                        Ver lista
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => openForm(event)}>
                      <Pencil className="h-4 w-4" />
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Eliminar ${event.title}`}
                      onClick={() => void remove(event)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : event.responses?.length > 0 ? (
                <EventResponses
                  event={event}
                  isParent={role === "parent"}
                  onChange={(updated) =>
                    setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)))
                  }
                />
              ) : null}
            </EventCard>
          ))}
        </div>
      )}

      <Pagination count={count} page={page} onPageChange={setPage} />

      {isAdmin && (
        <>
          <EventFormModal
            open={formOpen}
            onOpenChange={setFormOpen}
            event={editing}
            onSaved={load}
          />
          <AttendanceModal event={attendance} onClose={closeAttendance} />
        </>
      )}
    </div>
  );
}
