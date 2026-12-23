# 06: PAS recap import and membership trend

**What to build:** An operator imports the PAS Members workbook and a User sees the official total and how it moves.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] The quarterly recap sheets provide daily totals, plus per PAS Volume totals where present
- [ ] Net change per day and month is computed from totals, not read from the sheet
- [ ] Zero totals and dates that contradict their month header are reported and left out
- [ ] The preview, rejection of a bad file and atomic re-import behave as in the Minco Plan import
- [ ] Tests import synthetic workbooks, then request pages
