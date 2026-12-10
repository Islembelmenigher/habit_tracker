# ASCEND

ASCEND is a personal productivity and habit-tracking web application designed to help users build consistent routines and turn daily actions into measurable progress.

The app combines a daily workspace with habit logs, task management, goals and milestones, scheduled routines, streak tracking, achievements, XP, analytics, and configurable dashboard preferences.

## Features

- **Daily dashboard** — Review habits, tasks, routines, goals, streaks, and productivity scores for the day.
- **Habit tracking** — Create daily or scheduled habits, add reminders, log completions, and monitor streaks.
- **Custom challenges** — Set short-term habit challenges with target durations.
- **Task management** — Create tasks, assign categories, set due dates, prioritize work, and track completion.
- **Goal planning** — Organize long-term goals and break them into milestones.
- **Routines** — Build morning, afternoon, evening, or custom routines from reusable steps.
- **XP and achievements** — Earn XP for completed habits and tasks and unlock achievements.
- **Analytics** — Explore productivity trends, completion patterns, and progress over time.
- **Profile and preferences** — Manage display settings and customize the dashboard layout and visible widgets.
- **Admin tools** — Review app metrics and manage subscription information when granted the administrator role.
- **Secure user data** — Supabase authentication and database-backed, user-specific data access.

## Technology Stack

- **Frontend:** React 19 and TypeScript
- **Full-stack framework:** TanStack Start and TanStack Router
- **Styling:** Tailwind CSS 4
- **UI components:** Radix UI and custom component primitives
- **Data fetching:** TanStack React Query
- **Forms and validation:** React Hook Form and Zod
- **Charts:** Recharts
- **Backend/data:** Supabase
- **Database tooling:** PostgreSQL, Drizzle ORM, and Drizzle Kit
- **Icons:** Lucide React
- **Build tool:** Vite
- **Testing:** Vitest and Testing Library
- **Linting and formatting:** ESLint and Prettier

## Project Structure

```text
habit_tracker/
├── drizzle/
│   ├── migrations/       # Ordered SQL database migrations
│   └── schema.ts         # Drizzle schema entry point
├── public/               # Static public assets
├── src/
│   ├── components/       # App shell, dashboard cards, and shared UI
│   ├── hooks/            # Authentication and browser hooks
│   ├── integrations/
│   │   └── supabase/     # Supabase browser, server, and auth integration
│   ├── lib/              # Scoring, exports, error handling, and server functions
│   ├── routes/           # TanStack file-based application routes
│   │   ├── app/          # Authenticated dashboard pages
│   │   ├── index.tsx     # Public landing page
│   │   └── pricing.tsx   # Pricing and subscription information
│   ├── test/             # Vitest setup and application tests
│   ├── router.tsx        # Router configuration
│   └── styles.css        # Global styles and Tailwind configuration
├── drizzle.config.ts     # Drizzle configuration
├── package.json          # Dependencies and project scripts
└── vite.config.ts        # Vite and TanStack Start configuration
```

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- A Supabase project

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd habit_tracker
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root and configure the following values:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

For a browser-only setup, the `VITE_SUPABASE_*` variables are the essential public values. Server-side features, administration, and authenticated server functions may also require `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

> Never commit `.env`, publish the service-role key, or expose it in client-side code. Only use the service-role key in trusted server environments.

### 4. Initialize the database

Create or connect the required tables in your Supabase project. The SQL migrations are stored in `drizzle/migrations/` and should be applied in numeric order:

1. `0000_create_ascend_schema.sql`
2. `0001_restrict_achievements_to_authenticated.sql`
3. `0002_remove_paywall.sql`

The migration files can be run from the Supabase SQL editor or through your preferred PostgreSQL migration workflow. Supabase Auth must remain enabled for sign-in and row-level access control.

### 5. Start the development server

```bash
npm run dev
```

Open the local URL printed by Vite, typically `http://localhost:5173`.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Create a production build |
| `npm run build:dev` | Create a development-mode build |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint checks |
| `npm run format` | Format project files with Prettier |
| `npm test` | Run the Vitest test suite once |
| `npm run test:watch` | Run tests in watch mode |

## Application Routes

- `/` — Public landing page
- `/pricing` — Pricing information
- `/privacy` — Privacy policy
- `/terms` — Terms of service
- `/app` — Daily productivity dashboard
- `/app/habits` — Habit and challenge tracking
- `/app/tasks` — Task and category management
- `/app/goals` — Goals and milestones
- `/app/routines` — Routine management
- `/app/analytics` — Progress and productivity analytics
- `/app/settings` — Profile and dashboard preferences
- `/app/admin` — Administrative metrics and subscription management

## Testing

Run the test suite with:

```bash
npm test
```

Tests are located in `src/test/` and cover routing behavior and productivity scoring logic.

## License

See the [LICENSE](LICENSE) file for license details.
