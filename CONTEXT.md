# Unitrans MVP

A rider-facing app for Unitrans (Davis campus bus service): riders browse routes/stops, save recurring commute schedules, and get notified by email as their bus approaches.

## Language

**Ride Schedule**:
A rider's recurring commute definition for a single day of the week: an origin stop, route, direction, a day, a departure time, and a lead time for notification. Stored entirely on `ride_schedule` (`day` + `depart_time_utc` columns) — a rider wanting notifications on multiple days creates one Ride Schedule per day. Created by registering a Planned Trip: the rider supplies only a title, a day, and a Notify Lead Time — origin stop, route, Route Direction, and departure time are all filled in from the Planned Trip, not typed by the rider.
_Avoid_: Trip, commute (use Ride Schedule for the saved definition; a single day's instance of it is a Schedule Occurrence).

**Planned Trip**:
An itinerary the rider generates from the trip planner (origin stop, destination stop, date, and time), before deciding whether to save it as a Ride Schedule. A Ride Schedule takes its origin stop, route, Route Direction, and departure time from the Planned Trip's first non-walking leg — the rider never selects those fields directly when creating a Ride Schedule.
_Avoid_: Itinerary, plan (implementation-level OTP terms; use Planned Trip for the rider-facing concept).

**Route Direction**:
Which physical way a bus travels along a Route (e.g. inbound vs outbound). Stored coarse-grained as `ride_schedule.direction_id` in UmoIQ's `{route}_{0|1}` form (e.g. `"B_0"`) — deliberately stripped of UmoIQ's `_varN` variant suffix, which distinguishes loop-tail branches *within* the same Route Direction, not the direction itself. Resolved from the first direction UmoIQ lists for the Planned Trip's origin stop; a small number of stops physically serve more than one Route Direction, in which case this resolution is known to sometimes pick the wrong one (accepted gap — see ADR-0006).
_Avoid_: direction_id (as a full UmoIQ string with variant included), direction variant.

**Schedule Occurrence**:
One specific day's instance of a Ride Schedule (a `schedule_id` + calendar date pair) — the thing that either gets notified about or doesn't. Tracked in `notification_log` so a Watch Window that stays under the Notify Lead Time threshold for several consecutive cron runs only triggers one notification per occurrence.

**Arrival Alert**:
The normal notification: sent when a Schedule Occurrence's live UmoIQ prediction crosses the Notify Lead Time threshold.
_Avoid_: Notification (too generic — also covers No-Prediction Alert).

**No-Prediction Alert**:
The fallback notification sent when a Schedule Occurrence's Watch Window is about to close (Departure Time reached) with no matching live UmoIQ prediction ever seen during that window — tells the rider their bus may not be running rather than leaving them to assume it's simply late.

**Departure Time**:
The rider's target clock time for a Ride Schedule's day, entered as a Davis wall-clock time but converted server-side and stored as `ride_schedule.depart_time_utc`. Because it recurs weekly with no anchor date, conversion uses a fixed UTC-8 (PST) reference offset always — not the true DST-aware `America/Los_Angeles` offset, which would need a specific date. It anchors the Watch Window for that day's occurrence — it is not itself what triggers a notification. Any comparison against real-time UTC during PDT months must apply a +1 hour correction (done at evaluation time, not stored) — see ADR-0004.
_Avoid_: Notify time, alarm time, depart_time_local (renamed — see ADR-0004).

**Notify Lead Time**:
Minutes of advance notice a rider wants (`ride_schedule.notify_lead_time_min`). A notification fires when the live prediction's minutes-until-arrival drops to or below this value, not from wall-clock countdown alone.

**Watch Window**:
The active period during which the system queries UmoIQ live for a schedule's route/stop/direction to decide whether to notify, computed as `Departure Time - max(2 * Notify Lead Time, 15min)` through `Departure Time` (or the moment of notification, whichever comes first). Outside this window, the schedule isn't checked for notification purposes.

**Notification Channel**:
How a rider chooses to be alerted when a Ride Schedule crosses its Notify Lead Time threshold: email, SMS, or both. Stored per-user (`app_user.notify_channel`), alongside `email` and a new `phone_number` field. SMS requires Phone Verification first — an unverified number silently limits the effective channel to email only.

**Phone Verification**:
A one-time-code confirmation (sent via SNS) a rider must complete for a `phone_number` before `notify_channel` can include SMS. Recorded as `app_user.phone_verified_at` (nullable — null means unverified).
