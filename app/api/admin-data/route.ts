import {
  deleteRecommendedActivity,
  deleteReport,
  deleteUser,
  getAdminData,
  upsertRecommendedActivity,
  upsertUser,
} from "@/lib/file-db"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

export async function GET() {
  return NextResponse.json(await getAdminData())
}

export async function POST(request: Request) {
  try {
    const { action, payload } = await request.json()

    if (action === "upsert-user") {
      return NextResponse.json({ user: await upsertUser(payload) })
    }

    if (action === "delete-user") {
      await deleteUser(payload.id)
      return NextResponse.json({ success: true })
    }

    if (action === "upsert-recommended-activity") {
      return NextResponse.json({ activity: await upsertRecommendedActivity(payload) })
    }

    if (action === "delete-recommended-activity") {
      await deleteRecommendedActivity(payload.id)
      return NextResponse.json({ success: true })
    }

    if (action === "delete-report") {
      await deleteReport(payload.id)
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Admin operation failed" },
      { status: 400 },
    )
  }
}
