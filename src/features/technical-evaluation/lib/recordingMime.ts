/**
 * Recording format. Codecs are explicit: with a bare "video/webm" recent
 * Chrome picks AV1, which the analysis server's decoder can't read (every
 * AV1 clip failed with "no se detectó a la persona"). VP8/VP9 decode
 * everywhere; Safari falls back to MP4 (H.264).
 */
export const RECORDING_MIME_PREFERENCE = [
  "video/webm;codecs=vp8",
  "video/webm;codecs=vp9",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm",
];

export function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  if (typeof MediaRecorder.isTypeSupported !== "function") return "video/webm";
  return RECORDING_MIME_PREFERENCE.find((t) => MediaRecorder.isTypeSupported(t)) ?? "video/webm";
}
