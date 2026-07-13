import { cookies } from "next/headers"
import { getUserById, getUserByUsername as findUserByUsername, type AppUser } from "@/lib/file-db"

export async function getCurrentUser(): Promise<AppUser | null> {
  const cookieStore = await cookies()
  const userId = cookieStore.get("user_id")?.value

  if (!userId) {
    return null
  }

  return getUserById(userId)
}

export async function getUserByUsername(username: string): Promise<AppUser | null> {
  return findUserByUsername(username)
}

export async function requireAuth(): Promise<AppUser> {
  const user = await getCurrentUser()
  if (!user) {
    throw new Error("Unauthorized")
  }
  return user
}

export async function requireAdmin(): Promise<AppUser> {
  const user = await requireAuth()
  if (!user.is_admin) {
    throw new Error("Admin access required")
  }
  return user
}
