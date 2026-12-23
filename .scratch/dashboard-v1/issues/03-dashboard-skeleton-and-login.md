# 03: Dashboard skeleton and login

**What to build:** A User signs in to a server-rendered Go dashboard, sees the four empty pages (Overview, Minco Plan, PAS Members, Chatbot Analytics) and signs out. This ticket creates the dashboard project.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] An operator creates an account with a server command; the account carries a role (one value for now)
- [ ] Passwords are stored as bcrypt hashes; session cookies are HttpOnly, Secure and SameSite
- [ ] Every page except sign-in requires a session
- [ ] Sign-in and navigation use the Superstar Agency palette (primary `#0141FB` with white), defined once as CSS variables that later charts reuse
- [ ] The repository ignores the samples folder and database files before the first commit
- [ ] Tests go through the HTTP handler with a temporary database
