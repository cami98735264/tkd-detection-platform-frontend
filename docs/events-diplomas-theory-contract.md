# Eventos, diplomas anteriores y evaluaciones teóricas (contract, Dec 2026)

Shared contract between backend and frontend. User-facing text is Colombian
Spanish (tú). Errors use the standard envelope
`{"success": false, "error": {"code", "message", "fields"?}}`.
All paths are under `/api/v1/`. Lists are paginated unless noted.

## 1. Diplomas (`apps.promotions`)

### Permissions (`DiplomaPermission`)
| field | meaning |
|---|---|
| `can_view` (new, default true) | see the athlete's promotion/diploma records |
| `can_register` | upload: register a past diploma and replace its file while it is not approved |
| `can_download_generated` | download **every** diploma file, uploaded or generated (name kept for compatibility) |

- Granting register or download forces `can_view = true`. Existing grants get `can_view = true`.
- "View" covers the record (belt, date, number, status). File bytes always
  require the download permission: a file shown on screen can also be saved.
- A user always sees the records they uploaded, while still linked to the athlete.
- Administrators always have access. Users not linked to the athlete get 404.
- Linked user without the permission: 403 on detail and files; the list omits the record.

### `BeltPromotion`, new read-only fields
- `review_status`: `pending | approved | rejected`; `review_status_display`
- `review_reason: string`, `reviewed_by`, `reviewed_by_name`, `reviewed_at`
- `is_historical: boolean`: uploaded as a past diploma ("Diploma anterior")
- `promotion_year: number`
- `can_download_file: boolean`; `file_url` is null when it is false

Rules
- Created by a parent/athlete: `pending`, `is_historical = true`, file required.
- Created by an administrator: `approved`; `is_historical` is writable by administrators only.
- Editing or replacing the file of a rejected record sends it back to `pending`.
- Approved records can only be changed or deleted by an administrator.
- Uploading or approving never changes `athlete.belt_actual`.
- `promotion_date` cannot be in the future (America/Bogota) for non-administrators.
- `diploma_number` uses the promotion year. Numbers already issued never change.

### Endpoints
- `GET belt-promotions/?athlete_id=&year=&review_status=`
- `GET belt-promotions/years/?athlete_id=` -> `[2026, 2024]` (visible records, unpaginated)
- `POST belt-promotions/{id}/review/` (admin) `{"decision": "approve"|"reject", "reason": ""}`;
  `reason` is required to reject. Notifies `registered_by`
  (`diploma.approved` / `diploma.rejected`, resource `belt_promotion`).
- `POST belt-promotions/{id}/authorize/` (admin): unchanged, enables the generated
  diploma; requires `review_status = approved`.
- `GET belt-promotions/{id}/file/` and `/diploma/`: 403 without the download permission.

## 2. Events (`apps.meetings`)

The table stays `meetings`; the new API is `events/`. `meetings/` keeps its
shape until both deployments are live, and hides drafts from non-administrators.

### Event
`id, title, description, date, time, status (draft|published), status_display,
has_image, image_url, starts_at, is_past, can_answer_until_start, published_at,
responses[], counts (admin only), created_at, updated_at`

- `responses[]`: one per athlete of the requesting user:
  `{athlete, athlete_name, answer: "yes"|"no"|null, answered_by_name, answered_at, can_answer}`
- `counts`: `{yes, no, pending}` over active athletes.
- Date and time are Colombian local time. With no time, answers close at the end of that day.

### Endpoints
- `GET events/?when=upcoming|past&status=` (`status` for administrators)
- `POST events/`, `PATCH events/{id}/`, `DELETE events/{id}/` (admin), JSON or multipart.
  `image` (JPG/PNG/WebP, max 5 MB) and `remove_image=true`. `status` defaults to `draft`.
- `GET events/{id}/image/`: 404 for non-administrators when the event is a draft.
- `POST events/{id}/respond/` `{"athlete": 1, "answer": "yes"|"no"}` -> the event.
  Parent: linked children. Adult athlete: themselves. Minor or administrator: 403.
  400 once the event has started.
- `GET events/{id}/attendance/` (admin) -> `{counts, yes[], no[], pending[]}`
- The first publication notifies active athletes and guardians once
  (`event.published`, resource `event`).

## 3. Theory evaluations (`apps.theory`)

### Evaluation
`id, title, description, belt_min, belt_max, belt_min_name, belt_max_name,
difficulty (basic|intermediate|advanced), passing_score (70), max_attempts (3),
xp_reward (30), status (draft|published|archived), question_count`

Administrators also get `questions[]`:
`{id, order, type (single|multiple|true_false), text, explanation, source, has_image, image_url,
options: [{id, text, is_correct}]}`.

Athletes and parents get `access` instead, never the questions:
- `current`: athlete's belt within the range; `review`: above it; `locked`: below it.
- plus `attempts_used, attempts_left, best_score, passed, open_attempt`.

### Endpoints
- `GET|POST theory/evaluations/`, `GET|PATCH|DELETE theory/evaluations/{id}/` (write: admin).
  Filters: `status, belt, difficulty` (admin), `athlete_id` (parent/admin).
  Deleting an evaluation with attempts answers 400: archive it instead.
- `POST theory/evaluations/{id}/status/` (admin) `{"status"}`; publishing validates the questions.
- `POST|DELETE theory/questions/{id}/image/` (admin); `GET` for administrators and for
  athletes/parents with an attempt containing it or access to its evaluation.
- `POST theory/evaluations/{id}/attempts/` (athlete only): starts, or resumes the open attempt.
  403 when locked, 400 without attempts left, 400 `belt` when no belt is assigned.
- `POST theory/attempts/{id}/submit/` `{"answers": {"<question id>": ["<option id>"]}}`
- `GET theory/attempts/{id}/`: open -> questions without `is_correct`, explanation or source;
  finished -> `score, passed, xp_awarded`, the answers, correct options and explanations.
- `GET theory/results/?athlete_id=&belt=&evaluation=` (admin: all; others: their athletes)
- No belt: `GET theory/evaluations/` answers `{"results": [], "no_belt": true, "detail": "..."}`.

### Rules
- Attempts store a snapshot of the questions; later edits do not affect them.
- A question scores only when the chosen options match the correct ones exactly.
- Gamification: `XpEvent.source = "theory"`, once per evaluation and athlete;
  challenge metric `theory_passed` counts evaluations first passed in the window.
- `python manage.py seed_theory`: 13 draft evaluations with 10 questions each, idempotent
  by `seed_key`; it never overwrites an evaluation that already exists.
