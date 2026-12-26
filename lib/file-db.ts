import "server-only"

import { mkdir, readFile, rename, writeFile } from "fs/promises"
import path from "path"
import { randomUUID } from "crypto"

export type AppUser = {
  id: string
  username: string
  pin: string | null
  full_name: string | null
  role: string
  is_admin: boolean
  is_active: boolean
  created_at: string
  last_login: string | null
}

export type RecommendedActivity = {
  id: string
  name: string
  description: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type ReportActivity = {
  activityId: string
  note?: string
}

export type DayReport = {
  id: string
  user_id: string
  report_date: string
  week_start_date: string
  week_end_date: string
  selected_activities: ReportActivity[]
  optional_activities: string
  total_hours: number
  blockers?: string
  tomorrow_plan?: string
  generated_report: string
  status: "draft" | "completed"
  created_at: string
  updated_at: string
}

type Database = {
  users: AppUser[]
  recommendedActivities: RecommendedActivity[]
  reports: DayReport[]
}

const seedDbPath = path.join(process.cwd(), "data", "database.json")
const writableDbPath = process.env.VERCEL
  ? path.join("/tmp", "daily-report-assistant-database.json")
  : seedDbPath

type CollectionName = keyof Database
type RecordOf<C extends CollectionName> = Database[C][number]

const collectionNames: CollectionName[] = ["users", "recommendedActivities", "reports"]

// Before records were stored separately, the whole database lived in this one key.
// It is only read (to migrate from it), never written, so it remains as a backup.
const legacyKvDatabaseKey = "daily-report-assistant:database"

// Only production uses the main keys. Previews and local runs that share the same KV
// work on their own copy, so testing cannot touch real reports.
const kvPrefix =
  process.env.VERCEL_ENV === "production"
    ? "daily-report-assistant:v2"
    : `daily-report-assistant:v2:${process.env.VERCEL_ENV || "local"}`
const kvReadyKey = `${kvPrefix}:ready`
const kvCollectionKey = (collection: CollectionName) => `${kvPrefix}:${collection}`

const now = () => new Date().toISOString()

function sortActivitiesByName(activities: RecommendedActivity[]) {
  return [...activities].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
}

function hasKvConfig() {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
}

async function kvTransaction(commands: unknown[][]): Promise<unknown[]> {
  const response = await fetch(`${process.env.KV_REST_API_URL!.replace(/\/$/, "")}/multi-exec`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
    cache: "no-store",
  })

  if (!response.ok) {
    const errorText = await response.text().catch(() => "")
    throw new Error(`KV request failed: ${response.status} ${errorText}`)
  }

  const results = (await response.json()) as { result?: unknown; error?: string }[]
  const failed = results.find((item) => item.error)
  if (failed) {
    throw new Error(`KV request failed: ${failed.error}`)
  }
  return results.map((item) => item.result ?? null)
}

function normalizeDatabase(parsed: Partial<Database>, fallback = defaultDatabase()): Database {
  return {
    users: parsed.users || fallback.users,
    recommendedActivities: parsed.recommendedActivities || fallback.recommendedActivities,
    reports: parsed.reports || [],
  }
}

function defaultDatabase(): Database {
  const createdAt = now()
  return {
    users: [
      {
        id: "user-demo",
        username: "demo",
        pin: null,
        full_name: "Demo User",
        role: "user",
        is_admin: false,
        is_active: true,
        created_at: createdAt,
        last_login: null,
      },
      {
        id: "user-admin",
        username: "admin",
        pin: null,
        full_name: "Admin",
        role: "admin",
        is_admin: true,
        is_active: true,
        created_at: createdAt,
        last_login: null,
      },
    ],
    recommendedActivities: [
      {
        id: "activity-code-review",
        name: "Code review and QA",
        description: "Reviewed changes, validated behavior, or tested deliverables.",
        is_active: true,
        created_at: createdAt,
        updated_at: createdAt,
      },
      {
        id: "activity-client-reporting",
        name: "Client report updates",
        description: "Prepared or updated client-facing status/reporting materials.",
        is_active: true,
        created_at: createdAt,
        updated_at: createdAt,
      },
      {
        id: "activity-planning",
        name: "Planning and follow-up",
        description: "Planned next work, followed up on open items, or aligned with teammates.",
        is_active: true,
        created_at: createdAt,
        updated_at: createdAt,
      },
    ],
    reports: [],
  }
}

// The field a record is stored under. Reports use user and date, so there is one per day.
function recordKey<C extends CollectionName>(collection: C, record: RecordOf<C>): string {
  if (collection === "reports") {
    const report = record as DayReport
    return `${report.user_id}:${report.report_date}`
  }
  return record.id
}

async function readKvDatabase(): Promise<Database | null> {
  const [ready, ...collections] = await kvTransaction([
    ["GET", kvReadyKey],
    ...collectionNames.map((collection) => ["HVALS", kvCollectionKey(collection)]),
  ])
  if (!ready) {
    return null
  }

  const [users, recommendedActivities, reports] = collections.map((values) =>
    ((values || []) as string[]).map((value) => JSON.parse(value)),
  )
  return { users, recommendedActivities, reports }
}

async function initializeKvDatabase() {
  const [legacy] = await kvTransaction([["GET", legacyKvDatabaseKey]])
  const initial = legacy
    ? normalizeDatabase(typeof legacy === "string" ? JSON.parse(legacy) : (legacy as Partial<Database>))
    : await readSeedDatabase()

  // HSETNX keeps anything another request has already stored.
  await kvTransaction([
    ...collectionNames.flatMap((collection) =>
      initial[collection].map((record) => [
        "HSETNX",
        kvCollectionKey(collection),
        recordKey(collection, record),
        JSON.stringify(record),
      ]),
    ),
    ["SET", kvReadyKey, now()],
  ])
}

async function readDatabase(): Promise<Database> {
  if (!hasKvConfig()) {
    return readFileDatabase()
  }

  const stored = await readKvDatabase()
  if (stored) {
    return stored
  }

  await initializeKvDatabase()
  const initialized = await readKvDatabase()
  if (!initialized) {
    throw new Error("KV database could not be initialized")
  }
  return initialized
}

async function readFileDatabase(): Promise<Database> {
  let contents: string
  try {
    contents = await readFile(writableDbPath, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return readSeedDatabase()
    }
    throw error
  }
  // An unreadable file is reported, not replaced with defaults: it may hold real reports.
  return normalizeDatabase(JSON.parse(contents) as Partial<Database>)
}

async function readSeedDatabase(): Promise<Database> {
  try {
    const contents = await readFile(seedDbPath, "utf8")
    return normalizeDatabase(JSON.parse(contents) as Partial<Database>)
  } catch {
    return defaultDatabase()
  }
}

// Route bundles can each load this module, so the queue is shared through globalThis.
const fileQueue = globalThis as typeof globalThis & { dailyReportFileWrites?: Promise<unknown> }

function updateFileDatabase(update: (db: Database) => void): Promise<void> {
  const write = (fileQueue.dailyReportFileWrites || Promise.resolve())
    .catch(() => {})
    .then(async () => {
      const db = await readFileDatabase()
      update(db)
      await mkdir(path.dirname(writableDbPath), { recursive: true })
      // Rename is atomic, so a reader never sees a half-written file.
      const temporaryPath = `${writableDbPath}.${randomUUID()}.tmp`
      await writeFile(temporaryPath, `${JSON.stringify(db, null, 2)}\n`, "utf8")
      await rename(temporaryPath, writableDbPath)
    })
  fileQueue.dailyReportFileWrites = write
  return write
}

async function putRecord<C extends CollectionName>(collection: C, record: RecordOf<C>) {
  const key = recordKey(collection, record)

  if (hasKvConfig()) {
    await kvTransaction([["HSET", kvCollectionKey(collection), key, JSON.stringify(record)]])
    return
  }

  await updateFileDatabase((db) => {
    const records = db[collection] as RecordOf<C>[]
    const index = records.findIndex((item) => recordKey(collection, item) === key)
    if (index >= 0) {
      records[index] = record
    } else {
      records.push(record)
    }
  })
}

async function deleteRecords(targets: { collection: CollectionName; key: string }[]) {
  if (targets.length === 0) return

  if (hasKvConfig()) {
    await kvTransaction(targets.map(({ collection, key }) => ["HDEL", kvCollectionKey(collection), key]))
    return
  }

  await updateFileDatabase((db) => {
    const remaining = <C extends CollectionName>(collection: C, records: RecordOf<C>[]) =>
      records.filter(
        (record) =>
          !targets.some((target) => target.collection === collection && target.key === recordKey(collection, record)),
      )
    db.users = remaining("users", db.users)
    db.recommendedActivities = remaining("recommendedActivities", db.recommendedActivities)
    db.reports = remaining("reports", db.reports)
  })
}

export async function getUserById(id: string) {
  const db = await readDatabase()
  return db.users.find((user) => user.id === id) || null
}

export async function getUserByUsername(username: string) {
  const db = await readDatabase()
  return db.users.find((user) => user.username === username.toLowerCase()) || null
}

export async function getAdminData() {
  const db = await readDatabase()
  return {
    users: [...db.users].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    recommendedActivities: sortActivitiesByName(db.recommendedActivities),
    reports: [...db.reports]
      .sort((a, b) => b.report_date.localeCompare(a.report_date))
      .map((report) => ({
        ...report,
        users: db.users.find((user) => user.id === report.user_id) || null,
      })),
  }
}

export async function listRecommendedActivities(activeOnly = false) {
  const db = await readDatabase()
  return db.recommendedActivities
    .filter((activity) => !activeOnly || activity.is_active)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
}

export async function getWeekReports(userId: string, weekStart: string, weekEnd: string) {
  const db = await readDatabase()
  return db.reports.filter(
    (report) => report.user_id === userId && report.report_date >= weekStart && report.report_date <= weekEnd,
  )
}

export async function saveReport(report: Omit<DayReport, "id" | "created_at" | "updated_at"> & { id?: string }) {
  const db = await readDatabase()
  const existing = db.reports.find(
    (item) => item.user_id === report.user_id && item.report_date === report.report_date,
  )
  const timestamp = now()
  const nextReport: DayReport = {
    ...report,
    id: existing?.id || report.id || randomUUID(),
    created_at: existing?.created_at || timestamp,
    updated_at: timestamp,
  }

  await putRecord("reports", nextReport)
  return nextReport
}

export async function upsertUser(input: Partial<AppUser> & Pick<AppUser, "username" | "full_name" | "role" | "is_active">) {
  const db = await readDatabase()
  const timestamp = now()
  const id = input.id || randomUUID()
  const username = input.username.trim().toLowerCase()
  const isAdmin = input.role === "admin"
  const existingIndex = db.users.findIndex((user) => user.id === id)
  const user: AppUser = {
    id,
    username,
    pin: null,
    full_name: input.full_name?.trim() || null,
    role: input.role,
    is_admin: isAdmin,
    is_active: input.is_active,
    created_at: existingIndex >= 0 ? db.users[existingIndex].created_at : timestamp,
    last_login: existingIndex >= 0 ? db.users[existingIndex].last_login : null,
  }

  const duplicate = db.users.find((item) => item.username === username && item.id !== id)
  if (duplicate) {
    throw new Error("Username already exists")
  }

  await putRecord("users", user)
  return user
}

export async function deleteUser(id: string) {
  const db = await readDatabase()
  await deleteRecords([
    { collection: "users", key: id },
    ...db.reports
      .filter((report) => report.user_id === id)
      .map((report) => ({ collection: "reports" as const, key: recordKey("reports", report) })),
  ])
}

export async function upsertRecommendedActivity(
  input: Partial<RecommendedActivity> & Pick<RecommendedActivity, "name" | "description" | "is_active">,
) {
  const db = await readDatabase()
  const timestamp = now()
  const id = input.id || randomUUID()
  const existingIndex = db.recommendedActivities.findIndex((activity) => activity.id === id)
  const activity: RecommendedActivity = {
    id,
    name: input.name.trim(),
    description: input.description?.trim() || null,
    is_active: input.is_active,
    created_at: existingIndex >= 0 ? db.recommendedActivities[existingIndex].created_at : timestamp,
    updated_at: timestamp,
  }

  if (!activity.name) {
    throw new Error("Activity name is required")
  }

  await putRecord("recommendedActivities", activity)
  return activity
}

export async function deleteRecommendedActivity(id: string) {
  await deleteRecords([{ collection: "recommendedActivities", key: id }])
}

export async function deleteReport(id: string) {
  const db = await readDatabase()
  await deleteRecords(
    db.reports
      .filter((report) => report.id === id)
      .map((report) => ({ collection: "reports" as const, key: recordKey("reports", report) })),
  )
}
