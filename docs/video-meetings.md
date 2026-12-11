# Appointment video calls (LiveKit), up to five people

Audio and video flow between the browsers and the LiveKit server. The backend only decides who may be in a call, keeps its state and audit trail, and issues short-lived tokens.

**Disabled by default** (`MEETINGS_ENABLED=false`). **Not approved for production.**

## Who takes part

| Seat | Who | May |
|---|---|---|
| `host` | The appointment's doctor (staff portal), still a doctor of that clinic | start, join, invite, remove, end |
| `patient` | The patient who owns the appointment (user portal) | join, leave |
| `clinician` (0 to 3) | A doctor or nurse invited by the host | join, leave |

A call holds **at most five seats, the host and patient included**. A one-to-one call is the same thing with no `clinician` seat.

### Who can be invited

All of the following, checked when invited, again on every token request, and again by the server every 30 seconds:

- active account with an active `doctor` or `nurse` membership of the appointment's organization (and of its clinic location, when the membership names one);
- not a `super_administrator`;
- a care relationship with this patient: primary doctor, a current care-team entry, the doctor of one of the patient's `upcoming` or `done` appointments, or the current doctor of one of their encounters.

**Limitation:** the application writes care-team entries only when a primary doctor is assigned. No screen or API adds a nurse to a patient's care team, so with today's data flows **a nurse becomes eligible only if a care-team row is created by some other means**. Doctors become eligible through appointments, encounters and primary-doctor assignment.

Family members and other patients cannot take part; the domain has no model for them.

Everyone else gets 404 (also for a meeting id or room name they happen to know). A `super_administrator` account or a full-access demo session gets 403.

## Admission and capacity

1. The host starts the call. The host and patient seats exist from that moment.
2. The host invites. A seat is taken inside a database transaction that locks the meeting row, so concurrent invitations cannot pass five. A sixth is refused with `MEETING_FULL`.
3. Each seated person asks for their own token. The identity in it is the seat id chosen by the server; nothing the client sends affects it. One seat is one identity, so a second tab replaces the first instead of adding a participant.
4. The LiveKit room is created with `maxParticipants: 5` as a second line of defence.

A token lives 5 minutes, names one room and one identity, and allows camera and microphone only, and only after the server admits the connection (see below). No recording, screen sharing or data channel. Room names and identities are random identifiers without personal data.

## Consent

- The patient needs a granted `telemedicine` consent to join.
- Inviting anyone, and an invited person joining, additionally needs policy version `telemedicine-v2`, whose wording says other medical staff may be invited. A patient who agreed to an earlier version keeps their one-to-one calls and is offered the new wording on the call screen.
- Withdrawal during a call ends it for everyone.

## Appointment and lifecycle rules

The appointment must be `video` and `upcoming`. A call can be opened from 15 minutes before to 2 hours after the appointment time, and closes by itself after 2 hours. The patient can only join after the host has started.

**Leaving is not ending.** When anyone leaves, the host included, the call stays open for the others. Only the host's "end" or the server closes it.

The server checks every 30 seconds:

| Cause | Result | `end_reason` / audit reason |
|---|---|---|
| Appointment becomes `done` | call ends | `appointment_completed` |
| Appointment cancelled, rejected, missed, changed mode or moved later | call ends | `appointment_changed` |
| Older than 2 hours | call ends | `max_duration` |
| Host or patient loses access | call ends | `access_revoked` |
| Patient withdraws `telemedicine` consent | call ends | `consent_withdrawn` |
| `MEETINGS_ENABLED=false` | call ends | `feature_disabled` |
| An invited person stops being eligible, or the consent no longer covers others | **that seat is removed**, call goes on | `access_revoked` |

So these take effect **within about 30 seconds**. New tokens are refused immediately, and a failure in one call does not stop the others from being processed.

### Media rights are granted by the server, per connection

A credential never opens media by itself. Meeting tokens carry `canPublish: false` and `canSubscribe: false` (and still no data channel or admin rights). Rights are given and taken back only by the server, with LiveKit `updateParticipant` (`VideoProvider.setMediaAccess`):

1. The browser connects with the restricted token. It may see who is in the room and that tracks exist, but it is not subscribed to any and cannot publish.
2. It calls `POST meetings/{my,staff}/:meetingId/admit`. The server repeats every check (account, role, consent, call open, seat not removed), confirms the identity is in the room, grants publish and subscribe, then **looks at the seat again** and withdraws and kicks if a removal committed meanwhile.
3. The `participant_joined` webhook does the same check and grant, so a reconnection that starts over (new session, rights reset to the token's) is admitted even if the browser's call is late. Both paths are idempotent.
4. The browser publishes nothing before it is admitted, and asks again after every reconnect (`callSession`).

Removal (`revoke`) marks the seat removed, **withdraws media rights, then** disconnects the identity. The room name never changes and nobody else is touched. A removed person replaying a token they still hold:

- connects restricted: no subscription, no publishing (measured, see below);
- is disconnected again when the join webhook arrives (`meeting.join_refused`, reason `SEAT_REMOVED`) and by the 30-second sweep, which also retries a disconnect that failed;
- cannot be admitted: `admit` and the webhook both refuse a removed seat.

What a replaying removed guest can still observe, because LiveKit sends it to every connected client: the random seat identities in the room and the existence, source and mute state of their tracks (track publications). No audio or video, and no names. This is the remaining limitation of this design. Chat calls (`modules/calls`) still use ungated tokens; they end for everyone when anyone loses access.

Measured against LiveKit v1.13.11 with a held token of a removed seat: with the webhook active the connection was cancelled within about 50 ms with zero subscriptions; with the backend stopped (no kick possible) the connection stayed open for 17 s with `canSubscribe=false`, `canPublish=false`, 0 subscribed tracks and a refused publish.

Calls started before this change may still carry `retired_room_names`; they are cleaned up by the existing sweep, and the column is no longer written.

### Screen sharing

An admitted seat may publish its **screen picture** in addition to camera and microphone. The allowed sources are `camera`, `microphone` and `screen_share`, in the credential and in the rights the server grants alike; the audio of a shared screen (`screen_share_audio`) is never allowed, and the browser asks for the picture only. Because tokens start with `canPublish: false`, a connection that has not been admitted, or that was removed, cannot publish a screen either (verified: a removed seat replaying its token could not publish one, and subscribed to nothing). There is no separate server step: sharing is a client choice inside rights the server already granted, and revocation withdraws it with everything else.

The browser uses `LocalParticipant.setScreenShareEnabled` at 1080p / 15 fps with the `detail` content hint. A closed picker or a refusal is reported as "not shared", never as success; a browser without `getDisplayMedia` gets a disabled button with an explanation; ending the share from the browser's own bar unpublishes it and returns everyone to the grid.

### Layout

`features/meeting/layout.ts` plans the picture from the measured size of the stage: equal 16:9 tiles, 1 person large, 2 side by side (stacked on a tall screen), 3 and 4 as a 2x2 block with a centred short row, 5 as 3 over 2. While someone shares, the screen is the main picture and people form a strip beside it (wide stage) or below it (narrow or tall stage). Tiles are keyed by seat identity and ordered by join order, so nobody moves when a camera or microphone changes. "Speaking" is LiveKit's own active-speaker detection from the server, not a client estimate. A remote person's reconnecting state is not exposed by LiveKit to other clients, so only the local tile shows it.

### Disabling the feature

`MEETINGS_ENABLED=false` refuses new calls and tokens and closes running calls. **Keep `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` set**, otherwise the rooms cannot be closed (the log says "credentials are missing"). With several processes, any process with the flag off closes calls, even if others still have it on.

## Calls from a chat

A second, separate kind of call, started from the camera button of a chat header. It needs no appointment. Same feature flag, media server, five-seat limit and short-lived tokens; its own tables (`chat_calls`, `chat_call_participants`) and module (`modules/calls`).

| | Patient conversation | Staff group |
|---|---|---|
| Who places it | the staff member in charge of an open conversation | any member who can read the group |
| Who is rung | the patient | every other member |
| Who can join | the patient and that staff member | members, the first five |
| Consent | patient needs a granted `telemedicine` consent | none (no patient) |
| Hanging up | ends the call | leaves; it ends when nobody is left, or when the starter ends it |

- Ringing is a poll every 4 seconds from any open page. **There is no push notification**: someone with the site closed is not alerted, and no "missed call" entry is written to the chat.
- A patient call ends after 60 seconds without an answer.
- The server checks every 10 seconds. Withdrawal of consent, anyone in the call losing access (removed from the group, no longer in charge of the conversation, account disabled), 2 hours, or the feature being switched off ends the **whole** call, because a credential cannot be taken back from one person. A browser that vanishes gives its seat back after about a minute.
- The platform administrator is refused on patient conversations (as in chat) and may take part in staff groups they belong to.
- Audit: `call.start`, `call.join_token`, `call.end` (with reason), `call.access_denied`.
- The camera in a chat linked to a video appointment that is callable now opens the appointment call instead.

Routes: `calls/my/{incoming, conversations/:id, :callId, :callId/(answer|decline|access-tokens|leave)}` for patients; the same under `calls/staff/` plus `POST conversations/:id`, `GET|POST groups/:id` and `POST :callId/end`.

Migration `20261223090000_chat_calls` adds the two tables only; older code ignores them.

## API (`/api/v1`)

| Method | Path | Portal | Who |
|---|---|---|---|
| GET | `meetings/my/appointments/:appointmentId` | user | patient |
| GET | `meetings/staff/appointments/:appointmentId` | admin | host, invited |
| POST | `meetings/staff/appointments/:appointmentId` (start; repeating returns the open call) | admin | host |
| POST | `meetings/my/:meetingId/access-tokens`, `meetings/staff/:meetingId/access-tokens` | user, admin | seated |
| POST | `meetings/my/:meetingId/admit`, `meetings/staff/:meetingId/admit` | user, admin | seated; grants media to the caller's connection |
| POST | `meetings/my/:meetingId/leave`, `meetings/staff/:meetingId/leave` | user, admin | seated |
| POST | `meetings/staff/:meetingId/end` | admin | host |
| GET | `meetings/staff/:meetingId/candidates` | admin | host |
| POST | `meetings/staff/:meetingId/participants` `{ "userId": "…" }` | admin | host |
| DELETE | `meetings/staff/:meetingId/participants/:participantId` (invited seats only) | admin | host |
| GET | `meetings/staff/invitations` (running calls the caller is invited to) | admin | any staff |
| POST | `meeting-provider/webhooks` | LiveKit | signature |

The context response (`GET …/appointments/:appointmentId`) now also returns `participants[] {identity, role, displayName, joined}`, `maxParticipants`, `guestsAllowed` and `groupConsentMissing`; `role` may be `clinician`.

Error codes: `MEETING_NOT_CONFIGURED`, `MEETING_NOT_AVAILABLE`, `MEETING_ENDED`, `MEETING_CONSENT_REQUIRED`, `MEETING_GROUP_CONSENT_REQUIRED`, `MEETING_FULL`, `MEETING_PROVIDER_UNAVAILABLE`.

Rate limits apply per account and per IP address (240/min for reads, 60/min for actions, per route), so people behind one clinic address share them.

Invited staff are told through an in-app notification (without the patient's name) and a banner on the staff dashboard. The banner does show the patient's name.

## Audit

`meeting.participant_invited`, `meeting.invite_refused`, `meeting.participant_removed`, `meeting.join_token`, `meeting.join_refused`, `meeting.access_denied`, start, end and join/leave events. Identifiers only, never names or tokens. Requests that fail authentication (401) or rate limiting (429) are not recorded by this module.

## Configuration

| Variable | Meaning |
|---|---|
| `MEETINGS_ENABLED` | `false` by default |
| `LIVEKIT_URL` | what browsers connect to |
| `LIVEKIT_API_URL` | server-to-server address, defaults to the same host over http(s) |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | backend only |
| `VITE_LIVEKIT_URL` (frontend build) | added to the content security policy |

No new variable was added for group calls. The limit of five is a constant (`MAX_PARTICIPANTS`).

## Database

- `20261221090000_video_meetings`: 4 enums, tables `meetings` and `meeting_participants`.
- `20261222090000_group_meetings`: additive. Enum value `MeetingRole.clinician`; `meetings.retired_room_names`; `meeting_participants.invited_by_user_id`, `token_issued_at`, `removed_at`. Existing one-to-one rows stay valid.

Rollback, three different things:

1. **Go back to older code** (the normal rollback): set `MEETINGS_ENABLED=false`, wait for calls to close, deploy the previous backend. Do not touch the database. A release without group support does not know the role `clinician` and may fail when it reads such a row.
2. **Reverse the schema** (only to drop the feature): write a new, reviewed forward migration. PostgreSQL cannot drop an enum value; an unused one is harmless. Never edit or delete Prisma migration history.
3. **Throwaway local database**: drop, create, `npx prisma migrate deploy`.

## Running locally

1. Write `livekit.local.yaml` **outside git** (generate the secret, e.g. `openssl rand -hex 24`):

   ```yaml
   port: 7880
   rtc: { tcp_port: 7881, udp_port: 7882, use_external_ip: false, node_ip: 127.0.0.1 }
   room: { auto_create: false }
   keys: { <API_KEY>: <API_SECRET> }
   webhook:
     api_key: <API_KEY>
     urls: [http://host.docker.internal:3000/api/v1/meeting-provider/webhooks]
   ```

2. Start LiveKit:

   ```bash
   docker run --rm -p 127.0.0.1:7880:7880 -p 127.0.0.1:7881:7881 -p 127.0.0.1:7882:7882/udp \
     -v "$PWD/livekit.local.yaml:/etc/livekit.yaml:ro" livekit/livekit-server:v1.13.11 --config /etc/livekit.yaml
   ```

3. Backend against a **local** database: `npx prisma migrate deploy && npm run db:seed`, set `MEETINGS_ENABLED=true`, `LIVEKIT_URL=ws://127.0.0.1:7880`, the key and secret, `PORTAL_USER_ORIGIN=http://localhost:5173`, `PORTAL_ADMIN_ORIGIN=http://localhost:5174`, both in `FRONTEND_ORIGINS`, `COOKIE_SECURE=false`, then `npm run start:dev`.

4. Frontend: `/api` is proxied to `http://localhost:3000` by default. Set `VITE_LIVEKIT_URL=ws://127.0.0.1:7880` in `.env.user.local` and `.env.admin.local` (ignored by git), then `npm run dev:user` and `npm run dev:admin`. Remove any `VITE_DEV_API_PROXY_TARGET` that points elsewhere.

5. Use a separate browser per person. The doctor starts from the visit page (`/app/visits/:id`), the patient joins from the appointment or its chat, invited staff from the banner on their dashboard.

## Integration tests

Skipped when the variables are missing, unless `MEETING_TESTS_REQUIRED=1`. Only local addresses are accepted. CI runs them in the `meetings` job of `.github/workflows/ci.yml` against throwaway PostgreSQL, Redis and LiveKit `v1.13.11`.

```bash
MEETING_TEST_DATABASE_URL=postgresql://USER:PASS@127.0.0.1:5433/dermahealth_test \
MEETING_TEST_REDIS_URL=redis://127.0.0.1:6380 \
MEETING_TEST_LIVEKIT_URL=ws://127.0.0.1:7880 \
MEETING_TEST_LIVEKIT_API_KEY=... MEETING_TEST_LIVEKIT_API_SECRET=... \
npx jest modules/meetings modules/calls modules/patients/consents
```

## Required before any production use (not done, needs approval)

1. The nginx example header blocks the microphone (`be/nginx/dermahealth.host.conf.example`, `microphone=()`); it needs `microphone=(self)`.
2. Add `wss://<livekit-host> https://<livekit-host>` to `connect-src`, in the nginx header and in the build (`VITE_LIVEKIT_URL`).
3. A LiveKit host with `wss://`, UDP and TURN. The current production machine is a container without root.
4. `room.auto_create: false`, webhooks to the API over an internal or HTTPS route.
5. LiveKit puts the token in the WebSocket query string: no proxy in front of it may log query strings.
6. Legal review of the consent wording (`telemedicine-v2`), and a decision on who may be invited (see the nurse limitation above).
7. Independent security review, staging test, real phones and mobile networks, load test with five-person calls (bandwidth grows with the number of participants). None of these has been done.

## Group call history, arrivals and ringtone

- **History in the group.** A group call writes system messages (`StaffGroupMessage.system = true`)
  through `StaffChatService.callNote`: started, joined, left, ended (with its length), or "called but
  nobody joined". A renewed token is not a second arrival; the starter's own first join is not
  announced again. A failure to write an entry never affects the call. Muting a microphone or camera
  is not recorded: the media server sends no event for it.
- **Arrivals in the call.** The call screen shows a short notice and plays a soft two-note cue when
  someone comes in or leaves. The first look after connecting or reconnecting only records who is
  already there.
- **Ringtone.** An incoming call rings with the opening of Tárrega's "Gran Vals" (public domain),
  synthesised in the browser (`features/meeting/cues.ts`), until answered, declined, ended or 60 s.
  It is deliberately unlike the message chime. Browsers start audio only after the person has
  touched the page once.

## Attention outside the tab (messages, calls)

Front end, `features/attention`: counts of unread messages, the bell and a ringing call are kept in
one store. The tab title shows `(n)` and the icon a red count; a ringing call blinks the title.
Pollers for unread counts, the bell and incoming calls use steady (Web Worker) timers and are not
paused when the tab is hidden, so a background tab still rings and notices on time. When the page
is not in front, a system notification names the conversation, who wrote and a short preview
(`StaffChatService.overview` returns `latest` per group); clicking it opens `?open=<id>`. The
preview can be turned off per person (Settings) and then reads "Có tin nhắn mới". Permission is
asked once, on the first touch of the page. Audio still needs one touch of the page per tab, and a
tab closed completely cannot be reached without a push service (not built).

## Noise filter

The web client filters the microphone on the sender's device with GTCRN, a small speech-enhancement model (`@sapphi-red/web-noise-suppressor`, MIT), in `dermahealth/src/features/meeting/noiseFilter`. No audio is sent anywhere for processing and the media server is unchanged.

- The browser's echo cancellation, noise suppression and gain control stay on. If the model cannot load or run, the call continues with those alone and the button reads "Lọc ồn cơ bản".
- The server that returns `index.html` must allow `'wasm-unsafe-eval'` in `script-src`, or the filter stays unavailable.
- Each person can switch it off; the choice is remembered on that device.
