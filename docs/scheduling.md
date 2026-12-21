# Scheduling and delivery

## Time

- Users choose a morning time (default 09:00), an evening time (default 19:00) and an IANA timezone.
  The morning time must be earlier than the evening time on the same day.
- Every instant is stored in **UTC**. Local times are turned into instants with `Intl` for the
  user's zone:
  - **Spring-forward gap**: a time that doesn't exist that day (for example 02:30) moves forward
    by the length of the gap.
  - **Fall-back overlap**: a time that occurs twice resolves to the **earlier** instant.
- Postgres has a matching `slot_instant` function. Tests check that it agrees with the
  TypeScript code.

## Assignment (`@curio/scheduling/assignment.ts`)

For each user and local date, Curio assigns exactly **two** lessons:

1. Only articles with editorial status `approved` are eligible.
2. An article that has already been assigned to the user is never assigned again.
3. The two lessons on the same day come from different domains. Domains seen in the last few days
   are weighted down to keep the mix varied. Curio has no preference model.
4. Choices are deterministic. The random generator is seeded with `user:date` (cyrb53 hash →
   mulberry32), so running the assignment again gives the same result.
5. **Fallback:** when every eligible article has been assigned, Curio resurfaces the lessons that
   were assigned longest ago and marks them `resurfaced`.

The server RPC `assign_daily_readings` follows the same rules under a unique
`(user_id, local_date, slot)` constraint. Changing the time or timezone moves only readings that are still
`scheduled`; delivered and completed ones stay in history.

## Delivery and missed lessons

- Each slot has a delivery key: `<date>:morning` or `<date>:evening`.
- `runScheduler` delivers the most recent due slot if it is less than **6 hours** late, for example
  after a laptop wakes. Older slots go straight to the archive. Curio never builds up a backlog.
- `markDelivery` records the key **before** anything is shown, so a restart or a second tick cannot
  produce a duplicate popup or notification.
- Desktop shows the popup first and falls back to a native notification. If both are turned off, the
  delivery is recorded as `failed`, and the lesson is still on the Today screen.
