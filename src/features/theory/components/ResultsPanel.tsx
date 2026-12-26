import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList, Eye } from "lucide-react";

import DataTable, { type Column } from "@/components/common/DataTable";
import Pagination from "@/components/common/Pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { AthletePicker } from "@/features/athletes/components/AthletePicker";
import { BeltSelect } from "@/features/promotions/components/BeltSelect";
import type { BeltOption } from "@/features/promotions/types";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";

import { theoryApi } from "../api/theoryApi";
import { formatScore } from "../lib/evaluations";
import type { TheoryResult } from "../types";

interface Props {
  /** Administrators filter by athlete, belt and evaluation. */
  belts?: BeltOption[];
  /** Fixed athlete (the child a guardian picked). */
  athleteId?: number | null;
}

export default function ResultsPanel({ belts, athleteId }: Props) {
  const isAdmin = belts !== undefined;
  const navigate = useNavigate();
  const { handleError } = useApiErrorHandler();
  const [picked, setPicked] = useState<number | null>(null);
  const [belt, setBelt] = useState<number | null>(null);
  const [evaluation, setEvaluation] = useState<number | null>(null);
  const [evaluations, setEvaluations] = useState<{ id: number; title: string }[]>([]);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<TheoryResult[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const athlete = isAdmin ? picked : athleteId;

  useEffect(() => {
    if (!isAdmin) return;
    theoryApi
      .listAdmin({})
      .then(setEvaluations)
      .catch(() => setEvaluations([]));
  }, [isAdmin]);

  useEffect(() => {
    setPage(1);
  }, [athlete, belt, evaluation]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    theoryApi
      .results({ athleteId: athlete, belt, evaluation, page })
      .then((res) => {
        if (!alive) return;
        setRows(res?.results ?? []);
        setCount(res?.count ?? 0);
      })
      .catch((err: unknown) => {
        if (alive) handleError(err);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [athlete, belt, evaluation, page, handleError]);

  const date = (r: TheoryResult) => new Date(r.finished_at).toLocaleDateString("es-CO");
  const outcome = (r: TheoryResult) => (
    <Badge variant={r.passed ? "success" : "outline-muted"} className="whitespace-nowrap">
      {r.passed ? "Aprobó" : "No aprobó"}
    </Badge>
  );

  const columns: Column<TheoryResult>[] = [
    ...(isAdmin
      ? ([
          {
            key: "athlete_name",
            header: "Deportista",
            render: (r) => <span className="font-medium text-text">{r.athlete_name}</span>,
          },
          { key: "belt_name", header: "Cinturón actual", render: (r) => r.belt_name ?? "—" },
        ] satisfies Column<TheoryResult>[])
      : []),
    { key: "title", header: "Evaluación" },
    { key: "number", header: "Intento", align: "right" },
    { key: "score", header: "Puntaje", align: "right", render: (r) => formatScore(r.score) },
    { key: "passed", header: "Resultado", render: outcome },
    { key: "finished_at", header: "Fecha", render: date },
  ];

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-2">
            <AthletePicker value={picked} onChange={setPicked} />
            {picked != null && (
              <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>
                Ver todos los deportistas
              </Button>
            )}
          </div>
          <div>
            <Label htmlFor="result-belt" className="mb-1.5 block">
              Cinturón actual
            </Label>
            <BeltSelect
              id="result-belt"
              value={belt}
              onChange={setBelt}
              belts={belts}
              emptyLabel="Todos"
            />
          </div>
          <div>
            <Label htmlFor="result-evaluation" className="mb-1.5 block">
              Evaluación
            </Label>
            <NativeSelect
              id="result-evaluation"
              value={evaluation ?? ""}
              onChange={(e) => setEvaluation(Number(e.target.value) || null)}
            >
              <option value="">Todas</option>
              {evaluations.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      )}
      <DataTable
        columns={columns}
        data={rows}
        loading={loading}
        rowKey={(r) => r.id}
        rowActions={[
          {
            id: "view",
            label: "Ver respuestas",
            icon: Eye,
            variant: "ghost",
            onClick: (r) => navigate(`/dashboard/retos/intentos/${r.id}`),
          },
        ]}
        mobileCard={(r) => (
          <div className="space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium text-text">{isAdmin ? r.athlete_name : r.title}</p>
              {outcome(r)}
            </div>
            {isAdmin && <p className="text-sm text-text">{r.title}</p>}
            <p className="text-xs text-muted">
              {formatScore(r.score)}, intento {r.number}, {date(r)}
            </p>
          </div>
        )}
        empty={{
          icon: ClipboardList,
          title: "Sin resultados",
          description: "Los intentos terminados aparecerán aquí.",
        }}
      />
      <Pagination count={count} page={page} onPageChange={setPage} />
    </div>
  );
}
