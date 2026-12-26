"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Activity, ArrowLeft, Edit, Eye, FileText, Link2, Plus, Trash2, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import {
  getActivityCategoryLabel,
  getActivityCategoryStyleMap,
  getActivityCategoryStyles,
} from "@/lib/activity-colors"
import type { AppUser, DayReport, RecommendedActivity } from "@/lib/file-db"

type ReportWithUser = DayReport & {
  users: { id: string; username: string; full_name: string | null } | null
}

interface AdminDashboardClientProps {
  currentUser: AppUser
  users: AppUser[]
  recommendedActivities: RecommendedActivity[]
  reports: ReportWithUser[]
}

export default function AdminDashboardClient({
  currentUser,
  users,
  recommendedActivities,
  reports,
}: AdminDashboardClientProps) {
  const { toast } = useToast()
  const router = useRouter()
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [dialogMode, setDialogMode] = useState<"add" | "edit">("add")
  const [dialogType, setDialogType] = useState<"user" | "activity" | null>(null)
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [userForm, setUserForm] = useState({
    username: "",
    full_name: "",
    role: "user",
    is_active: true,
  })
  const [activityForm, setActivityForm] = useState({
    name: "",
    description: "",
    is_active: true,
  })
  const activityCategoryStyleMap = useMemo(
    () => getActivityCategoryStyleMap(recommendedActivities.map((activity) => activity.name)),
    [recommendedActivities],
  )

  async function runAdminAction(action: string, payload: unknown) {
    const response = await fetch("/api/admin-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, payload }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || "Admin operation failed")
    return data
  }

  async function handleUserSubmit() {
    setIsSubmitting(true)
    try {
      await runAdminAction("upsert-user", {
        id: dialogMode === "edit" ? selectedItemId : undefined,
        ...userForm,
      })
      toast({
        title: dialogMode === "add" ? "User created" : "User updated",
        description: dialogMode === "add" ? `Access URL: /${userForm.username.trim().toLowerCase()}` : "User saved.",
      })
      closeDialog()
      router.refresh()
    } catch (error) {
      toast({
        title: "Operation failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUserDelete(userId: string) {
    if (!confirm("Are you sure you want to delete this user and their reports?")) return

    try {
      await runAdminAction("delete-user", { id: userId })
      toast({ title: "User deleted", description: "The user and their reports were removed." })
      router.refresh()
    } catch (error) {
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    }
  }

  async function handleActivitySubmit() {
    setIsSubmitting(true)
    try {
      await runAdminAction("upsert-recommended-activity", {
        id: dialogMode === "edit" ? selectedItemId : undefined,
        ...activityForm,
      })
      toast({
        title: dialogMode === "add" ? "Activity created" : "Activity updated",
        description: "Recommended activities have been saved.",
      })
      closeDialog()
      router.refresh()
    } catch (error) {
      toast({
        title: "Operation failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleActivityDelete(activityId: string) {
    if (!confirm("Are you sure you want to delete this recommended activity?")) return

    try {
      await runAdminAction("delete-recommended-activity", { id: activityId })
      toast({ title: "Activity deleted", description: "Recommended activity removed." })
      router.refresh()
    } catch (error) {
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    }
  }

  async function handleReportDelete(reportId: string) {
    if (!confirm("Are you sure you want to delete this report?")) return

    try {
      await runAdminAction("delete-report", { id: reportId })
      toast({ title: "Report deleted", description: "The report has been removed." })
      router.refresh()
    } catch (error) {
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      })
    }
  }

  function openUserDialog(mode: "add" | "edit", user?: AppUser) {
    setDialogMode(mode)
    setDialogType("user")
    setSelectedItemId(user?.id || null)
    setUserForm({
      username: user?.username || "",
      full_name: user?.full_name || "",
      role: user?.is_admin ? "admin" : "user",
      is_active: user?.is_active ?? true,
    })
    setIsDialogOpen(true)
  }

  function openActivityDialog(mode: "add" | "edit", activity?: RecommendedActivity) {
    setDialogMode(mode)
    setDialogType("activity")
    setSelectedItemId(activity?.id || null)
    setActivityForm({
      name: activity?.name || "",
      description: activity?.description || "",
      is_active: activity?.is_active ?? true,
    })
    setIsDialogOpen(true)
  }

  function closeDialog() {
    setIsDialogOpen(false)
    setDialogType(null)
    setSelectedItemId(null)
  }

  return (
    <div className="admin-shell min-h-screen">
      <div className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-xl">
        <div className="container mx-auto max-w-7xl px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-950">Admin Dashboard</h1>
              <p className="text-sm text-slate-500">Manage users, recommended activities, and reports</p>
            </div>
            <Button variant="outline" onClick={() => router.push(`/${currentUser.username}`)}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Dashboard
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto max-w-7xl px-4 py-6">
        <div className="mb-6 grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Users</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{users.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Reports</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{reports.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Recommended Activities</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{recommendedActivities.length}</div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="users" className="space-y-4">
          <TabsList>
            <TabsTrigger value="users">Users</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
            <TabsTrigger value="activities">Recommended Activities</TabsTrigger>
          </TabsList>

          <TabsContent value="users">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Users</CardTitle>
                    <CardDescription>Manage personalized dashboard URLs and permissions</CardDescription>
                  </div>
                  <Button onClick={() => openUserDialog("add")}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add User
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Username</TableHead>
                      <TableHead>Full Name</TableHead>
                      <TableHead>Access URL</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium">{user.username}</TableCell>
                        <TableCell>{user.full_name || "-"}</TableCell>
                        <TableCell>
                          <a
                            href={`/${user.username}`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50"
                          >
                            <Link2 className="h-3 w-3" />
                            /{user.username}
                          </a>
                        </TableCell>
                        <TableCell>
                          <Badge variant={user.is_admin ? "default" : "secondary"}>{user.is_admin ? "admin" : "user"}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={user.is_active ? "default" : "destructive"}>
                            {user.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>{new Date(user.created_at).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => openUserDialog("edit", user)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="destructive" size="sm" onClick={() => handleUserDelete(user.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="reports">
            <Card>
              <CardHeader>
                <CardTitle>Reports</CardTitle>
                <CardDescription>View and manage saved daily reports</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Week Start</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Updated</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reports.map((report) => (
                      <TableRow key={report.id}>
                        <TableCell>{new Date(`${report.report_date}T00:00:00`).toLocaleDateString()}</TableCell>
                        <TableCell>{report.users?.full_name || report.users?.username || "Unknown"}</TableCell>
                        <TableCell>{new Date(`${report.week_start_date}T00:00:00`).toLocaleDateString()}</TableCell>
                        <TableCell>
                          <Badge variant={report.status === "completed" ? "default" : "secondary"}>{report.status}</Badge>
                        </TableCell>
                        <TableCell>{new Date(report.updated_at).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button variant="outline" size="sm">
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-2xl">
                                <DialogHeader>
                                  <DialogTitle>Report Details</DialogTitle>
                                  <DialogDescription>
                                    {report.users?.full_name || report.users?.username || "Unknown"} -{" "}
                                    {new Date(`${report.report_date}T00:00:00`).toLocaleDateString()}
                                  </DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4">
                                  <div>
                                    <Label className="font-semibold">Total Hours:</Label>
                                    <p className="mt-1 text-sm">{(report.total_hours ?? 8).toFixed(1)}h</p>
                                  </div>
                                  {report.optional_activities && (
                                    <div>
                                      <Label className="font-semibold">Optional Activities:</Label>
                                      <p className="mt-1 whitespace-pre-wrap text-sm">{report.optional_activities}</p>
                                    </div>
                                  )}
                                  {report.generated_report && (
                                    <div>
                                      <Label className="font-semibold">Generated Report:</Label>
                                      <Textarea
                                        value={report.generated_report}
                                        readOnly
                                        className="mt-1 min-h-[240px] font-mono text-sm"
                                      />
                                    </div>
                                  )}
                                </div>
                              </DialogContent>
                            </Dialog>
                            <Button variant="destructive" size="sm" onClick={() => handleReportDelete(report.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activities">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Recommended Activities</CardTitle>
                    <CardDescription>Maintain the checklist shown on each daily report</CardDescription>
                  </div>
                  <Button onClick={() => openActivityDialog("add")}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Activity
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Updated</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recommendedActivities.map((activity) => {
                      const categoryStyles = getActivityCategoryStyles(activity.name, activityCategoryStyleMap)

                      return (
                        <TableRow key={activity.id} className={categoryStyles.row}>
                          <TableCell className="font-medium">
                            <div className="flex flex-wrap items-center gap-2">
                              <span>{activity.name}</span>
                              <Badge variant="outline" className={categoryStyles.badge}>
                                {getActivityCategoryLabel(activity.name)}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>{activity.description || "-"}</TableCell>
                          <TableCell>
                            <Badge variant={activity.is_active ? "default" : "destructive"}>
                              {activity.is_active ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell>{new Date(activity.updated_at).toLocaleDateString()}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button variant="outline" size="sm" onClick={() => openActivityDialog("edit", activity)}>
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button variant="destructive" size="sm" onClick={() => handleActivityDelete(activity.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={isDialogOpen && dialogType === "user"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === "add" ? "Add User" : "Edit User"}</DialogTitle>
            <DialogDescription>Set the personalized dashboard URL and access level.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                placeholder="john"
                value={userForm.username}
                onChange={(event) => setUserForm({ ...userForm, username: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Access URL: /{userForm.username.trim().toLowerCase() || "username"}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                value={userForm.full_name}
                onChange={(event) => setUserForm({ ...userForm, full_name: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Role</Label>
              <Select value={userForm.role} onValueChange={(role) => setUserForm({ ...userForm, role })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="is_active"
                checked={userForm.is_active}
                onCheckedChange={(checked) => setUserForm({ ...userForm, is_active: checked === true })}
              />
              <Label htmlFor="is_active">Active</Label>
            </div>
            <Button onClick={handleUserSubmit} disabled={isSubmitting} className="w-full">
              {isSubmitting ? "Saving..." : "Save User"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isDialogOpen && dialogType === "activity"} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === "add" ? "Add Recommended Activity" : "Edit Recommended Activity"}</DialogTitle>
            <DialogDescription>This activity appears as a checkbox on every weekday report.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="activity-name">Activity Name</Label>
              <Input
                id="activity-name"
                value={activityForm.name}
                onChange={(event) => setActivityForm({ ...activityForm, name: event.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-description">Description</Label>
              <Textarea
                id="activity-description"
                value={activityForm.description}
                onChange={(event) => setActivityForm({ ...activityForm, description: event.target.value })}
              />
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="activity-active"
                checked={activityForm.is_active}
                onCheckedChange={(checked) => setActivityForm({ ...activityForm, is_active: checked === true })}
              />
              <Label htmlFor="activity-active">Active</Label>
            </div>
            <Button onClick={handleActivitySubmit} disabled={isSubmitting} className="w-full">
              {isSubmitting ? "Saving..." : "Save Activity"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
