/**
 * 0.12.0-record.5 (record stream, second pass) — the dedup rows deferred in the first pass, consolidated. Each test is a
 * characterization: the frozen former copy (verbatim from the commit before the consolidation) against the one
 * implementation that replaced it. Where the markup is byte-identical the rendered result is identical by construction
 * (the same markup under the same stylesheet in every viewport, theme and direction); where it is not, the visual
 * rows also compare computed styles in Chromium (tests/visual-r5-record-dedup.test.tsx).
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { cn } from "../src/lib/cn";
import { Avatar, AvatarFallback, AvatarImage } from "../src/primitives/avatar";
import { initials } from "../src/record/format";

const html = (n: React.ReactElement) => renderToStaticMarkup(n);

describe("R5.dd — deferred dedup rows, consolidated", () => {
  it("R5.dd.4 UserAvatar: one implementation for ShareDialog, AssignDialog (h-6) and AssigneeGroup (h-7), same markup", async () => {
    const { UserAvatar } = await import("../src/record/UserAvatar");
    // frozen copy (ShareDialog.tsx:87 / AssignDialog.tsx:102 = h-6; AssigneeGroup.tsx:38 = h-7)
    const Old = ({ name, image, className, h }: { name: string; image?: string | null; className?: string; h: 6 | 7 }) => (
      <Avatar aria-hidden className={cn(h === 7 ? "h-7 w-7 text-[10px]" : "h-6 w-6 text-[10px]", className)}>
        {image ? <AvatarImage src={image} alt="" /> : null}
        <AvatarFallback>{initials(name)}</AvatarFallback>
      </Avatar>
    );
    for (const h of [6, 7] as const)
      for (const image of [undefined, null, "/files/a.png"])
        for (const className of [undefined, "h-5 w-5", "ring-2 ring-background", "h-5 w-5 shrink-0"])
          for (const name of ["Ada Lovelace", "سارة أحمد", "x"])
            expect(html(<UserAvatar name={name} image={image} className={className} {...(h === 7 ? { size: 7 as const } : {})} />)).toBe(html(<Old name={name} image={image} className={className} h={h} />));
  });
});
