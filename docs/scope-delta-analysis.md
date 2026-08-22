# Scope Delta Analysis — Solstice Event Check-In

## 1. Original Requirement

The original system used a synchronous badge-printer workflow:

1. Staff enter or scan an attendee ID.
2. The system verifies the attendee.
3. A print request is sent to the printer.
4. The system waits for the printer response.
5. The attendee is marked `CHECKED_IN` only after successful printing.
6. Duplicate scans must not create another badge.

## 2. Pivot

The printer vendor deprecated the synchronous API. The client required an asynchronous solution with no deadline extension.

The new workflow had to use:

* A message queue for print requests.
* A webhook for printer completion.
* A pending state while printing.
* Confirmation only after the webhook reports completion.
* Duplicate-scan protection.

## 3. Scope Changes

### Dropped

* Synchronous waiting for the printer response.
* Immediate check-in based on the printer request.

### Modified

* Check-in now creates a print job instead of waiting for printing.
* Attendee status uses `PENDING` before `CHECKED_IN`.
* The frontend displays processing/pending states.
* Duplicate protection works during the asynchronous process.

### Added

* Unique print-job IDs.
* Print queue with `QUEUED`, `PROCESSING` and `COMPLETED` states.
* Webhook confirmation.
* Processing and completion timestamps.
* Duplicate webhook protection.

## 4. Architecture Change

### Original

```text
Attendee → Check-in → Printer → Response → CHECKED_IN
```

### Pivot

```text
Attendee
   ↓
Check-in
   ↓
Print Queue
   ↓
Printer Processing
   ↓
Webhook
   ↓
CHECKED_IN
```

The main change was moving from a blocking synchronous process to an asynchronous queue-and-webhook process.

## 5. UX Change

The interface now reflects the asynchronous workflow:

```text
Ready
  ↓
Processing
  ↓
Badge Printing
  ↓
Check-in Complete
```

The attendee is not shown as checked in until printing has been confirmed.

## 6. Duplicate Protection

The system prevents a second print request when an attendee is already `PENDING` or `CHECKED_IN`.

Duplicate webhook confirmations are also ignored once a job is completed.

## 7. Testing

Three test attendees were used:

* A001 — Patricia Euppa
* A002 — Brian Otieno
* A003 — Mary Wanjiku

The queue, processing, webhook confirmation and duplicate-scan behaviour were tested.

After testing, the data was reset to:

* All attendees: `AVAILABLE`
* Print queue: empty

This provides a clean starting state for the tester.

## 8. Trade-offs

The pivot required time to be redirected from the original synchronous approach toward:

* Queue implementation.
* Webhook implementation.
* Asynchronous status handling.
* Frontend processing states.
* Additional testing.

The final solution prioritised the new client requirement within the existing deadline.

## 9. Final Outcome

The final system successfully implements the asynchronous check-in workflow while maintaining duplicate-scan protection.

It is available on the GitHub branch:

`day4-solstice-pivot`

Key commits:

* `384b91e` — Add Solstice event check-in frontend
* `82ad3f7` — Finalize Solstice check-in flow
