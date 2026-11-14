import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4">
      <h1 className="text-[2rem] font-semibold">Ova stranica ne postoji.</h1>
      <p className="text-ink-muted">Adresa je možda pogrešno unesena ili je stranica premještena.</p>
      <ButtonLink href="/dashboard" className="w-fit">
        Idi na početnu
      </ButtonLink>
    </main>
  );
}
