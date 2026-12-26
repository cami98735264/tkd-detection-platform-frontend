import { useCallback, useEffect, useState } from "react";
import { Award, Check, Download, FileClock, FileText, Plus, Trash2, X } from "lucide-react";

import DataTable, { type Column, type RowAction } from "@/components/common/DataTable";
import Pagination from "@/components/common/Pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { AthletePicker } from "@/features/athletes/components/AthletePicker";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";
import { formatDateOnly } from "@/lib/dateOnly";
import { downloadFile } from "@/lib/download";

import { promotionsApi } from "../api/promotionsApi";
import type { BeltOption, BeltPromotion, ReviewStatus } from "../types";
import { ExamResultBadge } from "./ExamResultBadge";
import PromotionFormModal from "./PromotionFormModal";
import RejectDiplomaModal from "./RejectDiplomaModal";
import { ReviewStatusBadge } from "./ReviewStatusBadge";
import { ScanUploadButton } from "./ScanUploadButton";
import { YearFilter } from "./YearFilter";

interface Props {
  belts: BeltOption[];
  /** Bumped by the parent to force a reload (e.g. after an exam finalize). */
  reloadKey: number;
}

export default function PromotionsPanel({ belts, reloadKey }: Props) {
  const { handleError } = useApiErrorHandler();
  const { showToast, confirm } = useFeedback();
  const [athleteId, setAthleteId] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus | "">("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<BeltPromotion[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [historical, setHistorical] = useState(false);
  const [rejecting, setRejecting] = useState<BeltPromotion | null>(null);
  const [saves, setSaves] = useState(0);

  const load = useCallback(() => {
    setLoading(true);
    promotionsApi
      .listPromotions({ athleteId, year, reviewStatus, page })
      .then((res) => {
        setRows(res?.results ?? []);
        setCount(res?.count ?? 0);
      })
      .catch(handleError)
      .finally(() => setLoading(false));
  }, [athleteId, year, reviewStatus, page, handleError]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const replace = (p: BeltPromotion) =>
    setRows((prev) => prev.map((r) => (r.id === p.id ? { ...r, ...p } : r)));

  const openForm = (past: boolean) => {
    setHistorical(past);
    setModalOpen(true);
  };

  const review = async (p: BeltPromotion, decision: "approve" | "reject", reason = "") => {
    try {
      await promotionsApi.review(p.id, decision, reason);
      showToast({
        title: decision === "approve" ? "Diploma aprobado" : "Diploma rechazado",
        variant: "success",
      });
      setRejecting(null);
      load();
    } catch (err) {
      handleError(err);
    }
  };

  const toggleAuthorized = async (p: BeltPromotion, authorized: boolean) => {
    try {
      const updated = await promotionsApi.authorize(p.id, authorized);
      replace(updated ?? { ...p, diploma_authorized: authorized });
      showToast({
        title: authorized ? "Diploma autorizado" : "Autorización retirada",
        variant: "success",
      });
    } catch (err) {
      handleError(err);
    }
  };

  const download = (url: string, name: string) =>
    downloadFile(url, name).catch((err: unknown) => handleError(err));

  const remove = async (p: BeltPromotion) => {
    const ok = await confirm({
      title: "Eliminar ascenso",
      description: `¿Eliminar el registro ${p.diploma_number}?`,
    });
    if (!ok) return;
    try {
      await promotionsApi.deletePromotion(p.id);
      showToast({ title: "Ascenso eliminado", variant: "success" });
      setSaves((n) => n + 1);
      load();
    } catch (err) {
      handleError(err);
    }
  };

  const beltText = (r: BeltPromotion) =>
    r.from_belt_name ? `${r.from_belt_name} → ${r.to_belt_name}` : r.to_belt_name;

  const origin = (r: BeltPromotion) => {
    if (r.exam) return <ExamResultBadge result={r.exam_result ?? "approved"} />;
    if (r.is_historical) return <Badge variant="outline">Diploma anterior</Badge>;
    return <Badge variant="outline-muted">Manual</Badge>;
  };

  const generateSwitch = (r: BeltPromotion) => (
    <Switch
      checked={r.diploma_authorized}
      disabled={r.review_status !== "approved"}
      onCheckedChange={(v) => void toggleAuthorized(r, v)}
      aria-label={`Autorizar diploma ${r.diploma_number}`}
    />
  );

  // Few columns: the review buttons must stay on screen without scrolling.
  const columns: Column<BeltPromotion>[] = [
    {
      key: "athlete_name",
      header: "Deportista",
      render: (r) => (
        <div>
          <p className="font-medium text-text">{r.athlete_name}</p>
          <p className="text-sm text-muted">{beltText(r)}</p>
        </div>
      ),
    },
    {
      key: "promotion_date",
      header: "Ascenso",
      render: (r) => (
        <div>
          <p>{formatDateOnly(r.promotion_date)}</p>
          <p className="whitespace-nowrap font-mono text-xs text-muted">{r.diploma_number}</p>
        </div>
      ),
    },
    {
      key: "review_status",
      header: "Revisión",
      render: (r) => (
        <div className="flex flex-col items-start gap-1">
          <ReviewStatusBadge status={r.review_status} />
          {origin(r)}
        </div>
      ),
    },
    { key: "authorized", header: "Generar diploma", render: generateSwitch },
    {
      key: "scan",
      header: "Archivo",
      render: (r) => <ScanUploadButton promotion={r} onUploaded={replace} compact />,
    },
  ];

  const actions: RowAction<BeltPromotion>[] = [
    {
      id: "approve",
      label: "Aprobar",
      icon: Check,
      variant: "tonal",
      show: (r) => r.review_status === "pending",
      onClick: (r) => void review(r, "approve"),
    },
    {
      id: "reject",
      label: "Rechazar",
      icon: X,
      variant: "outline",
      show: (r) => r.review_status === "pending",
      onClick: setRejecting,
    },
    {
      id: "diploma",
      label: "Descargar diploma generado",
      icon: Award,
      variant: "tonal",
      show: (r) => r.diploma_authorized,
      onClick: (r) => void download(promotionsApi.diplomaUrl(r), `${r.diploma_number}.pdf`),
    },
    {
      id: "scan",
      label: "Descargar archivo",
      icon: FileText,
      variant: "outline",
      show: (r) => r.has_file,
      onClick: (r) =>
        void download(
          promotionsApi.scanUrl(r),
          r.diploma_original_filename || `${r.diploma_number}-archivo`,
        ),
    },
    { id: "delete", label: "Eliminar", icon: Trash2, variant: "destructive", onClick: remove },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <AthletePicker
          className="sm:w-72"
          value={athleteId}
          onChange={(v) => {
            setAthleteId(v);
            setPage(1);
          }}
          label="Filtrar por deportista"
        />
        <YearFilter
          className="sm:w-36"
          athleteId={athleteId}
          value={year}
          reloadKey={reloadKey + saves}
          onChange={(v) => {
            setYear(v);
            setPage(1);
          }}
        />
        <div className="sm:w-48">
          <Label htmlFor="promo-review" className="mb-1.5 block">
            Revisión
          </Label>
          <NativeSelect
            id="promo-review"
            value={reviewStatus}
            onChange={(e) => {
              setReviewStatus(e.target.value as ReviewStatus | "");
              setPage(1);
            }}
          >
            <option value="">Todos</option>
            <option value="pending">Pendientes de revisión</option>
            <option value="approved">Aprobados</option>
            <option value="rejected">Rechazados</option>
          </NativeSelect>
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          {athleteId != null && (
            <Button variant="outline" onClick={() => setAthleteId(null)}>
              Ver todos
            </Button>
          )}
          <Button variant="outline" onClick={() => openForm(true)}>
            <FileClock className="h-4 w-4" />
            Cargar diploma anterior
          </Button>
          <Button onClick={() => openForm(false)}>
            <Plus className="h-4 w-4" />
            Registrar ascenso
          </Button>
        </div>
      </div>
      <p className="flex items-start gap-2 text-xs text-muted">
        <Download className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        «Generar diploma» habilita el PDF del club. Requiere un examen aprobado o un diploma ya
        aprobado en la revisión.
      </p>
      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        rowKey={(r) => r.id}
        rowActions={actions}
        mobileCard={(r) => (
          <div className="space-y-3">
            <div>
              <p className="font-medium text-text">{r.athlete_name}</p>
              <p className="text-sm text-text">{beltText(r)}</p>
              <p className="text-xs text-muted">
                {formatDateOnly(r.promotion_date)},{" "}
                <span className="font-mono">{r.diploma_number}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ReviewStatusBadge status={r.review_status} />
              {origin(r)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-text">
                {generateSwitch(r)}
                Generar diploma
              </div>
              <ScanUploadButton promotion={r} onUploaded={replace} compact />
            </div>
          </div>
        )}
        empty={{
          icon: Award,
          title: "Sin ascensos registrados",
          description:
            "Los exámenes aprobados y los diplomas registrados manualmente aparecerán aquí.",
        }}
      />
      <Pagination count={count} page={page} onPageChange={setPage} />
      <PromotionFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        belts={belts}
        defaultAthleteId={athleteId}
        historical={historical}
        onSaved={() => {
          setSaves((n) => n + 1);
          load();
        }}
      />
      <RejectDiplomaModal
        promotion={rejecting}
        onClose={() => setRejecting(null)}
        onReject={(p, reason) => review(p, "reject", reason)}
      />
    </div>
  );
}
