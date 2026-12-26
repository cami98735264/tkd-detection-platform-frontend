import { useEffect, useState } from "react";

import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";

import { promotionsApi } from "../api/promotionsApi";

interface Props {
  athleteId?: number | null;
  value: number | null;
  onChange: (year: number | null) => void;
  /** Bumped after a save so a new year shows up. */
  reloadKey?: number;
  className?: string;
}

/** Promotion year, limited to the years that have records. */
export function YearFilter({ athleteId, value, onChange, reloadKey = 0, className }: Props) {
  const [years, setYears] = useState<number[]>([]);

  useEffect(() => {
    let alive = true;
    promotionsApi
      .promotionYears(athleteId)
      .then((list) => {
        if (alive) setYears(list);
      })
      .catch(() => {
        if (alive) setYears([]);
      });
    return () => {
      alive = false;
    };
  }, [athleteId, reloadKey]);

  // Keep the selected year listed even when this athlete has none, so the
  // filter in effect is always visible.
  const options = value != null && !years.includes(value) ? [value, ...years] : years;

  return (
    <div className={className}>
      <Label htmlFor="promotion-year" className="mb-1.5 block">
        Año
      </Label>
      <NativeSelect
        id="promotion-year"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">Todos</option>
        {options.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
