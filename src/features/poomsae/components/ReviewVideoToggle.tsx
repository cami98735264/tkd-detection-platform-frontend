import { useId } from "react";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

import { REVIEW_VIDEO_HELP, REVIEW_VIDEO_LABEL } from "../lib/reviewVideo";

interface Props {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}

/** Opt-in switch shown before recording: keep the video for the technical team. */
export default function ReviewVideoToggle({ checked, onCheckedChange, disabled }: Props) {
  const id = useId();
  const helpId = `${id}-help`;
  return (
    <div className="flex items-start gap-3 rounded-md border border-border p-3">
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-describedby={helpId}
        className="mt-0.5"
      />
      <div className="space-y-1">
        <Label htmlFor={id} className="cursor-pointer text-sm font-medium text-text">
          {REVIEW_VIDEO_LABEL}
        </Label>
        <p id={helpId} className="text-xs text-muted">
          {REVIEW_VIDEO_HELP}
        </p>
      </div>
    </div>
  );
}
