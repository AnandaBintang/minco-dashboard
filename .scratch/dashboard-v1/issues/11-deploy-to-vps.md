# 11: Deploy chatbot and dashboard on the VPS

**What to build:** Both processes run on the company server and the dashboard is reachable over HTTPS. Do this early: chatbot statistics only accumulate once the recording version is running. Needs server access from the user.

**Blocked by:** 01, 03

**Status:** ready-for-agent

- [ ] Both run as the same OS user, and the dashboard opens the chatbot database read-only
- [ ] The dashboard is served over HTTPS
- [ ] Data survives restarts and redeploys, and existing services on the server are unaffected
- [ ] Deployment document covers running imports and creating accounts
