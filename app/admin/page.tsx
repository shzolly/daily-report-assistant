import DashboardClient from "@/components/dashboard-client"
import { getUserByUsername } from "@/lib/auth"
import { listRecommendedActivities } from "@/lib/file-db"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function AdminUserDashboardPage() {
  const user = await getUserByUsername("admin")

  if (!user || !user.is_active) {
    redirect("/demo")
  }

  const recommendedActivities = await listRecommendedActivities(true)

  return <DashboardClient user={user} recommendedActivities={recommendedActivities} />
}
