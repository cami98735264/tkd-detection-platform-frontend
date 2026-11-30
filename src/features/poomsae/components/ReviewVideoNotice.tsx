import { useState } from "react";
import { Trash2, Video } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";

import { poomsaeApi } from "../api/poomsaeApi";
import { formatDateTimeDay, isVideoAvailable } from "../lib/reviewVideo";
import type { PoomsaeAttempt } from "../types";

interface Props {
  attempt: PoomsaeAttempt;
  /** Called with the refreshed attempt after the video was deleted. */
  onDeleted: (attempt: PoomsaeAttempt) => void;
}

/** "Video guardado para revisión hasta …" + "Borrar video" (owner or admin). */
export default function ReviewVideoNotice({ attempt, onDeleted }: Props) {
  const user = useAuthStore((s) => s.user);
  const { confirm, showToast } = useFeedback();
  const { handleError } = useApiErrorHandler();
  const [deleting, setDeleting] = useState(false);

  if (!isVideoAvailable(attempt)) return null;
  const canDelete =
    user != null &&
    (user.role === "administrator" || (attempt.user != null && attempt.user === user.id));

  const remove = async () => {
    const ok = await confirm({
      title: "Borrar video",
      description:
        "¿Borrar el video guardado para revisión? El resultado del análisis se conserva. Esta acción no se puede deshacer.",
      variant: "warning",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await poomsaeApi.deleteAttemptVideo(attempt.id);
      const cleared: PoomsaeAttempt = {
        ...attempt,
        keep_video: false,
        video_available: false,
        video_expires_at: null,
      };
      const refreshed = await poomsaeApi.getAttempt(attempt.id).catch(() => null);
      onDeleted(refreshed && refreshed.id === attempt.id ? refreshed : cleared);
      showToast({ title: "Video borrado", variant: "success" });
    } catch (err) {
      handleError(err);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-sm">
      <p className="flex items-center gap-2 text-text">
        <Video className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        {attempt.video_expires_at
          ? `Video guardado para revisión hasta ${formatDateTimeDay(attempt.video_expires_at)}`
          : "Video guardado para revisión"}
      </p>
      {canDelete && (
        <Button variant="outline" size="sm" onClick={() => void remove()} disabled={deleting}>
          <Trash2 className="h-4 w-4" />
          Borrar video
        </Button>
      )}
    </div>
  );
}
