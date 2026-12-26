import { useEffect, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { gamificationApi } from "@/features/gamification/api/gamificationApi";
import { ChallengeList } from "@/features/gamification/components/ChallengeList";
import type { ActiveChallenge } from "@/features/gamification/types";
import { useApiErrorHandler } from "@/feedback/useApiErrorHandler";

/** Existing challenges with the progress of one athlete. */
export default function ActiveChallengesPanel({ athleteId }: { athleteId?: number | null }) {
  const { handleError } = useApiErrorHandler();
  const [challenges, setChallenges] = useState<ActiveChallenge[] | null>(null);

  useEffect(() => {
    let alive = true;
    setChallenges(null);
    gamificationApi
      .profile(athleteId)
      .then((p) => {
        if (alive) setChallenges(p.active_challenges);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setChallenges([]);
        handleError(err);
      });
    return () => {
      alive = false;
    };
  }, [athleteId, handleError]);

  return challenges ? (
    <ChallengeList challenges={challenges} />
  ) : (
    <Skeleton className="h-32 w-full" />
  );
}
