# Connectly

**Connectly** is a calm, real-time messaging web app. It has direct chats, groups, photos and files, emoji reactions, voice and video calls, and an optional app lock. It also installs as an app on your phone or desktop.

It is built with **Next.js 16 (App Router)** and **Supabase**. It runs on free tiers, and it uses **no custom Node.js server**.

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Folder structure](#folder-structure)
4. [Setup guide](#setup-guide)
5. [Run locally](#run-locally)
6. [Try it with two accounts](#try-it-with-two-accounts)
7. [Deploy to Vercel (free)](#deploy-to-vercel-free)
8. [Security model](#security-model)
9. [How realtime works](#how-realtime-works)
10. [How calls work](#how-calls-work)
11. [Themes, privacy lock, and install](#themes-privacy-lock-and-install)
12. [Scripts](#scripts)
13. [Troubleshooting](#troubleshooting)
14. [Design notes](#design-notes)

---

## Features

### Accounts
- Email and password sign-up with email confirmation.
- Sign in, sign out, forgot password, and reset password.
- Profile editor: display name, username, bio, and avatar upload.

### Chats
- Direct messages and group conversations.
- Real-time messages, edits, deletes, and emoji reactions.
- 12 emoji reactions per message. Tap the smile icon, or tap an existing reaction to add or remove yours.
- Replies to messages.
- Soft delete: a deleted message shows "This message was deleted".
- Typing indicators and online presence (green dot).
- Read receipts: `Seen` in direct chats, `Seen by X of Y` in groups.
- Unread counts, newest-first conversation list, and conversation search.
- People directory, new direct chat, new group, add people to a group, and leave a group.
- Message history pagination (50 messages per page).

### Files and photos
- Photo and file attachments: up to 4 files per message, 10 MB each.
- Private attachments with one-day signed URLs.
- Image lightbox for photos.

### Calls
- One-to-one voice calls and video calls in the browser.
- Mute, camera on/off, camera switch, and a call timer.
- 35-second ring timeout.
- Background calls: when Connectly is in another tab or the screen is locked, a system notification and a soft custom chime alert you.
- Closed-app calls: Web Push wakes your device when Connectly is closed. Tap the notification to open the call.
- Custom ringtone: a soft D-major chime plays inside the app. It is gentle, not loud or shrill.

### Look and feel
- Four calm themes: **Cream**, **Sage**, **Ocean**, and **Night**.
- Theme choice is saved on the device and applied before the page paints (no flash).
- Mobile-friendly layout: three panes on desktop, two on tablet, one on phones with safe-area padding.
- 16px inputs on small screens, so iOS Safari does not zoom when you type.
- Custom UI with Tailwind CSS v4, Geist, and Instrument Serif.

### Privacy and install
- Optional **app lock**: a 4–6 digit PIN is asked before chats open in that browser.
- Installable as an app (PWA): manifest, icons, service worker, and an offline page.
- "Install app" button in the profile panel on Android and desktop Chrome/Edge.
- On iPhone and iPad: Safari → Share → Add to Home Screen.

---

## Tech stack

| Layer | Service | Free tier use |
| --- | --- | --- |
| Web app | Next.js 16 on Vercel Hobby | Serverless/static hosting |
| Database | Supabase Postgres | 500 MB |
| Auth | Supabase Auth | Email/password |
| Files | Supabase Storage | 1 GB, two buckets |
| Realtime | Supabase Realtime | Postgres Changes, Broadcast, Presence |
| Calls | WebRTC (browser to browser) | Free, public STUN only |
| Styling | Tailwind CSS v4 | Build-time |

The app uses only the public Supabase URL and the publishable (anon) key in the browser. Row Level Security (RLS) protects the data. **Never put a service-role key in this app.**

---

## Folder structure

```text
.
├── README.md
├── .env.example
├── next.config.ts
├── eslint.config.mjs
├── package.json
├── public/
│   ├── sw.js                                   # service worker (production only)
│   └── icons/                                  # PWA icons (192, 512, maskable, apple)
├── supabase/
│   └── migrations/
│       └── 20261215000000_connectly_init.sql   # tables, RPCs, RLS, storage, realtime
└── src/
    ├── proxy.ts                                # Next.js 16 proxy: session refresh + route guards
    ├── app/
    │   ├── layout.tsx                          # fonts, metadata, theme boot script, toaster
    │   ├── globals.css                         # Tailwind v4, theme palettes, chat canvas
    │   ├── manifest.ts                         # PWA manifest
    │   ├── page.tsx                            # landing page
    │   ├── offline/page.tsx                    # offline fallback page
    │   ├── (auth)/
    │   │   ├── login/page.tsx
    │   │   ├── signup/page.tsx
    │   │   ├── forgot-password/page.tsx
    │   │   └── reset-password/page.tsx
    │   ├── api/push/call/route.ts               # sends Web Push call alerts to a callee
    │   ├── auth/callback/route.ts              # exchanges email-link code or token for a session
    │   └── chat/page.tsx                       # auth guard + chat workspace entry
    ├── components/
    │   ├── auth/                               # auth shell, forms, alerts, setup checklist
    │   ├── pwa/pwa-boot.tsx                    # registers service worker + install prompt
    │   ├── chat/
    │   │   ├── chat-app.tsx                    # workspace state, inbox stream, presence, lock
    │   │   ├── chat-window.tsx                 # active conversation, messages, call buttons
    │   │   ├── sidebar.tsx                     # search, conversation list, unread badges
    │   │   ├── nav-rail.tsx
    │   │   ├── message-bubble.tsx              # replies, reactions, edit/delete, attachments
    │   │   ├── message-composer.tsx            # text, files, reply preview, typing signal
    │   │   ├── call-overlay.tsx                # incoming/active call screen
    │   │   ├── app-lock-screen.tsx             # PIN lock screen
    │   │   ├── settings-panels.tsx             # theme, privacy lock, install settings
    │   │   ├── new-chat-modal.tsx              # direct + group creation
    │   │   ├── group-details-modal.tsx         # members, add people, leave
    │   │   ├── profile-modal.tsx               # profile + settings
    │   │   ├── empty-chat.tsx
    │   │   ├── image-lightbox.tsx
    │   │   └── typing-indicator.tsx
    │   └── ui/                                 # logo, avatar, modal, shared styles
    └── lib/
        ├── supabase/client.ts                  # browser client singleton
        ├── supabase/server.ts                  # cookie-based server client
        ├── supabase/proxy.ts                   # session refresh helper
        ├── data.ts                             # typed data access + RPC wrappers
        ├── types.ts                            # domain types
        ├── utils.ts                            # formatting, normalization, previews
        ├── constants.ts                        # limits, mime types, reaction emojis
        ├── env.ts                              # env checks, no secrets exposed
        ├── theme.ts                            # theme list, apply/read, pre-paint boot script
        ├── app-lock.ts                         # PIN hash and lock helpers
        ├── pwa.ts                              # install prompt + standalone helpers
        ├── push.ts                             # Web Push subscribe + call notifications
        ├── ringtone.ts                         # soft synthesized call ringtone (Web Audio)
        ├── use-call.ts                         # WebRTC call hook
        └── ...
```

---

## Setup guide

You need two free accounts: [Supabase](https://supabase.com) and [Vercel](https://vercel.com) (Vercel is only for the live site). For local work you only need Supabase and Node.js 20 or newer.

### 1. Create a free Supabase project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and create a project on the **Free** plan.
2. Wait until the database is ready.
3. Open **Project Settings → API** and copy:
   - **Project URL**
   - **anon / publishable key**

### 2. Apply the database migration

**Option A: SQL Editor (fastest)**

1. Open **SQL Editor → New query** in the Supabase dashboard.
2. Paste the full contents of `supabase/migrations/20261215000000_connectly_init.sql` and click **Run**. Then paste `supabase/migrations/20261216000000_call_push.sql` and click **Run**. Then paste `supabase/migrations/20261218000000_call_history_and_push.sql` and click **Run**. All scripts are safe to run more than once.

**Option B: Supabase CLI**

```bash
npx supabase login
npx supabase init
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

The migration creates:

- **Tables:** `profiles`, `conversations`, `conversation_members`, `messages`, `attachments`, `message_reactions`
- **Types:** `conversation_kind`, `conversation_summary`
- **Triggers:** profile creation on signup, updated-at timestamps, reply validation, conversation activity timestamp
- **RPCs:** `send_message`, `edit_message`, `delete_message`, `create_direct_conversation`, `create_group_conversation`, `add_conversation_members`, `leave_conversation`, `mark_conversation_read`, `get_my_conversations`
- **RLS policies** for every table, with RPC-only writes for conversations, membership, messages, and attachments
- **Storage buckets:** `avatars` (public read, 2 MB) and `chat-attachments` (private, 10 MB)
- **Realtime publication** entries and `replica identity full` for delete/update events

The second file, `20261216000000_call_push.sql`, adds the `push_subscriptions` table and three RPCs: `save_push_subscription`, `delete_push_subscription`, and `get_call_push_targets`. It is needed for call notifications when the app is closed.

The third file, `20261218000000_call_history_and_push.sql`, adds call log entries to chat history (`messages.kind`, `call_video`, `call_outcome`, `call_duration_seconds`, and the `log_call` RPC). It also adds `get_push_targets` for message notifications and `get_my_push_targets` for the test button.

If your project already has a `supabase_realtime` publication, the migration adds the four tables only when they are missing.

### 3. Configure Auth redirect URLs

In **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:3000` for local work, then your production URL.
- **Redirect URLs** (add each one you use):
  - `http://localhost:3000/auth/callback`
  - `https://your-production-domain.com/auth/callback`

In **Authentication → Sign In / Providers → Email**:

- Keep **Enable email confirmations** on for production. New members then get an 8-digit code by email. The signup screen handles both on and off states.
- Set **Email OTP Length** to **8**. Supabase allows 6 to 10 digits. The signup form expects exactly 8 digits.
- Keep **Enable email change confirmations** on if you add email changes later.

Password reset emails go to `/auth/callback?next=/reset-password`, then to the reset form.

**Signup uses an 8-digit code.** Open **Authentication → Email Templates**, edit **Confirm signup**, and put `{{ .Token }}` in the message, for example:

```html
<h2>Your Connectly code</h2>
<p>Enter this 8-digit code to activate your account:</p>
<p style="font-size:24px;font-weight:700;letter-spacing:4px">{{ .Token }}</p>
<p>This code expires in 1 hour.</p>
```

Remove `{{ .ConfirmationURL }}` from this template so the email contains the code only.

**Password reset links work in any browser.** By default, Supabase links use a PKCE code that only works in the same browser where the form was sent. In **Reset password**:

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Reset password</a>
```

Set **Site URL** to the address where the app runs (for example `http://localhost:3001` or `https://your-app.vercel.app`), so `{{ .SiteURL }}` points to the app.

### 4. Add environment variables

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
# Optional in production when you use a custom domain:
# NEXT_PUBLIC_SITE_URL=https://your-domain.com

# Web Push for call notifications when the app is closed
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-vapid-public-key
VAPID_PRIVATE_KEY=your-vapid-private-key
VAPID_SUBJECT=mailto:you@example.com
```

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Base URL only. Do **not** add `/rest/v1/` at the end. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | The publishable key (`sb_publishable_...`) or the legacy anon key. Safe in the browser. |
| `NEXT_PUBLIC_SITE_URL` | No | Used for signup confirmation and password reset links. If it is empty, the app uses the current browser origin. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | For closed-app calls | Public key for Web Push. Safe in the browser. |
| `VAPID_PRIVATE_KEY` | For closed-app calls | Secret key for Web Push. Keep it on the server only. |
| `VAPID_SUBJECT` | No | Contact address for push services, for example `mailto:you@example.com`. |

Generate a VAPID key pair with `npx web-push generate-vapid-keys`. Without these keys, calls still ring while Connectly is open, and the settings panel shows that call notifications are not set up.

Restart the dev server after you change `.env.local`.

---

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> If port 3000 is busy, Next.js picks the next free port (for example 3001). The address is printed in the terminal. Make sure Supabase **Site URL** and **Redirect URLs** match the port you use.

To test the production build and the service worker (PWA) locally:

```bash
npm run build
npm run start
```

---

## Try it with two accounts

1. Sign up as **Maya** in one browser.
2. Sign up as **Jordan** in a private window. Confirm both emails if confirmations are on.
3. As Maya, click the compose button, find Jordan, and send a message.
4. Reply, react, edit, attach a photo, and check that the other window updates at once.
5. Start a voice or video call from the chat header.
6. Create a group with both accounts, add a third account, and try leaving the group.
7. Open the profile panel and try the themes, the app lock, and "Install app".

---

## Deploy to Vercel (free)

### Steps

1. Push the repository to GitHub, GitLab, or Bitbucket. `.env.local` is ignored by git, so your keys are not pushed.
2. Import the repo at [vercel.com/new](https://vercel.com/new). Use the **Next.js** preset. Build command: `npm run build`. Output: default.
3. In **Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase base URL (no `/rest/v1/`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = your publishable key
   - `NEXT_PUBLIC_SITE_URL` = `https://your-app.vercel.app`
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` = the same values as in your `.env.local` (for closed-app call notifications)
4. Click **Deploy**.
5. In Supabase **Authentication → URL Configuration**:
   - **Site URL:** `https://your-app.vercel.app`
   - **Redirect URLs:** add `https://your-app.vercel.app/auth/callback`
6. Update the email templates (see [step 3](#3-configure-auth-redirect-urls)) so the links use `{{ .SiteURL }}`.
7. If you add or change an environment variable in Vercel, **redeploy**. The running site does not read the new value until a new deploy.

### Checklist before you go live

- [ ] Both SQL migrations ran in the production Supabase project (`connectly_init` and `call_push`).
- [ ] The VAPID env vars are added in Vercel (needed for calls when the app is closed).
- [ ] `NEXT_PUBLIC_SUPABASE_URL` has no `/rest/v1/` at the end.
- [ ] Supabase **Site URL** is the Vercel URL, not localhost.
- [ ] `https://your-app.vercel.app/auth/callback` is in **Redirect URLs**.
- [ ] Email templates use `{{ .SiteURL }}/auth/callback?token_hash=...`.
- [ ] Only the publishable key is in Vercel. The service-role key stays out of the app.
- [ ] You redeployed after the last env change.
- [ ] You signed up with a new email on the live site and the email link opened `/chat`.

### Common mistakes

- **Login sends you to localhost.** Supabase **Site URL** is still `http://localhost:3000`. Change it to your Vercel URL.
- **"Invalid API key" or fetch errors.** The URL ends with `/rest/v1/`. Remove it.
- **"That sign-in link is invalid or has expired."** The redirect URL is missing in Supabase, or the email templates still use the default link. Fix both.
- **Preview deploys fail auth.** Each preview URL is different. Add `https://*-your-team.vercel.app/auth/callback` to **Redirect URLs** if you want preview deploys to work.
- **No calls on a phone.** Browsers give microphone and camera access only on HTTPS. Use the Vercel URL, not `http://192.168.x.x`.

### Free-tier notes

- Supabase Free projects pause after about one week without activity. Open the dashboard now and then if that matters to you.
- Free Realtime has a limit on concurrent connections and messages per month. Each open tab subscribes to one inbox channel, one presence channel, one active conversation channel, and one typing channel.
- Storage objects for a deleted message are removed before the soft delete. If a browser closes between upload and the send call, an unreferenced object can stay in `chat-attachments`. Add a scheduled cleanup if you expect many interrupted uploads.
- Uploads are capped at 4 files per message, 10 MB each, matching the bucket limit.
- The built-in Supabase email service is rate-limited (about 2 emails per hour). For real use, configure custom SMTP in Supabase.

---

## Security model

- **RLS everywhere.** Every public table has RLS enabled. Signed-in users can read only their own profile, profiles of people they can chat with, conversations they belong to, members of those conversations, messages and attachments in those conversations, and reactions on those messages. No other account can see your messages. The anon key alone returns nothing.
- **No direct writes to core tables.** Conversation creation, membership changes, message sending, edits, deletes, and read-state updates go through `SECURITY DEFINER` RPCs that check `auth.uid()` and membership. Direct table privileges for those writes are revoked.
- **Narrow client writes.** Clients can update only their own profile and insert/delete only their own reactions. Reaction writes also check conversation membership.
- **Private attachments.** `chat-attachments` is a private bucket. Members receive one-day signed URLs. Storage policies check membership by the conversation id in the object path. Attached files can be deleted only by their uploader while the attachment row exists. Unattached uploads from a failed send can be removed by a member of that conversation. `send_message` rolls attachments and message creation into one transaction, so a failed send normally leaves no orphan row.
- **Profile avatars.** `avatars` is public for display, but uploads, updates, and deletes are limited to files under `auth.uid()/`.
- **Validation.** Database constraints and RPC checks cap message length at 4000 characters, group names at 80, bios at 160, usernames at 24 with a lowercase pattern, and files at 10 MB. The client validates before upload as a first pass.
- **Soft deletes.** Deleting a message clears its body and hides attachments and reactions for everyone. The message row and metadata stay for history consistency.
- **Auth guard.** `src/proxy.ts` refreshes the Supabase session and redirects unauthenticated `/chat` requests to `/login`. `/chat/page.tsx` repeats the check on the server. RLS is the final authority for all data.

---

## How realtime works

- `messages` and `message_reactions` are in the `supabase_realtime` publication. The sidebar listens for `messages` inserts and updates. The open chat listens for inserts, updates, and reaction changes.
- `conversation_members` changes trigger a debounced reload of conversation summaries and member read state. This covers being added to a group, reading a message, leaving, and unread counts.
- **Typing** uses a per-conversation Realtime Broadcast channel (`typing:<conversationId>`). Signals stop after 2.5 seconds of inactivity and expire after 5 seconds.
- **Presence** uses one shared channel (`connectly:presence`) keyed by user id. Online state drives green dots and header status.
- If the inbox channel drops, the UI shows a reconnecting banner. When the tab becomes visible again, the app refreshes conversation summaries and last-seen time.

---

## How calls work

- Calls are one-to-one and use WebRTC. Audio and video go directly between the two browsers. No media passes through Supabase or any other server.
- Supabase Realtime Broadcast carries only the call setup messages: an invite on `user-calls:<userId>` and the offer/answer/ICE exchange on `call:<callId>`. No SQL migration is needed.
- The caller must see the other person online (green dot). Both users need a browser with microphone and camera access.
- Browsers allow microphone and camera only on `localhost` or HTTPS. On a phone, use the deployed HTTPS URL, not a plain `http://192.168.x.x` address.
- Only public STUN servers are used. On strict mobile or office networks where a direct connection fails, a call may not connect. Adding a TURN server (for example Metered or Cloudflare Calls) fixes that, and a TURN relay carries the media.
- Calls are not recorded. Each finished call adds a small call entry to the chat history (answered, missed, declined or canceled, with duration when answered). Video calls use the front camera by default. The switch button appears when the device has more than one camera.

### Call notifications and ringtone

- **App open in a tab, even in the background:** Supabase Realtime delivers the invite. Connectly shows the call screen, plays the soft chime, and shows a system notification if the tab is hidden.
- **App closed (or the phone screen is off):** the caller's browser calls `/api/push/call`, and the server sends a Web Push message to the callee's subscribed devices. The service worker shows "Maya is calling" with the system notification sound. Tap it to open the call.
- **Handshake:** a push can only carry a small alert, not the live call. When the app opens from the notification, it joins the call channel. The caller is still ringing for up to 35 seconds, so the call connects when you tap Accept.
- **Message notifications:** after you send a message, the server sends a Web Push alert to the other members' saved devices. If the receiver's app is closed or in the background, the phone shows the message and sound. Tap it to open that chat.
- **Enable it:** open the profile panel → **Call and message notifications** → **Turn on notifications** and allow notifications. Each device is saved separately. Use **Send test** to check this device. If the test fails, the message tells you why.
- **Custom ringtone:** Connectly uses a small synthesized chime (Web Audio, no audio file). It plays a soft D-major chime every 2.9 seconds while a call rings, with a quieter tone for outgoing calls. Browsers do not allow a custom sound for closed-app push messages, so the device plays its own notification sound there; the chime starts as soon as the app opens.
- **Limits:** iPhone and iPad need the app added to the Home Screen (iOS 16.4 or newer) for Web Push. Notifications need HTTPS or `localhost`. If a user never enabled notifications, calls only reach tabs where the app is open.

---

## Themes, privacy lock, and install

### Themes
Every color comes from CSS variables in `src/app/globals.css` (`cream`, `sage`, `ocean`, `night`). The choice is saved in `localStorage` as `connectly:theme` and applied by a small script in `src/app/layout.tsx` before the page paints, so there is no flash. To add a theme, add one `[data-theme="..."]` block and one entry in `src/lib/theme.ts`.

### App lock
This is an extra screen lock for people who also use your browser or phone. It stores a salted hash of the PIN in `localStorage` (keyed by your user id) and asks for it on each new browser session or after **Lock now**.

The app lock is **not encryption**. It can be reset by signing out and clearing site data. Only Row Level Security controls who can read messages.

### Install as an app (PWA)
- `src/app/manifest.ts` and `public/sw.js` make the site installable.
- On Android and desktop Chrome/Edge, an **Install app** button appears in the profile panel when the browser offers its prompt.
- On iPhone and iPad, use Safari → Share → Add to Home Screen.
- The service worker runs only in production builds (`npm run build && npm run start`, or Vercel). It caches static files and an offline page. It does not cache message data.
- **App stores:** a PWA installs from the browser without a store. A real Play Store or App Store package needs a wrapper such as Capacitor, which is outside this project.

---

## Scripts

```bash
npm run dev        # local development
npm run build      # production build
npm run start      # serve the production build (Next.js, no custom server)
npm run lint       # ESLint
npm run typecheck  # TypeScript check, no output files
```

---

## Troubleshooting

| Symptom | Likely fix |
| --- | --- |
| Login page shows the setup checklist | Env vars are missing in `.env.local`. Add both and restart `npm run dev`. |
| "Your profile could not be found" | The SQL migration did not run, or the `on_auth_user_created` trigger was removed. Re-run the migration and sign up again. |
| Signup code is rejected or the email shows no code | Set **Email OTP Length** to **8** in Supabase Auth → Email, and put `{{ .Token }}` in the **Confirm signup** template. |
| Reset links go to the wrong URL | Add the exact `/auth/callback` URL in Supabase Auth → URL Configuration and set `NEXT_PUBLIC_SITE_URL`. |
| "That sign-in link is invalid or has expired" | Update the email templates to the `token_hash` links in [step 3](#3-configure-auth-redirect-urls). |
| "Too many attempts. Wait a moment and try again." | The built-in Supabase email limit was hit (about 2 per hour). Wait, or set up custom SMTP. |
| Messages send but the other tab does not update | Check that `messages`, `message_reactions`, `conversation_members`, and `conversations` are in the `supabase_realtime` publication. The migration adds them. Then check the reconnecting banner. |
| Call button says the other person is offline | Presence must be connected in both tabs. Open the app in two browsers or devices and sign in with two accounts. |
| Call rings, then fails or has no sound or video | Allow microphone and camera in the browser. On phones use HTTPS. On strict networks a TURN server is needed (see [How calls work](#how-calls-work)). |
| "Turn on call notifications" button does not appear or says not set up | Add the VAPID env vars and restart, then run `20261216000000_call_push.sql` in Supabase. Push needs a production build or Vercel, not `npm run dev`. |
| No notification when Connectly is closed | Turn on call notifications in the profile panel and allow the browser permission. On iPhone, add the app to the Home Screen first. |
| Attachments upload but do not display | Re-run the migration so the `chat-attachments` bucket and storage policies exist. Check signed URL creation in the browser network tab. |
| "That username is already taken" | Usernames are unique and case-insensitive. Pick another. |
| Signup says "Check your inbox" but no email arrives | Check spam, or configure custom SMTP in Supabase. |
| Realtime works in one tab but not after a database reset | Re-run the migration, or add the tables to the publication in Database → Publications. |
| "Could not find a relationship between 'messages' and 'messages'" | Make sure `src/lib/data.ts` uses the reply embed hint `reply:messages!reply_to_id(...)`. |
| Theme looks wrong after an update | Clear site data for the site, or pick a theme again in the profile panel. |
| Service worker or "Install app" does not show in dev | The service worker runs only in a production build. Run `npm run build && npm run start`. |

---

## Design notes

- The visual system uses warm paper, deep ink, violet, and coral accents. Each theme swaps these colors through CSS variables.
- Display headings use Instrument Serif. UI text uses Geist.
- The app shell is a navigation rail, a conversation panel, and a chat canvas with a subtle dotted pattern.
- Native `<dialog>` elements provide focus trapping and Escape handling for modals. The image lightbox adds its own Escape listener.
- All interactive controls have visible labels or `aria-label`s, and focus rings are visible on keyboard navigation.
- Message bubbles show action buttons on hover or focus on desktop and keep them visible on small screens.
- `<html>` and `<body>` use `suppressHydrationWarning`, so browser extensions that change the page do not cause console warnings.
