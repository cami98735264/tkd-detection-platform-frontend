# Poomsae: review video, analysis quality and camera view (contract, Dec 2026)

Shared contract between backend and frontend for three Poomsae changes:
an opt-in review video, per-attempt analysis diagnostics, and the camera
view each technique needs. All user-facing text is Colombian Spanish (tú).

## 1. Attempt fields (`PoomsaeAttempt`, migration `0005_attempt_review_video`)

| field | type | notes |
|---|---|---|
| `keep_video` | bool, default `false` | athlete opted in to "Guardar video para revisión" |
| `video_expires_at` | datetime, null | set to `now + POOMSAE_REVIEW_VIDEO_DAYS` (setting, default 30) when `keep_video` |
| `analysis_quality` | JSON, null | diagnostics written by the analysis (see §3); null on legacy rows |

Data migration: existing rows that still have a `recording` get
`keep_video=true` and `video_expires_at = now + 30 days`, so admins can review
recordings uploaded before this change before they are purged.

## 2. API

### POST `/api/v1/poomsae/attempts/` (multipart, unchanged + 1 field)
- `keep_video`: `"true"`/`"false"` (also `1/0`, `on`); optional, default false.
- If `keep_video` is false, the recording is deleted from private storage as
  soon as the analysis finishes (completed **or** failed) and `recording` is
  cleared. If true, the recording stays until `video_expires_at`.

### Attempt serializer (list + detail), new read-only fields
- `keep_video: boolean`
- `video_available: boolean` — a stored recording exists and has not expired.
- `video_expires_at: string | null` (ISO datetime)
- `analysis_quality: object | null` (see §3)
- existing `has_recording` stays (true while any recording file is referenced).

### GET `/api/v1/poomsae/attempts/{id}/video/` — administrators only
- Streams the private recording with HTTP Range support (206), correct
  `Content-Type` (`video/webm` / `video/mp4`), `Cache-Control: private, no-store`.
- 404 `not_found` when there is no available video. 403 for non-admins.
- Same-origin URL for the frontend: `/api/v1/poomsae/attempts/{id}/video/`
  (CSP `media-src 'self'` already covers it, like the reference video).

### DELETE `/api/v1/poomsae/attempts/{id}/video/` — admin or the user who recorded it
- Deletes the file, clears `recording`, sets `keep_video=false`,
  `video_expires_at=null`. Returns 204. Idempotent (204 when already gone).

### GET `/api/v1/poomsae/attempts/?has_video=true`
- Filter: only attempts with `video_available`. Admin review list uses it.

### Retention
- Celery beat task `apps.poomsae.tasks.purge_expired_review_videos` (daily) and
  management command `purge_poomsae_videos` delete expired videos, and any
  non-kept recording of a finished attempt older than 1 day (safety net).

## 3. `analysis_quality` (written by `apps.poomsae.analysis`)

```json
{
  "version": 2,
  "source": "video" | "landmarks",
  "decoded_frames": 412,          // frames decoded from the video
  "pose_frames": 398,             // frames where the athlete was detected
  "detection_rate": 0.97,
  "avg_landmarks": 30.4,          // visible landmarks per detected frame (of 33)
  "fps": 29.8,                    // real rate from decoder timestamps
  "duration_s": 13.8,
  "container_fps": 1000.0,        // what the file claims (WebM says 1000)
  "full_body_rate": 0.93,         // share of pose frames with shoulders+hips+ankles visible
  "view": "front" | "side" | "oblique" | "unknown",   // dominant camera view of the athlete
  "expected_view": "front" | "side",
  "holds": [{"start_s": 1.2, "end_s": 1.9}],          // segment/full modes
  "warnings": ["Se grabó de frente; esta técnica se evalúa mejor de lado."],
  "rejection": null | {"code": "no_pose", "message": "…"}
}
```

`movement_results[*]` (segment/full) keep their shape; `time_s` is the key
frame time in the recording (seconds from the first decoded frame) and is what
the admin review player seeks to. New optional keys per movement:
`window_s: [start, end] | null` (hold window in the recording).

`criteria_results[*]` keep `{key, label, value, expected, passed, score, element}`;
for segment/full the key is `"{movement}.{technique_code}.{criterion}"`, so the
review UI groups criteria by movement number (prefix before the first dot).

## 4. Camera view per technique

`Technique.camera_view`: `"front"` | `"side"` (admin-editable through the
technique endpoints; seeded by the migration). Exposed on technique
serializers. Segments and poomsae expose a derived read-only `camera_view`
(segment: `"front"` unless every technique of it is `"side"`; full form: `"front"`).

Seed mapping:
- `side`: ap_seogi, ap_kubi, dwit_kubi, beom_seogi, kkoa_seogi, hakdari_seogi,
  ap_chagi, yeop_chagi, dollyo_chagi, pyojeok_chagi, ttwieo_ap_chagi, mureup_chigi
- `front`: every other technique (parallel stances, blocks, hand attacks, displacements).

Spanish labels: front = "De frente a la cámara", side = "De lado (perfil) a la cámara".

## 5. Implementation notes (backend)

- Cleanup after analysis: `apps.poomsae.tasks.analyze_poomsae_attempt_task`
  calls `apps.poomsae.retention.discard_unkept_video` in a `finally` (also when
  the analysis raises). Landmark-only attempts never keep a video (`keep_video`
  is forced to false without a recording).
- Retention: `apps.poomsae.retention.purge_expired_videos()` (shared by the task
  and `python manage.py purge_poomsae_videos`) returns `{"expired", "unkept"}`.
  Scheduled daily by `CELERY_BEAT_SCHEDULE`; docker-compose runs the worker with
  the embedded beat (`celery -A config worker -B -s /tmp/celerybeat-schedule`).
- Errors of the video endpoint use the standard JSON error envelope.
