# Google Business Profile: manual procedures

How profiles are managed until, and wherever, the API cannot do it.

**Status.** No Google integration exists yet. Google grants access to the Business Profile APIs by
application, per Cloud project, and new projects start with no quota. Until access is granted
everything below is done by hand in the Google Business Profile manager, by a person signed in to
their own Google account. The details of what the APIs allow change; confirm against Google's
current documentation when the integration is built (Phase 4).

## Rules that apply whether by hand or by API

- One profile per real business. Never create a second profile for the same business, or a profile
  for a location that is not staffed as claimed.
- The name is the real-world business name. No keywords or city names added to it.
- A business that travels to its customers and does not receive them at its address is a
  **service-area business**: hide the address and list the areas actually served.
- Never write, buy, trade or incentivise reviews, and never ask staff, friends or family to post
  them. Ask real customers after a completed job, all of them, without selecting the happy ones.
- Never post a review reply, a post or a profile change that a partner has not approved.
- Partners and staff are added as owners or managers with **their own** Google accounts. No shared
  Google login.

## What is expected to work through the API, once access is granted

| Task                                                                             | Expected | Notes                                               |
| -------------------------------------------------------------------------------- | -------- | --------------------------------------------------- |
| Read and update name, address, phone, hours, categories, services, website       | Yes      | Changes may be reviewed by Google before appearing. |
| Read reviews; publish and delete replies                                         | Yes      | Replies go through the approval queue.              |
| Create posts (updates, offers, events)                                           | Yes      | Through the approval queue.                         |
| Upload photos                                                                    | Yes      | The business's own photos only.                     |
| Performance figures (searches, views, calls, website clicks, direction requests) | Yes      | Daily figures; some arrive days late.               |
| Verification status                                                              | Yes      | Starting a verification is usually done by hand.    |
| Notifications of new reviews and changes                                         | Yes      | Through Google Cloud Pub/Sub.                       |
| Questions and answers, messaging                                                 | No       | Google has withdrawn these.                         |
| Creating a profile, video verification, appeals, reinstatement                   | No       | Always by hand.                                     |

## Manual procedures

Record each one in the command centre (or, until that screen exists, as a task) so there is a
history: what was done, by whom, when.

### Claiming or creating a profile

1. Search Google Maps for the business name and phone number first. If a profile exists, claim it;
   do not create another.
2. Sign in with the partner's own Google account at business.google.com.
3. Enter the details exactly as they appear on the website and on business registration: name,
   address or service areas, phone, website, hours, primary category.
4. Complete verification the way Google offers it (usually a video showing the location, signage,
   equipment and proof of management). A partner does this in person.
5. Add the second partner as an owner.
6. Record the profile ID, verification status and date.

### Changing name, address, phone, hours, categories or services

1. Raise an approval request stating the current value, the new value and why.
2. After approval, make the change in the profile manager.
3. If the address changed: the location must be confirmed again in the command centre (the
   database clears the confirmation automatically), and every directory listing must be updated to
   match.
4. Check the profile two days later: Google may have rejected or altered the edit.

### Replying to a review

1. The Google Business Profile agent, or a person, drafts a reply. For three stars or fewer, the
   business's operator is told first: the reply should reflect what actually happened.
2. A partner or marketing manager approves the exact text.
3. Post it from the profile manager. Record that it was posted.
4. Never include the customer's personal details, never argue, never offer compensation publicly.
   If a review looks fake or breaks Google's policies, flag it to Google instead of replying in
   kind.

### Publishing a post or photo

1. Draft, approve, then publish from the profile manager.
2. Photos are the business's own work. No stock photos presented as completed jobs.

### Weekly check (ten minutes per profile, until monitoring is automated)

- New reviews since last week, and any without a reply.
- Edits suggested by Google or the public ("Updates from Google"). Reject anything wrong.
- Hours correct, including upcoming holidays.
- The link to the website works and carries the right tracking.
- Verification status unchanged.

### Suspension or a disabled profile

1. Tell both partners immediately. Pause any automation that touches the profile.
2. Do not create a replacement profile. That makes reinstatement harder.
3. Read the reason Google gives. Fix what is actually wrong (name, address, category, website
   mismatch).
4. Submit one reinstatement appeal with evidence: business registration, utility bill or lease for
   the address, insurance certificate, photos of signage and equipment.
5. Record the timeline and the outcome in `DECISIONS.md` so every other business benefits.

### Removing access

When someone leaves, remove their Google account from the profile's managers the same day, along
with their platform membership.
