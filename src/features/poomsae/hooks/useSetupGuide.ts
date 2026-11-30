import { createElement, useCallback, useMemo, useState, type ReactNode } from "react";

import SetupGuide from "../components/SetupGuide";
import {
  guideTargetFor,
  isGuideAcknowledged,
  rememberGuideAcknowledged,
  type GuideSource,
  type SetupGuideTarget,
} from "../lib/setupGuide";
import type { AttemptMode } from "../types";

export const GUIDE_LOCKED_REASON =
  "Revisa la guía de preparación y pulsa «Ya estoy listo» para grabar.";

export interface SetupGuideCaptureProps {
  /** Rendered inside RecordingCapture's pre-recording card. */
  prelude: ReactNode;
  /** Non-null keeps the camera / shutter locked until the guide is acknowledged. */
  shutterLockedReason: string | null;
  framingTarget: { view: SetupGuideTarget["view"] };
}

/**
 * Setup guide state for one practice target (acknowledgement remembered per
 * target in sessionStorage). Spread the result into <RecordingCapture>.
 */
export function useSetupGuide(
  mode: AttemptMode,
  targetId: number,
  source?: GuideSource | null,
): SetupGuideCaptureProps {
  const target = useMemo(() => guideTargetFor(mode, targetId, source), [mode, targetId, source]);
  const [acknowledgedKey, setAcknowledgedKey] = useState<string | null>(() =>
    isGuideAcknowledged(target.key) ? target.key : null,
  );
  const acknowledged = acknowledgedKey === target.key || isGuideAcknowledged(target.key);

  const acknowledge = useCallback(() => {
    rememberGuideAcknowledged(target.key);
    setAcknowledgedKey(target.key);
  }, [target.key]);

  const view = target.view;
  const framingTarget = useMemo(() => ({ view }), [view]);

  return {
    prelude: createElement(SetupGuide, {
      key: target.key,
      target,
      acknowledged,
      onAcknowledge: acknowledge,
    }),
    shutterLockedReason: acknowledged ? null : GUIDE_LOCKED_REASON,
    framingTarget,
  };
}
