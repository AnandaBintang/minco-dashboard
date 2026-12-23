# Spec: Creator Community Dashboard v1

Status: ready-for-agent (test seams pending confirmation)

Vocabulary follows `CONTEXT.md`.

## Problem Statement

Management cannot see in one place what the Minco did during a week, how PAS membership moves, or how creators use the WhatsApp chatbot. Plan and member data sit in two Excel workbooks that are recapped by hand, and chatbot interactions are not recorded at all.

## Solution

A read-only web dashboard behind a login, with Overview, Minco Plan, PAS Members, and Chatbot Analytics pages. Excel workbooks are loaded with a command run on the server. The chatbot starts recording messages, and the dashboard reads that record.

## User Stories

### Access
1. As a User, I want to sign in with email and password, so that personal data is not public.
2. As a User, I want to sign out, so that a shared computer does not stay signed in.
3. As an operator, I want to create an account with a server command, so that no user management screen is needed.
4. As an operator, I want each account to carry a role, so that more roles can be added later without migrating accounts.

### Overview
5. As a User, I want total, completed, and not-yet-done Activities for a period, so that I can judge the Minco workload.
6. As a User, I want the latest PAS total and its net change, so that I can see whether PAS is growing.
7. As a User, I want conversation and unique creator counts, so that I can see how much the chatbot is used.
8. As a User, I want every figure to show its period and data date, so that I do not read stale data as current.

### Minco Plan
9. As a User, I want the Activities of a week grouped by day, so that I can see what the Minco did that week.
10. As a User, I want to filter by month, week, Minco, type, and status, so that I can narrow the list.
11. As a User, I want execution status and share status shown separately, so that done-but-not-shared work is visible.
12. As a User, I want an Activity's detail (pillar, campaign name, assigner, assets, executor, sharer, notes), so that I understand what was planned.
13. As a User, I want planned versus completed Activities per Minco, so that I can compare progress.
14. As a User, I want Activities per pillar, so that I can see where effort goes.
15. As a User, I want the weekly Activity trend, so that I can spot quiet and busy weeks.

### PAS Members
16. As a User, I want the PAS total over time, so that I can see the trend.
17. As a User, I want the net change per day and month, so that I can see rises and falls.
18. As a User, I want totals per PAS Volume where the recap provides them, so that I can compare volumes.
19. As a User, I want a searchable member directory, so that I can find a creator by name or username.
20. As a User, I want to filter the directory by region, niche, platform, and PAS Volume, so that I can pick creators for a campaign.
21. As a User, I want distributions by region, niche, platform, PAS Volume, GMV range, and follower count, so that I know the community's make-up.
22. As a User, I want distributions labelled with the number of profiles and their date, so that I do not confuse them with the official total.
23. As a User, I want missing values shown as "unknown", so that percentages are not misleading.

### Chatbot Analytics
24. As a User, I want incoming and outgoing messages per day, so that I can see chatbot load.
25. As a User, I want conversations and unique creators per day, so that I can see reach.
26. As a User, I want the most chosen menu items, so that I know what creators need.
27. As a User, I want the share of conversations handled by the chatbot versus passed to the Minco, so that I can measure automation.
28. As a User, I want the number of help requests, so that I can gauge Minco demand.
29. As a User, I want the unrecognized messages listed, so that the FAQ can be improved.
30. As a User, I want activity by hour of day, so that I know the peak times.
31. As a User, I want to read a creator's conversation history with name and number, so that I can trace a problem.
32. As a User, I want to see since when recording has run, so that empty earlier periods are not read as no activity.

### Import
33. As an operator, I want to import the Minco Plan workbook with one command, so that the dashboard reflects the plan.
34. As an operator, I want to import the PAS Members workbook with one command, so that the dashboard reflects membership.
35. As an operator, I want to import a newer version of the same workbook without duplicating data, so that weekly updates are safe.
36. As an operator, I want a rejected workbook to leave existing data untouched, so that a bad file does no damage.
37. As an operator, I want a clear error when a sheet or column is not where expected, so that I can fix the file.
38. As an operator, I want a preview with warnings (sheet and row) for ambiguous values, so that the team can correct the Excel before the data is applied.

### Chatbot recording and privacy
39. As a creator, I want the chatbot to reply exactly as before, so that recording does not affect me.
40. As a User, I want message text removed after 90 days while counts remain, so that trends survive without keeping chats forever.

## Implementation Decisions

### Shape
- Two processes on the same server, each with its own database on the existing MySQL server: the existing chatbot (Go) and a new dashboard (Next.js App Router, TypeScript, `mysql2`, pnpm). There is no separate dashboard backend. Pages are rendered on the server and charts are drawn with Chart.js. Next.js was chosen over Go and Astro for the expected growth into data editing and several roles.
- The dashboard owns its database (accounts, Activities, member profiles, member recap). It reads the chatbot database with a user that may only SELECT.
- No editing, user management, export, or upload screen.

### Brand
- Superstar Agency palette, after its Instagram feed: navy `#17255A` for large areas, muted blue `#2F4AA8` for accents, periwinkle for supporting series, white surfaces. The logo's `#0141FB` is not used on screen: it is too harsh over large areas.
- Neutrals and chart series are tints and shades of that blue. Status colors may use other hues, always with a text label.

### Chatbot changes
- Add a message log: event id (unique), chat id, direction (creator, bot, Minco), time (UTC), text (nullable), menu and chosen option, unrecognized flag, help-request flag.
- Record creator messages (including those received while paused), bot replies that were sent or whose outcome is unknown, and Minco messages typed on the phone. A media message is recorded without content. Group chats are not recorded.
- Redelivered webhooks and retries after a failed send must not create duplicate rows.
- Help requests are recorded even when the admin-group alert is debounced.
- Store each chat's display name and phone number once, resolved through the gateway, because a `@lid` chat id is not a phone number. A failed lookup never blocks a reply.
- Session cleanup does not delete log rows. The same periodic job nulls text older than 90 days.
- The chatbot writes with its own database user, limited to its database; dashboard reads do not block it.
- The chatbot PRD, database document, and agent instructions currently exclude history and analytics; update them with this change.

### Metric definitions
- Days and hours are in Asia/Jakarta.
- Conversation: one chat on one day in which the creator sent a message.
- Passed to Minco: a conversation with a help request or a Minco message. All others are handled by the chatbot.
- Unrecognized: a creator message answered with the fallback.
- Menu categories follow the live chatbot menu, not the labels in the requirements document.

### Minco Plan import
- Reads the current layout: one sheet per month (year from the sheet name), week blocks side by side, date rows separating days.
- Execution status: Done, or not done when blank. Share status: Shared, Hold, or not shared when blank. There is no in-progress status.
- "Per Minco" means the executor.
- Re-importing replaces the months present in the file.

### PAS Members import
- Official total and trend come from the quarterly recap sheets; directory and distributions come from the regional profile sheets. The two do not reconcile (9,757 on 15 Dec versus 2,822 rows dated 14 Oct), and the UI says which is which.
- Net change is computed from totals, not read from the sheet. Individual joins and leaves are not derived.
- Re-importing replaces both profile and recap data. The whole file is applied atomically.
- Platform: "Kreator Shopee = Ya" means TikTok and Shopee, otherwise TikTok only.
- Duplicate usernames are kept and reported.

### Data cleaning
- Normalized automatically: surrounding spaces, the leading `@` in usernames, unambiguous follower shorthand (`22,7k`, `12,8 rb`).
- Reported, not guessed: values such as `1.17`, recap dates that contradict their month header (the current November block), zero totals, and near-identical names (`Aida`, `Aidah`). Affected values are left out until the Excel is fixed.

### Accounts
- Passwords are stored as bcrypt hashes. Session cookies are HttpOnly, Secure, and SameSite. Every page except sign-in requires a session.

## Testing Decisions

- Test behavior through public entry points; do not assert on internal functions or HTML structure beyond the values shown.
- Chatbot seam (existing): signed webhook requests against the HTTP handler with a fake gateway and a temporary database, then check the message log. Prior art: the current webhook conversation and pause tests. Cover duplicates, rejected and unknown send outcomes, paused chats, help debounce, and text expiry.
- Dashboard seam (new, one): load synthetic workbooks through the import command entry point, then request pages from the HTTP handler over temporary databases. Cover re-import, a rejected file, each warning type, metric boundaries at midnight Jakarta, and access without a session.
- Fixtures are synthetic. The real samples contain personal data and are never committed.

## Out of Scope

Editing data, user management and additional roles, web upload, Excel or PDF export, individual join and leave history, in-progress Activity status, backfilling chatbot history, and automatic scheduled import.

## Further Notes

- Build order: chatbot recording first (data cannot be backfilled), then dashboard skeleton and login, Minco Plan, PAS Members, Chatbot Analytics and Overview.
- The samples folder must be ignored by git before the dashboard becomes a repository.
- Media messages being counted and the one-time name and number lookup were decided while writing this spec.
