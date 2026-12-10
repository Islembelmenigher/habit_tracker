import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — ASCEND" },
      { name: "description", content: "ASCEND Privacy Policy and data protection commitments." },
      { property: "og:title", content: "Privacy Policy — ASCEND" },
      { property: "og:description", content: "ASCEND Privacy Policy and data protection commitments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 text-sm leading-relaxed">
      <Link to="/pricing" className="text-primary hover:underline">← Back to Pricing</Link>
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="text-muted-foreground">
        ASCEND stores only the account details and productivity records you enter (habits, logs,
        tasks, goals, routines, and preferences). All records are isolated per user with row-level
        database security and are never sent to third-party AI services.
      </p>
    </div>
  ),
});