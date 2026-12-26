import type { ReactNode } from "react";
import { CalendarDays } from "lucide-react";

import { ProtectedImage } from "@/components/common/ProtectedImage";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

import { formatEventDate } from "../lib/eventDate";
import type { ClubEvent } from "../types";

export function EventCard({ event, children }: { event: ClubEvent; children?: ReactNode }) {
  return (
    <Card className="flex flex-col overflow-hidden">
      {event.image_url && (
        <ProtectedImage
          // The path never changes; the version reloads a replaced image.
          url={`${event.image_url}?v=${encodeURIComponent(event.updated_at)}`}
          alt={`Imagen de ${event.title}`}
          className="aspect-video w-full rounded-none object-cover"
        />
      )}
      <CardContent className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-lg font-semibold tracking-tight text-text">
            {event.title}
          </h2>
          {event.status === "draft" && <Badge variant="warning">Borrador</Badge>}
        </div>
        <p className="flex items-start gap-2 text-sm text-text">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          {formatEventDate(event.date, event.time)}
        </p>
        {event.description && (
          <p className="whitespace-pre-line break-words text-sm text-muted">{event.description}</p>
        )}
        {children && <div className="mt-auto pt-1">{children}</div>}
      </CardContent>
    </Card>
  );
}
