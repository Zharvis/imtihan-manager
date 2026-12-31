import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState } from "react";
import { z } from "zod";
import { ArchiveFilter } from "../../../components/archive-filter.tsx";
import { ConfirmButton } from "../../../components/confirm-button.tsx";
import { ErrorMessage } from "../../../components/error-message.tsx";
import { FormDialog } from "../../../components/form-dialog.tsx";
import { ListStatus, Muted, PageHeader } from "../../../components/page.tsx";
import { PlaceActions } from "../../../components/place-actions.tsx";
import {
  PlaceSelect,
  QuestionBrowser,
} from "../../../components/question-browser.tsx";
import { AppLink } from "../../../components/ui/app-link.tsx";
import { Button, ButtonLink } from "../../../components/ui/button.tsx";
import { Checkbox } from "../../../components/ui/checkbox.tsx";
import { ChevronDownIcon } from "../../../components/ui/icons.tsx";
import {
  Menu,
  MenuContent,
  MenuLink,
  MenuTrigger,
} from "../../../components/ui/menu.tsx";
import { List, ListRow, RowActions } from "../../../components/ui/list.tsx";
import { Message } from "../../../components/ui/status.tsx";
import { api, request } from "../../../lib/api.ts";
import { useOrganization, useOrgMutation } from "../../../lib/organization.ts";
import {
  ALL,
  bankQuestion,
  bankSet,
  countText,
  placePath,
  questionsIn,
  searchQuestions,
  UNCATEGORIZED,
  type Place,
} from "../../../lib/places.ts";
import {
  placesQuery,
  questionSetsQuery,
  questionsQuery,
} from "../../../lib/queries.ts";

export const Route = createFileRoute("/_authed/_admin/questions/")({
  validateSearch: z.object({
    place: z
      .union([z.uuid(), z.literal(UNCATEGORIZED)])
      .optional()
      .catch(undefined),
    archived: z.boolean().optional().catch(undefined),
  }),
  component: Questions,
});

interface BankId {
  id: string;
  isSet: boolean;
}

function Questions() {
  const { place: placeFilter = ALL, archived = false } = Route.useSearch();
  const navigate = Route.useNavigate();
  const organization = useOrganization();
  const placesResult = useQuery(placesQuery(organization.id));
  const questions = useQuery(questionsQuery(organization.id, archived));
  const sets = useQuery(questionSetsQuery(organization.id, archived));
  const [search, setSearch] = useState("");
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const setArchived = useOrgMutation(
    ({ id, isSet, ...json }: BankId & { archived: boolean }) =>
      request<unknown>(
        isSet
          ? parseResponse(
              api["question-sets"][":id"].archived.$put({
                param: { id },
                json,
              }),
            )
          : parseResponse(
              api.questions[":id"].archived.$put({ param: { id }, json }),
            ),
      ),
  );
  const remove = useOrgMutation(({ id, isSet }: BankId) =>
    request(
      parseResponse(
        isSet
          ? api["question-sets"][":id"].$delete({ param: { id } })
          : api.questions[":id"].$delete({ param: { id } }),
      ),
    ),
  );

  const places = placesResult.data ?? [];
  const place = places.find(({ id }) => id === placeFilter);
  // A link can point at a place that has been deleted since.
  const filter = place || placeFilter === UNCATEGORIZED ? placeFilter : ALL;
  const isLoaded = questions.data && sets.data;
  const all = isLoaded
    ? [
        ...questions.data.map((question) => ({
          ...bankQuestion(question),
          length: null,
        })),
        ...sets.data.map((set) => ({
          ...bankSet(set),
          createdAt: set.createdAt,
        })),
      ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    : [];
  const shown = searchQuestions(questionsIn(all, places, filter), search);
  // Only what's on screen, so nothing is moved unseen.
  const selected = shown.filter(({ id }) => checked.has(id));
  const selectedSets = selected.filter(({ length }) => length !== null);
  const selectedText = countText(
    selected.length - selectedSets.length,
    selectedSets.length,
  );

  const setFilter = (next: string) =>
    navigate({
      search: (previous) => ({
        ...previous,
        place: next === ALL ? undefined : next,
      }),
    });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sorular">
        <Menu>
          <MenuTrigger>
            Liste yapıştır
            <ChevronDownIcon />
          </MenuTrigger>
          <MenuContent align="end">
            <MenuLink to="/questions/import" search={{ place: place?.id }}>
              Soru listesi yapıştır
            </MenuLink>
            <MenuLink to="/questions/sets/import" search={{ place: place?.id }}>
              Soru seti listesi yapıştır
            </MenuLink>
          </MenuContent>
        </Menu>
        <ButtonLink to="/questions/sets/new" search={{ place: place?.id }}>
          Soru seti ekle
        </ButtonLink>
        <ButtonLink
          variant="solid"
          to="/questions/new"
          search={{ place: place?.id }}
        >
          Soru ekle
        </ButtonLink>
      </PageHeader>
      <ErrorMessage
        error={placesResult.error ?? setArchived.error ?? remove.error}
      />
      {remove.data?.archived && (
        <Message status="info" role="status">
          {remove.variables?.isSet ? "Soru seti" : "Soru"} bir sınavda
          kullanıldığı için silinmedi, arşivlendi.
        </Message>
      )}
      <QuestionBrowser
        surface
        places={places}
        questions={all}
        filter={filter}
        onFilterChange={setFilter}
        search={search}
        onSearchChange={setSearch}
        filters={
          <ArchiveFilter
            archived={archived}
            onChange={(next) =>
              navigate({
                search: (previous) => ({
                  ...previous,
                  archived: next || undefined,
                }),
              })
            }
          />
        }
        treeActions={
          <PlaceActions places={places} place={place} onSelect={setFilter} />
        }
      >
        <ListStatus
          query={{
            error: questions.error ?? sets.error,
            isPending: !isLoaded,
            data: isLoaded && shown,
          }}
          empty={
            all.length > 0
              ? "Eşleşen soru yok."
              : archived
                ? "Arşivde soru yok."
                : "Henüz soru yok."
          }
        />
        {shown.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() =>
                  setChecked(
                    selected.length === shown.length
                      ? new Set()
                      : new Set(shown.map(({ id }) => id)),
                  )
                }
              >
                {selected.length === shown.length
                  ? "Seçimi kaldır"
                  : "Hepsini seç"}
              </Button>
              {selected.length > 0 && (
                <>
                  <MoveQuestions
                    places={places}
                    title={`${selectedText} taşınsın`}
                    ids={selected
                      .filter(({ length }) => length === null)
                      .map(({ id }) => id)}
                    setIds={selectedSets.map(({ id }) => id)}
                    onMoved={() => setChecked(new Set())}
                  />
                  <Muted>{selectedText} seçili</Muted>
                </>
              )}
            </div>
            <List surface label="Sorular">
              {shown.map(({ id, text, placeId, length }) => (
                <ListRow key={id}>
                  <Checkbox
                    aria-label={`Seç: ${text}`}
                    checked={checked.has(id)}
                    onCheckedChange={(next) => {
                      const ids = new Set(checked);
                      if (next === true) ids.add(id);
                      else ids.delete(id);
                      setChecked(ids);
                    }}
                  />
                  <span className="min-w-0 grow basis-44 wrap-anywhere">
                    <AppLink
                      variant="row"
                      {...(length === null
                        ? {
                            to: "/questions/$questionId",
                            params: { questionId: id },
                          }
                        : {
                            to: "/questions/sets/$setId",
                            params: { setId: id },
                          })}
                    >
                      <bdi>{text}</bdi>
                      <span className="sr-only"> (aç)</span>
                    </AppLink>{" "}
                    <Muted className="block text-xs">
                      {length !== null && `Soru seti · ${length} soru · `}
                      {placePath(places, placeId)}
                    </Muted>
                  </span>
                  <RowActions>
                    <Button
                      variant="quiet"
                      disabled={setArchived.isPending}
                      onClick={() =>
                        setArchived.mutate({
                          id,
                          isSet: length !== null,
                          archived: !archived,
                        })
                      }
                    >
                      {archived ? "Arşivden çıkar" : "Arşivle"}
                      <span className="sr-only"> {text}</span>
                    </Button>
                    {!archived && (
                      <ConfirmButton
                        variant="quiet"
                        title={
                          length === null
                            ? "Soru silinsin mi?"
                            : "Soru seti silinsin mi?"
                        }
                        description={
                          length === null
                            ? "Taslaklardan da çıkarılır. Oluşturulmuş bir sınavda kullanılan soru silinmez, arşivlenir."
                            : `İçindeki ${length} soru da silinir. Set taslaklardan da çıkarılır. Oluşturulmuş bir sınavda kullanılan set silinmez, arşivlenir.`
                        }
                        confirmLabel="Evet, sil"
                        disabled={remove.isPending}
                        onConfirm={() => remove.mutate({ id, isSet: length !== null })}
                      >
                        Sil<span className="sr-only"> {text}</span>
                      </ConfirmButton>
                    )}
                  </RowActions>
                </ListRow>
              ))}
            </List>
          </>
        )}
      </QuestionBrowser>
    </div>
  );
}

function MoveQuestions({
  places,
  title,
  ids,
  setIds,
  onMoved,
}: {
  places: Place[];
  title: string;
  ids: string[];
  setIds: string[];
  onMoved: () => void;
}) {
  const [placeId, setPlaceId] = useState<string | null>(null);
  return (
    <FormDialog
      trigger="Seçilenleri taşı"
      title={title}
      onSubmit={async () => {
        await request(
          parseResponse(api.questions.move.$post({ json: { ids, setIds, placeId } })),
        );
        onMoved();
      }}
    >
      <PlaceSelect places={places} value={placeId} onValueChange={setPlaceId} />
    </FormDialog>
  );
}
