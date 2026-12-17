# GO train widget

Small Scriptable iPhone widget: Pickering → Union above Union → Pickering, two next departures per direction, Monday–Thursday, and the existing whole-widget **GO Train Home** shortcut.

## Install the revised script

Open [GO-Train-Widget.js](GO-Train-Widget.js), copy the raw contents and replace the existing Scriptable script once. GitHub data updates alone do not update locally installed JavaScript.

## Data and fallback rules

- Primary: public Triplinx current-date Next Departures pages for each origin and direction. Validate date, route LE, origin, directional destination, and provider's own update time. Use the reported real-time clock time or add the countdown to the provider's update timestamp, not to the phone's request time.
- A current-date snapshot is accepted only if its provider timestamp is at most three minutes old. Explicitly cancelled entries are excluded. Do not merge a current provider next-departures list with unverified scheduled trips.
- Display the provider timestamp for live-only rows; mixed rows identify scheduled times with an asterisk. If a fetch fails, the HTML changes, or the timestamp is stale, display a clearly marked schedule-only fallback. Cached timetables are labelled cached; no verified current-date data means no times.
- The fallback remains [schedule.json](schedule.json), version 1; arrays are scheduled 24-hour local departures, not estimated or actual times. The legacy morning/afternoon JSON and config are not read by the current widget.
- Request an iOS refresh at most three minutes later (or sooner near a departure). iOS controls the actual refresh time; this is not a guarantee of live monitoring. The public HTML is not a supported API and the on-device fetch must be tested. Migrate to the Metrolinx authenticated realtime API when access arrives.
- Future schedule publishers must use a date-specific official timetable, verify each origin/destination and service exceptions, record distinct source links, and never substitute a generic day or use revised estimates as scheduled times. Retain current/previous dated rows; do not overwrite unrelated dates. Check official service alerts separately, without assuming no delay from an absent alert.

## December 17, 2026 incident

[Triplinx Pickering GO dated stop schedule](https://whitelabel.triplinx.ca/en/stop-schedules/28/StopSchedules/pickering-go/17657/lakeshore-east/47/le-union-station-go/2?Date=12%2F17%2F2026&PhysicalId=100140) identified the 07:11 departure revised to 07:18 and the 07:21 revised to 07:25. The previous script filtered only scheduled times, dropping 07:11 before it departed. The scheduled timetable was not the source of the error. The current code prioritizes the next-departure list instead.

## Tests

Run `node --test widget.test.cjs` in the repository. Tests replay the incident and observed HTML structure, validate stale/wrong-date rejection, schedule fallback, cancellation and time zone logic. Browser-observed HTML informed the parser; Node tests do not prove Scriptable's direct HTTP request receives identical HTML.

Timetable data: Metrolinx / GO Transit. Data used in this product or service is provided with the permission of Metrolinx. Metrolinx makes no representations or warranties of any kind, express or implied, with respect to the Data and assumes no responsibility for the accuracy or currency of the data used in this product or service.
