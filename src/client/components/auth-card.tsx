import type { ReactNode } from "react";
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
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center p-4">
      <Card className="flex flex-col gap-6 p-6">
        <PageHeader title={title} />
        {children}
      </Card>
    </main>
  );
}
