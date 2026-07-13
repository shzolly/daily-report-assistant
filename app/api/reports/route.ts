import { getWeekReports, saveReport } from "@/lib/file-db"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const userId = searchParams.get("userId")
  const weekStart = searchParams.get("weekStart")
  const weekEnd = searchParams.get("weekEnd")

  if (!userId || !weekStart || !weekEnd) {
    return NextResponse.json({ error: "Missing userId, weekStart, or weekEnd" }, { status: 400 })
  }

  const reports = await getWeekReports(userId, weekStart, weekEnd)
  return NextResponse.json({ reports })
}

export async function PUT(request: Request) {
  try {
    const body = await request.json()
    const report = await saveReport(body.report)
    return NextResponse.json({ report })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save report" },
      { status: 400 },
    )
  }
}
