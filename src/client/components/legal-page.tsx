import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { operatorQuery } from "../lib/queries.ts";
import { Muted, PageHeader, SectionTitle } from "./page.tsx";
import { AppLink } from "./ui/app-link.tsx";

/** A public page of text that anyone can read without signing in. */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex max-w-prose flex-col gap-6 p-4 sm:p-6">
      <PageHeader title={title} />
      <Muted>Son güncelleme: {updated}</Muted>
      {children}
      <nav aria-label="Diğer sayfalar" className="flex flex-wrap gap-4">
        <AppLink to="/login">Giriş sayfası</AppLink>
        <LegalLinks />
      </nav>
    </main>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  );
}

export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1 ps-5">{children}</ul>;
}

/** Who runs this server, from its OPERATOR_ variables. */
export function Operator() {
  const { data, isPending } = useQuery(operatorQuery);
  if (isPending) return <p>Yükleniyor…</p>;
  if (!data?.name && !data?.email) {
    return <p>Uygulamanın işletmecisine kurum yöneticiniz aracılığıyla ulaşabilirsiniz.</p>;
  }
  return (
    <p className="wrap-anywhere">
      Uygulamanın işletmecisi: {[data.name, data.email].filter(Boolean).join(", ")}
    </p>
  );
}

export function LegalLinks() {
  return (
    <>
      <AppLink to="/privacy">Gizlilik politikası</AppLink>
      <AppLink to="/terms">Kullanım koşulları</AppLink>
    </>
  );
}
