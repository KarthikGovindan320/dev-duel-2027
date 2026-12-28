# Court Relay · live walkthrough

**Run time 2 minutes 55 seconds.** Open the [live app](https://court-relay-639026421453.asia-south1.run.app) in a fresh browser profile. Keep [the slides and both recordings](https://github.com/KarthikGovindan320/dev-duel-2027/releases/tag/dev-duel-2027) on disk. Open the matcher and the race test in separate editor tabs. The film shows B checking in first and then a no-show replay. This shorter live route goes straight to the replay.

## 0:00–0:25 · Ask who gets six

Show slide 1, then slide 2. “A takes six in the badminton chat. Mira takes seven. Two more people ask for six. They're both waiting while the court sits empty at eight. Who could actually play later?”

Open the app. “This is one evening on Court 2. These four people are fictional. The server and the database are live.”

## 0:25–1:45 · Post once and miss check-in

1. **0:25** Choose **Try the 5:30 list**. Wait for **4 players, 3 slots**. “The first two players have another option. A can do six or seven. Mira asked at the desk for seven or eight. B and Dev can only do six.”
2. **0:41** Point to the numbers beside the names. “These are requests. Nobody has a booking yet.” Choose **Post 5:30 results** just once. Wait for **Players booked**.
3. **0:52** Trace the **First free** column down. Then point along each row in **Posted**. “First free fits two. Mira can take eight, so A can take seven. That leaves six for B. All three offered those hours. B asked before Dev, so Dev is first on standby.”
4. **1:12** Press **Advance +10 min** three times, waiting for **5:40**, **5:50**, then **6:00 PM**. “B can check in now. Let's leave the phone in a bag.”
5. **1:26** Advance once more. Point to **Dev · check in before 6:20 PM**. On a phone, scroll down to **Walk-ins now**. Choose **Check in Dev**. “Dev gets a fresh window. A and Mira keep their hours.” Open **Group chat update** under Activity. “The desk can copy this back into the chat. The receipt still shows what we posted at 5:30.”

## 1:45–2:25 · Show how it holds up

1. **1:45** In [allocation.ts](src/domain/allocation.ts), point to `seat`. “We try a free hour first. If it's taken, we follow only alternatives the earlier players offered. A failed search leaves the previous assignments alone.”
2. **1:58** Open the last test in [relay.test.ts](tests/relay.test.ts). Point to `Promise.all`, then the 200 and 409 assertion. “Both servers saw version four. PostgreSQL locks the room. One post commits, and the second warden has to review the new list.” The [rollback test](tests/store-evening-sql.test.ts) is ready if asked.
3. **2:13** Show slide 8. “We enumerated all 2,401 lists where everyone offered at least one hour. In 293 we booked one extra player. The others tied. That measures bookings on simulated lists.”

## 2:25–2:55 · Give the judge a turn

Show slide 10. “Scan this and try the 5:30 list on your phone. Change one choice or close eight before posting. Who gets to play now?”

On the projector, select **Replay sample** → **Close an hour before posting** → the **Close slot** button for 8 PM. Type “Court lights off after eight” and choose **Confirm closure**. Wait for **4 players, 2 slots**. Post again and point to **2** and **2**. “With only two hours, both methods book two. Before a campus pilot, the desk would need to verify identities and attendance.”

## If the judges give you five minutes

Host a fresh list and invite two phones through separate private links. A offers 6 and 7, the desk enters Mira for 7 and 8, B offers 6 and waits for confirmation, and the desk enters Dev for 6. Disconnect B, post, reconnect B and advance three times. Have B check in. Keep the invitations off the projector. Each link is reusable for ten minutes. Use separate browser profiles for different players.

## Short answers

**Why can't a chat or a chatbot do this?** A chat records requests, but the desk still has to reconcile them and handle absences. Here a deterministic matcher allocates real rows, and one database transaction commits the result.

**What if a model gets it wrong?** No model makes a booking decision. The API checks a strict command schema and the server enforces the signed role, the list version and the court rules.

**Can you take 10,000 simultaneous users and what would it cost?** We haven't tested that scale or priced it. At ten times this demo’s traffic, I would measure pool wait and polling volume first, then reduce idle reads before adding replicas or database capacity.

**What happens if a player edits while the desk posts?** Both requests name the version the sender saw, so only the first valid change commits at that version. The other screen gets a conflict, reads the current board and asks the person to review it.

**What did you build during the event?** We built the matching rules, database schema, API, responsive interface and tests during the event. The [README](README.md#credits-and-disclosure) names the libraries and AI tools, and the commits show how the workflow evolved.

**Who would pay for a pilot?** The campus sports office could run one staffed court for one evening and keep its existing chat for announcements. We would compare attended hours and desk interventions before asking for a wider rollout.

**Can a friend check in for me?** The demo accepts self-reported check-in, and anyone holding a valid link can use its seat. A pilot needs roster sign-in, staff verification at the court and a way to revoke access.

**Can offering more hours cost me a place?** On your first request, extra choices can only help you get a place. You may get a later hour, so choose only hours you can attend. Editing a saved request sends it to the back of the line and can cost you priority. After posting, the matcher never runs again on that list.

## If the network fails

Before leaving for the venue, install Docker with Compose and OpenSSL. From the repository root, run `scripts/demo-local.sh prepare` while online. Run `scripts/demo-local.sh up` and rehearse at [the loopback address](http://127.0.0.1:4877). This uses a disposable PostgreSQL 16 container and the production build. A separate phone cannot reach loopback.

On stage, use the live service first. With a weak connection, switch to the prepared local tab and use the solo route. If the laptop cannot start the containers, play `demo-backup.mp4` (89 seconds). Open the PDF if presentation software is missing. The HTML deck also works offline with arrow keys, **N** for notes and **G** for the slide picker.

After rehearsal, `scripts/demo-local.sh down` removes only the named rehearsal stack and its temporary data. Keep the downloaded films, slides and images for the finale.
