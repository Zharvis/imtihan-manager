import { queryOptions } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import type { AttemptStatus } from "../../shared/schemas/attempt.ts";
import { api, request } from "./api.ts";
import { authClient } from "./auth.ts";
import { authErrorMessage } from "./messages.ts";

/** Better Auth returns errors instead of throwing them, which Query needs. */
export async function unwrap<T>(
  request: Promise<{ data: T; error: { code?: string; status?: number } | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await request;
  if (error || data == null) {
    throw new Error(authErrorMessage(error?.code, error?.status), { cause: error });
  }
  return data;
}

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async () => {
    const { data, error } = await authClient.getSession();
    if (error) throw new Error("Oturumunuz yüklenemedi.", { cause: error });
    return data;
  },
  staleTime: 60_000,
});

export const signInMethodsQuery = queryOptions({
  queryKey: ["sign-in-methods"],
  queryFn: () => request(parseResponse(api["sign-in-methods"].$get())),
  staleTime: Infinity,
});

export const operatorQuery = queryOptions({
  queryKey: ["operator"],
  queryFn: () => request(parseResponse(api.operator.$get())),
  staleTime: Infinity,
});

/** How the signed-in user can sign in: with a password, Google or both. */
export const accountsQuery = queryOptions({
  queryKey: ["accounts"],
  queryFn: () => unwrap(authClient.listAccounts()),
  staleTime: 60_000,
});

export const organizationsQuery = queryOptions({
  queryKey: ["organizations"],
  queryFn: () => unwrap(authClient.organization.list()),
  staleTime: 60_000,
});

// Tenant data is keyed by organization so switching never shows another
// tenant's cached rows. The server takes the organization from the session.
export const orgKey = (organizationId: string) =>
  ["org", organizationId] as const;

export const meQuery = (organizationId: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "me"],
    queryFn: () => request(parseResponse(api.me.$get())),
    staleTime: 60_000,
  });

export const classesQuery = (organizationId: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "classes"],
    queryFn: () => request(parseResponse(api.classes.$get())),
  });

export const classQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "classes", id],
    queryFn: () =>
      request(parseResponse(api.classes[":id"].$get({ param: { id } }))),
  });

export const studentsQuery = (
  organizationId: string,
  filter: { classId?: string; archived: boolean },
) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "students", filter],
    queryFn: () =>
      request(
        parseResponse(
          api.students.$get({
            query: {
              classId: filter.classId,
              archived: filter.archived ? "true" : "false",
            },
          }),
        ),
      ),
  });

export const studentQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "students", id],
    queryFn: () =>
      request(parseResponse(api.students[":id"].$get({ param: { id } }))),
  });

export const placesQuery = (organizationId: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "places"],
    queryFn: () => request(parseResponse(api.places.$get())),
  });

/** The whole bank, active or archived. The pages filter it themselves. */
export const questionsQuery = (organizationId: string, archived = false) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "questions", { archived }],
    queryFn: () =>
      request(
        parseResponse(
          api.questions.$get({
            query: { archived: archived ? "true" : "false" },
          }),
        ),
      ),
  });

// The editors copy what they load into state, so they must not start from a
// stale cache entry.
export const questionQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "questions", id],
    queryFn: () =>
      request(parseResponse(api.questions[":id"].$get({ param: { id } }))),
    gcTime: 0,
  });

export const questionSetsQuery = (organizationId: string, archived = false) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "question-sets", { archived }],
    queryFn: () =>
      request(
        parseResponse(
          api["question-sets"].$get({
            query: { archived: archived ? "true" : "false" },
          }),
        ),
      ),
  });

export const questionSetQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "question-sets", id],
    queryFn: () =>
      request(
        parseResponse(api["question-sets"][":id"].$get({ param: { id } })),
      ),
    gcTime: 0,
  });

export const examsQuery = (organizationId: string, archived = false) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "exams", { archived }],
    queryFn: () =>
      request(
        parseResponse(
          api.exams.$get({ query: { archived: archived ? "true" : "false" } }),
        ),
      ),
  });

export const examQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "exams", id],
    queryFn: () =>
      request(parseResponse(api.exams[":id"].$get({ param: { id } }))),
    gcTime: 0,
  });

/** Admins only. */
export const examProgressQuery = (organizationId: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "exams", "progress"],
    queryFn: () => request(parseResponse(api.exams.progress.$get())),
  });

const getExamStudents = (id: string) =>
  request(parseResponse(api.exams[":id"].students.$get({ param: { id } })));
export type ExamStudent = Awaited<ReturnType<typeof getExamStudents>>[number];

export const examStudentsQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "exams", id, "students"],
    queryFn: () => getExamStudents(id),
  });

export const attemptsQuery = (
  organizationId: string,
  filter: { status?: AttemptStatus; mine?: boolean; examId?: string },
) =>
  queryOptions({
    queryKey: [...orgKey(organizationId), "attempts", filter],
    queryFn: () =>
      request(
        parseResponse(
          api.attempts.$get({
            query: {
              status: filter.status,
              mine: filter.mine ? "true" : undefined,
              examId: filter.examId,
            },
          }),
        ),
      ),
  });

export const attemptKey = (organizationId: string, id: string) =>
  [...orgKey(organizationId), "attempts", id] as const;

export const getAttempt = (id: string) =>
  request(parseResponse(api.attempts[":id"].$get({ param: { id } })));
export type AttemptDetail = Awaited<ReturnType<typeof getAttempt>>;
export type AttemptDraw = NonNullable<
  AttemptDetail["sections"][number]["slots"][number]["draw"]
>;

export const attemptQuery = (organizationId: string, id: string) =>
  queryOptions({
    queryKey: attemptKey(organizationId, id),
    queryFn: () => getAttempt(id),
  });

export const membersQuery = (organizationId: string) =>
  queryOptions({
    queryKey: ["org", organizationId, "members"],
    queryFn: () =>
      unwrap(
        authClient.organization.getFullOrganization({
          query: { organizationId },
        }),
      ),
  });
