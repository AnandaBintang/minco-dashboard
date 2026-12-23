# 02: Chatbot records Minco messages, help requests and contact identity

**What to build:** The record shows when a Minco stepped in, when a creator asked for help, and who the creator is. This ticket changes the wa-chatbot repository.

**Blocked by:** 01

**Status:** done

- [x] Messages typed by a Minco on the bot's phone are recorded, including in chats with no session
- [x] Creator messages received while a chat is paused are recorded
- [x] Every help request is flagged, including ones whose admin-group alert is debounced
- [x] Display name and phone number are stored once per chat, resolved through the gateway; a failed lookup never blocks a reply
- [x] Database document updated; tests go through signed webhook requests
