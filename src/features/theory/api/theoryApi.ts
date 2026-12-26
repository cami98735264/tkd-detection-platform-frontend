import { http } from "@/lib/http";
import { asList, toQuery } from "@/lib/list";
import type { PaginatedResponse } from "@/types/api";

import type {
  AdminEvaluation,
  AthleteEvaluation,
  Attempt,
  Difficulty,
  EvaluationPayload,
  EvaluationStatus,
  TheoryResult,
} from "../types";

const MULTIPART = { headers: { "Content-Type": "multipart/form-data" }, timeout: 60_000 };

export interface AthleteEvaluations {
  evaluations: AthleteEvaluation[];
  /** Set when the athlete has no belt: tells them to talk to the maestro. */
  noBeltMessage: string | null;
}

const withQuestions = <T extends { questions: unknown[] }>(d: T): T => ({
  ...d,
  questions: asList(d?.questions),
});

export const theoryApi = {
  listAdmin: (params: {
    status?: EvaluationStatus | "";
    belt?: number | null;
    difficulty?: Difficulty | "";
  }) =>
    http
      .get<unknown>(`/theory/evaluations/${toQuery({ ...params, page_size: 100 })}`)
      .then((d) => asList<AdminEvaluation>(d).map(withQuestions)),

  listForAthlete: (athleteId?: number | null): Promise<AthleteEvaluations> =>
    http
      .get<{ no_belt?: boolean; detail?: string }>(
        `/theory/evaluations/${toQuery({ athlete_id: athleteId, page_size: 100 })}`,
      )
      .then((d) => ({
        evaluations: asList<AthleteEvaluation>(d),
        noBeltMessage: d?.no_belt ? (d.detail ?? "") : null,
      })),

  get: (id: number) => http.get<AdminEvaluation>(`/theory/evaluations/${id}/`).then(withQuestions),

  create: (data: EvaluationPayload) =>
    http.post<AdminEvaluation>("/theory/evaluations/", data).then(withQuestions),

  update: (id: number, data: EvaluationPayload) =>
    http.patch<AdminEvaluation>(`/theory/evaluations/${id}/`, data).then(withQuestions),

  setStatus: (id: number, status: EvaluationStatus) =>
    http.post<AdminEvaluation>(`/theory/evaluations/${id}/status/`, { status }),

  delete: (id: number) => http.delete(`/theory/evaluations/${id}/`),

  uploadImage: (questionId: number, image: File) => {
    const fd = new FormData();
    fd.append("image", image);
    return http.post(`/theory/questions/${questionId}/image/`, fd, MULTIPART);
  },

  removeImage: (questionId: number) => http.delete(`/theory/questions/${questionId}/image/`),

  /** Starts an attempt, or resumes the open one. */
  start: (evaluationId: number) =>
    http.post<Attempt>(`/theory/evaluations/${evaluationId}/attempts/`, {}),

  attempt: (id: number) => http.get<Attempt>(`/theory/attempts/${id}/`).then(withQuestions),

  submit: (id: number, answers: Record<string, string[]>) =>
    http.post<Attempt>(`/theory/attempts/${id}/submit/`, { answers }).then(withQuestions),

  results: (params: {
    athleteId?: number | null;
    belt?: number | null;
    evaluation?: number | null;
    page?: number;
  }) =>
    http.get<PaginatedResponse<TheoryResult>>(
      `/theory/results/${toQuery({
        athlete_id: params.athleteId,
        belt: params.belt,
        evaluation: params.evaluation,
        page: params.page,
      })}`,
    ),
};
