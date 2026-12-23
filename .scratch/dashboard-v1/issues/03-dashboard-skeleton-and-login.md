# 03: Dashboard skeleton and login

**What to build:** A User signs in to a server-rendered Next.js dashboard, sees the four empty pages (Overview, Minco Plan, PAS Members, Chatbot Analytics) and signs out. This ticket creates the dashboard project.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] An operator creates an account with a server command; the account carries a role (one value for now)
- [x] Passwords are stored as bcrypt hashes; session cookies are HttpOnly, Secure and SameSite
- [x] Every page except sign-in requires a session
- [x] Sign-in and navigation use the Superstar Agency palette (primary `#0141FB` with white), defined once as CSS variables that later charts reuse
- [x] The repository ignores the samples folder and database files before the first commit
- [x] Tests drive the built app over HTTP with a temporary database
