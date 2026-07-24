# Scaling — what actually applies here

General "apps break at scale" advice, checked against what this project
actually is: a static site with one lightweight Cloud Function handling
occasional order-request emails for a single pizzeria. Most of the standard
scaling playbook is built for a SaaS app expecting real, sustained growth —
applying all of it here would mean adding real infrastructure cost and
complexity to solve a traffic problem this site will likely never have.
Recommending Kubernetes for a pizza order form would be a bad call, not a
cautious one.

| Concept | Applies here? | What's actually true for this project |
|---|---|---|
| **Caching expensive results** | Marginal | There's nothing expensive being recomputed per request — the function validates input and sends one email. Static assets (HTML/CSS/JS/images) are inherently cacheable and any real host (Netlify/Vercel/Cloudflare Pages) CDN-caches them automatically with zero setup. Nothing to add. |
| **Background job queue for heavy tasks** | No | Sending one EmailJS request per order isn't a "heavy task" — it completes in under a second. A queue (Cloud Tasks/Pub-Sub) would add a moving part and a new failure mode to solve a problem that doesn't exist at this volume. Worth reconsidering only if this ever becomes genuinely high-volume (thousands of orders/day) or the task itself becomes slow (e.g., generating a PDF, calling a slow AI model). |
| **Database indexes for compound queries** | **Yes — but it's a correctness issue, not a scaling one** | Firestore requires a composite index for any query filtering on more than one field, and this app has three of them (see `firestore.indexes.json`, just added for the barbershop project). Without it, the query fails outright — for the *first* booking lookup, not the 10,000th. Fixed now by committing the index config so it deploys automatically. |
| **Load testing before launch** | No | Load testing (k6 or similar) is for validating an app can survive a traffic spike or sustained concurrent load. A local shop's order form measured in tens of submissions a day has no realistic load to test against — this would be testing a scenario that won't occur. |
| **Horizontal scaling (multiple backend instances behind a load balancer)** | **Already true, for free** | This is what Firebase Cloud Functions (Cloud Run under the hood) already does automatically — it scales the number of running instances up and down based on real traffic, with Google's own load balancing in front, no ECS/Kubernetes/manual configuration required. Reaching for AWS infrastructure here would mean running a second, unrelated cloud platform to reinvent something Firebase already provides as part of the deploy. |

## The one real action taken

Added `firestore.indexes.json` for the barbershop project (its `booking.js`
and `functions/index.js` both run compound queries on the `slots`
collection) and wired it into `firebase.json` so `firebase deploy --only
firestore:indexes` sets it up in one step, instead of the first real booking
lookup failing with a "this query requires an index" error in production.
vakaro-pica and Svetainių Kalvis don't run any compound queries, so there's
nothing to add there.

## When this list actually becomes relevant

If any of these sites ever grow into something with real sustained traffic
— hundreds of orders a day, a multi-location chain, a paid product — revisit
this list for real: caching becomes worth it once something expensive is
being recomputed per request, a queue becomes worth it once a task takes
long enough to matter to the person waiting on it, and load testing becomes
worth it once there's a real traffic pattern to model. None of that
describes what these sites are today, and building for it now would be
solving next year's hypothetical problem instead of shipping today's real
one.
