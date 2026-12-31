import { useNavigate } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { api, request } from "../lib/api.ts";
import { notBlank } from "../lib/validation.ts";
import { TextField } from "./fields.tsx";
import { FormDialog } from "./form-dialog.tsx";
import type { ButtonVariant } from "./ui/styles.ts";

/** Starts a new draft from an exam, and opens it. */
export function CopyExamButton({
  exam,
  variant,
}: {
  exam: { id: string; title: string };
  variant?: ButtonVariant;
}) {
  const navigate = useNavigate();
  return (
    <FormDialog
      variant={variant}
      trigger={
        <>
          Çoğalt<span className="sr-only"> {exam.title}</span>
        </>
      }
      title="Bu sınavdan yeni taslak"
      onSubmit={async (data) => {
        const { id } = await request(
          parseResponse(
            api.exams[":id"].copy.$post({
              param: { id: exam.id },
              json: { title: String(data.get("title")) },
            }),
          ),
        );
        await navigate({ to: "/exams/$examId", params: { examId: id } });
      }}
    >
      <TextField
        label="Yeni sınavın adı"
        name="title"
        defaultValue={`${exam.title} (kopya)`}
        description="Sınıflar, bölümler, sorular ve puanlar kopyalanır. Sonuçlar kopyalanmaz."
        {...notBlank}
      />
    </FormDialog>
  );
}
