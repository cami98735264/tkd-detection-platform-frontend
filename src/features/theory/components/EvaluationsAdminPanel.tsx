import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Archive, BookOpenCheck, Eye, FilePen, Pencil, Plus, Send, Trash2 } from "lucide-react";

import DataTable, { type Column, type RowAction } from "@/components/common/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { BeltSelect } from "@/features/promotions/components/BeltSelect";
import type { BeltOption } from "@/features/promotions/types";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { useFeedback } from "@/feedback/useFeedback";

import { theoryApi } from "../api/theoryApi";
import { beltRange, DIFFICULTY_LABEL, STATUS_LABEL } from "../lib/evaluations";
import type { AdminEvaluation, Difficulty, EvaluationStatus } from "../types";
import PreviewModal from "./PreviewModal";

const STATUS_VARIANT = {
  draft: "warning",
  published: "success",
  archived: "outline-muted",
} as const;

export default function EvaluationsAdminPanel({ belts }: { belts: BeltOption[] }) {
  const navigate = useNavigate();
  const { handleError } = useApiErrorHandler();
  const { showToast, confirm } = useFeedback();
  const [rows, setRows] = useState<AdminEvaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<EvaluationStatus | "">("");
  const [belt, setBelt] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [preview, setPreview] = useState<AdminEvaluation | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    theoryApi
      .listAdmin({ status, belt, difficulty })
      .then(setRows)
      .catch(handleError)
      .finally(() => setLoading(false));
  }, [status, belt, difficulty, handleError]);

  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = async (row: AdminEvaluation, next: EvaluationStatus) => {
    if (next === "published") {
      const ok = await confirm({
        title: "Publicar evaluación",
        description: `Los deportistas podrán presentar «${row.title}». Revisa antes las preguntas y sus fuentes.`,
      });
      if (!ok) return;
    }
    try {
      await theoryApi.setStatus(row.id, next);
      showToast({ title: `Estado: ${STATUS_LABEL[next].toLowerCase()}`, variant: "success" });
      load();
    } catch (err) {
      handleError(err);
    }
  };

  const remove = async (row: AdminEvaluation) => {
    const ok = await confirm({
      title: "Eliminar evaluación",
      description: `Se eliminará «${row.title}» con sus preguntas.`,
    });
    if (!ok) return;
    try {
      await theoryApi.delete(row.id);
      showToast({ title: "Evaluación eliminada", variant: "success" });
      load();
    } catch (err) {
      handleError(err);
    }
  };

  const columns: Column<AdminEvaluation>[] = [
    {
      key: "title",
      header: "Evaluación",
      render: (r) => <span className="font-medium text-text">{r.title}</span>,
    },
    { key: "belt", header: "Cinturón", render: beltRange },
    { key: "difficulty", header: "Dificultad", render: (r) => DIFFICULTY_LABEL[r.difficulty] },
    { key: "question_count", header: "Preguntas", align: "right" },
    {
      key: "status",
      header: "Estado",
      render: (r) => <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>,
    },
  ];

  const actions: RowAction<AdminEvaluation>[] = [
    {
      id: "publish",
      label: "Publicar",
      icon: Send,
      variant: "tonal",
      show: (r) => r.status !== "published",
      onClick: (r) => void changeStatus(r, "published"),
    },
    { id: "preview", label: "Vista previa", icon: Eye, variant: "ghost", onClick: setPreview },
    {
      id: "edit",
      label: "Editar",
      icon: Pencil,
      variant: "ghost",
      onClick: (r) => navigate(`/dashboard/retos/evaluaciones/${r.id}`),
    },
    {
      id: "draft",
      label: "Pasar a borrador",
      icon: FilePen,
      variant: "ghost",
      show: (r) => r.status !== "draft",
      onClick: (r) => void changeStatus(r, "draft"),
    },
    {
      id: "archive",
      label: "Archivar",
      icon: Archive,
      variant: "ghost",
      show: (r) => r.status === "published",
      onClick: (r) => void changeStatus(r, "archived"),
    },
    { id: "delete", label: "Eliminar", icon: Trash2, variant: "destructive", onClick: remove },
  ];

  const newButton = (
    <Button asChild>
      <Link to="/dashboard/retos/evaluaciones/nueva">
        <Plus className="h-4 w-4" />
        Nueva evaluación
      </Link>
    </Button>
  );
  const filtered = status !== "" || belt != null || difficulty !== "";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:flex lg:items-end">
        <div className="lg:w-44">
          <Label htmlFor="theory-status" className="mb-1.5 block">
            Estado
          </Label>
          <NativeSelect
            id="theory-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as EvaluationStatus | "")}
          >
            <option value="">Todos</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="lg:w-52">
          <Label htmlFor="theory-belt" className="mb-1.5 block">
            Cinturón
          </Label>
          <BeltSelect
            id="theory-belt"
            value={belt}
            onChange={setBelt}
            belts={belts}
            emptyLabel="Todos"
          />
        </div>
        <div className="lg:w-44">
          <Label htmlFor="theory-difficulty" className="mb-1.5 block">
            Dificultad
          </Label>
          <NativeSelect
            id="theory-difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty | "")}
          >
            <option value="">Todas</option>
            {Object.entries(DIFFICULTY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="sm:col-span-3 lg:ml-auto">{newButton}</div>
      </div>

      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        rowKey={(r) => r.id}
        rowActions={actions}
        mobileCard={(r) => (
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-text">{r.title}</p>
              <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>
            </div>
            <p className="text-xs text-muted">
              {beltRange(r)}, {DIFFICULTY_LABEL[r.difficulty].toLowerCase()}, {r.question_count}{" "}
              preguntas
            </p>
          </div>
        )}
        empty={{
          icon: BookOpenCheck,
          title: filtered ? "Ninguna evaluación con estos filtros" : "Sin evaluaciones teóricas",
          description: filtered
            ? "Cambia los filtros para ver otras."
            : "Crea la primera y publícala cuando esté lista.",
        }}
      />
      <PreviewModal
        title={preview?.title ?? ""}
        questions={preview?.questions ?? null}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}
