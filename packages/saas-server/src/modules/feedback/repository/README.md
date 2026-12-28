# Feedback Repo

The [contract](contracts.ts) expresses feedback persistence intent; the [client](client.ts) maps it to the current D1 session. The Service owns validation, authorization, replay decisions, contact-channel recovery and stable failures.

| Operation group | Persistence guarantee |
| --- | --- |
| Submission | A unique submission key arbitrates concurrent inserts; handling changes compare the expected revision and state. |
| Contact intent | A unique request key fixes the original target before channel I/O; acceptance and failure updates cannot overwrite an accepted target. |
| Administration | Submission and contact pages use stable newest-first ordering with matching count filters. |

`createFeedbackRepo({ db })` receives the session from [application composition](../../../composition/communications/feedback.ts). D1 tables and row mapping remain private to this module. The Service consumes only `FeedbackRepo` and the domain-owned values from `src/lib/feedback/model/`.
