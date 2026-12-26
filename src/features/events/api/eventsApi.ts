import { http } from "@/lib/http";
import { asList, toQuery } from "@/lib/list";
import type { PaginatedResponse } from "@/types/api";

import type {
  AttendanceRow,
  ClubEvent,
  EventAnswer,
  EventAttendance,
  EventPayload,
  EventStatus,
} from "../types";

// Images can take longer than the default 10 s on a phone connection.
const MULTIPART = { headers: { "Content-Type": "multipart/form-data" }, timeout: 60_000 };

export function eventFormData(data: EventPayload): FormData {
  const fd = new FormData();
  fd.append("title", data.title);
  fd.append("description", data.description);
  fd.append("date", data.date);
  fd.append("time", data.time);
  if (data.status) fd.append("status", data.status);
  if (data.image) fd.append("image", data.image);
  else if (data.remove_image) fd.append("remove_image", "true");
  return fd;
}

export const eventsApi = {
  list: (params: { when: "upcoming" | "past"; status?: EventStatus | ""; page?: number }) =>
    http.get<PaginatedResponse<ClubEvent>>(
      `/events/${toQuery({ when: params.when, status: params.status, page: params.page })}`,
    ),

  create: (data: EventPayload) => http.post<ClubEvent>("/events/", eventFormData(data), MULTIPART),

  update: (id: number, data: EventPayload) =>
    http.patch<ClubEvent>(`/events/${id}/`, eventFormData(data), MULTIPART),

  setStatus: (id: number, status: EventStatus) =>
    http.patch<ClubEvent>(`/events/${id}/`, { status }),

  delete: (id: number) => http.delete(`/events/${id}/`),

  respond: (id: number, athlete: number, answer: EventAnswer) =>
    http.post<ClubEvent>(`/events/${id}/respond/`, { athlete, answer }),

  attendance: (id: number): Promise<EventAttendance> =>
    http.get<Partial<EventAttendance>>(`/events/${id}/attendance/`).then((d) => ({
      yes: asList<AttendanceRow>(d?.yes),
      no: asList<AttendanceRow>(d?.no),
      pending: asList<AttendanceRow>(d?.pending),
    })),
};
