import { useCallback, useEffect, useRef, useState } from "react";

/** Which side of the device the camera points to. */
export type CameraFacing = "user" | "environment";

const FACING_STORAGE_KEY = "tkd.camera.facing";

function readStoredFacing(): CameraFacing {
  try {
    return window.localStorage.getItem(FACING_STORAGE_KEY) === "environment"
      ? "environment"
      : "user";
  } catch {
    return "user";
  }
}

function storeFacing(facing: CameraFacing) {
  try {
    window.localStorage.setItem(FACING_STORAGE_KEY, facing);
  } catch {
    // Private mode / storage disabled: the choice just isn't remembered.
  }
}

// Video-only: pose analysis never uses audio, and an audio track only bloats
// the uploaded recording (and triggers Opus-decode noise server side). Bound
// the resolution/frame rate so the upload stays small enough to complete over
// weak mobile uplinks. 30 fps: a kick's extension lasts ~0.1–0.2 s, and below
// ~20 fps the server can't time the impact (analysis v2 lowers its confidence
// and warns).
const BASE_VIDEO: MediaTrackConstraints = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 30, max: 30 },
};

function stopStream(s: MediaStream | null) {
  s?.getTracks().forEach((t) => t.stop());
}

async function listVideoInputIds(): Promise<string[]> {
  try {
    if (typeof navigator.mediaDevices?.enumerateDevices !== "function") return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "videoinput").map((d) => d.deviceId);
  } catch {
    return [];
  }
}

function settingsOf(s: MediaStream | null): MediaTrackSettings | undefined {
  return s?.getVideoTracks?.()[0]?.getSettings?.();
}

/** Facing reported by the browser for the live track, if any. */
function reportedFacing(s: MediaStream | null): CameraFacing | null {
  const f = settingsOf(s)?.facingMode;
  return f === "user" || f === "environment" ? f : null;
}

/**
 * Camera access for every module that records from the camera (kick
 * evaluation, Poomsae practice — both go through RecordingCapture).
 *
 * Lets the user pick the front ("user") or back ("environment") camera. The
 * choice is only offered when the device exposes more than one video input
 * (`canSwitchCamera`); cameras that don't report a facing mode (e.g. a laptop
 * with two webcams) fall back to switching to the other device. The last
 * choice is remembered in localStorage.
 */
export function useCameraAccess() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState(false);
  const [facing, setFacing] = useState<CameraFacing>(readStoredFacing);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [switching, setSwitching] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  const adopt = useCallback(async (s: MediaStream, requested: CameraFacing) => {
    streamRef.current = s;
    setStream(s);
    setHasPermission(true);
    setError(null);
    setFacing(reportedFacing(s) ?? requested);
    // The device list is only complete once camera permission was granted.
    setCanSwitchCamera((await listVideoInputIds()).length > 1);
  }, []);

  const requestCamera = useCallback(
    async (wanted?: CameraFacing) => {
      const target = wanted ?? facing;
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        stopStream(streamRef.current);
        const s = await navigator.mediaDevices.getUserMedia({
          video: { ...BASE_VIDEO, facingMode: { ideal: target } },
          audio: false,
        });
        await adopt(s, target);
      } catch {
        setError("No se pudo acceder a la cámara. Verifica los permisos.");
        setHasPermission(false);
      }
    },
    [facing, adopt],
  );

  /** Switch the live preview to the front or back camera. */
  const selectCamera = useCallback(
    async (target: CameraFacing) => {
      const current = streamRef.current;
      if (!current) {
        setFacing(target);
        storeFacing(target);
        return;
      }
      if (target === facing) return;
      setSwitching(true);
      const previousId = settingsOf(current)?.deviceId;
      // Phones can't keep two cameras open at once: release the current one.
      stopStream(current);
      try {
        let next: MediaStream | null = null;
        try {
          next = await navigator.mediaDevices.getUserMedia({
            video: { ...BASE_VIDEO, facingMode: { exact: target } },
            audio: false,
          });
        } catch {
          // Cameras without a facing mode (desktop webcams): use another device.
          const other = (await listVideoInputIds()).find((id) => id && id !== previousId);
          if (other) {
            next = await navigator.mediaDevices.getUserMedia({
              video: { ...BASE_VIDEO, deviceId: { exact: other } },
              audio: false,
            });
          }
        }
        if (!next) throw new Error("no-camera");
        await adopt(next, target);
        storeFacing(target);
      } catch {
        // Restore a working preview with the previous camera.
        try {
          const s = await navigator.mediaDevices.getUserMedia({
            video: previousId
              ? { ...BASE_VIDEO, deviceId: { exact: previousId } }
              : { ...BASE_VIDEO, facingMode: { ideal: facing } },
            audio: false,
          });
          streamRef.current = s;
          setStream(s);
        } catch {
          streamRef.current = null;
          setStream(null);
          setHasPermission(false);
        }
        setError(
          target === "environment"
            ? "No se pudo activar la cámara trasera en este dispositivo."
            : "No se pudo activar la cámara frontal en este dispositivo.",
        );
      } finally {
        setSwitching(false);
      }
    },
    [facing, adopt],
  );

  const stopCamera = useCallback(() => {
    stopStream(streamRef.current);
    streamRef.current = null;
    setStream(null);
  }, []);

  useEffect(() => {
    return () => {
      stopStream(stream);
    };
  }, [stream]);

  return {
    stream,
    error,
    hasPermission,
    requestCamera,
    stopCamera,
    facing,
    canSwitchCamera,
    switching,
    selectCamera,
  };
}
