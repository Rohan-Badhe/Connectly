# Connectly

Connectly is a real-time messaging web app built with **Next.js 16 (App Router)** and **Supabase**. It runs on free tiers and uses no custom Node.js server: pages, the auth callback, and the session proxy all run through Next.js.

## Features

- Email/password accounts with email confirmation, sign-in, forgot password, password reset, and sign-out.
- Direct messages and group conversations.
- Real-time messages, edits, deletes, and emoji reactions.
- Typing indicators and online presence.
- Read receipts (`Seen` for direct chats, `Seen by X of Y` for groups).
- Replies, message editing, and soft deletes that show "This message was deleted".
- Photo and file attachments: up to 4 files per message, 10 MB each, with private signed URLs and an image lightbox.
- Unread counts, newest-first conversation list, and conversation search.
- People directory, new direct chat, new group, add people to a group, and leave group.
- Profile editor: display name, username, bio, and avatar upload.
- One-to-one voice calls and video calls (WebRTC, browser to browser) with mute, camera on/off, camera switch, and call timer.
- Four calm themes (Cream, Sage, Ocean, Night) chosen in the profile panel and saved on the device.
- Twelve emoji reactions per message (tap the smile icon, or tap an existing reaction to add or remove yours).
- Optional app lock: a 4–6 digit PIN is asked before chats open in that browser.
- Installable as an app (PWA): manifest, icons, service worker, and an offline page. Open the profile panel and use "Install app".
- Message history pagination (50 messages per page).
- Mobile-friendly layout: three-pane workspace on desktop, two-pane on tablet, one-pane list/chat switch on phones, safe-area padding, and 16px inputs so iOS Safari does not zoom on focus.
- Modern custom UI with Tailwind CSS v4, Geist, and Instrument Serif.

## Stack

| Layer | Service | Free tier use |
| --- | --- | --- |
| Web app | Next.js 16 on Vercel Hobby | Serverless/static hosting |
| Database | Supabase Postgres | 500 MB |
| Auth | Supabase Auth | Email/password |
| Files | Supabase Storage | 1 GB, two private/public buckets |
| Realtime | Supabase Realtime | Postgres Changes, Broadcast, Presence |
| Styling | Tailwind CSS v4 | Build-time |

The app uses only the public Supabase URL and anon/publishable key in the browser. Row Level Security (RLS) enforces access. Never put a service-role key in this app.

## Folder structure

```text
.
├── README.md
├── .env.example
├── next.config.ts
├── eslint.config.mjs
├── package.json
├── supabase/
│   └── migrations/
│       └── 20261215000000_connectly_init.sql   # tables, RPCs, RLS, storage, realtime
└── src/
    ├── proxy.ts                                # Next.js 16 proxy: session refresh + route guards
    ├── app/
    │   ├── layout.tsx                          # fonts, metadata, toaster
    │   ├── globals.css                         # Tailwind v4 theme, animations, chat canvas
    │   ├── icon.svg
    │   ├── page.tsx                            # marketing landing page
    │   ├── (auth)/
    │   │   ├── login/page.tsx
    │   │   ├── signup/page.tsx
    │   │   ├── forgot-password/page.tsx
    │   │   └── reset-password/page.tsx
    │   ├── auth/callback/route.ts              # exchanges email-link code for a session
    │   └── chat/page.tsx                       # auth guard + chat workspace entry
    ├── components/
    │   ├── auth/                               # auth shell, forms, form alert, setup checklist
    │   ├── chat/
    │   │   ├── chat-app.tsx                    # workspace state, inbox stream, presence
    │   │   ├── chat-window.tsx                 # active conversation, message stream, typing
    │   │   ├── sidebar.tsx                     # search, conversation list, unread badges
    │   │   ├── nav-rail.tsx
    │   │   ├── message-bubble.tsx              # replies, reactions, edit/delete, attachments, receipts
    │   │   ├── message-composer.tsx            # text, files, reply preview, typing signal
    │   │   ├── new-chat-modal.tsx              # direct + group creation
    │   │   ├── group-details-modal.tsx         # members, add people, leave
    │   │   ├── profile-modal.tsx               # display name, username, bio, avatar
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
        ├── constants.ts                        # limits and mime types
        └── env.ts                              # env checks, no secrets exposed
```

## Setup

### 1. Create a free Supabase project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and create a project on the Free plan.
2. Wait until the database is ready.
3. Open **Project Settings → API** and copy:
   - **Project URL**
   - **anon / publishable key**

### 2. Apply the database migration

**Option A: SQL Editor (fastest)**

1. Open **SQL Editor → New query** in the Supabase dashboard.
2. Paste the full contents of `supabase/migrations/20261215000000_connectly_init.sql`.
3. Run it. It is written to be re-runnable.

**Option B: Supabase CLI**

```bash
npx supabase login
npx supabase init
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

The migration creates:

- Tables: `profiles`, `conversations`, `conversation_members`, `messages`, `attachments`, `message_reactions`
- Types: `conversation_kind`, `conversation_summary`
- Triggers: profile creation on signup, updated-at timestamps, reply validation, conversation activity timestamp
- RPCs: `send_message`, `edit_message`, `delete_message`, `create_direct_conversation`, `create_group_conversation`, `add_conversation_members`, `leave_conversation`, `mark_conversation_read`, `get_my_conversations`
- RLS policies for every table, plus forced RPC-only writes for conversations, membership, messages, and attachments
- Storage buckets and policies: `avatars` (public read, 2 MB) and `chat-attachments` (private, 10 MB)
- Realtime publication entries and `replica identity full` for delete/update events

If your project already had a `supabase_realtime` publication, the migration adds the four tables only when missing.

### 3. Configure Auth redirect URLs

In **Authentication → URL Configuration**:

- **Site URL**: `http://localhost:3000` for local work, then your production URL.
- **Redirect URLs** (add each one you use):
  - `http://localhost:3000/auth/callback`
  - `https://your-production-domain.com/auth/callback`

In **Authentication → Providers → Email**:

- Keep **Enable email confirmations** on for production. New members then receive a confirmation link. The signup screen handles both on and off states.
- Keep **Enable email change confirmations** on if you later add email changes.

Password reset emails redirect to `/auth/callback?next=/reset-password`, then to the reset form.

**Make email links work in any browser (recommended).** By default, Supabase email links use a PKCE code that only works in the same browser where the form was sent. That fails when the link opens in a mail app or another browser, and the app shows "That sign-in link is invalid or has expired." To avoid this, open **Authentication → Email Templates** and replace the button link in the **Confirm signup** template with:

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=signup&next=/chat">Confirm email address</a>
```

And in the **Reset password** template:

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Reset password</a>
```

Set **Site URL** to the address where the app runs (for example `http://localhost:3001`) so `{{ .SiteURL }}` points to the app.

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
```

`NEXT_PUBLIC_SITE_URL` is used for signup confirmation and password reset redirects. If it is not set, the app uses the current browser origin.

### 5. Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 6. Try it with two accounts

1. Sign up as Maya in one browser (or a normal window).
2. Sign up as Jordan in a private window. Confirm both emails if confirmations are on.
3. As Maya, click the compose button, find Jordan, and send a message.
4. Reply, react, edit, attach a photo, and check that the other window updates instantly.
5. Create a group with both accounts, add a third account, and try leaving the group.

## Production deployment (free)

### Vercel Hobby

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import it at [vercel.com/new](https://vercel.com/new). Framework preset: **Next.js**. Build command: `npm run build`. Output: default.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in **Project Settings → Environment Variables**. Add `NEXT_PUBLIC_SITE_URL` with your production URL.
4. Deploy.
5. Add `https://your-domain.vercel.app/auth/callback` to Supabase **Redirect URLs** and set **Site URL** to the deployment URL.
6. Do not add a custom server, `server.js`, or `output: "standalone"` for Vercel. The app uses Next.js route handlers and the proxy only.

### Free-tier notes

- Supabase Free projects pause after about one week without activity. Open the dashboard or run a scheduled health check if that matters for you.
- Free Realtime supports a limited number of concurrent connections and messages per month. The app subscribes to one inbox channel, one presence channel, one active conversation channel, and one typing channel per open tab, so keep that budget in mind.
- Storage objects for a deleted message are removed before the soft delete. If a browser closes between upload and the send RPC, an unreferenced object can remain in `chat-attachments`. Add a scheduled cleanup that compares `storage.objects` with `public.attachments` if you expect many interrupted uploads.
- Uploads are capped at 4 files per message, 10 MB each, matching the bucket limit.

## Security model

- **RLS everywhere.** Every public table has RLS enabled. Signed-in users can read their own profile and profiles of other members for discovery, conversations they belong to, members of those conversations, messages and attachments in those conversations, and reactions on those messages.
- **No direct writes to core tables.** Conversation creation, membership changes, message sending, edits, deletes, and read-state updates go through `SECURITY DEFINER` RPCs that check `auth.uid()` and membership. Direct table privileges for those writes are revoked.
- **Narrow client writes.** Clients can update only their own profile and insert/delete only their own reactions. Reaction writes also check conversation membership.
- **Private attachments.** `chat-attachments` is a private bucket. Members receive one-day signed URLs. Storage policies check membership by the conversation id in the object path. Attached files can be deleted only by their uploader while the attachment row exists; unattached uploads from a failed send can be removed by a member of that conversation. `send_message` rolls attachments and message creation into one transaction, so failed sends normally leave no orphan row.
- **Profile avatars.** `avatars` is public for display, but uploads/updates/deletes are limited to files under `auth.uid()/`.
- **Validation.** Database constraints and RPC checks cap message length at 4000 characters, group names at 80, bios at 160, usernames at 24 with a lowercase pattern, and files at 10 MB. The client validates before upload as a first pass.
- **Soft deletes.** Deleting a message clears its body and hides attachments and reactions for everyone. Message rows and metadata stay for history consistency.
- **Auth guard.** `src/proxy.ts` refreshes the Supabase session and redirects unauthenticated `/chat` requests to `/login`. `/chat/page.tsx` repeats the check on the server. RLS is the final authority for all data.

## How realtime works

- `messages` and `message_reactions` are in the `supabase_realtime` publication. The sidebar listens for `messages` inserts/updates; the open chat listens for inserts, updates, and reaction changes.
- `conversation_members` changes trigger a debounced reload of conversation summaries and member read state. This covers being added to a group, reading a message, leaving, and unread counts.
- Typing uses a per-conversation Realtime Broadcast channel (`typing:<conversationId>`). Signals stop after 2.5 seconds of inactivity and expire after 5 seconds.
- Presence uses one shared channel (`connectly:presence`) keyed by user id. Online state drives green dots and header status.
- If the inbox channel drops, the UI shows a reconnecting banner. When the tab becomes visible again, the app refreshes conversation summaries and last-seen time.

## Themes, privacy lock, and install

- **Themes.** Every color comes from CSS variables in `src/app/globals.css` (`cream`, `sage`, `ocean`, `night`). The choice is saved in `localStorage` as `connectly:theme` and applied by a tiny script in `src/app/layout.tsx` before the page paints, so there is no flash. Add a theme by adding one `[data-theme="..."]` block and one entry in `src/lib/theme.ts`.
- **Who can read messages.** All chats are protected by Row Level Security: only members of a conversation can read its messages, reactions, and attachments. No other account can see your messages, and the anon key alone returns nothing.
- **App lock.** This is an extra screen lock for people who use your browser or phone. It stores a salted hash of the PIN in `localStorage` (keyed by your user id), and asks for it on each new browser session or after "Lock now". It is not encryption and can be reset by signing out and clearing site data. The messages stay readable by you in the Supabase dashboard, as before.
- **Install as an app.** `src/app/manifest.ts` and `public/sw.js` make the site installable. On Android and desktop Chrome/Edge, an "Install app" button appears in the profile panel when the browser offers its prompt. On iPhone and iPad, use Safari's Share → Add to Home Screen. The service worker is registered only in production builds (`npm run build && npm run start` or Vercel). The app stores no message data in its cache; it only caches static files and an offline page.
- **App stores.** A PWA installs from the browser without a store. A real Play Store or App Store package would need a wrapper such as Capacitor, which is outside this project.

## How calls work

- Calls are one-to-one and use WebRTC: audio and video go directly between the two browsers. No media passes through Supabase or any other server.
- Supabase Realtime Broadcast carries only the call setup messages: an invite on `user-calls:<userId>` and the offer/answer/ICE exchange on `call:<callId>`. No SQL migration is needed.
- The caller must see the other person online (green dot). Both users need a browser with microphone/camera access. Browsers only allow microphone and camera on `localhost` or HTTPS, so on a phone use the deployed HTTPS URL, not a plain `http://192.168.x.x` address.
- Only public STUN servers are used. On strict mobile or office networks where a direct connection cannot be made, a call may fail to connect. Adding a TURN server (for example Metered or Cloudflare Calls) fixes that, and a TURN relay carries the media.
- Calls are not recorded and not stored. Video calls use the front camera by default; the switch button appears when the device has more than one camera.

## Scripts

```bash
npm run dev        # local development
npm run build      # production build
npm run start      # serve the production build (Next.js, no custom server)
npm run lint       # ESLint
npm run typecheck  # TypeScript, no emit
```

## Troubleshooting

| Symptom | Likely fix |
| --- | --- |
| Login page shows the setup checklist | Env vars are missing in `.env.local`. Add both and restart `npm run dev`. |
| "Your profile could not be found" | The SQL migration did not run, or the `on_auth_user_created` trigger was removed. Re-run the migration and sign up again. |
| Confirmation or reset links go to the wrong URL | Add the exact `/auth/callback` URL in Supabase Auth → URL Configuration and set `NEXT_PUBLIC_SITE_URL`. |
| Messages send but the other tab does not update | Check that `messages`, `message_reactions`, `conversation_members`, and `conversations` are in the `supabase_realtime` publication. The migration adds them. Then check the reconnecting banner. |
| Call button says the other person is offline | Presence must be connected in both tabs. Open the app in two browsers or devices and sign in with two accounts. |
| Call rings, then fails or has no sound or video | Allow microphone and camera in the browser. On phones use HTTPS. On strict networks a TURN server is needed (see "How calls work"). |
| Attachments upload but do not display | Re-run the migration so the `chat-attachments` bucket and storage policies exist. Confirm signed URL creation in the browser console/network tab. |
| "That username is already taken" | Usernames are unique case-insensitively. Pick another. |
| Signup says "Check your inbox" but no email arrives | Check spam, or configure custom SMTP in Supabase. The built-in email service is rate-limited and intended for testing. |
| Realtime works in one tab but not after a database reset | Re-run the migration or add the tables to the publication manually in Database → Publications. |

## Design notes

- The visual system uses warm paper, deep ink, violet, and coral accents. Display headings use Instrument Serif; UI text uses Geist.
- The app shell is a dark navigation rail, a warm conversation panel, and a light chat canvas with a subtle dotted pattern.
- Native `<dialog>` elements provide focus trapping and Escape handling for modals. The image lightbox adds its own Escape listener.
- All interactive controls have visible labels or `aria-label`s, and focus rings are visible on keyboard navigation.
- Message bubbles show action buttons on hover/focus on desktop and keep them visible on small screens.
