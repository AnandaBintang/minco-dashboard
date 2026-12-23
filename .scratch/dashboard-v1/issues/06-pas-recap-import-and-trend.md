# 06: PAS recap import and membership trend

**What to build:** An operator imports the PAS Members workbook and a User sees the official total and how it moves.

**Blocked by:** 03

**Status:** done

- [x] The quarterly recap sheets provide daily totals, plus per PAS Volume totals where present
- [x] Net change per day and month is computed from totals, not read from the sheet
- [x] Zero totals and dates that contradict their month header are reported and left out
- [x] The preview, rejection of a bad file and atomic re-import behave as in the Minco Plan import
- [x] Tests import synthetic workbooks, then request pages
