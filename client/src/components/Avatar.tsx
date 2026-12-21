import { cn } from "cn";
import { useState } from "react";

type AvatarProps = { name: string; image?: string | null; className?: string };

// A user's photo in a circle, or the first letter of their name without one (or when it can't
// be loaded). Decorative: the name is always next to it. Set the size with `className`.
export function Avatar({ name, image, className }: AvatarProps) {
  // The address that failed, so a new photo is tried again.
  const [failed, setFailed] = useState<string | null>(null);

  return (
    <span
      aria-hidden
      className={cn(
        "grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-accent text-sm font-bold text-accent-foreground",
        className,
      )}
    >
      {image && image !== failed ? (
        <img
          src={image}
          alt=""
          className="size-full object-cover"
          onError={() => setFailed(image)}
        />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  );
}
