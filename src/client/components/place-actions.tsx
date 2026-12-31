import { parseResponse } from "hono/client";
import { PLACE_LEVELS, type PlaceLevel } from "../../shared/schemas/place.ts";
import { api, request } from "../lib/api.ts";
import { PLACE_LABELS } from "../lib/labels.ts";
import { useOrgMutation } from "../lib/organization.ts";
import { ALL, countText, placePath, subtree, type Place } from "../lib/places.ts";
import { notBlank } from "../lib/validation.ts";
import { ConfirmButton } from "./confirm-button.tsx";
import { ErrorMessage } from "./error-message.tsx";
import { SelectField, TextField } from "./fields.tsx";
import { FormDialog } from "./form-dialog.tsx";
import { PlusIcon } from "./ui/icons.tsx";

interface PlaceActionsProps {
  places: Place[];
  /** The selected one, if any. */
  place: Place | undefined;
  onSelect: (filter: string) => void;
}

/** Adds, renames, moves and deletes the tree's fields, courses and topics. */
export function PlaceActions({ places, place, onSelect }: PlaceActionsProps) {
  const remove = useOrgMutation((id: string) =>
    request(parseResponse(api.places[":id"].$delete({ param: { id } }))),
  );
  const childLevel =
    place && PLACE_LEVELS[PLACE_LEVELS.indexOf(place.level) + 1];

  return (
    <div className="flex flex-wrap gap-1">
      <AddPlace level="field" parent={null} />
      {place && childLevel && <AddPlace level={childLevel} parent={place} />}
      {place && (
        <>
          <FormDialog
            key={place.id}
            variant="quiet"
            trigger={
              <>
                Düzenle<span className="sr-only"> {place.name}</span>
              </>
            }
            title={PLACE_LABELS[place.level].edit}
            onSubmit={(data) =>
              request(
                parseResponse(
                  api.places[":id"].$put({
                    param: { id: place.id },
                    json: {
                      name: String(data.get("name")),
                      parentId: place.parentId && String(data.get("parentId")),
                    },
                  }),
                ),
              )
            }
          >
            <NameField level={place.level} defaultValue={place.name} />
            {place.parentId && (
              <SelectField
                label={PLACE_LABELS[place.level].parent}
                name="parentId"
                required
                items={places
                  .filter(
                    ({ level }) =>
                      PLACE_LEVELS.indexOf(level) ===
                      PLACE_LEVELS.indexOf(place.level) - 1,
                  )
                  .map(({ id }) => ({
                    value: id,
                    label: placePath(places, id),
                  }))}
                defaultValue={place.parentId}
              />
            )}
          </FormDialog>
          <ConfirmButton
            variant="quiet"
            title={PLACE_LABELS[place.level].confirmDelete}
            description={describeRemoval(places, place)}
            confirmLabel="Evet, sil"
            disabled={remove.isPending}
            onConfirm={() =>
              remove.mutate(place.id, {
                onSuccess: () => onSelect(place.parentId ?? ALL),
              })
            }
          >
            Sil<span className="sr-only"> {place.name}</span>
          </ConfirmButton>
        </>
      )}
      <ErrorMessage error={remove.error} />
    </div>
  );
}

function AddPlace({
  level,
  parent,
}: {
  level: PlaceLevel;
  parent: Place | null;
}) {
  const labels = PLACE_LABELS[level];
  return (
    <FormDialog
      variant="quiet"
      trigger={
        <>
          <PlusIcon />
          {labels.add}
          {parent && <span className="sr-only"> {parent.name}</span>}
        </>
      }
      title={labels.create}
      onSubmit={(data) =>
        request(
          parseResponse(
            api.places.$post({
              json: {
                name: String(data.get("name")),
                parentId: parent?.id ?? null,
              },
            }),
          ),
        )
      }
    >
      <NameField level={level} />
    </FormDialog>
  );
}

function NameField({
  level,
  defaultValue,
}: {
  level: PlaceLevel;
  defaultValue?: string;
}) {
  return (
    <TextField
      label={PLACE_LABELS[level].name}
      name="name"
      defaultValue={defaultValue}
      autoComplete="off"
      {...notBlank}
    />
  );
}

function describeRemoval(places: Place[], place: Place) {
  const removed = subtree(places, place.id);
  const questions = removed.reduce((sum, row) => sum + row.questionCount, 0);
  const sets = removed.reduce((sum, row) => sum + row.setCount, 0);
  const below = removed.length - 1;
  const parent = places.find(({ id }) => id === place.parentId);
  return [
    below > 0
      ? `“${place.name}” ve altındaki ${below} kayıt silinir.`
      : `“${place.name}” silinir.`,
    questions + sets > 0 &&
      `İçindeki ${countText(questions, sets)} silinmez, ${parent ? `“${parent.name}” altına taşınır` : "kategorisiz kalır"}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
