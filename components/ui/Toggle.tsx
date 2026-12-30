import { controlSizes, radiusScale, semanticColors, type ControlSize } from "@/lib/ui/tokens";

export interface ToggleOption<Value extends string = string> {
  value: Value;
  label: string;
  disabled?: boolean;
}

export default function Toggle<Value extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = "sm",
  className,
}: {
  value: Value;
  options: readonly ToggleOption<Value>[];
  onChange: (value: Value) => void;
  ariaLabel: string;
  size?: ControlSize;
  className?: string;
}) {
  return <div role="group" aria-label={ariaLabel} className={[
    "inline-flex max-w-full flex-wrap gap-1 border border-line bg-panel p-1",
    radiusScale.control,
    className,
  ].filter(Boolean).join(" ")}>
    {options.map((option) => {
      const active = option.value === value;
      return <button
        key={option.value}
        type="button"
        aria-pressed={active}
        disabled={option.disabled}
        onClick={() => onChange(option.value)}
        className={[
          "border border-transparent font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-default disabled:opacity-60",
          radiusScale.control,
          controlSizes[size],
          active
            ? `${semanticColors.primary.border} ${semanticColors.primary.background} ${semanticColors.primary.text}`
            : "text-mute hover:bg-card hover:text-ink",
        ].join(" ")}
      >{option.label}</button>;
    })}
  </div>;
}
