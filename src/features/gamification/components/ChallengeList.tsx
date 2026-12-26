import { Badge } from "@/components/ui/badge";
import { formatDateOnly } from "@/lib/dateOnly";

import { challengePercent, METRIC_LABEL } from "../lib/levels";
import type { ActiveChallenge } from "../types";
import { ProgressBar } from "./ProgressBar";

/** Active challenges of one athlete with their progress. */
export function ChallengeList({ challenges }: { challenges: ActiveChallenge[] }) {
  return challenges.length === 0 ? (
    <p className="text-sm text-muted">No hay retos activos en este momento.</p>
  ) : (
    <ul className="grid gap-4 sm:grid-cols-2">
      {challenges.map((c) => (
        <li key={c.id} className="space-y-2 rounded-lg border border-border p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium text-text">{c.title}</p>
            {c.completed ? (
              <Badge variant="success">Completado</Badge>
            ) : (
              <Badge variant="tonal">+{c.xp_reward} XP</Badge>
            )}
          </div>
          <p className="text-xs text-muted">
            {METRIC_LABEL[c.metric] ?? c.metric}: {c.value} / {c.target_value}
            {c.end_date ? ` · hasta ${formatDateOnly(c.end_date)}` : ""}
          </p>
          <ProgressBar
            percent={challengePercent(c.value, c.target_value)}
            label={`Progreso del reto ${c.title}`}
            barClassName={c.completed ? "bg-success" : undefined}
          />
        </li>
      ))}
    </ul>
  );
}
