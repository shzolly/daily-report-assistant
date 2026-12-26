# Daily Report Assistant

Daily Report Assistant is a Next.js app for collecting daily work activity and turning it into polished, manager-ready reports with Google Gemini. The current access model is URL-based: each user has a personalized workspace route such as `/demo`, `/lei`, or `/admin`.

## What Changed Recently

- Removed the login/signup/PIN flow.
- Added personalized dashboard URLs at `/{username}`.
- Added a friendly missing-workspace screen for invalid URLs.
- Admin users still land on their own Daily Report dashboard by default.
- Admin management moved to `/admin-dashboard`.
- The homepage demo button now opens `/demo`.
- Updated the UI toward a cleaner modern productivity style.
- Replaced Supabase with a local JSON file store at `data/database.json`.
- Reworked daily entry so the full Monday-Friday week is completed on one screen.
- Replaced categories with admin-managed recommended activities plus optional free-text activities.

## Key Features

### User Dashboards

- Personalized URL access, for example `/demo` or `/lei`
- Monday-Friday weekly navigation
- Whole-week reporting on one screen
- Recommended activity checklist maintained by admins
- One-click start from the same day last week, which copies its ticked activities
- Optional short note for each ticked activity, used in the generated report
- Optional free-text activities for each day
- Editable total hours for each day, defaulting to 8 hours
- AI-generated single-paragraph daily reports
- Editable generated reports
- Copy-to-clipboard support
- Friendly screen when a username does not exist or is inactive

### Admin Dashboard

Admin users access their normal report dashboard at their username URL. For example, if the admin username is `admin`, `/admin` opens that admin user's Daily Report dashboard.

Admin management lives at:

```text
/admin-dashboard?user=admin
```

From there, admins can:

- Create users and assign roles
- See each user's personalized access URL
- Activate or deactivate users
- Manage recommended activities
- View submitted reports

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page |
| `/demo` | Demo user's Daily Report dashboard |
| `/{username}` | Personalized user dashboard |
| `/admin` | Admin user's own Daily Report dashboard, when `admin` is a valid active user |
| `/admin-dashboard?user={adminUsername}` | Admin management dashboard |
| `/dashboard` | Redirects to `/demo` |
| `/login` | Redirects to `/demo` |
| `/signup` | Redirects to `/demo` |

## Tech Stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Radix UI and shadcn-style UI components
- Local JSON file data store
- Google Gemini via `@google/genai`
- Vercel Analytics

## Data Model

The app uses `data/database.json` as local storage and as seed data. On Vercel, configure Vercel KV/Upstash Redis so writes persist across serverless invocations.

In KV, each user, activity, and report is stored as its own hash field under `daily-report-assistant:v2:*`, so saves cannot overwrite each other. Data from the older single-key format (`daily-report-assistant:database`) is copied over automatically the first time the app reads it, and the old key is left in place as a backup. Vercel previews and local runs that use the same KV work on their own copy of the data, never on the production reports.

- `users`: username, full name, role/admin status, active status
- `recommendedActivities`: activity checklist definitions shown on every weekday
- `reports`: one daily report per user/date, including checked activities with their notes, optional activities, total hours, and generated report text

The app seeds a `demo` user and an `admin` user automatically. Admin management is available at `/admin-dashboard?user=admin`.

## Environment Variables

Create `.env.local`:

```env
GEMINI_API_KEY=your_gemini_api_key
KV_REST_API_URL=your_vercel_kv_or_upstash_rest_url
KV_REST_API_TOKEN=your_vercel_kv_or_upstash_rest_token
```

Without the KV variables, Vercel can load the seeded demo/admin data but saved users, activities, and reports are only temporary.

## Development

Install dependencies:

```bash
pnpm install
```

Start the dev server:

```bash
pnpm dev
```

Open:

```text
http://localhost:3000
```

Build:

```bash
pnpm build
```

Typecheck:

```bash
pnpm typecheck
```

The project scripts use webpack for Next.js commands:

```json
"dev": "next dev --webpack",
"build": "next build --webpack"
```

This avoids Turbopack process-spawn issues seen in some Windows environments and remains compatible with Vercel.

## Deployment

The app is Vercel-ready. Set the environment variables in Vercel, connect the GitHub repository, and use the default build command:

```bash
pnpm run build
```

## Notes

- User access is intentionally simple: the username in the URL is the workspace selector.
- Admin management requires an active admin user and should be opened with `?user={adminUsername}`.
- Invalid usernames do not show the default Next.js 404; they render a user-friendly workspace-not-found screen.
