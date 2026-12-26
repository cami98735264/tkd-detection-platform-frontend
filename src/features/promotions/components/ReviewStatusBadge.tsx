import { Badge } from "@/components/ui/badge";

import type { ReviewStatus } from "../types";

/** The maestro's decision on an uploaded diploma. */
export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  if (status === "pending") return <Badge variant="warning">Pendiente de revisión</Badge>;
  if (status === "rejected") return <Badge variant="destructive">Rechazado</Badge>;
  return <Badge variant="success">Aprobado</Badge>;
}
