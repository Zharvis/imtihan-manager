import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AttemptTable } from "../../components/attempt-table.tsx";
import { TextField } from "../../components/fields.tsx";
import { Button } from "../../components/ui/button.tsx";
import { ListStatus, PageHeader } from "../../components/page.tsx";
import { attemptsCsv, downloadCsv } from "../../lib/csv.ts";
import { includesText } from "../../lib/format.ts";
import { useOrganization } from "../../lib/organization.ts";
import { attemptsQuery } from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/results/")({
  component: Results,
});

function Results() {
  const organization = useOrganization();
  const attempts = useQuery(attemptsQuery(organization.id, {}));
  const [search, setSearch] = useState("");
  const rows = attempts.data?.filter((attempt) =>
    includesText(
      `${attempt.studentName} ${attempt.className} ${attempt.examTitle}`,
      search,
    ),
  );

  return (
    <div data-wide className="flex flex-col gap-6">
      <PageHeader title="Sonuçlar">
        {rows && rows.length > 0 && (
          <Button onClick={() => downloadCsv("sonuclar.csv", attemptsCsv(rows))}>
            CSV indir
          </Button>
        )}
      </PageHeader>
      <TextField
        label="Öğrenci, sınıf ya da sınav ara"
        value={search}
        onValueChange={(value: string) => setSearch(value)}
        autoComplete="off"
      />
      <ListStatus
        query={{ ...attempts, data: rows }}
        empty={search ? "Eşleşen sonuç yok." : "Henüz sonuç yok."}
      />
      {rows && rows.length > 0 && <AttemptTable attempts={rows} />}
    </div>
  );
}
