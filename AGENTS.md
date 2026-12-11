# Repository Instructions

## Project

ASCEND is a React, TypeScript, and TanStack Start productivity application backed by Supabase.

## Development Guidelines

- Use existing project conventions and shared components before adding new patterns.
- Keep the UI accessible, responsive, and consistent with the existing design system.
- Keep environment variables and secrets out of source control.
- Never expose a Supabase service-role key or other server secret in browser code.
- Do not manually edit generated files. Preserve and follow the project's generated route and database artifacts.
- Use TanStack file-based routing under `src/routes/`; update the route tree only through the framework tooling.
- Use TanStack React Query for server-state fetching and mutation cache updates.
- Keep database migrations intentional and reviewed before they are applied.
- Prefer focused changes and verify them with the relevant tests, lint checks, or production build.

## Working with Git

- Do not rewrite published Git history.
- Keep commits focused and leave the main branch in a working state.
- Never commit `.env` files or credentials.
