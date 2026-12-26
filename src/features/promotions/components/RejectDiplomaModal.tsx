import { useEffect, useState, type FormEvent } from "react";

import FormModal from "@/components/common/FormModal";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import type { BeltPromotion } from "../types";

interface Props {
  promotion: BeltPromotion | null;
  onClose: () => void;
  onReject: (promotion: BeltPromotion, reason: string) => Promise<void>;
}

/** The reason is required: whoever uploaded the diploma receives it. */
export default function RejectDiplomaModal({ promotion, onClose, onReject }: Props) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (promotion) setReason("");
  }, [promotion]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!promotion || !reason.trim()) return;
    setSaving(true);
    try {
      await onReject(promotion, reason.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      open={promotion !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Rechazar diploma"
      description={
        promotion ? `${promotion.athlete_name}, ${promotion.to_belt_name ?? ""}` : undefined
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reject-reason">Motivo del rechazo</Label>
          <Textarea
            id="reject-reason"
            value={reason}
            maxLength={1000}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Por ejemplo: la foto no se lee, súbela de nuevo."
            required
          />
          <p className="text-xs text-muted">Quien cargó el diploma recibirá este mensaje.</p>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="destructive" disabled={saving || !reason.trim()}>
            {saving ? "Guardando…" : "Rechazar"}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}
