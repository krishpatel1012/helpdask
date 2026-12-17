import { cn } from "cn";
import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { currentTheme, setTheme, type Theme } from "../lib/theme";

// Outlined button that switches between light and dark mode. Shows the mode it switches to
// (icon + "Dark mode" / "Light mode"; icon only on narrow phones) so it is easy to find in both.
// `className` restyles it, e.g. for the dark sidebar panel on phones.
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setThemeState] = useState<Theme>(currentTheme);
  const next: Theme = theme === "dark" ? "light" : "dark";

  function toggle() {
    setTheme(next);
    setThemeState(next);
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={cn("bg-card", className)}
    >
      {next === "dark" ? <Moon aria-hidden /> : <Sun aria-hidden />}
      <span className="hidden sm:inline">{next === "dark" ? "Dark mode" : "Light mode"}</span>
    </Button>
  );
}
