import { ExternalLink } from "lucide-react";
import type { Reference } from "@/lib/references";

export function SourceLink({ reference }: { reference: Reference }) {
  return (
    <a
      href={reference.url}
      target="_blank"
      rel="noopener noreferrer"
      // Inline, so a long label wraps with the text around it instead of moving to a line of its own.
      className="underline underline-offset-2 hover:text-foreground"
    >
      {reference.label}
      <ExternalLink className="ml-1 inline size-3 align-baseline" aria-hidden="true" />
    </a>
  );
}
