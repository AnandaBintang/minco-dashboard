# 01: Chatbot records creator messages and bot replies

**What to build:** Every creator message and bot reply in a private chat is recorded so the dashboard can count and show it later. Creators get the same replies as before. This ticket changes the wa-chatbot repository.

**Blocked by:** None (can start immediately)

**Status:** done (uncommitted)

- [x] Each row holds a unique event id, chat id, direction, UTC time, text, menu and chosen option, and an unrecognized flag
- [x] Bot replies that were sent, or whose send outcome is unknown, are recorded; rejected or never-sent replies are not
- [x] A media message is recorded without content; group chats are not recorded
- [x] Redelivered webhooks and retries after a failed send create no duplicate rows
- [x] Message text older than 90 days is nulled by the periodic job; rows stay, and session cleanup does not delete them
- [x] The database runs in WAL mode and stays owner-only
- [x] The chatbot PRD, database document and agent instructions no longer exclude message history and analytics
- [x] Tests go through signed webhook requests with a fake gateway and temporary database
