// Events (apps.meetings). See docs/events-diplomas-theory-contract.md.

export type EventStatus = "draft" | "published";
export type EventAnswer = "yes" | "no";

/** One per athlete the current user can see. */
export interface EventResponse {
  athlete: number;
  athlete_name: string;
  answer: EventAnswer | null;
  answered_by_name: string | null;
  answered_at: string | null;
  can_answer: boolean;
}

export interface ClubEvent {
  id: number;
  title: string;
  description: string;
  date: string;
  time: string | null;
  status: EventStatus;
  has_image: boolean;
  image_url: string | null;
  is_past: boolean;
  responses: EventResponse[];
  /** Administrators only. */
  counts: { yes: number; no: number; pending: number } | null;
  updated_at: string;
}

export interface EventPayload {
  title: string;
  description: string;
  date: string;
  time: string;
  status?: EventStatus;
  image?: File | null;
  remove_image?: boolean;
}

export interface AttendanceRow {
  athlete: number;
  athlete_name: string;
  answered_by_name: string | null;
  answered_at: string | null;
}

export interface EventAttendance {
  yes: AttendanceRow[];
  no: AttendanceRow[];
  pending: AttendanceRow[];
}
