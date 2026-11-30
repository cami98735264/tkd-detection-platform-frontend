import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/env", () => ({ config: { apiUrl: "", apiPrefix: "api/v1" } }));

import {
  asAttempt,
  attemptTarget,
  attemptVideoSrc,
  cameraViewLabel,
  criteriaForMovement,
  formatDateTime,
  formatDateTimeDay,
  formatNumber,
  formatRate,
  isVideoAvailable,
  normalizeAnalysisQuality,
  normalizeCameraView,
  normalizeCriteria,
} from "./reviewVideo";

afterEach(() => {
  vi.useRealTimers();
});

describe("reviewVideo lib", () => {
  it("builds the same-origin admin stream URL", () => {
    expect(attemptVideoSrc(7)).toBe("/api/v1/poomsae/attempts/7/video/");
  });

  it("normalises camera views", () => {
    expect(normalizeCameraView("side")).toBe("side");
    expect(normalizeCameraView("front")).toBe("front");
    expect(normalizeCameraView("top")).toBeNull();
    expect(normalizeCameraView(undefined)).toBeNull();
    expect(cameraViewLabel("side")).toBe("De lado (perfil) a la cámara");
    expect(cameraViewLabel("oblique")).toBe("En diagonal a la cámara");
    expect(cameraViewLabel(null)).toBe("—");
  });

  it("normalises analysis_quality defensively", () => {
    expect(normalizeAnalysisQuality(null)).toBeNull();
    expect(normalizeAnalysisQuality([1, 2])).toBeNull();
    const q = normalizeAnalysisQuality({
      version: 2,
      source: "video",
      detection_rate: 0.97,
      avg_landmarks: "30.4",
      fps: 29.8,
      view: "front",
      expected_view: "side",
      holds: [{ start_s: 1.2, end_s: 1.9 }, { start_s: null }, "x"],
      warnings: ["Se grabó de frente.", 3, ""],
      rejection: { code: "no_pose", message: "No se detectó a nadie." },
    });
    expect(q).toMatchObject({
      version: 2,
      source: "video",
      detection_rate: 0.97,
      avg_landmarks: 30.4,
      fps: 29.8,
      view: "front",
      expected_view: "side",
      holds: [{ start_s: 1.2, end_s: 1.9 }],
      warnings: ["Se grabó de frente."],
      rejection: { code: "no_pose", message: "No se detectó a nadie." },
      decoded_frames: null,
    });
    expect(normalizeAnalysisQuality({ view: "weird", rejection: {} })).toMatchObject({
      view: null,
      rejection: null,
      holds: [],
      warnings: [],
    });
  });

  it("knows when a video is available", () => {
    const now = new Date("2026-12-01T00:00:00Z");
    expect(isVideoAvailable(null)).toBe(false);
    expect(isVideoAvailable({ video_available: false, video_expires_at: null }, now)).toBe(false);
    expect(isVideoAvailable({ video_available: true, video_expires_at: null }, now)).toBe(true);
    expect(
      isVideoAvailable({ video_available: true, video_expires_at: "2026-12-30T00:00:00Z" }, now),
    ).toBe(true);
    expect(
      isVideoAvailable({ video_available: true, video_expires_at: "2026-11-30T00:00:00Z" }, now),
    ).toBe(false);
  });

  it("formats datetimes in Bogotá (es-CO)", () => {
    // 03:00 UTC is still the previous day (22:00) in Bogotá.
    expect(formatDateTimeDay("2026-12-30T03:00:00Z")).toBe("29/12/2026");
    expect(formatDateTime("2026-12-30T03:00:00Z")).toBe("29/12/2026 22:00");
    expect(formatDateTimeDay(null)).toBe("—");
    expect(formatDateTime("nope")).toBe("—");
  });

  it("groups criteria by movement number prefix", () => {
    const criteria = normalizeCriteria([
      { key: "1.ap_kubi.knee", label: "Rodilla", value: 100, expected: "90–120", passed: true },
      { key: "10.ap_kubi.knee", label: "Rodilla 10", value: "x", expected: null, passed: false },
      { key: "1.arae_makki.arm", value: 40, passed: "yes" },
      "garbage",
    ]);
    expect(criteria).toHaveLength(3);
    expect(criteria[2]).toMatchObject({ label: "1.arae_makki.arm", passed: false });
    expect(criteriaForMovement(criteria, 1).map((c) => c.key)).toEqual([
      "1.ap_kubi.knee",
      "1.arae_makki.arm",
    ]);
    expect(criteriaForMovement(criteria, 10)).toHaveLength(1);
    expect(normalizeCriteria({ results: [] })).toEqual([]);
  });

  it("formats rates, numbers, targets and validates attempt bodies", () => {
    expect(formatRate(0.973)).toBe("97 %");
    expect(formatRate(85)).toBe("85 %");
    expect(formatRate(null)).toBe("—");
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(30)).toBe("30");
    expect(attemptTarget({ mode: "full", poomsae_name: "Il Jang" })).toBe("Il Jang (completa)");
    expect(attemptTarget({ mode: "full" })).toBe("Forma completa");
    expect(
      attemptTarget({ mode: "segment", poomsae_name: "Il Jang", segment_name: "Inicio" }),
    ).toBe("Il Jang · Inicio");
    expect(attemptTarget({ mode: "segment" })).toBe("Segmento");
    expect(attemptTarget({ mode: "technique", technique_name: "Ap kubi" })).toBe("Ap kubi");
    expect(attemptTarget({ mode: "technique" })).toBe("Técnica");
    expect(asAttempt({ count: 0, results: [] })).toBeNull();
    expect(asAttempt({ id: 3, mode: "technique" })).toMatchObject({ id: 3 });
  });
});
