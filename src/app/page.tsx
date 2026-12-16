import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  Image as ImageIcon,
  LockKeyhole,
  MessagesSquare,
  Paperclip,
  Reply,
  Send,
  SmilePlus,
  Sparkles,
  UsersRound,
  Zap,
} from "lucide-react";

import { Logo } from "@/components/ui/logo";

const FEATURES = [
  {
    icon: Zap,
    title: "Replies that land instantly",
    body: "New messages, edits, reactions, and typing indicators appear in real time. No refresh button needed.",
    tint: "bg-brand/10 text-brand",
  },
  {
    icon: UsersRound,
    title: "Groups without the chaos",
    body: "Start a group in a couple of taps, add people when plans grow, and see who is online before you write.",
    tint: "bg-coral/15 text-coral",
  },
  {
    icon: ImageIcon,
    title: "More than just text",
    body: "Share photos and files, reply to a specific message, edit a typo, or drop a reaction in one click.",
    tint: "bg-emerald-500/10 text-emerald-600",
  },
];

const DETAILS = [
  "Direct messages",
  "Group chats",
  "Photo and file sharing",
  "Replies and edits",
  "Emoji reactions",
  "Typing indicators",
  "Read receipts",
  "Online presence",
  "Voice and video calls",
  "Calm themes",
  "Install as an app",
];

export default function HomePage() {
  return (
    <div className="min-h-dvh overflow-hidden bg-paper text-ink">
      <header className="relative z-20 mx-auto flex max-w-[1240px] items-center justify-between px-5 py-5 sm:px-8 lg:py-7">
        <Link href="/" aria-label="Connectly home">
          <Logo />
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-medium text-ink/55 md:flex">
          <a href="#features" className="transition hover:text-ink">
            Features
          </a>
          <a href="#how" className="transition hover:text-ink">
            How it works
          </a>
          <a href="#details" className="transition hover:text-ink">
            What is inside
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="hidden h-10 items-center rounded-full px-4 text-sm font-semibold text-ink/70 transition hover:bg-card/70 hover:text-ink sm:inline-flex"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-contrast px-4 text-sm font-semibold text-on-contrast shadow-[0_10px_24px_-14px_rgba(23,20,47,0.9)] transition hover:bg-contrast/90 sm:px-5"
          >
            Get started <ArrowUpRight size={15} />
          </Link>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative">
          <div className="pointer-events-none absolute -left-40 top-10 size-[520px] rounded-full bg-[#b8adff]/45 blur-[130px]" />
          <div className="pointer-events-none absolute -right-32 top-40 size-[440px] rounded-full bg-[#ffc4b3]/45 blur-[120px]" />

          <div className="relative mx-auto grid max-w-[1240px] items-center gap-16 px-5 pb-20 pt-8 sm:px-8 lg:grid-cols-[1.03fr_0.97fr] lg:gap-10 lg:pb-28 lg:pt-14">
            <div className="animate-rise">
              <span className="inline-flex items-center gap-2 rounded-full border border-ink/[0.08] bg-card/70 px-3.5 py-1.5 text-xs font-semibold text-ink/65 backdrop-blur">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                </span>
                Free to use · Real-time · Private by default
              </span>

              <h1 className="mt-6 max-w-[680px] font-display text-[56px] leading-[0.94] tracking-[-0.025em] text-ink sm:text-[76px] xl:text-[90px]">
                Good conversations feel{" "}
                <span className="relative inline-block italic text-brand">
                  closer
                  <svg
                    viewBox="0 0 240 16"
                    className="absolute -bottom-2 left-0 h-3 w-full text-[#ff8f70]"
                    fill="none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4 11.5C44 5 105 3.5 236 8.5"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>{" "}
                than ever.
              </h1>

              <p className="mt-7 max-w-[520px] text-[17px] leading-relaxed text-ink/60">
                Connectly is a calm, real-time home for your people. Send direct messages, rally a
                group, share photos, and watch replies arrive the moment they happen.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/signup"
                  className="group inline-flex h-13 items-center gap-2 rounded-full bg-contrast px-6 text-[15px] font-semibold text-on-contrast shadow-[0_18px_34px_-18px_rgba(23,20,47,0.95)] transition hover:bg-contrast/90"
                >
                  Start chatting — it&apos;s free
                  <ArrowRight size={17} className="transition group-hover:translate-x-0.5" />
                </Link>
                <a
                  href="#how"
                  className="inline-flex h-13 items-center gap-2 rounded-full border border-ink/10 bg-card/70 px-5 text-[15px] font-semibold text-ink backdrop-blur transition hover:border-ink/20 hover:bg-card"
                >
                  See how it works
                </a>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <div className="flex -space-x-2.5">
                  {[
                    { label: "MC", cls: "from-[#ff7a59] to-[#ffb199]" },
                    { label: "JL", cls: "from-[#6c5ce7] to-[#a29bfe]" },
                    { label: "AK", cls: "from-[#0ea5a4] to-[#67e8f9]" },
                    { label: "RS", cls: "from-[#ec4899] to-[#f9a8d4]" },
                  ].map((person) => (
                    <span
                      key={person.label}
                      className={`grid size-9 place-items-center rounded-full bg-gradient-to-br ${person.cls} text-[10px] font-bold text-white ring-2 ring-paper`}
                    >
                      {person.label}
                    </span>
                  ))}
                </div>
                <p className="text-sm leading-snug text-ink/55">
                  <span className="font-semibold text-ink">Made for everyday chats.</span>
                  <br />
                  No credit card, no clutter, no noise.
                </p>
              </div>
            </div>

            {/* Product preview */}
            <div className="relative mx-auto w-full max-w-[540px] animate-rise [animation-delay:120ms]">
              <div className="absolute -inset-10 rounded-[56px] bg-[linear-gradient(135deg,rgba(108,92,231,0.25),rgba(255,122,89,0.22))] blur-3xl" />

              <div className="relative rounded-[36px] border border-card/70 bg-card/70 p-3 shadow-[0_44px_90px_-42px_rgba(23,20,47,0.55)] backdrop-blur-xl">
                <div className="overflow-hidden rounded-[27px] border border-ink/[0.06] bg-surface">
                  <div className="flex items-center gap-3 border-b border-ink/[0.06] bg-surface px-4 py-3.5">
                    <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-[#ff7a59] to-[#ffb199] text-xs font-bold text-white">
                      WC
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold tracking-[-0.01em]">Weekend crew</p>
                      <p className="flex items-center gap-1.5 text-[11px] text-ink/45">
                        <span className="size-1.5 rounded-full bg-emerald-400" /> 4 members · 3 online
                      </p>
                    </div>
                    <div className="flex -space-x-2">
                      <span className="size-7 rounded-full bg-gradient-to-br from-[#6c5ce7] to-[#a29bfe] ring-2 ring-surface" />
                      <span className="size-7 rounded-full bg-gradient-to-br from-[#0ea5a4] to-[#67e8f9] ring-2 ring-surface" />
                      <span className="size-7 rounded-full bg-gradient-to-br from-[#ec4899] to-[#f9a8d4] ring-2 ring-surface" />
                    </div>
                  </div>

                  <div className="chat-canvas min-h-[350px] space-y-3 p-4 sm:min-h-[390px] sm:p-5">
                    <div className="flex justify-center">
                      <span className="rounded-full bg-card/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/40">
                        Today
                      </span>
                    </div>

                    <div className="flex items-end gap-2">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ff7a59] to-[#ffb199] text-[9px] font-bold text-white">
                        M
                      </span>
                      <div className="max-w-[78%]">
                        <p className="mb-1 pl-1 text-[10px] font-medium text-ink/40">Maya</p>
                        <div className="rounded-[18px] rounded-bl-md border border-ink/[0.05] bg-card px-3.5 py-2.5 text-[13px] leading-relaxed text-ink shadow-[0_1px_2px_rgba(23,20,47,0.04)]">
                          Cabin is booked for Saturday! I found one with a fireplace 🔥
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <div className="max-w-[80%] bubble-own rounded-[18px] rounded-br-md px-3.5 py-2.5 text-[13px] leading-relaxed text-white shadow-[0_10px_24px_-16px_rgba(23,20,47,0.9)]">
                        Amazing. I call the room with the big window.
                        <span className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/50">
                          10:42 AM <CheckCheck size={12} className="text-emerald-300" />
                        </span>
                      </div>
                    </div>

                    <div className="flex items-end gap-2">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#0ea5a4] to-[#67e8f9] text-[9px] font-bold text-white">
                        J
                      </span>
                      <div className="max-w-[78%]">
                        <p className="mb-1 pl-1 text-[10px] font-medium text-ink/40">Jordan</p>
                        <div className="rounded-[18px] rounded-bl-md border border-ink/[0.05] bg-card px-3.5 py-2.5 text-[13px] leading-relaxed text-ink shadow-[0_1px_2px_rgba(23,20,47,0.04)]">
                          Bringing the board games and too many snacks.
                          <div className="mt-2 flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-full border border-brand/15 bg-brand/[0.07] px-2 py-0.5 text-[11px] font-medium text-brand">
                              ❤️ 3
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full border border-ink/[0.06] bg-paper px-2 py-0.5 text-[11px] font-medium text-ink/55">
                              🎉 2
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-end gap-2">
                      <span className="size-7 shrink-0" />
                      <div className="flex items-center gap-1 rounded-[18px] rounded-bl-md border border-ink/[0.05] bg-card px-3.5 py-3 shadow-[0_1px_2px_rgba(23,20,47,0.04)]">
                        <span className="size-1.5 animate-bounce-dot rounded-full bg-ink/40" />
                        <span className="size-1.5 animate-bounce-dot rounded-full bg-ink/40 [animation-delay:150ms]" />
                        <span className="size-1.5 animate-bounce-dot rounded-full bg-ink/40 [animation-delay:300ms]" />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 border-t border-ink/[0.06] bg-surface px-3 py-3 sm:px-4">
                    <Paperclip size={17} className="ml-1 shrink-0 text-ink/35" />
                    <div className="flex h-10 flex-1 items-center rounded-full border border-ink/[0.07] bg-card px-4 text-[13px] text-ink/35">
                      Write a message…
                    </div>
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white shadow-[0_10px_20px_-12px_rgba(108,92,231,1)]">
                      <Send size={15} />
                    </span>
                  </div>
                </div>
              </div>

              <div className="absolute -left-5 top-24 hidden animate-float items-center gap-2.5 rounded-2xl border border-card/70 bg-card/95 px-3.5 py-2.5 shadow-[0_20px_44px_-24px_rgba(23,20,47,0.5)] backdrop-blur sm:flex">
                <span className="grid size-8 place-items-center rounded-full bg-emerald-100 text-emerald-600">
                  <Check size={15} />
                </span>
                <div>
                  <p className="text-xs font-semibold">Delivered instantly</p>
                  <p className="text-[10px] text-ink/45">Seen by 3 people</p>
                </div>
              </div>

              <div className="absolute -bottom-5 -right-3 hidden animate-float-slow items-center gap-2 rounded-2xl border border-card/70 bg-card/95 px-3.5 py-3 shadow-[0_20px_44px_-24px_rgba(23,20,47,0.5)] backdrop-blur sm:flex">
                <SmilePlus size={15} className="text-brand" />
                <div className="flex items-center gap-1.5 text-base">
                  <span>👍</span>
                  <span>❤️</span>
                  <span>🎉</span>
                </div>
                <span className="ml-1 rounded-full bg-paper px-2 py-0.5 text-[10px] font-semibold text-ink/50">
                  +4
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="relative mx-auto max-w-[1240px] scroll-mt-8 px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-[700px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand">
              Everything you need
            </p>
            <h2 className="mt-4 font-display text-[42px] leading-[1.02] tracking-[-0.02em] text-ink sm:text-[56px]">
              The full chat experience. None of the extra weight.
            </h2>
            <p className="mt-5 max-w-[560px] text-[16px] leading-relaxed text-ink/55">
              Built for the way people actually talk: quick hellos, long threads, shared plans,
              and everything in between.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {FEATURES.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="group relative overflow-hidden rounded-[28px] border border-ink/[0.07] bg-surface p-6 shadow-[0_18px_44px_-36px_rgba(23,20,47,0.5)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_28px_54px_-34px_rgba(23,20,47,0.45)] sm:p-7"
                >
                  <div className="flex items-start justify-between">
                    <span className={`grid size-12 place-items-center rounded-2xl ${feature.tint}`}>
                      <Icon size={21} />
                    </span>
                    <span className="font-display text-3xl italic text-ink/15">0{index + 1}</span>
                  </div>
                  <h3 className="mt-6 text-[19px] font-semibold tracking-[-0.025em] text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed text-ink/55">{feature.body}</p>

                  {index === 0 && (
                    <div className="mt-6 flex items-center gap-2 rounded-2xl bg-paper/70 px-3.5 py-3 text-[12px] text-ink/50">
                      <span className="flex gap-1">
                        <span className="size-1.5 animate-bounce-dot rounded-full bg-brand" />
                        <span className="size-1.5 animate-bounce-dot rounded-full bg-brand [animation-delay:150ms]" />
                        <span className="size-1.5 animate-bounce-dot rounded-full bg-brand [animation-delay:300ms]" />
                      </span>
                      Maya is typing
                      <span className="ml-auto inline-flex items-center gap-1 font-medium text-emerald-600">
                        <CheckCheck size={13} /> Seen
                      </span>
                    </div>
                  )}
                  {index === 1 && (
                    <div className="mt-6 flex items-center gap-2 rounded-2xl bg-paper/70 px-3.5 py-3">
                      <div className="flex -space-x-2">
                        {["from-[#ff7a59] to-[#ffb199]", "from-[#6c5ce7] to-[#a29bfe]", "from-[#0ea5a4] to-[#67e8f9]"].map(
                          (cls) => (
                            <span
                              key={cls}
                              className={`size-7 rounded-full bg-gradient-to-br ${cls} ring-2 ring-paper/70`}
                            />
                          ),
                        )}
                      </div>
                      <span className="text-[12px] text-ink/50">3 people here now</span>
                      <span className="ml-auto rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-ink/55">
                        + Add people
                      </span>
                    </div>
                  )}
                  {index === 2 && (
                    <div className="mt-6 flex items-center gap-2.5 rounded-2xl bg-paper/70 px-3.5 py-3">
                      <span className="grid size-9 place-items-center rounded-xl bg-card text-brand shadow-sm">
                        <ImageIcon size={16} />
                      </span>
                      <div className="h-9 flex-1 rounded-xl bg-gradient-to-r from-[#c9c1ff] via-[#ffd0c3] to-[#bdeee6]" />
                      <span className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-ink/55">
                        <Reply size={12} /> Reply
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Details strip */}
        <section id="details" className="mx-auto max-w-[1240px] scroll-mt-8 px-5 sm:px-8">
          <div className="rounded-[32px] border border-ink/[0.07] bg-card/65 px-6 py-8 backdrop-blur sm:px-9">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-contrast text-on-contrast">
                  <MessagesSquare size={19} />
                </span>
                <div>
                  <p className="text-[15px] font-semibold tracking-[-0.02em]">Everything inside, from day one</p>
                  <p className="text-[13px] text-ink/50">No add-ons. No surprise paywalls.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {DETAILS.map((detail) => (
                  <span
                    key={detail}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink/[0.07] bg-surface px-3.5 py-1.5 text-[12.5px] font-medium text-ink/65"
                  >
                    <Check size={13} className="text-brand" /> {detail}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto max-w-[1240px] scroll-mt-8 px-5 py-20 sm:px-8 lg:py-28">
          <div className="relative overflow-hidden rounded-[36px] bg-rail px-6 py-12 text-white sm:px-10 lg:px-16 lg:py-16">
            <div className="pointer-events-none absolute -right-20 -top-28 size-[420px] rounded-full bg-[#6c5ce7]/40 blur-[110px]" />
            <div className="pointer-events-none absolute -bottom-32 left-1/4 size-[360px] rounded-full bg-[#ff7a59]/25 blur-[110px]" />
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.06]"
              style={{
                backgroundImage: "radial-gradient(#fff 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            />

            <div className="relative grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ffb39f]">
                  How it works
                </p>
                <h2 className="mt-4 font-display text-[42px] leading-[1.02] tracking-[-0.02em] sm:text-[54px]">
                  From hello to happening in three steps.
                </h2>
                <p className="mt-5 max-w-[420px] text-[15px] leading-relaxed text-white/55">
                  Connectly runs on Next.js and Supabase. Create a free account, find your people,
                  and start talking. Your session stays signed in across visits.
                </p>
                <Link
                  href="/signup"
                  className="group mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#17142f] transition hover:bg-white/90"
                >
                  Create your free account
                  <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
                </Link>
              </div>

              <ol className="space-y-3">
                {[
                  {
                    title: "Create your account",
                    body: "Pick a display name and username. Confirm your email if your project asks for it.",
                  },
                  {
                    title: "Find your people",
                    body: "Open a direct chat from the people list, or start a group and add everyone at once.",
                  },
                  {
                    title: "Talk in real time",
                    body: "Send messages, photos, and files. Edit, react, reply, and see when your message is read.",
                  },
                ].map((step, index) => (
                  <li
                    key={step.title}
                    className="flex items-start gap-4 rounded-[24px] border border-white/10 bg-white/[0.06] p-5 backdrop-blur-sm sm:p-6"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-white/10 font-display text-xl italic text-white">
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="text-[16px] font-semibold tracking-[-0.01em]">{step.title}</h3>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-white/55">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-[1240px] px-5 pb-20 sm:px-8 lg:pb-28">
          <div className="relative overflow-hidden rounded-[36px] bg-[linear-gradient(135deg,#7565ff_0%,#5a49e8_55%,#4a3ad0_100%)] px-6 py-12 text-center text-white shadow-[0_34px_70px_-34px_rgba(90,73,232,0.9)] sm:px-10 lg:py-16">
            <div className="pointer-events-none absolute -left-16 -top-24 size-72 rounded-full bg-white/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 -right-10 size-80 rounded-full bg-[#ff7a59]/35 blur-3xl" />
            <Sparkles size={24} className="relative mx-auto text-[#ffd4c8]" />
            <h2 className="relative mx-auto mt-4 max-w-[720px] font-display text-[42px] leading-[1.02] tracking-[-0.02em] sm:text-[56px]">
              Someone is waiting to hear from you.
            </h2>
            <p className="relative mx-auto mt-4 max-w-[500px] text-[15.5px] leading-relaxed text-white/75">
              Set up your free account in under a minute and send the first message.
            </p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/signup"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#17142f] shadow-lg transition hover:bg-white/90"
              >
                Get started free <ArrowRight size={16} />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-12 items-center rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/15"
              >
                Sign in
              </Link>
            </div>
            <p className="relative mt-6 inline-flex items-center gap-1.5 text-xs text-white/60">
              <LockKeyhole size={13} /> Your conversations are protected by row-level security.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink/[0.07]">
        <div className="mx-auto flex max-w-[1240px] flex-col items-start justify-between gap-5 px-5 py-8 sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="hidden text-sm text-ink/40 sm:inline">Closer conversations, every day.</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink/50">
            <a href="#features" className="transition hover:text-ink">
              Features
            </a>
            <Link href="/login" className="transition hover:text-ink">
              Sign in
            </Link>
            <Link href="/signup" className="transition hover:text-ink">
              Create account
            </Link>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink/35">
              <LockKeyhole size={13} /> Private by design
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
