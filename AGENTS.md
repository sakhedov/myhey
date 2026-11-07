<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture
- Screens call same-origin `/api/*` server routes (content, profile, assistant); `src/lib/auth.tsx` patches `fetch` to attach the Cloud auth bearer token. Why: keeps the migrated app's screens unchanged.
- `/api/*` handlers authenticate via `src/lib/server-actor.ts` (user-scoped client, RLS applies); the admin client is only for notification fan-out, storage signing and account creation after a role check.
- Roles live in `user_roles` (highest of superadmin > admin > teacher > student via `primary_role`); never store roles on `profiles`.
- The Drizzle migration set is intentionally empty: the existing `public` tables predate Drizzle and are not recorded in the journal, so new migrations must be additive only (never `CREATE TABLE` for a table that already exists) and history must never be reconstructed with `drizzle-kit generate`/`pull`.
- Lesson files live in the private `lesson-materials` bucket; downloads are short-lived signed URLs returned with the list.
- Mobile glass navigation uses a lazy client-only Glisse adapter; theme values and mobile surfaces stay in shared CSS, preserving desktop styling and avoiding browser effects during SSR.
- The offline service worker registers only on published hosts; preview/dev hosts unregister it and clear caches. Why: it served stale dev modules on phones and broke loading.
- Install guarded module-load recovery before bootstrap scripts (window errors, failed module script tags, Vite preload errors, and the root error screen); reload at most once per minute. Why: stale or interrupted code loads can fail before or after React mounts, and repeated reloads must not loop.
- ThemeProvider alone synchronizes browser chrome from the unanimated root background, converted to sRGB hex; competing body observers would capture the previous theme during transitions.
- The AI assistant (`/api/assistant`) injects a role-scoped APP DATA brief from `src/lib/assistant-context.ts` (sample timetable plus RLS-filtered database rows) into the system prompt and streams NDJSON text deltas via `@lovable.dev/ai-gateway`. Why: answers about schedule/exams/grades stay grounded and limited to what the caller may see.
