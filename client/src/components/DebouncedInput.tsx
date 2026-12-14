import { type ComponentProps, useEffect, useEffectEvent, useState } from "react";
import { Input } from "@/components/ui/input";

type DebouncedInputProps = Omit<ComponentProps<typeof Input>, "value" | "defaultValue" | "onChange"> & {
  // The value currently applied (e.g. from the URL). When it changes from outside, such as
  // a "Clear filters" button, the input shows it.
  value: string;
  // Called with the typed text once typing has paused for `delay` ms.
  onChange: (value: string) => void;
  delay?: number;
};

// A text input that reports changes after a pause, so typing a search sends one request
// instead of one per key press.
export function DebouncedInput({ value, onChange, delay = 300, ...props }: DebouncedInputProps) {
  const [text, setText] = useState(value);
  // The last `value` seen, and the last text this input sent.
  const [seenValue, setSeenValue] = useState(value);
  const [sentText, setSentText] = useState<string | null>(null);

  // Adjust state while rendering when `value` changes. Ignore our own sent text coming back,
  // so a slow update doesn't overwrite what the user typed since.
  if (value !== seenValue) {
    setSeenValue(value);
    if (value !== sentText) setText(value);
  }

  const commit = useEffectEvent((next: string) => {
    setSentText(next.trim());
    onChange(next);
  });

  useEffect(() => {
    if (text.trim() === value.trim()) return;
    const timer = setTimeout(() => commit(text), delay);
    return () => clearTimeout(timer);
  }, [text, value, delay]);

  return <Input {...props} value={text} onChange={(event) => setText(event.target.value)} />;
}
