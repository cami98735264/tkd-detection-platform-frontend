import { afterEach, describe, expect, it, vi } from "vitest";

import { pickMimeType } from "./recordingMime";

describe("pickMimeType", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("prefers VP8 WebM over the browser default (AV1 on recent Chrome)", () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => true });
    expect(pickMimeType()).toBe("video/webm;codecs=vp8");
  });

  it("falls back to H.264 MP4 when WebM is not supported (Safari)", () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: (t: string) => t.startsWith("video/mp4") });
    expect(pickMimeType()).toBe("video/mp4;codecs=avc1");
  });

  it("defaults to video/webm without MediaRecorder", () => {
    vi.stubGlobal("MediaRecorder", undefined);
    expect(pickMimeType()).toBe("video/webm");
  });
});
