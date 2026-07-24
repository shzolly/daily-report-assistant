const categoryStyles = [
  {
    tile: "border-sky-200 bg-sky-50",
    selectedTile: "border-sky-400 bg-sky-100",
    row: "bg-sky-50/70",
    badge: "border-sky-200 bg-sky-100 text-sky-800",
  },
  {
    tile: "border-emerald-200 bg-emerald-50",
    selectedTile: "border-emerald-400 bg-emerald-100",
    row: "bg-emerald-50/70",
    badge: "border-emerald-200 bg-emerald-100 text-emerald-800",
  },
  {
    tile: "border-amber-200 bg-amber-50",
    selectedTile: "border-amber-400 bg-amber-100",
    row: "bg-amber-50/70",
    badge: "border-amber-200 bg-amber-100 text-amber-800",
  },
  {
    tile: "border-rose-200 bg-rose-50",
    selectedTile: "border-rose-400 bg-rose-100",
    row: "bg-rose-50/70",
    badge: "border-rose-200 bg-rose-100 text-rose-800",
  },
  {
    tile: "border-violet-200 bg-violet-50",
    selectedTile: "border-violet-400 bg-violet-100",
    row: "bg-violet-50/70",
    badge: "border-violet-200 bg-violet-100 text-violet-800",
  },
  {
    tile: "border-cyan-200 bg-cyan-50",
    selectedTile: "border-cyan-400 bg-cyan-100",
    row: "bg-cyan-50/70",
    badge: "border-cyan-200 bg-cyan-100 text-cyan-800",
  },
  {
    tile: "border-lime-200 bg-lime-50",
    selectedTile: "border-lime-400 bg-lime-100",
    row: "bg-lime-50/70",
    badge: "border-lime-200 bg-lime-100 text-lime-800",
  },
  {
    tile: "border-orange-200 bg-orange-50",
    selectedTile: "border-orange-400 bg-orange-100",
    row: "bg-orange-50/70",
    badge: "border-orange-200 bg-orange-100 text-orange-800",
  },
  {
    tile: "border-fuchsia-200 bg-fuchsia-50",
    selectedTile: "border-fuchsia-400 bg-fuchsia-100",
    row: "bg-fuchsia-50/70",
    badge: "border-fuchsia-200 bg-fuchsia-100 text-fuchsia-800",
  },
  {
    tile: "border-indigo-200 bg-indigo-50",
    selectedTile: "border-indigo-400 bg-indigo-100",
    row: "bg-indigo-50/70",
    badge: "border-indigo-200 bg-indigo-100 text-indigo-800",
  },
  {
    tile: "border-teal-200 bg-teal-50",
    selectedTile: "border-teal-400 bg-teal-100",
    row: "bg-teal-50/70",
    badge: "border-teal-200 bg-teal-100 text-teal-800",
  },
  {
    tile: "border-pink-200 bg-pink-50",
    selectedTile: "border-pink-400 bg-pink-100",
    row: "bg-pink-50/70",
    badge: "border-pink-200 bg-pink-100 text-pink-800",
  },
]

export type ActivityCategoryStyles = (typeof categoryStyles)[number]
export type ActivityCategoryStyleMap = Map<string, ActivityCategoryStyles>

export function getActivityCategory(name: string) {
  return name.trim().split(/\s+/)[0]?.toLowerCase() || "activity"
}

function hashCategory(category: string) {
  return Array.from(category).reduce((hash, character) => hash + character.charCodeAt(0), 0)
}

export function getActivityCategoryLabel(name: string) {
  const category = getActivityCategory(name)
  return category.charAt(0).toUpperCase() + category.slice(1)
}

export function getActivityCategoryStyleMap(activityNames: string[]): ActivityCategoryStyleMap {
  const categories = Array.from(new Set(activityNames.map(getActivityCategory))).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  )

  return new Map(categories.map((category, index) => [category, categoryStyles[index % categoryStyles.length]]))
}

export function getActivityCategoryStyles(name: string, styleMap?: ActivityCategoryStyleMap) {
  const category = getActivityCategory(name)
  const mappedStyle = styleMap?.get(category)
  if (mappedStyle) return mappedStyle

  return categoryStyles[hashCategory(category) % categoryStyles.length]
}
