"use client";

import { ChevronDown, FlaskConical } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { CategoryMark } from "@/components/training/category-mark";
import { ReferenceList } from "@/components/training/journey/references";
import { PageHeader } from "@/components/ui/misc";
import { useMessages, usePreferences } from "@/data/hooks";
import { CATEGORIES, EXERCISE_META, exerciseHref } from "@/domain/exercises";
import { REFERENCES } from "@/domain/references";
import { getExerciseCopy } from "@/i18n";

export function ScienceScreen() {
  const m = useMessages();
  const { locale } = usePreferences();
  const s = m.science;

  // Open and reveal the exercise named in the URL hash (links from exercise screens).
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      if (el instanceof HTMLDetailsElement) {
        el.open = true;
        el.scrollIntoView({ block: "start" });
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);

  const roles = ["paradigm", "review", "critical", "measurement", "context"] as const;

  return (
    <div className="flex max-w-3xl flex-col gap-14">
      <PageHeader title={s.title} lead={s.lead} />

      <section aria-labelledby="principles" className="flex flex-col gap-5">
        <h2 id="principles" className="text-lg font-semibold">
          {s.principlesTitle}
        </h2>
        <dl className="flex flex-col divide-y divide-line border-y border-line">
          {s.principles.map((p) => (
            <div key={p.title} className="flex flex-col gap-1.5 py-5">
              <dt className="font-semibold">{p.title}</dt>
              <dd className="leading-relaxed text-ink-muted">{p.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold">{s.whyTitle}</h2>
          <p className="text-sm leading-relaxed text-ink-muted">{s.whyBody}</p>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="font-semibold">{s.frameworkTitle}</h2>
          <p className="text-sm leading-relaxed text-ink-muted">{s.frameworkBody}</p>
          <h2 className="mt-4 font-semibold">{s.colorTitle}</h2>
          <p className="text-sm leading-relaxed text-ink-muted">{s.colorBody}</p>
        </div>
      </section>

      {CATEGORIES.map((cat) => (
        <section key={cat} aria-labelledby={`sci-${cat}`} className="flex flex-col gap-3">
          <h2 id={`sci-${cat}`} className="flex items-center gap-2.5 text-lg font-semibold">
            <CategoryMark category={cat} className="size-3.5" />
            {m.training.categories[cat].title}
          </h2>
          <div className="flex flex-col divide-y divide-line border-y border-line">
            {EXERCISE_META.filter((e) => e.category === cat).map((e) => {
              const c = getExerciseCopy(locale, e.id);
              return (
                <details key={e.id} id={e.id} className="group scroll-mt-20 py-1">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 [&::-webkit-details-marker]:hidden">
                    <span className="flex flex-col gap-0.5">
                      <span className="font-semibold">{c.title}</span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                        <FlaskConical className="size-3.5" aria-hidden />
                        {m.training.evidence[e.evidence]}: {m.training.evidenceHelp[e.evidence]}
                      </span>
                    </span>
                    <ChevronDown className="size-5 shrink-0 text-ink-muted transition-transform duration-[var(--dur)] group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="flex flex-col gap-5 pb-6">
                    <dl className="flex flex-col gap-4">
                      {(["measures", "paradigm", "stimuli", "canTell", "cannotTell"] as const).map((k) => (
                        <div key={k} className="flex flex-col gap-1">
                          <dt className="text-sm font-semibold">{s[k]}</dt>
                          <dd className="leading-relaxed text-ink-muted">{c.science[k]}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex flex-col gap-2">
                      <h3 className="text-sm font-semibold">{s.references}</h3>
                      <ReferenceList ids={e.references} m={m} />
                    </div>
                    <Link href={exerciseHref(e.id)} className="w-fit text-sm font-medium text-accent underline-offset-4 hover:underline">
                      {s.toExercise}
                    </Link>
                  </div>
                </details>
              );
            })}
          </div>
        </section>
      ))}

      <section aria-labelledby="all-refs" className="flex flex-col gap-6">
        <h2 id="all-refs" className="text-lg font-semibold">
          {s.allReferences}
        </h2>
        {roles.map((role) => (
          <div key={role} className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-ink-muted">{s.roles[role]}</h3>
            <ReferenceList ids={REFERENCES.filter((r) => r.role === role).map((r) => r.id)} m={m} />
          </div>
        ))}
      </section>
    </div>
  );
}
