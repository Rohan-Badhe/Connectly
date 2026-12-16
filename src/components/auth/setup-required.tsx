import Link from "next/link";
import { ArrowUpRight, Check, DatabaseZap } from "lucide-react";

export function SetupRequired({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "" : "mx-auto w-full max-w-2xl"}>
      <div className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand/10 text-brand">
        <DatabaseZap size={22} />
      </div>
      <h1 className="mt-5 text-[28px] font-semibold tracking-[-0.035em] text-ink sm:text-[34px]">
        Connect Supabase to bring Connectly online
      </h1>
      <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink/60">
        The interface is ready. Add your free Supabase project settings and run the included SQL
        migration to enable accounts, storage, and realtime messaging.
      </p>

      <ol className="mt-7 space-y-4">
        {[
          {
            title: "Create a Supabase project",
            body: "Use the free tier at supabase.com. Wait for the database to finish provisioning.",
          },
          {
            title: "Run the migration",
            body: "Open the SQL Editor and run supabase/migrations/20261215000000_connectly_init.sql. It creates tables, RPCs, RLS policies, storage buckets, and realtime publication entries.",
          },
          {
            title: "Add your API settings",
            body: "Copy .env.example to .env.local. Paste the Project URL and the anon (publishable) key from Project Settings → API. Then restart the dev server.",
          },
        ].map((step, index) => (
          <li key={step.title} className="flex gap-4 rounded-2xl border border-ink/[0.07] bg-card p-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-contrast text-xs font-semibold text-on-contrast">
              {index + 1}
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">{step.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink/55">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-6 rounded-2xl bg-rail p-5 text-white">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
          .env.local
        </p>
        <pre className="mt-2 overflow-x-auto text-[13px] leading-relaxed text-white/85">
          {`NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key`}
        </pre>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a
          href="https://supabase.com/dashboard"
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-2xl bg-contrast px-4 text-sm font-semibold text-on-contrast transition hover:bg-contrast/90"
        >
          Open Supabase <ArrowUpRight size={15} />
        </a>
        <span className="inline-flex items-center gap-1.5 text-xs text-ink/45">
          <Check size={14} className="text-emerald-500" /> Full steps are in README.md
        </span>
      </div>

      {!compact && (
        <p className="mt-6 text-sm text-ink/50">
          <Link href="/" className="font-medium text-ink underline decoration-ink/20 underline-offset-4 hover:decoration-ink">
            Back to the home page
          </Link>
        </p>
      )}
    </div>
  );
}
