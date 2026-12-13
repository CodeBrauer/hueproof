import { Field } from "@/components/panel";
import { Segmented } from "@/components/segmented";
import { useT } from "@/i18n/context";
import type { ContrastMode } from "@/lib/color/contrast";

export function ContrastMethod({ mode, onChange }: { mode: ContrastMode; onChange: (mode: ContrastMode) => void }) {
  const t = useT();
  return (
    <Field label={t.contrast.method}>
      <Segmented
        label={t.contrast.method}
        value={mode}
        onChange={onChange}
        options={[
          { value: "wcag", label: "WCAG 2" },
          { value: "apca", label: "APCA" },
        ]}
      />
    </Field>
  );
}
