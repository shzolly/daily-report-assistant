import "server-only"

import { mkdir, readFile, writeFile } from "fs/promises"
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

const now = () => new Date().toISOString()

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

async function readDatabase(): Promise<Database> {
  const defaultDb = defaultDatabase()

  try {
    const contents = await readFile(writableDbPath, "utf8")
    const parsed = JSON.parse(contents) as Partial<Database>
    return {
      users: parsed.users || defaultDb.users,
      recommendedActivities: parsed.recommendedActivities || [],
      reports: parsed.reports || [],
    }
  } catch {
    try {
      const contents = await readFile(seedDbPath, "utf8")
      const parsed = JSON.parse(contents) as Partial<Database>
      const db = {
        users: parsed.users || defaultDb.users,
        recommendedActivities: parsed.recommendedActivities || defaultDb.recommendedActivities,
        reports: parsed.reports || [],
      }
      await writeDatabase(db).catch(() => {})
      return db
    } catch {
      await writeDatabase(defaultDb).catch(() => {})
      return defaultDb
    }
  }
}

async function writeDatabase(db: Database) {
  await mkdir(path.dirname(writableDbPath), { recursive: true })
  await writeFile(writableDbPath, `${JSON.stringify(db, null, 2)}\n`, "utf8")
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
    recommendedActivities: [...db.recommendedActivities].sort((a, b) => b.created_at.localeCompare(a.created_at)),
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
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export async function getWeekReports(userId: string, weekStart: string, weekEnd: string) {
  const db = await readDatabase()
  return db.reports.filter(
    (report) => report.user_id === userId && report.report_date >= weekStart && report.report_date <= weekEnd,
  )
}

export async function saveReport(report: Omit<DayReport, "id" | "created_at" | "updated_at"> & { id?: string }) {
  const db = await readDatabase()
  const existingIndex = db.reports.findIndex(
    (item) => item.id === report.id || (item.user_id === report.user_id && item.report_date === report.report_date),
  )
  const timestamp = now()
  const existing = existingIndex >= 0 ? db.reports[existingIndex] : null
  const nextReport: DayReport = {
    ...report,
    id: existing?.id || report.id || randomUUID(),
    created_at: existing?.created_at || timestamp,
    updated_at: timestamp,
  }

  if (existingIndex >= 0) {
    db.reports[existingIndex] = nextReport
  } else {
    db.reports.push(nextReport)
  }

  await writeDatabase(db)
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

  if (existingIndex >= 0) {
    db.users[existingIndex] = user
  } else {
    db.users.push(user)
  }

  await writeDatabase(db)
  return user
}

export async function deleteUser(id: string) {
  const db = await readDatabase()
  db.users = db.users.filter((user) => user.id !== id)
  db.reports = db.reports.filter((report) => report.user_id !== id)
  await writeDatabase(db)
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

  if (existingIndex >= 0) {
    db.recommendedActivities[existingIndex] = activity
  } else {
    db.recommendedActivities.push(activity)
  }

  await writeDatabase(db)
  return activity
}

export async function deleteRecommendedActivity(id: string) {
  const db = await readDatabase()
  db.recommendedActivities = db.recommendedActivities.filter((activity) => activity.id !== id)
  await writeDatabase(db)
}

export async function deleteReport(id: string) {
  const db = await readDatabase()
  db.reports = db.reports.filter((report) => report.id !== id)
  await writeDatabase(db)
}
