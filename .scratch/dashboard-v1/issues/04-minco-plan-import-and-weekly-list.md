# 04: Minco Plan import and weekly Activity list

**What to build:** An operator imports the Minco Plan workbook with one command, and a User sees a week's Activities grouped by day.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] The current layout is read: one sheet per month, week blocks side by side, date rows separating days
- [ ] The command previews warnings with sheet and row before applying; ambiguous values such as near-identical names are reported, not guessed
- [ ] A workbook with a missing sheet or column is rejected with a clear error and existing data is untouched
- [ ] Re-importing replaces the months present in the file
- [ ] Execution status is Done or not done; share status is Shared, Hold or not shared
- [ ] The list filters by month, week, Minco (executor), type and status, and opens an Activity's detail
- [ ] Tests import synthetic workbooks, then request pages
