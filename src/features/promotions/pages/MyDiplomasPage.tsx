import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, Download, FileClock, FileText, Lock } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import Pagination from "@/components/common/Pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AthletePicker } from "@/features/athletes/components/AthletePicker";
import { useAuthStore } from "@/features/auth/store/authStore";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { formatDateOnly } from "@/lib/dateOnly";
import { downloadFile } from "@/lib/download";

import { promotionsApi } from "../api/promotionsApi";
import PromotionFormModal from "../components/PromotionFormModal";
import { ReviewStatusBadge } from "../components/ReviewStatusBadge";
import { ScanUploadButton } from "../components/ScanUploadButton";
import { YearFilter } from "../components/YearFilter";
import { useBelts } from "../hooks/useBelts";
import type { BeltPromotion, MyDiplomaPermission } from "../types";

/** Sportsman ("Mis diplomas") and parent ("Diplomas de mis hijos") view. */
export default function MyDiplomasPage() {
  const role = useAuthStore((s) => s.user?.role);
  const isParent = role === "parent";
  const { handleError } = useApiErrorHandler();
  const belts = useBelts();

  const [athleteId, setAthleteId] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [saves, setSaves] = useState(0);
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [promotions, setPromotions] = useState<BeltPromotion[]>([]);
  const [perms, setPerms] = useState<MyDiplomaPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    promotionsApi
      .myPermissions()
      .then(setPerms)
      .catch(() => setPerms([]));
  }, []);

  const load = useCallback(() => {
    if (isParent && athleteId == null) {
      setPromotions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    promotionsApi
      .listPromotions({ athleteId: isParent ? athleteId : undefined, year, page })
      .then((res) => {
        setPromotions(res?.results ?? []);
        setCount(res?.count ?? 0);
      })
      .catch(handleError)
      .finally(() => setLoading(false));
  }, [isParent, athleteId, year, page, handleError]);

  useEffect(() => {
    load();
  }, [load]);

  // The permission that applies to what is on screen.
  const permission = useMemo(() => {
    if (isParent) return perms.find((p) => p.athlete === athleteId) ?? null;
    return perms[0] ?? null;
  }, [perms, isParent, athleteId]);
  const canRegister = !!permission?.can_register;
  const canDownload = !!permission?.can_download_generated;
  const registerOptions = useMemo(
    () => perms.filter((p) => p.can_register).map((p) => ({ id: p.athlete, name: p.athlete_name })),
    [perms],
  );

  const replace = (p: BeltPromotion) =>
    setPromotions((prev) => prev.map((r) => (r.id === p.id ? { ...r, ...p } : r)));

  const download = (url: string, name: string) =>
    downloadFile(url, name).catch((err: unknown) => handleError(err));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isParent ? "Acudiente" : "Mi progreso"}
        title={isParent ? "Diplomas de mis hijos" : "Mis diplomas"}
        description="Ascensos de cinturón registrados y sus diplomas digitales."
        actions={
          canRegister ? (
            <Button onClick={() => setModalOpen(true)}>
              <FileClock className="h-4 w-4" />
              Cargar diploma anterior
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        {isParent && (
          <AthletePicker
            className="sm:w-80"
            value={athleteId}
            onChange={(v) => {
              setAthleteId(v);
              setPage(1);
            }}
          />
        )}
        <YearFilter
          className="sm:w-36"
          athleteId={isParent ? athleteId : undefined}
          value={year}
          reloadKey={saves}
          onChange={(v) => {
            setYear(v);
            setPage(1);
          }}
        />
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : promotions.length === 0 ? (
        <Card>
          <EmptyState
            icon={Award}
            title={year ? `Sin diplomas de ${year}` : "Sin diplomas para mostrar"}
            description={
              year
                ? "Prueba con otro año."
                : permission
                  ? "Cuando se registre un ascenso de cinturón aparecerá aquí con su diploma."
                  : "Para ver los diplomas necesitas la autorización del maestro. Pídesela en el club."
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {promotions.map((p) => (
            <Card key={p.id} className="overflow-hidden">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted">
                      {p.from_belt_name ? `${p.from_belt_name} →` : "Ascenso a"}
                    </p>
                    <p className="font-display text-xl font-semibold text-text">{p.to_belt_name}</p>
                    <p className="text-sm text-muted">
                      {formatDateOnly(p.promotion_date)} ·{" "}
                      <span className="font-mono text-xs">{p.diploma_number}</span>
                    </p>
                    {isParent && <p className="text-xs text-faint">{p.athlete_name}</p>}
                  </div>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Award className="h-5 w-5" />
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ReviewStatusBadge status={p.review_status} />
                  {p.is_historical && (
                    <Badge variant="outline">Diploma anterior · {p.promotion_year}</Badge>
                  )}
                </div>
                {p.review_status === "rejected" && p.review_reason && (
                  <p className="rounded-md bg-error/10 p-3 text-sm text-text">
                    <span className="font-medium">Motivo:</span> {p.review_reason}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {p.can_download_diploma && p.diploma_url && (
                    <Button
                      size="sm"
                      onClick={() =>
                        void download(promotionsApi.diplomaUrl(p), `${p.diploma_number}.pdf`)
                      }
                    >
                      <Download className="h-4 w-4" />
                      Descargar diploma
                    </Button>
                  )}
                  {!canDownload && (p.has_file || p.diploma_authorized) && (
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                      <Lock className="h-3.5 w-3.5" />
                      La descarga del diploma requiere autorización del maestro.
                    </p>
                  )}
                  {p.can_download_file && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void download(
                          promotionsApi.scanUrl(p),
                          p.diploma_original_filename || `${p.diploma_number}-archivo`,
                        )
                      }
                    >
                      <FileText className="h-4 w-4" />
                      Descargar archivo
                    </Button>
                  )}
                  {p.can_edit && <ScanUploadButton promotion={p} onUploaded={replace} />}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Pagination count={count} page={page} onPageChange={setPage} />

      {canRegister && (
        <PromotionFormModal
          historical
          open={modalOpen}
          onOpenChange={setModalOpen}
          belts={belts}
          athleteOptions={registerOptions}
          defaultAthleteId={permission?.athlete ?? null}
          onSaved={() => {
            setSaves((n) => n + 1);
            load();
          }}
        />
      )}
    </div>
  );
}
