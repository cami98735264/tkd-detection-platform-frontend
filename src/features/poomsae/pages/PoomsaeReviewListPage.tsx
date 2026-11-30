import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Video } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import Pagination from "@/components/common/Pagination";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";
import { asList } from "@/lib/list";

import { poomsaeApi } from "../api/poomsaeApi";
import { attemptTarget, formatDateTime, MODE_LABEL } from "../lib/reviewVideo";
import type { PoomsaeAttempt } from "../types";

const PAGE_SIZE = 10;

/** /dashboard/poomsae-admin/revision — attempts with a kept review video. */
export default function PoomsaeReviewListPage() {
  const { handleError } = useApiErrorHandler();
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<PoomsaeAttempt[] | null>(null);
  const [count, setCount] = useState(0);

  const load = useCallback(
    (p: number) => {
      setRows(null);
      poomsaeApi
        .listAttempts({ hasVideo: true, page: p })
        .then((body) => {
          const list = asList<PoomsaeAttempt>(body);
          setRows(list);
          const total = (body as { count?: unknown } | null)?.count;
          setCount(typeof total === "number" ? total : list.length);
        })
        .catch((err) => {
          setRows([]);
          handleError(err);
        });
    },
    [handleError],
  );

  useEffect(() => {
    load(page);
  }, [load, page]);

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/dashboard/poomsae-admin">
            <ArrowLeft className="h-4 w-4" />
            Administración de poomsae
          </Link>
        </Button>
      </div>
      <PageHeader
        eyebrow="Administración"
        title="Revisión de videos"
        description="Intentos que los deportistas guardaron para revisión. Los videos se borran automáticamente al vencer."
      />

      {rows === null ? (
        <Skeleton className="h-48 w-full" />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Video}
            title="No hay videos para revisar"
            description="Cuando un deportista active «Guardar video para revisión», su intento aparecerá aquí."
          />
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Deportista</TableHead>
                <TableHead>Qué practicó</TableHead>
                <TableHead>Modo</TableHead>
                <TableHead className="text-right">Puntaje</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Vence</TableHead>
                <TableHead>
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{a.athlete_name || "—"}</TableCell>
                  <TableCell>{attemptTarget(a)}</TableCell>
                  <TableCell>{MODE_LABEL[a.mode] ?? a.mode}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {a.score != null ? Math.round(a.score) : "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(a.created_at)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(a.video_expires_at)}
                  </TableCell>
                  <TableCell>
                    <Button asChild size="sm" variant="outline">
                      <Link
                        to={`/dashboard/poomsae-admin/revision/${a.id}`}
                        aria-label={`Revisar intento ${a.id}`}
                      >
                        Revisar
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {count > PAGE_SIZE && (
        <Pagination count={count} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
      )}
    </div>
  );
}
