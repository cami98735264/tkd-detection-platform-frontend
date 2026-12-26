import { useEffect, useState, type FormEvent } from "react";

import FormModal from "@/components/common/FormModal";
import { ProtectedImage } from "@/components/common/ProtectedImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";
import { IMAGE_ACCEPT, imageFileError } from "@/lib/imageFile";

import { eventsApi } from "../api/eventsApi";
import type { ClubEvent, EventStatus } from "../types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: ClubEvent | null;
  onSaved: () => void;
}

const BLANK = { title: "", description: "", date: "", time: "" };

export default function EventFormModal({ open, onOpenChange, event, onSaved }: Props) {
  const { handleError } = useApiErrorHandler();
  const { showToast } = useFeedback();
  const [form, setForm] = useState(BLANK);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const published = event?.status === "published";

  useEffect(() => {
    if (!open) return;
    setForm(
      event
        ? {
            title: event.title,
            description: event.description,
            date: event.date,
            time: event.time?.slice(0, 5) ?? "",
          }
        : BLANK,
    );
    setImage(null);
    setRemoveImage(false);
  }, [open, event]);

  const set = (key: keyof typeof BLANK, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // The button that was pressed decides between draft and published.
    const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const status: EventStatus = published || button?.value !== "draft" ? "published" : "draft";
    const error = image && imageFileError(image);
    if (error) {
      showToast({ title: error, variant: "warning" });
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, status, image, remove_image: removeImage };
      if (event) await eventsApi.update(event.id, payload);
      else await eventsApi.create(payload);
      showToast({
        title: published
          ? "Evento actualizado"
          : status === "draft"
            ? "Borrador guardado"
            : "Evento publicado",
        variant: "success",
      });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      handleError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={event ? "Editar evento" : "Nuevo evento"}
      description={
        published ? undefined : "Al publicarlo avisaremos una sola vez a deportistas y acudientes."
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="event-title">Título</Label>
          <Input
            id="event-title"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="event-description">Descripción</Label>
          <Textarea
            id="event-description"
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="event-date">Fecha</Label>
            <Input
              id="event-date"
              type="date"
              value={form.date}
              onChange={(e) => set("date", e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-time">Hora</Label>
            <Input
              id="event-time"
              type="time"
              value={form.time}
              onChange={(e) => set("time", e.target.value)}
              required
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="event-image">Imagen (opcional: JPG, PNG o WebP; máximo 5 MB)</Label>
          {event?.image_url && !image && !removeImage && (
            <div className="space-y-2">
              <ProtectedImage
                url={event.image_url}
                alt="Imagen actual del evento"
                className="aspect-video w-full rounded-md object-cover"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRemoveImage(true)}
              >
                Quitar imagen
              </Button>
            </div>
          )}
          <Input
            id="event-image"
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={(e) => setImage(e.target.files?.[0] ?? null)}
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          {!published && (
            <Button type="submit" value="draft" variant="outline" disabled={saving}>
              Guardar borrador
            </Button>
          )}
          <Button type="submit" value="published" disabled={saving}>
            {saving ? "Guardando…" : published ? "Guardar cambios" : "Publicar"}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}
