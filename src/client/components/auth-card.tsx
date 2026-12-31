import type { ReactNode } from "react";
import { LegalLinks } from "./legal-page.tsx";
import { PageHeader } from "./page.tsx";
import { Card } from "./ui/card.tsx";

export function AuthCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-4 p-4">
      <header className="text-center font-semibold">Imtihan Manager</header>
      <Card size="medium" className="flex flex-col gap-6">
        <PageHeader title={title} />
        {children}
      </Card>
      <footer className="flex flex-wrap justify-center gap-4 text-xs">
        <LegalLinks />
      </footer>
    </main>
  );
}
