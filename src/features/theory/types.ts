// Theory evaluations (apps.theory). See docs/events-diplomas-theory-contract.md.

export type EvaluationStatus = "draft" | "published" | "archived";
export type Difficulty = "basic" | "intermediate" | "advanced";
export type QuestionType = "single" | "multiple" | "true_false";
export type Access = "current" | "review" | "locked";

export interface QuestionOption {
  id?: string;
  text: string;
  is_correct: boolean;
}

/** Administrator view of a question. */
export interface Question {
  id?: number;
  type: QuestionType;
  text: string;
  explanation: string;
  source: string;
  options: QuestionOption[];
  image_url?: string | null;
}

export interface EvaluationPayload {
  title: string;
  description: string;
  belt_min: number;
  belt_max: number;
  difficulty: Difficulty;
  passing_score: number;
  max_attempts: number;
  xp_reward: number;
  questions: Omit<Question, "image_url">[];
}

interface EvaluationBase {
  id: number;
  title: string;
  description: string;
  belt_min: number;
  belt_min_name: string;
  belt_max: number;
  belt_max_name: string;
  difficulty: Difficulty;
  passing_score: number;
  max_attempts: number;
  xp_reward: number;
  status: EvaluationStatus;
  question_count: number;
}

export interface AdminEvaluation extends EvaluationBase {
  questions: Question[];
}

/** What athletes and guardians receive: never the questions. */
export interface AthleteEvaluation extends EvaluationBase {
  access: Access;
  attempts_used: number;
  attempts_left: number;
  best_score: number | null;
  passed: boolean;
  open_attempt: number | null;
}

export interface AttemptQuestion {
  id: number;
  type: QuestionType;
  text: string;
  image_url: string | null;
  options: { id: string; text: string; is_correct?: boolean }[];
  /** The rest only comes once the attempt is finished. */
  chosen?: string[];
  is_right?: boolean;
  explanation?: string;
  source?: string;
}

export interface Attempt {
  id: number;
  title: string;
  athlete_name: string;
  number: number;
  passing_score: number;
  finished: boolean;
  questions: AttemptQuestion[];
  score?: number;
  passed?: boolean;
  xp_awarded?: number;
}

export interface TheoryResult {
  id: number;
  title: string;
  athlete_name: string;
  belt_name: string | null;
  number: number;
  score: number;
  passed: boolean;
  finished_at: string;
}
