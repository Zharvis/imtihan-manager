// Fills a local organization with sample data for trying the app by hand. Goes
// through the API, so scores, snapshots and locks are made by the real rules.
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { NumberRange } from "../shared/number-question.js";
import type { QuestionSetInput } from "../shared/schemas/question-set.js";
import type { QuestionInput } from "../shared/schemas/question.js";
import { roundToHalf, type PointRange } from "../shared/scoring.js";
import { createApp } from "./app.js";
import { createAuth } from "./auth.js";
import { db, pool } from "./db/index.js";
import {
  attempts,
  classes,
  draws,
  exams,
  member,
  organization,
  places,
  questions,
  questionSets,
  students,
  user,
} from "./db/schema.js";
import { env } from "./env.js";
import type { loadAttempt } from "./results.js";

const ORG = { name: "Test Okulu", slug: "test-okulu" };
const ADMIN = {
  email: "admin@example.com",
  password: "test-admin-123",
  name: "Test Yönetici",
};
const EXAMINER = {
  email: "examiner@example.com",
  password: "test-examiner-123",
  name: "Test Görevli",
};

const CLASSES: Record<string, [string, string, string | null][]> = {
  "9-A": [
    ["Ayşe", "Yılmaz", "101"],
    ["Mehmet", "Kaya", "102"],
    ["Zeynep", "Demir", "103"],
    ["Çağlar", "Şahin", null],
  ],
  "10-B": [
    ["Elif", "Çelik", "201"],
    ["Can", "Öztürk", "202"],
    ["İrem", "Aydın", "203"],
  ],
};

type Question = Omit<QuestionInput, "placeId">;
/** Each topic, with the field and course it belongs to. */
const TOPICS: { path: [string, string, string]; questions: Question[] }[] =
  [
    {
      path: ["Fen Bilimleri", "Astronomi", "Gezegenler"],
      questions: [
        {
          text: "Güneş Sistemi'nde kaç gezegen vardır? Adlarını sayın.",
          modelAnswer:
            "Sekiz: Merkür, Venüs, Dünya, Mars, Jüpiter, Satürn, Uranüs, Neptün.",
          criteria: [
            { kind: "yes_no", label: "Doğru sayıyı söyler" },
            {
              kind: "count",
              label: "Gezegenleri sayar",
              weight: 3,
              maxCount: 8,
            },
          ],
        },
        {
          text: "Mevsimler nasıl oluşur?",
          modelAnswer:
            "Dünya'nın ekseni eğiktir. Güneş çevresinde dolanırken ışınların geliş açısı değişir.",
          criteria: [
            { kind: "yes_no", label: "Eksen eğikliğini söyler" },
            { kind: "scale", label: "Anlaşılır biçimde açıklar" },
          ],
        },
        {
          text: "En büyük gezegen hangisidir? Bir özelliğini anlatın.",
          modelAnswer: "Jüpiter. Bir gaz devidir.",
        },
        { text: "Ay tutulması nasıl gerçekleşir?" },
      ],
    },
    {
      path: ["Fen Bilimleri", "Biyoloji", "Canlılar"],
      questions: [
        {
          text: "Fotosentez için neler gerekir?",
          modelAnswer: "Işık, su, karbondioksit ve klorofil.",
          criteria: [
            { kind: "count", label: "Gerekenleri sayar", maxCount: 4 },
          ],
        },
        {
          text: "Bitki ve hayvan hücresi arasındaki farklar nelerdir?",
          modelAnswer: "Bitki hücresinde hücre duvarı ve kloroplast bulunur.",
        },
        { text: "Besin zincirine bir örnek verin ve açıklayın." },
      ],
    },
    {
      // As many questions as the draft below needs, so creating it warns.
      path: ["Fen Bilimleri", "Fizik", "Kuvvet"],
      questions: [{ text: "Sürtünme kuvveti nedir? Günlük hayattan örnek verin." }],
    },
  ];

/** Each asks about one text or experiment, so its questions belong together. */
const SETS: Pick<QuestionSetInput, "title" | "questions">[] = [
  {
    title: "Çimlenme deneyi",
    questions: [
      {
        text: "Bir fasulyenin çimlenmesi için neler gerekir?",
        modelAnswer: "Su, hava ve uygun sıcaklık.",
        criteria: [{ kind: "count", label: "Gerekenleri sayar", maxCount: 3 }],
      },
      { text: "Bunu gösteren bir deneyi nasıl kurarsınız?" },
      {
        text: "Karanlıktaki fasulye de çimlenir mi? Neden?",
        modelAnswer: "Evet, çimlenmek için ışık gerekmez.",
      },
    ],
  },
  {
    title: null,
    questions: [
      { text: "Mayalı hamur neden kabarır?" },
      { text: "Ilık yerde neden daha hızlı kabarır?" },
      { text: "Fırına girince mayaya ne olur?" },
    ],
  },
];

type AttemptDetail = NonNullable<Awaited<ReturnType<typeof loadAttempt>>>;
type Client = <T = { id: string }>(
  method: string,
  path: string,
  body?: unknown,
) => Promise<T>;

function assertLocal() {
  const { hostname } = new URL(env.DATABASE_URL);
  if (
    env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(hostname)
  ) {
    throw new Error("The seed only runs against a local development database");
  }
}

const setupAuth = createAuth(db, { allowUninvitedSignUp: true });
const app = createApp({ auth: createAuth(db), db });

async function ensureUser(account: typeof ADMIN) {
  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, account.email));
  if (existing) return existing.id;
  return (await setupAuth.api.signUpEmail({ body: account })).user.id;
}

async function ensureOrganization() {
  const adminId = await ensureUser(ADMIN);
  const examinerId = await ensureUser(EXAMINER);
  const [existing] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, ORG.slug));
  const organizationId =
    existing?.id ??
    (
      await setupAuth.api.createOrganization({
        body: { ...ORG, userId: adminId },
      })
    ).id;

  for (const [userId, role] of [
    [adminId, "owner"],
    [examinerId, "member"],
  ] as const) {
    const [membership] = await db
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.userId, userId),
          eq(member.organizationId, organizationId),
        ),
      );
    if (!membership) {
      await db.insert(member).values({
        id: randomUUID(),
        userId,
        organizationId,
        role,
        createdAt: new Date(),
      });
    }
  }
  return organizationId;
}

/** Deletes only this organization's exam data. Accounts and sessions stay. */
async function clear(organizationId: string) {
  await db.transaction(async (tx) => {
    for (const table of [
      attempts,
      exams,
      questions,
      questionSets,
      students,
      classes,
    ]) {
      await tx.delete(table).where(eq(table.organizationId, organizationId));
    }
    await tx.delete(places).where(eq(places.organizationId, organizationId));
  });
}

async function hasData(organizationId: string) {
  for (const table of [classes, places, questions, questionSets, exams]) {
    const [row] = await db
      .select({ id: table.id })
      .from(table)
      .where(eq(table.organizationId, organizationId))
      .limit(1);
    if (row) return true;
  }
  return false;
}

async function createClient(
  { email, password }: typeof ADMIN,
  organizationId: string,
): Promise<Client> {
  const send = (method: string, path: string, body?: unknown, cookie = "") =>
    app.request(`${env.BETTER_AUTH_URL}/api${path}`, {
      method,
      headers: {
        origin: env.BETTER_AUTH_URL,
        cookie,
        ...(body !== undefined && { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const signIn = await send("POST", "/auth/sign-in/email", { email, password });
  if (!signIn.ok) {
    throw new Error(`Can't sign in as ${email}. Was its password changed?`);
  }
  const cookie = signIn.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  const call: Client = async (method, path, body) => {
    const res = await send(method, path, body, cookie);
    if (!res.ok) {
      throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    }
    return res.json();
  };
  await call("POST", "/auth/organization/set-active", { organizationId });
  return call;
}

/** Marks every question with about this share of its points. */
async function scoreAll(call: Client, attemptId: string, share: number) {
  const attempt = await call<AttemptDetail>("GET", `/attempts/${attemptId}`);
  for (const { draw } of attempt.sections.flatMap(({ slots }) => slots)) {
    if (!draw) continue;
    const marks = Object.fromEntries(
      draw.criteria.map(({ id, kind, maxCount }) => {
        if (kind === "yes_no") return [id, share >= 0.5 ? 1 : 0];
        if (kind === "count") return [id, Math.round(share * maxCount!)];
        return [id, Math.round(share * 4) * 25];
      }),
    );
    await call(
      "PATCH",
      `/attempts/${attemptId}/draws/${draw.id}`,
      draw.criteria.length > 0
        ? { marks }
        : {
            points: roundToHalf(
              draw.minPoints + share * (draw.maxPoints - draw.minPoints),
            ),
          },
    );
  }
}

async function moveBack(attemptId: string, days: number) {
  const startedAt = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const endedAt = new Date(startedAt.getTime() + 12 * 60 * 1000);
  const [attempt] = await db
    .select({ status: attempts.status })
    .from(attempts)
    .where(eq(attempts.id, attemptId));
  await db
    .update(attempts)
    .set({
      startedAt,
      finishedAt: attempt?.status === "finished" ? endedAt : null,
      cancelledAt: attempt?.status === "cancelled" ? endedAt : null,
    })
    .where(eq(attempts.id, attemptId));
  await db
    .update(draws)
    .set({ drawnAt: startedAt })
    .where(eq(draws.attemptId, attemptId));
}

async function seed() {
  assertLocal();
  const organizationId = await ensureOrganization();
  if (process.argv.includes("--reset")) {
    await clear(organizationId);
  } else if (await hasData(organizationId)) {
    throw new Error(
      `${ORG.name} already has data. To delete its classes, questions, exams and results and start over, run: pnpm db:seed --reset`,
    );
  }

  const admin = await createClient(ADMIN, organizationId);
  const examiner = await createClient(EXAMINER, organizationId);

  const classIds: string[] = [];
  const studentIds: string[] = [];
  for (const [name, rows] of Object.entries(CLASSES)) {
    const { id: classId } = await admin("POST", "/classes", { name });
    classIds.push(classId);
    for (const [firstName, lastName, studentNumber] of rows) {
      const student = { firstName, lastName, studentNumber, classId };
      studentIds.push((await admin("POST", "/students", student)).id);
    }
  }

  const placeIds = new Map<string, string>();
  async function ensurePlace(path: string[]): Promise<string | null> {
    if (path.length === 0) return null;
    const key = path.join("/");
    const existing = placeIds.get(key);
    if (existing) return existing;
    const parentId = await ensurePlace(path.slice(0, -1));
    const name = path.at(-1);
    const { id } = await admin("POST", "/places", { name, parentId });
    placeIds.set(key, id);
    return id;
  }
  const questionIds: string[][] = [];
  for (const { path, questions: rows } of TOPICS) {
    const placeId = await ensurePlace(path);
    const ids: string[] = [];
    for (const question of rows) {
      ids.push((await admin("POST", "/questions", { ...question, placeId })).id);
    }
    questionIds.push(ids);
  }
  const [planets, life, force] = questionIds as [string[], string[], string[]];
  const setIds: string[] = [];
  for (const set of SETS) {
    const placeId = placeIds.get("Fen Bilimleri/Biyoloji/Canlılar");
    setIds.push((await admin("POST", "/question-sets", { ...set, placeId })).id);
  }
  await admin("POST", "/questions", {
    text: "En sevdiğiniz bilim insanı kim? Neden?",
  });
  const archived = await admin("POST", "/questions", {
    placeId: placeIds.get(TOPICS[0]!.path.join("/")),
    text: "Plüton bir gezegen midir?",
  });
  await admin("PUT", `/questions/${archived.id}/archived`, { archived: true });

  const saveExam = async (
    title: string,
    examClasses: string[],
    sections: {
      title: string;
      slots: (
        | (PointRange & { questionIds: string[] })
        | { linkedPoints: PointRange[]; setIds: string[] }
        | (PointRange & NumberRange & { numberText: string })
      )[];
    }[],
    minimumPercent: number | null = null,
  ) => {
    const { id } = await admin("POST", "/exams", { title });
    await admin("PUT", `/exams/${id}`, {
      title,
      classIds: examClasses,
      hasMinimums: minimumPercent !== null,
      minimumPercent,
      sections,
    });
    return id;
  };
  const examId = await saveExam("Fen Bilimleri 1. Sözlü", classIds, [
    {
      title: "Uzay",
      slots: [
        { minPoints: 0, maxPoints: 4, questionIds: planets },
        { minPoints: 0, maxPoints: 4, questionIds: planets },
      ],
    },
    {
      title: "Yaşam",
      slots: [
        { minPoints: 0, maxPoints: 3, questionIds: life },
        {
          linkedPoints: [2, 2, 1].map((maxPoints) => ({
            minPoints: 0,
            maxPoints,
          })),
          setIds,
        },
      ],
    },
  ]);
  await admin("POST", `/exams/${examId}/create`);
  await saveExam("Fen Bilimleri 2. Sözlü", classIds.slice(0, 1), [
    {
      title: "Kuvvet ve hareket",
      slots: [
        { minPoints: 0, maxPoints: 2.5, questionIds: force },
        {
          minPoints: 0,
          maxPoints: 10,
          numberText: "Ders kitabının {sayı}. sayfasındaki deneyi anlatın",
          minNumber: 40,
          maxNumber: 72,
        },
      ],
    },
  ], 50);

  async function start(call: Client, studentIndex: number) {
    const { id } = await call("POST", "/attempts", {
      examId,
      studentId: studentIds[studentIndex],
    });
    const { sections } = await call<AttemptDetail>("GET", `/attempts/${id}`);
    const drawIds: string[] = [];
    const slots = sections.flatMap((section) => section.slots);
    for (const [index, slot] of slots.entries()) {
      // Linked slots are drawn together.
      if (slot.linkId && slot.linkId === slots[index - 1]?.linkId) continue;
      const path = `/attempts/${id}/slots/${slot.id}/draw`;
      drawIds.push((await call("POST", path)).id);
    }
    return { id, drawIds };
  }

  // One student with a history that improves, then others for the results list.
  for (const [call, studentIndex, share, days] of [
    [examiner, 0, 0.4, 21],
    [examiner, 0, 0.65, 14],
    [admin, 0, 1, 7],
    [examiner, 1, 0.75, 6],
    [admin, 4, 0.5, 5],
  ] as const) {
    const { id } = await start(call, studentIndex);
    await scoreAll(call, id, share);
    await call("POST", `/attempts/${id}/finish`);
    await moveBack(id, days);
  }

  const rerolled = await start(examiner, 2);
  await examiner(
    "POST",
    `/attempts/${rerolled.id}/draws/${rerolled.drawIds[0]}/reroll`,
  );
  await scoreAll(examiner, rerolled.id, 0.5);
  await examiner("POST", `/attempts/${rerolled.id}/finish`);
  await moveBack(rerolled.id, 3);

  const cancelled = await start(examiner, 5);
  await examiner("POST", `/attempts/${cancelled.id}/cancel`);
  await moveBack(cancelled.id, 2);

  const reopened = await start(examiner, 3);
  await scoreAll(examiner, reopened.id, 0.25);
  await examiner("POST", `/attempts/${reopened.id}/finish`);
  await admin("POST", `/attempts/${reopened.id}/reopen`);

  await start(examiner, 6);

  console.log(`Seeded ${ORG.name}. Sign in at ${env.BETTER_AUTH_URL}`);
  console.log(`  Admin:    ${ADMIN.email} / ${ADMIN.password}`);
  console.log(`  Examiner: ${EXAMINER.email} / ${EXAMINER.password}`);
}

try {
  await seed();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
