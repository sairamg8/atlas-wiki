#!/usr/bin/env bash
# The browser tests of one job, for sweep-browser.sh: tools/atlas/sweep-rows.sh 3/10
# A row is: seconds in Actions, test, script, settings. The longest row goes first,
# each to the job with the least work, so a new row needs only its line here.
set -euo pipefail
IFS=/ read -r part total <<<"${1:?expected a part, such as 3/10}"
((part >= 1 && part <= total))

rows() {
  cat <<'ROWS'
54 SY1 sy1
62 SY2 sy2
66 SY3 sy3
43 SY10 sy10
57 SY11 sy11
32 SY12 sy12
32 SY13 sy13
42 SY28 sy28
102 HA1 alldata ROWS=./harows.mjs IDS=HA1
99 HA2 alldata ROWS=./harows.mjs IDS=HA2
108 HA3 alldata ROWS=./harows.mjs IDS=HA3
99 HA4 alldata ROWS=./harows.mjs IDS=HA4
113 HA6 alldata ROWS=./harows.mjs IDS=HA6
56 TO10 todata ROWS=./torows2.mjs IDS=TO10
57 TO12 todata ROWS=./torows.mjs IDS=TO12
100 TO21 todata ROWS=./torows3.mjs IDS=TO21
100 TO28 todata ROWS=./torows2.mjs IDS=TO28
62 TO33 todata ROWS=./torows2.mjs IDS=TO33
123 SH1 sweep-start-storage
76 SH6 sweep-workspace-dialog
93 SH6 sweep-switch
76 SH3 sweep-navigation
42 SH1 sweep-start
7 SH38 sweep-low-window
12 SH12 sweep-sidebar
120 HA9 sweep-screens
14 ED10 sweep-diagrams
48 ED29 sweep-shortcuts
12 CA26 sweep-canvas
21 CA8 sweep-canvas-menus
18 DO24 sweep-journals
14 HA5 sweep-year
82 DO8 alldata ROWS=./dorows.mjs IDS=DO8 COLS=Full
ROWS
  for attempt in 1 2 3 4 5 6 7 8; do
    echo '22 DO18 eddata ROWS=./dorows3.mjs IDS=DO18 NOFULL=1 ONLY=Restart|Two'
  done
}

rows | sort -s -k1,1nr | awk -v part="$part" -v total="$total" '{
  job = 1
  for (i = 2; i <= total; i++) if (work[i] + 0 < work[job] + 0) job = i
  work[job] += $1
  if (job == part) print
}'
