import { Avatar, AvatarFallback, AvatarImage } from "../primitives/avatar";
import { cn } from "../lib/cn";
import { initials } from "./format";

/**
 * A user's small avatar: the image when there is one, else the initials. Decorative (aria-hidden): the name is always
 * written next to it or in its tooltip. One implementation for the share dialog, the assign dialog and the assignee group
 * (dedup row 4); `size` 6 (24 px, the dialogs and shared avatars) or 7 (28 px, the assignee group).
 */
export function UserAvatar({ name, image, className, size = 6 }: { name: string; image?: string | null; className?: string; size?: 6 | 7 }) {
  return (
    <Avatar aria-hidden className={cn(size === 7 ? "h-7 w-7 text-[10px]" : "h-6 w-6 text-[10px]", className)}>
      {image ? <AvatarImage src={image} alt="" /> : null}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
