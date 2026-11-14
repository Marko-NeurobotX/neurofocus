import { ExternalLink } from "lucide-react";
import { getReference } from "@/domain/references";
import type { Messages } from "@/i18n";

export function ReferenceList({ ids, m }: { ids: string[]; m: Messages }) {
  return (
    <ol className="flex flex-col gap-3 text-sm">
      {ids.map((id) => {
        const r = getReference(id);
        return (
          <li key={id} className="leading-relaxed">
            <span className="text-ink">
              {r.authors} ({r.year}). {r.title}.
            </span>{" "}
            <span className="text-ink-muted italic">{r.journal}.</span>{" "}
            {r.doi ? (
              <a
                href={`https://doi.org/${r.doi}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent underline-offset-4 hover:underline"
              >
                {m.science.doi}: {r.doi}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            ) : (
              <span className="text-ink-muted">({m.science.noDoi})</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
