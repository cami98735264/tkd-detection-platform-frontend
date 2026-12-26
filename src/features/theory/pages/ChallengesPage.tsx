import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Medal, Users } from "lucide-react";

import { EmptyState } from "@/components/common/EmptyState";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AthletePicker } from "@/features/athletes/components/AthletePicker";
import { useAuthStore } from "@/features/auth/store/authStore";
import ChallengesPanel from "@/features/gamification/components/ChallengesPanel";
import { useBelts } from "@/features/promotions/hooks/useBelts";

import ActiveChallengesPanel from "../components/ActiveChallengesPanel";
import AthleteEvaluationsPanel from "../components/AthleteEvaluationsPanel";
import EvaluationsAdminPanel from "../components/EvaluationsAdminPanel";
import ResultsPanel from "../components/ResultsPanel";

const TABS = ["evaluaciones", "retos", "resultados"];

/** "Retos y evaluaciones": existing challenges plus theory evaluations. */
export default function ChallengesPage() {
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === "administrator";
  const isParent = role === "parent";
  const belts = useBelts();
  const [childId, setChildId] = useState<number | null>(null);
  // The tab lives in the address so "back" from an evaluation returns to it.
  const [params, setParams] = useSearchParams();
  const requested = params.get("seccion") ?? "";
  const tab = TABS.includes(requested) ? requested : TABS[0];
  const athleteId = isParent ? childId : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAdmin ? "Formación" : "Progreso"}
        title="Retos y evaluaciones"
        description={
          isAdmin
            ? "Crea retos y evaluaciones teóricas por cinturón, y consulta los resultados."
            : isParent
              ? "Sigue los retos y las evaluaciones teóricas de tus hijos."
              : "Pon a prueba lo que sabes y completa los retos del club."
        }
        actions={
          <Button asChild variant="outline">
            <Link to="/dashboard/clasificacion">
              <Medal className="h-4 w-4" />
              Clasificación
            </Link>
          </Button>
        }
      />

      {isParent && <AthletePicker className="sm:w-80" value={childId} onChange={setChildId} />}

      <Tabs value={tab} onValueChange={(v) => setParams({ seccion: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="evaluaciones">Evaluaciones</TabsTrigger>
          <TabsTrigger value="retos">Retos</TabsTrigger>
          <TabsTrigger value="resultados">Resultados</TabsTrigger>
        </TabsList>
        {isParent && childId == null ? (
          <Card className="mt-4">
            <EmptyState
              icon={Users}
              title="Sin deportistas vinculados"
              description="Cuando el club vincule a tus hijos verás aquí sus retos y evaluaciones."
            />
          </Card>
        ) : (
          <>
            <TabsContent value="evaluaciones" className="pt-4">
              {isAdmin ? (
                <EvaluationsAdminPanel belts={belts} />
              ) : (
                <AthleteEvaluationsPanel athleteId={athleteId} canAnswer={!isParent} />
              )}
            </TabsContent>
            <TabsContent value="retos" className="pt-4">
              {isAdmin ? <ChallengesPanel /> : <ActiveChallengesPanel athleteId={athleteId} />}
            </TabsContent>
            <TabsContent value="resultados" className="pt-4">
              <ResultsPanel belts={isAdmin ? belts : undefined} athleteId={athleteId} />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
