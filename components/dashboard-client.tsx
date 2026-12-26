"use client"

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  FileText,
  Save,
  Sparkles,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  getActivityCategory,
  getActivityCategoryLabel,
  getActivityCategoryStyleMap,
  getActivityCategoryStyles,
} from "@/lib/activity-colors"
import { useToast } from "@/hooks/use-toast"
import type { AppUser, DayReport, RecommendedActivity, ReportActivity } from "@/lib/file-db"

type DayDraft = {
  id?: string
  date: string
  dayName: string
  selected_activities: ReportActivity[]
  optional_activities: string
  total_hours: number
  generated_report: string
  unsaved: boolean
}

interface DashboardClientProps {
  user: AppUser
  recommendedActivities: RecommendedActivity[]
}

function AutoResizeTextarea({
  value,
  onChange,
  className,
  minHeight = 120,
  ...props
}: React.ComponentProps<typeof Textarea> & { minHeight?: number }) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return

    textarea.style.height = "auto"
    textarea.style.height = `${Math.max(textarea.scrollHeight, minHeight)}px`
  }, [value, minHeight])

  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    event.currentTarget.style.height = "auto"
    event.currentTarget.style.height = `${Math.max(event.currentTarget.scrollHeight, minHeight)}px`
    onChange?.(event)
  }

  return (
    <Textarea
      {...props}
      ref={textareaRef}
      value={value}
      onChange={handleChange}
      className={className}
      style={{ minHeight, overflow: "hidden", ...props.style }}
    />
  )
}

export default function DashboardClient({ user, recommendedActivities }: DashboardClientProps) {
  const { toast } = useToast()
  const router = useRouter()
  const [currentWeekStart, setCurrentWeekStart] = useState<Date>(getMonday(new Date()))
  const [weekReports, setWeekReports] = useState<Record<string, DayDraft>>({})
  // Mirrors the state so async work (saving, generating) sees edits made while it ran.
  const weekReportsRef = useRef<Record<string, DayDraft>>({})
  const [weekLoads, setWeekLoads] = useState<Record<string, "loading" | "ready" | "error">>({})
  const [activeDay, setActiveDay] = useState<string>(formatDate(new Date()))
  const [savingDay, setSavingDay] = useState<string | null>(null)
  const [generatingDay, setGeneratingDay] = useState<string | null>(null)
  const [copyingLastWeek, setCopyingLastWeek] = useState(false)
  const [copiedDay, setCopiedDay] = useState<string | null>(null)
  const [editingHoursDay, setEditingHoursDay] = useState<string | null>(null)

  const weekDays = useMemo(() => getWeekDays(currentWeekStart), [currentWeekStart])
  const activityCategoryStyleMap = useMemo(
    () => getActivityCategoryStyleMap(recommendedActivities.map((activity) => activity.name)),
    [recommendedActivities],
  )
  const recommendedActivityGroups = useMemo(() => {
    const groups = new Map<string, RecommendedActivity[]>()

    for (const activity of recommendedActivities) {
      const category = getActivityCategory(activity.name)
      groups.set(category, [...(groups.get(category) || []), activity])
    }

    return Array.from(groups.entries())
      .sort(([firstCategory], [secondCategory]) =>
        firstCategory.localeCompare(secondCategory, undefined, { sensitivity: "base" }),
      )
      .map(([category, activities]) => ({ category, activities }))
  }, [recommendedActivities])
  const weekStart = formatDate(currentWeekStart)
  const weekEnd = formatDate(weekDays[4])
  const isCurrentWeek = formatDate(getMonday(new Date())) === weekStart

  useEffect(() => {
    async function syncUrlSession() {
      await fetch("/api/url-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      }).catch(() => {})
    }

    syncUrlSession()
  }, [user.id])

  useEffect(() => {
    // A week that is already loaded may hold unsaved edits, so it is not fetched again.
    if (weekLoads[weekStart] !== "ready") loadWeekReports()
  }, [user.id, weekStart, weekEnd])

  const hasUnsavedEdits = Object.values(weekReports).some((report) => report.unsaved)

  useEffect(() => {
    if (!hasUnsavedEdits) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [hasUnsavedEdits])

  useEffect(() => {
    const today = formatDate(new Date())
    const weekDateStrings = weekDays.map(formatDate)
    setActiveDay(weekDateStrings.includes(today) ? today : weekDateStrings[0])
  }, [weekStart])

  function getMonday(date: Date): Date {
    const d = new Date(date)
    const day = d.getDay()
    const diff = d.getDate() - day + (day === 0 ? -6 : 1)
    d.setDate(diff)
    d.setHours(0, 0, 0, 0)
    return d
  }

  function formatDate(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const day = String(date.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  }

  function parseDate(date: string): Date {
    return new Date(`${date}T00:00:00`)
  }

  function getWeekDays(startDate: Date): Date[] {
    return Array.from({ length: 5 }, (_, index) => {
      const day = new Date(startDate)
      day.setDate(startDate.getDate() + index)
      return day
    })
  }

  function buildEmptyDay(day: Date): DayDraft {
    return {
      date: formatDate(day),
      dayName: day.toLocaleDateString("en-US", { weekday: "long" }),
      selected_activities: [],
      optional_activities: "",
      total_hours: 8,
      generated_report: "",
      unsaved: false,
    }
  }

  function setReports(reports: Record<string, DayDraft>) {
    weekReportsRef.current = { ...weekReportsRef.current, ...reports }
    setWeekReports(weekReportsRef.current)
  }

  async function loadWeekReports() {
    setWeekLoads((current) => ({ ...current, [weekStart]: "loading" }))

    try {
      const response = await fetch(`/api/reports?userId=${user.id}&weekStart=${weekStart}&weekEnd=${weekEnd}`)
      if (!response.ok) throw new Error("Failed to load reports")
      const data = await response.json()
      const reports = (data.reports || []) as DayReport[]

      setReports(
        Object.fromEntries(
          reports.map((report) => [
            report.report_date,
            {
              id: report.id,
              date: report.report_date,
              dayName: parseDate(report.report_date).toLocaleDateString("en-US", { weekday: "long" }),
              selected_activities: (report.selected_activities || []).map((activity) => ({
                activityId: activity.activityId,
                note: activity.note || "",
              })),
              optional_activities: report.optional_activities || "",
              total_hours: report.total_hours ?? 8,
              generated_report: report.generated_report || "",
              unsaved: false,
            },
          ]),
        ),
      )
      setWeekLoads((current) => ({ ...current, [weekStart]: "ready" }))
    } catch {
      setWeekLoads((current) => ({ ...current, [weekStart]: "error" }))
    }
  }

  function updateDay(date: string, updater: (draft: DayDraft) => DayDraft): DayDraft {
    const next = updater(weekReportsRef.current[date] || buildEmptyDay(parseDate(date)))
    setReports({ [date]: next })
    return next
  }

  function editDay(date: string, changes: Partial<DayDraft>) {
    updateDay(date, (draft) => ({ ...draft, ...changes, unsaved: true }))
  }

  function confirmLeave() {
    return !hasUnsavedEdits || window.confirm("You have unsaved changes. Leave without saving them?")
  }

  function toggleActivity(date: string, activityId: string) {
    updateDay(date, (draft) => {
      const exists = draft.selected_activities.some((activity) => activity.activityId === activityId)
      return {
        ...draft,
        unsaved: true,
        selected_activities: exists
          ? draft.selected_activities.filter((activity) => activity.activityId !== activityId)
          : [...draft.selected_activities, { activityId }],
      }
    })
  }

  function setActivityNote(date: string, activityId: string, note: string) {
    updateDay(date, (draft) => ({
      ...draft,
      unsaved: true,
      selected_activities: draft.selected_activities.map((activity) =>
        activity.activityId === activityId ? { ...activity, note } : activity,
      ),
    }))
  }

  // Copies only the ticks: notes and hours belong to the day they were written for.
  async function startFromLastWeek(date: string) {
    const lastWeekDay = parseDate(date)
    lastWeekDay.setDate(lastWeekDay.getDate() - 7)
    const lastWeekDate = formatDate(lastWeekDay)

    setCopyingLastWeek(true)
    try {
      let previous: Pick<DayReport, "selected_activities"> | undefined = weekReportsRef.current[lastWeekDate]
      if (!previous) {
        const response = await fetch(
          `/api/reports?userId=${user.id}&weekStart=${lastWeekDate}&weekEnd=${lastWeekDate}`,
        )
        if (!response.ok) throw new Error("Last week's report could not be loaded.")
        previous = ((await response.json()).reports as DayReport[])[0]
      }

      // Activities removed or turned off since then can't be ticked any more.
      const ticks = (previous?.selected_activities || []).filter(({ activityId }) =>
        recommendedActivities.some((activity) => activity.id === activityId),
      )
      const lastWeekLabel = lastWeekDay.toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
      })

      if (ticks.length === 0) {
        toast({ title: "Nothing to copy", description: `No activities are ticked on ${lastWeekLabel}.` })
        return
      }

      updateDay(date, (draft) => ({
        ...draft,
        unsaved: true,
        selected_activities: [
          ...draft.selected_activities,
          ...ticks
            .filter(({ activityId }) => !draft.selected_activities.some((item) => item.activityId === activityId))
            .map(({ activityId }) => ({ activityId })),
        ],
      }))
      toast({ title: "Activities ticked", description: `Copied from ${lastWeekLabel}. Adjust them as needed.` })
    } catch (error) {
      toast({
        title: "Copy failed",
        description: error instanceof Error ? error.message : "Last week's report could not be loaded.",
        variant: "destructive",
      })
    } finally {
      setCopyingLastWeek(false)
    }
  }

  function reportPayload(date: string, report: DayDraft) {
    // From the report's own date: the week on screen may have changed since saving began.
    const reportWeek = getWeekDays(getMonday(parseDate(date)))
    return {
      id: report.id,
      user_id: user.id,
      report_date: date,
      week_start_date: formatDate(reportWeek[0]),
      week_end_date: formatDate(reportWeek[4]),
      selected_activities: report.selected_activities,
      optional_activities: report.optional_activities,
      total_hours: report.total_hours,
      blockers: "",
      tomorrow_plan: "",
      generated_report: report.generated_report,
      status: report.generated_report ? "completed" : "draft",
    }
  }

  async function saveReport(date: string, savedMessage = "Report saved") {
    const report = weekReportsRef.current[date] || buildEmptyDay(parseDate(date))

    setSavingDay(date)
    try {
      const response = await fetch("/api/reports", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report: reportPayload(date, report) }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Failed to save report")

      // Edits made while the save was running are still unsaved.
      updateDay(date, (draft) => ({ ...draft, id: data.report.id, unsaved: draft !== report && draft.unsaved }))
      toast({ title: savedMessage, description: `${report.dayName} has been saved.` })
    } catch (error) {
      toast({
        title: "Save failed",
        description: error instanceof Error ? error.message : "There was an error saving this report.",
        variant: "destructive",
      })
    } finally {
      setSavingDay(null)
    }
  }

  async function generateReport(date: string) {
    const report = weekReportsRef.current[date] || buildEmptyDay(parseDate(date))

    if (report.selected_activities.length === 0 && !report.optional_activities.trim()) {
      toast({
        title: "No activity entered",
        description: "Check at least one recommended activity or add an optional activity.",
        variant: "destructive",
      })
      return
    }

    setGeneratingDay(date)
    try {
      const activities = report.selected_activities.map((activity) => {
        const recommended = recommendedActivities.find((item) => item.id === activity.activityId)
        return {
          activity: recommended?.name || "Recommended activity",
          description: recommended?.description || "",
          note: activity.note || "",
        }
      })

      const response = await fetch("/api/generate-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activities,
          optionalActivities: report.optional_activities,
          date,
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Failed to generate report")

      editDay(date, { generated_report: data.report })
      await saveReport(date, "Report generated")
    } catch (error) {
      toast({
        title: "Generation failed",
        description: error instanceof Error ? error.message : "There was an error generating this report.",
        variant: "destructive",
      })
    } finally {
      setGeneratingDay(null)
    }
  }

  async function copyToClipboard(date: string) {
    const report = weekReports[date]
    if (!report?.generated_report) return

    await navigator.clipboard.writeText(report.generated_report)
    setCopiedDay(date)
    setTimeout(() => setCopiedDay(null), 2000)
    toast({ title: "Copied", description: `${report.dayName} report copied.` })
  }

  async function openAdminDashboard() {
    if (!confirmLeave()) return
    await fetch("/api/url-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: user.id }),
    }).catch(() => {})
    router.push(`/admin-dashboard?user=${encodeURIComponent(user.username)}`)
  }

  function navigateWeek(direction: "prev" | "next") {
    const nextStart = new Date(currentWeekStart)
    nextStart.setDate(nextStart.getDate() + (direction === "next" ? 7 : -7))
    setCurrentWeekStart(nextStart)
  }

  return (
    <div className="app-shell min-h-screen">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-xl">
        <div className="container mx-auto max-w-7xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white shadow-sm">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-slate-950">Daily Report Assistant</h1>
                <p className="text-xs text-slate-500">/{user.username}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden text-sm text-slate-600 sm:inline">
                <span className="text-slate-400">Hi,</span> {user.full_name || user.username}
              </span>
              {user.is_admin && (
                <Button variant="ghost" size="sm" onClick={openAdminDashboard}>
                  Admin
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => confirmLeave() && router.push("/")}>
                Home
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-7xl px-4 py-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" onClick={() => navigateWeek("prev")} className="gap-2">
            <ChevronLeft className="h-4 w-4" />
            Previous Week
          </Button>
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5 text-teal-600" />
            <span className="text-lg font-semibold text-slate-800">
              {weekDays[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} -{" "}
              {weekDays[4].toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </span>
            {isCurrentWeek && <Badge className="border-teal-200 bg-teal-100 text-teal-700">This Week</Badge>}
          </div>
          <Button variant="outline" onClick={() => navigateWeek("next")} className="gap-2">
            Next Week
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {weekLoads[weekStart] === "error" && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4" />
            This week&apos;s reports could not be loaded.
            <Button variant="outline" size="sm" onClick={loadWeekReports}>
              Try again
            </Button>
          </div>
        )}

        <Tabs value={activeDay} onValueChange={setActiveDay} className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-5 gap-1 rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm">
            {weekDays.map((day) => {
              const date = formatDate(day)
              const report = weekReports[date] || buildEmptyDay(day)
              const hasReport = Boolean(report.generated_report)
              const isToday = date === formatDate(new Date())

              return (
                <TabsTrigger
                  key={date}
                  value={date}
                  className="relative h-auto flex-col gap-1 rounded-md px-2 py-2 data-[state=active]:bg-teal-600 data-[state=active]:text-white data-[state=active]:shadow-sm"
                >
                  <span className="text-xs font-medium">
                    {day.toLocaleDateString("en-US", { weekday: "short" })}
                  </span>
                  <span className="text-lg font-semibold leading-none">{day.getDate()}</span>
                  <span className="text-[11px] opacity-80">{report.total_hours.toFixed(1)}h</span>
                  {(hasReport || isToday) && (
                    <span
                      className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                        hasReport ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                  )}
                </TabsTrigger>
              )
            })}
          </TabsList>

          {weekDays.map((day) => {
            const date = formatDate(day)
            const report = weekReports[date] || buildEmptyDay(day)
            const hasReport = Boolean(report.generated_report)

            return (
              <TabsContent key={date} value={date}>
                <Card className="border border-slate-200 bg-white shadow-sm">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <CardTitle className="flex items-center gap-2 text-lg">
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        {report.dayName}
                        <span className="text-sm font-normal text-slate-500">
                          {day.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge className="border-teal-200 bg-teal-100 text-teal-700">Active</Badge>
                        {editingHoursDay === date ? (
                          <Input
                            type="number"
                            min="0"
                            step="0.5"
                            value={report.total_hours}
                            autoFocus
                            onChange={(event) =>
                              editDay(date, { total_hours: Number.parseFloat(event.target.value) || 0 })
                            }
                            onBlur={() => setEditingHoursDay(null)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === "Escape") {
                                event.currentTarget.blur()
                              }
                            }}
                            className="h-8 w-20 bg-white text-sm"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingHoursDay(date)}
                            disabled={weekLoads[weekStart] !== "ready"}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
                            title="Edit total hours"
                          >
                            {report.total_hours.toFixed(1)}h
                          </button>
                        )}
                        {report.unsaved ? (
                          <Badge className="bg-amber-100 text-amber-800">Unsaved</Badge>
                        ) : (
                          report.id && <Badge className="bg-emerald-100 text-emerald-700">Saved</Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {/* Locked until loaded, so an empty form can't be saved over an existing report. */}
                    <fieldset disabled={weekLoads[weekStart] !== "ready"} className="space-y-4">
                        <div>
                          <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
                            <Label className="text-sm font-medium text-slate-700">Recommended Activities</Label>
                            {recommendedActivities.length > 0 &&
                              report.selected_activities.length === 0 &&
                              !hasReport && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => startFromLastWeek(date)}
                                  disabled={copyingLastWeek}
                                >
                                  <CopyPlus className="h-4 w-4" />
                                  Start from last {report.dayName}
                                </Button>
                              )}
                          </div>
                          {recommendedActivities.length > 0 ? (
                            <div className="mt-3 space-y-2">
                              {recommendedActivityGroups.map(({ category, activities }) => {
                                const categoryStyles = getActivityCategoryStyles(activities[0]?.name || category, activityCategoryStyleMap)

                                return (
                                  <div
                                    key={category}
                                    className={`flex flex-col gap-2 rounded-md border px-3 py-2 sm:flex-row sm:items-center ${categoryStyles.tile}`}
                                  >
                                    <Badge
                                      variant="outline"
                                      className={`w-fit shrink-0 text-[11px] font-semibold ${categoryStyles.badge}`}
                                    >
                                      {getActivityCategoryLabel(activities[0]?.name || category)}
                                    </Badge>
                                    <div className="flex-1 space-y-2">
                                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                                        {activities.map((activity) => {
                                          const selected = report.selected_activities.some(
                                            (item) => item.activityId === activity.id,
                                          )

                                          return (
                                            <div key={activity.id} className="flex items-center gap-2">
                                              <Checkbox
                                                id={`${date}-recommended-${activity.id}`}
                                                checked={selected}
                                                onCheckedChange={() => toggleActivity(date, activity.id)}
                                                className="border-slate-300"
                                              />
                                            <Label
                                              htmlFor={`${date}-recommended-${activity.id}`}
                                              className="cursor-pointer text-sm leading-none text-slate-800"
                                            >
                                              {activity.name}
                                            </Label>
                                            </div>
                                          )}
                                        )}
                                      </div>
                                      {activities.map((activity) => {
                                        const selected = report.selected_activities.find(
                                          (item) => item.activityId === activity.id,
                                        )

                                        return (
                                          selected && (
                                            <div
                                              key={activity.id}
                                              className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2"
                                            >
                                              {activities.length > 1 && (
                                                <span className="shrink-0 text-xs text-slate-600">{activity.name}:</span>
                                              )}
                                              <Input
                                                value={selected.note || ""}
                                                onChange={(event) =>
                                                  setActivityNote(date, activity.id, event.target.value)
                                                }
                                                placeholder="Add a note (optional)"
                                                aria-label={`Note for ${activity.name}`}
                                                className="h-8 bg-white text-sm"
                                              />
                                            </div>
                                          )
                                        )
                                      })}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          ) : (
                            <div className="mt-3 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                              <AlertCircle className="h-4 w-4" />
                              No recommended activities are active. Add them from the admin dashboard.
                            </div>
                          )}
                        </div>

                        <div>
                          <Label htmlFor={`${date}-optional`} className="text-sm font-medium text-slate-700">
                            Optional Activities
                          </Label>
                          <Textarea
                            id={`${date}-optional`}
                            placeholder="Anything else you worked on..."
                            value={report.optional_activities}
                            onChange={(event) =>
                              editDay(date, { optional_activities: event.target.value })
                            }
                            className="mt-2 resize-none"
                            rows={3}
                          />
                        </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                            <FileText className="h-4 w-4 text-teal-600" />
                            Generated Report
                          </Label>
                          {hasReport && (
                            <Button variant="ghost" size="sm" onClick={() => copyToClipboard(date)} className="h-8 w-8 p-0">
                              {copiedDay === date ? (
                                <Check className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <Copy className="h-4 w-4" />
                              )}
                            </Button>
                          )}
                        </div>
                        <AutoResizeTextarea
                          placeholder="Generate a report to preview it here."
                          value={report.generated_report}
                          onChange={(event) => editDay(date, { generated_report: event.target.value })}
                          minHeight={160}
                          aria-label="Generated report"
                          className="resize-none bg-slate-50 font-mono text-sm leading-relaxed"
                        />
                        <div className="flex gap-2">
                          <Button
                            onClick={() => generateReport(date)}
                            disabled={generatingDay !== null}
                            className="flex-1 bg-teal-600 hover:bg-teal-700"
                          >
                            <Sparkles className="mr-2 h-4 w-4" />
                            {generatingDay === date ? "Generating..." : "Generate"}
                          </Button>
                          <Button onClick={() => saveReport(date)} disabled={savingDay === date} variant="outline">
                            <Save className="mr-2 h-4 w-4" />
                            {savingDay === date ? "Saving..." : "Save"}
                          </Button>
                        </div>
                      </div>
                    </fieldset>
                  </CardContent>
                </Card>
              </TabsContent>
            )
          })}
        </Tabs>

      </main>
    </div>
  )
}
