import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — ASCEND" },
      { name: "description", content: "ASCEND Terms of Service and subscription billing terms." },
      { property: "og:title", content: "Terms of Service — ASCEND" },
      { property: "og:description", content: "ASCEND Terms of Service and subscription billing terms." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 text-sm leading-relaxed">
      <Link to="/pricing" className="text-primary hover:underline">← Back to Pricing</Link>
      <h1 className="text-3xl font-bold">Terms of Service</h1>
      <p className="text-muted-foreground">
        ASCEND offers a Free plan (0 PLN) and optional paid ASCEND Pro subscriptions billed monthly
        or annually in PLN. Paid subscriptions renew automatically unless cancelled prior to the
        renewal date through your store or billing settings.
      </p>
      <p className="text-muted-foreground">
        Your habit logs, tasks, goals, and routines remain yours. You can export your records in CSV
        or PDF format or delete your data at any time.
      </p>
    </div>
  ),
});