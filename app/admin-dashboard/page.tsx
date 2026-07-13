import { getCurrentUser, getUserByUsername } from "@/lib/auth"
import { getAdminData } from "@/lib/file-db"
import { redirect } from "next/navigation"
import AdminDashboardClient from "@/components/admin-dashboard-client"

export const dynamic = "force-dynamic"

type AdminDashboardPageProps = {
  searchParams: Promise<{
    user?: string
  }>
}

export default async function AdminDashboardPage({ searchParams }: AdminDashboardPageProps) {
  const { user: username } = await searchParams
  const currentUser = username ? await getUserByUsername(username) : (await getCurrentUser())

  if (!currentUser?.is_admin || !currentUser.is_active) {
    redirect("/demo")
  }
  const activeAdmin = currentUser!

  const { users: usersData, recommendedActivities, reports } = await getAdminData()
  const users = usersData.map((user) => ({
    ...user,
    role: user.is_admin ? "admin" : "user",
  }))

  return (
    <AdminDashboardClient
      currentUser={activeAdmin}
      users={users}
      recommendedActivities={recommendedActivities}
      reports={reports}
    />
  )
}
