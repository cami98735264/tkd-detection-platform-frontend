import { useEffect, useState, type FormEvent } from "react";

import FormModal from "@/components/common/FormModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { AthletePicker } from "@/features/athletes/components/AthletePicker";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";

import { promotionsApi } from "../api/promotionsApi";
import type { BeltOption, BeltPromotion } from "../types";
import { BeltSelect } from "./BeltSelect";
import { toDateOnly } from "@/lib/dateOnly";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  belts: BeltOption[];
  /**
   * Athletes the current user may register for (non-admin users with
   * `can_register`). When omitted, administrators search the roster.
   */
  athleteOptions?: { id: number; name: string }[];
  defaultAthleteId?: number | null;
  /** "Cargar diploma anterior": the file is required and the date starts empty. */
  historical?: boolean;
  onSaved: (promotion: BeltPromotion) => void;
}

const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
const MAX_BYTES = 5 * 1024 * 1024;

/** Registers a promotion made by the maestro, or a diploma from a previous year. */
export default function PromotionFormModal({
  open,
  onOpenChange,
  belts,
  athleteOptions,
  defaultAthleteId,
  historical = false,
  onSaved,
}: Props) {
  const { handleError } = useApiErrorHandler();
  const { showToast } = useFeedback();
  const [athleteId, setAthleteId] = useState<number | null>(null);
  const [fromBelt, setFromBelt] = useState<number | null>(null);
  const [toBelt, setToBelt] = useState<number | null>(null);
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const needsReview = athleteOptions !== undefined;

  useEffect(() => {
    if (!open) return;
    setAthleteId(defaultAthleteId ?? athleteOptions?.[0]?.id ?? null);
    setFromBelt(null);
    setToBelt(null);
    setDate(historical ? "" : toDateOnly(new Date()));
    setNotes("");
    setFile(null);
  }, [open, defaultAthleteId, athleteOptions, historical]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!athleteId || !toBelt || !date) {
      showToast({ title: "Completa deportista, cinturón y fecha", variant: "warning" });
      return;
    }
    if (historical && !file) {
      showToast({ title: "Adjunta el archivo del diploma", variant: "warning" });
      return;
    }
    if (file && file.size > MAX_BYTES) {
      showToast({ title: "El archivo supera 5 MB", variant: "warning" });
      return;
    }
    setSaving(true);
    try {
      const saved = await promotionsApi.createPromotion({
        athlete: athleteId,
        from_belt: fromBelt,
        to_belt: toBelt,
        promotion_date: date,
        notes,
        is_historical: historical && !needsReview,
        diploma_file: file,
      });
      showToast({
        title: historical ? "Diploma cargado" : "Ascenso registrado",
        description: needsReview ? "El maestro lo revisará y te avisaremos." : undefined,
        variant: "success",
      });
      onSaved(saved);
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
      title={historical ? "Cargar diploma anterior" : "Registrar ascenso y diploma"}
      description={
        historical
          ? "Sube un diploma de años pasados con la fecha en que se obtuvo. No cambia el cinturón actual."
          : "Registra un ascenso de cinturón y, si lo tienes, adjunta el diploma."
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {athleteOptions ? (
          <div className="space-y-1.5">
            <Label htmlFor="promo-athlete">Deportista</Label>
            <NativeSelect
              id="promo-athlete"
              value={athleteId ?? ""}
              onChange={(e) => setAthleteId(Number(e.target.value) || null)}
            >
              {athleteOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        ) : (
          <AthletePicker value={athleteId} onChange={setAthleteId} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="promo-from">Cinturón anterior</Label>
            <BeltSelect
              id="promo-from"
              value={fromBelt}
              onChange={setFromBelt}
              belts={belts}
              emptyLabel="Sin especificar"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="promo-to">Cinturón obtenido</Label>
            <BeltSelect
              id="promo-to"
              value={toBelt}
              onChange={setToBelt}
              belts={belts}
              emptyLabel="Seleccionar…"
              required
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="promo-date">Fecha del ascenso</Label>
          <Input
            id="promo-date"
            type="date"
            value={date}
            max={historical ? toDateOnly(new Date()) : undefined}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="promo-file">Archivo del diploma (PDF, JPG o PNG; máximo 5 MB)</Label>
          <Input
            id="promo-file"
            type="file"
            accept={ACCEPT}
            required={historical}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="promo-notes">Notas</Label>
          <Textarea id="promo-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando…" : historical ? "Cargar diploma" : "Registrar"}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}
