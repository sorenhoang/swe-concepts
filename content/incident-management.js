CONTENT["production-incidents"] = `
<p class="tldr"><strong>TL;DR</strong>: A production incident is an unplanned event that hurts users (or is about to) badly enough that normal work stops and a coordinated response starts. Treat it like a fire brigade: one person in command, clear roles, put the fire out first (rollback, flag off, failover), and investigate the cause after users are safe.</p>

<h2>The problem it solves</h2>
<p>Every production system breaks. Without a process, the first 30 minutes look the same everywhere: five engineers debug in parallel, two of them change production at once, nobody tells support or customers, and the person who could roll back waits for permission nobody gives.</p>
<p>Incident management is a small, rehearsed protocol that fixes this. It answers four questions fast: <strong>is this an incident?</strong> (declare it), <strong>how bad?</strong> (severity), <strong>who does what?</strong> (roles), and <strong>how do we stop the damage now?</strong> (mitigation). The goal is not a perfect diagnosis. It is the shortest possible time during which users are hurt.</p>

<h3>What makes something an incident?</h3>
<p>Google's SRE book, chapter "Managing Incidents", suggests clear conditions for declaring one. An event is an incident if any of these is true:</p>
<ul>
  <li>"Do you need to involve a second team in fixing the problem?"</li>
  <li>"Is the outage visible to customers?"</li>
  <li>"Is the issue unsolved even after an hour's concentrated analysis?"</li>
</ul>
<p>Most teams add their own: any SLO burning fast (see <a href="#error-budgets">error budgets</a>), any data loss, any security exposure. A bug that one user hit and that can wait for the next sprint is a <em>ticket</em>, not an incident. The difference is urgency and coordination, not how interesting the bug is.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 318" role="img" aria-label="Incident lifecycle. Five stages left to right: detect (alert, user report or someone notices), triage (declare, set severity, assign an incident commander), mitigate (stop the bleeding with a rollback or flag off), resolve (verify it is stable, all-clear, close) and learn (postmortem with owned action items). A dashed arrow loops from learn back to detect: fixes from the review make the next incident smaller or impossible. Below, a time axis marks impact starts, alert fires, page acked, mitigated and resolved, with bars for time to detect, acknowledge, mitigate and resolve, all measured from impact start.">
  <defs><marker id="arr-pinc-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="40" width="128" height="72" rx="8"/><text x="84" y="64" text-anchor="middle" class="title">detect</text><text x="84" y="84" text-anchor="middle" class="small">alert, user report,</text><text x="84" y="99" text-anchor="middle" class="small">or someone notices</text>
  <rect class="box" x="170" y="40" width="128" height="72" rx="8"/><text x="234" y="64" text-anchor="middle" class="title">triage</text><text x="234" y="84" text-anchor="middle" class="small">declare, set SEV,</text><text x="234" y="99" text-anchor="middle" class="small">assign an IC</text>
  <rect class="box accent" x="320" y="40" width="128" height="72" rx="8"/><text x="384" y="64" text-anchor="middle" class="title">mitigate</text><text x="384" y="84" text-anchor="middle" class="small">stop the bleeding:</text><text x="384" y="99" text-anchor="middle" class="small">rollback, flag off</text>
  <rect class="box ok" x="470" y="40" width="128" height="72" rx="8"/><text x="534" y="64" text-anchor="middle" class="title">resolve</text><text x="534" y="84" text-anchor="middle" class="small">verify it is stable,</text><text x="534" y="99" text-anchor="middle" class="small">all-clear, close</text>
  <rect class="box" x="620" y="40" width="128" height="72" rx="8"/><text x="684" y="64" text-anchor="middle" class="title">learn</text><text x="684" y="84" text-anchor="middle" class="small">postmortem,</text><text x="684" y="99" text-anchor="middle" class="small">owned action items</text>
  <path class="line" d="M148 76 H168" marker-end="url(#arr-pinc-1)"/>
  <path class="line" d="M298 76 H318" marker-end="url(#arr-pinc-1)"/>
  <path class="line" d="M448 76 H468" marker-end="url(#arr-pinc-1)"/>
  <path class="line" d="M598 76 H618" marker-end="url(#arr-pinc-1)"/>
  <path class="line ok dashed" d="M684 112 V134 H84 V114" marker-end="url(#arr-pinc-1)"/>
  <text x="384" y="152" text-anchor="middle" class="small">fixes from the review make the next incident smaller, or impossible</text>
  <path class="line" d="M40 208 H748" marker-end="url(#arr-pinc-1)"/><text x="748" y="198" text-anchor="end" class="small">time</text>
  <ellipse class="box accent" cx="60" cy="208" rx="5" ry="5"/><text x="60" y="196" text-anchor="middle" class="small">impact starts</text>
  <ellipse class="box accent" cx="200" cy="208" rx="5" ry="5"/><text x="200" y="180" text-anchor="middle" class="small">alert fires</text>
  <ellipse class="box accent" cx="260" cy="208" rx="5" ry="5"/><text x="260" y="196" text-anchor="middle" class="small">page acked</text>
  <ellipse class="box accent" cx="520" cy="208" rx="5" ry="5"/><text x="520" y="180" text-anchor="middle" class="small">mitigated</text>
  <ellipse class="box accent" cx="660" cy="208" rx="5" ry="5"/><text x="660" y="196" text-anchor="middle" class="small">resolved</text>
  <path class="line accent" d="M60 230 H200"/><path class="line" d="M200 225 V235"/><text x="208" y="234" class="small">TTD</text>
  <path class="line accent" d="M60 248 H260"/><path class="line" d="M260 243 V253"/><text x="268" y="252" class="small">TTA</text>
  <path class="line bad" d="M60 266 H520"/><path class="line" d="M520 261 V271"/><text x="528" y="270" class="small">TTM</text>
  <path class="line ok" d="M60 284 H660"/><path class="line" d="M660 279 V289"/><text x="668" y="288" class="small">TTR</text>
  <text x="40" y="306" class="small">users hurt from impact start until mitigation: shorten TTM first</text>
</svg>
<figcaption>The lifecycle and its clock. Users are hurt from impact start until mitigation, so the response is built to shorten that span. Resolution and learning can take longer without hurting anyone.</figcaption>
</figure>
<ol>
  <li><strong>Detect.</strong> An <a href="#alerts">alert</a> on a user-facing symptom fires, a customer reports it, or an engineer notices a graph. The best case is an alert on an <a href="#slos">SLO</a> burn rate; the worst case is learning about it from social media.</li>
  <li><strong>Triage.</strong> The on-call engineer acknowledges the page, checks the impact, <strong>declares</strong> an incident with a severity, opens a channel and an incident document, and takes the commander role or hands it over.</li>
  <li><strong>Mitigate.</strong> Make users whole with the fastest safe lever, even if nobody knows the cause yet.</li>
  <li><strong>Resolve.</strong> Confirm the system is stable (metrics back at baseline for a while), send the all-clear, close the incident. The permanent fix may come days later.</li>
  <li><strong>Learn.</strong> Write a blameless <a href="#postmortems">postmortem</a> and track its action items. That is what stops the same incident from coming back.</li>
</ol>

<h3>Severity levels</h3>
<p>A severity level is shared shorthand for "how much do we drop to handle this". It decides who gets woken up, whether executives and customers are told, and how often updates go out. Severity is mostly about <strong>impact</strong> (how many users, how badly, data or security involved); urgency (will it get worse?) pushes it up. Atlassian's incident guide makes the same split: severity measures impact, priority measures urgency.</p>
<p>Schemes differ by company. Below is a starting scheme in the style of <strong>PagerDuty's public incident response guide</strong>, which defines SEV-1 to SEV-5 (the descriptions in quotes are theirs; SEV-5 there covers cosmetic bugs). <strong>Atlassian's handbook</strong> uses three levels, and says SEV 3 can be handled during working hours while SEV 1 and 2 page on-call at any time of day.</p>
<table>
  <tr><th>Level</th><th>Impact</th><th>Examples</th><th>Response</th></tr>
  <tr><td><strong>SEV1</strong></td><td>PagerDuty: "Critical issue that warrants public notification and liaison with executive teams."</td><td>Service down for all or most users; customer data exposed or lost</td><td>Page now, 24/7. IC + comms lead, status page, exec updates</td></tr>
  <tr><td><strong>SEV2</strong></td><td>PagerDuty: "Critical system issue actively impacting many customers' ability to use the product."</td><td>Checkout fails for 15% of users; one region down; severe slowness for most users</td><td>Page now, 24/7. IC, status page if customers notice</td></tr>
  <tr><td><strong>SEV3</strong></td><td>PagerDuty: "Stability or minor customer-impacting issues that require immediate attention from service owners."</td><td>Partial loss of a feature for few users; no redundancy left (one more node failure = outage)</td><td>Owning team handles it, usually in working hours</td></tr>
  <tr><td><strong>SEV4</strong></td><td>PagerDuty: "Minor issues requiring action, but not affecting customer ability to use the product."</td><td>One host in a cluster failed; delayed batch job with no user impact</td><td>Ticket, normal priority</td></tr>
</table>
<p>Two rules make any scheme work. First, <strong>when in doubt, pick the higher level</strong>: PagerDuty's guide says if you can't decide between two levels, "treat it as the higher one", and don't debate severity during the incident. Second, severity can change: <strong>declare early and downgrade later</strong>. The SRE book says "It is better to declare an incident early" than to start the process hours into a growing problem. Declaring costs a few minutes of ceremony; not declaring costs the first hour of coordination.</p>

<h3>Roles</h3>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Incident roles. The on-call engineer declares the incident and opens a channel, then hands to the incident commander in the centre, who coordinates and decides but does not debug. The commander directs an ops lead, the only group changing production, and subject-matter experts such as database, network or vendor contacts. The commander also briefs the comms lead, who sends regular timed updates to the status page, support and executives. A scribe keeps the timeline and decisions in the incident document.">
  <defs><marker id="arr-pinc-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="300" y="14" width="180" height="50" rx="8"/><text x="390" y="36" text-anchor="middle" class="title">on-call declares</text><text x="390" y="54" text-anchor="middle" class="small">SEV2, opens a channel</text>
  <path class="line" d="M390 64 V116" marker-end="url(#arr-pinc-2)"/>
  <rect class="box accent" x="290" y="118" width="200" height="74" rx="8"/><text x="390" y="142" text-anchor="middle" class="title">incident commander</text><text x="390" y="162" text-anchor="middle" class="small">coordinates, decides,</text><text x="390" y="177" text-anchor="middle" class="small">does not debug</text>
  <rect class="box" x="30" y="56" width="190" height="62" rx="8"/><text x="125" y="80" text-anchor="middle" class="title">ops lead</text><text x="125" y="100" text-anchor="middle" class="small">only group changing prod</text>
  <rect class="box" x="30" y="196" width="190" height="62" rx="8"/><text x="125" y="220" text-anchor="middle" class="title">subject-matter experts</text><text x="125" y="240" text-anchor="middle" class="small">database, network, vendor</text>
  <rect class="box" x="560" y="56" width="190" height="62" rx="8"/><text x="655" y="80" text-anchor="middle" class="title">comms lead</text><text x="655" y="100" text-anchor="middle" class="small">regular, timed updates</text>
  <rect class="box muted" x="560" y="196" width="190" height="62" rx="8"/><text x="655" y="220" text-anchor="middle" class="title">audiences</text><text x="655" y="240" text-anchor="middle" class="small">status page, support, execs</text>
  <rect class="box" x="300" y="254" width="180" height="62" rx="8"/><text x="390" y="278" text-anchor="middle" class="title">scribe</text><text x="390" y="298" text-anchor="middle" class="small">timeline, decisions, doc</text>
  <path class="line" d="M290 140 L222 96" marker-end="url(#arr-pinc-2)"/>
  <path class="line" d="M290 172 L222 216" marker-end="url(#arr-pinc-2)"/>
  <path class="line dashed" d="M125 118 V194" marker-start="url(#arr-pinc-2)" marker-end="url(#arr-pinc-2)"/><text x="133" y="160" class="small">work together</text>
  <path class="line" d="M490 140 L558 96" marker-end="url(#arr-pinc-2)"/>
  <path class="line" d="M655 118 V194" marker-end="url(#arr-pinc-2)"/>
  <path class="line" d="M390 192 V252" marker-end="url(#arr-pinc-2)"/>
  <text x="264" y="100" text-anchor="middle" class="small">tasks</text>
  <text x="516" y="100" text-anchor="middle" class="small">state</text>
</svg>
<figcaption>The incident command structure, scaled down for software. One person per role; in a small incident one person can hold several, but the commander should hand off hands-on debugging as soon as someone else can take it.</figcaption>
</figure>
<p>The SRE book borrows from the Incident Command System used by firefighters and describes four roles: <strong>Incident Command</strong> ("holds the high-level state about the incident"), <strong>Operational Work</strong> ("should be the only group modifying the system during an incident"), <strong>Communication</strong> ("the public face of the incident response task force") and <strong>Planning</strong> (longer-term support: bugs, handoffs, food). Most teams name them like this:</p>
<ul>
  <li><strong>Incident commander (IC).</strong> Owns the incident until it is handed off or closed. Sets priorities, assigns tasks, decides ("we roll back now"), and asks "what is the impact, what are we trying, who is doing it, when is the next update". The IC does not debug; someone with their head in logs can't see the whole picture.</li>
  <li><strong>Ops lead and subject-matter experts (SMEs).</strong> The people who change production and the experts they pull in (database, network, a vendor's support). Only this group touches prod, so two fixes don't collide.</li>
  <li><strong>Comms lead.</strong> Writes updates for the status page, support and executives on a fixed cadence, so engineers aren't interrupted with "any news?".</li>
  <li><strong>Scribe.</strong> Records the timeline: what was seen, decided and changed, with times. The SRE book: "The incident commander's most important responsibility is to keep a living incident document." The scribe takes that load off the IC, and the postmortem starts from this doc.</li>
</ul>

<h3>Mitigate first, root cause later</h3>
<p>Mitigation means "users are no longer hurt", not "we know why". During an incident, the question is not "what is the bug?" but "what is the fastest safe way to stop the damage?". The cause can wait for the postmortem, and often the mitigation itself narrows it down (if rolling back fixes it, the release did it).</p>
<table>
  <tr><th>Lever</th><th>Use when</th><th>Typical speed</th><th>Watch out for</th></tr>
  <tr><td><a href="#rollbacks">Rollback</a></td><td>Impact started right after a deploy or config change</td><td>Minutes, if the pipeline has a fast path</td><td>Data written in a new format; migrations that can't be undone</td></tr>
  <tr><td><a href="#feature-flags">Flag off</a></td><td>A new feature behind a flag is failing</td><td>Seconds, no deploy</td><td>Only works if the change was actually behind the flag</td></tr>
  <tr><td><a href="#failover">Failover</a></td><td>One zone, region or primary is unhealthy</td><td>Seconds to minutes, if rehearsed</td><td>Failing over a <em>bad deploy</em> moves the problem; split-brain</td></tr>
  <tr><td>Shed load / <a href="#backpressure">backpressure</a></td><td>Overload: queues growing, latency rising</td><td>Seconds (rate limits, turning off non-critical features)</td><td>Some users get errors on purpose; pick who</td></tr>
  <tr><td>Scale out</td><td>Real demand above capacity</td><td>Minutes (<a href="#autoscaling">autoscaling</a> limits, cold starts)</td><td>Makes things worse if the bottleneck is the database</td></tr>
  <tr><td>Block or isolate</td><td>One client, tenant or bad request type causes it</td><td>Minutes (WAF rule, deny list)</td><td>Collateral damage if the rule is too broad</td></tr>
</table>
<p>Prefer the lever you can <strong>undo</strong>, and the one you have used before. A rollback you practise every week beats a clever hotfix written under pressure at 03:00.</p>

<h3>Communication and status pages</h3>
<p>Silence is the worst update. Customers and support assume the worst when nothing is said, and executives start pinging engineers directly. Good habits:</p>
<ul>
  <li><strong>One channel per incident</strong> (for example <code>#inc-2026-03-10-checkout</code>) and one incident doc linked at the top. Side conversations go elsewhere.</li>
  <li><strong>A fixed update cadence</strong>, chosen by severity (for example every 30 minutes for SEV1, every hour for SEV2; pick your own), even if the update is "no change, still trying X; next update at 14:30". Always give the time of the next update.</li>
  <li><strong>A public status page</strong> for customer-visible incidents. Atlassian Statuspage's stages are a common shape: <em>Investigating</em> (acknowledged, cause being looked into), <em>Identified</em> (cause known, fix in progress), <em>Monitoring</em> (fix in place, watching), <em>Resolved</em> (impact over). Write for customers: what is affected, since when, workaround, next update. No internal names, no blame.</li>
  <li><strong>Host the status page away from your own infrastructure</strong>, or it goes down with the incident.</li>
</ul>

<h3>Common triggers</h3>
<p>The SRE book's introduction says "roughly 70% of outages are due to changes in a live system". That is why change is the first suspect, and why progressive rollouts (<a href="#canary-releases">canary releases</a>) and fast rollbacks pay off so well. The usual suspects:</p>
<ul>
  <li><strong>Code deploys</strong>: a new release with a bug, a slow query, a leak.</li>
  <li><strong>Config changes</strong>: a timeout, a flag, a routing rule. Often pushed faster and with less review than code.</li>
  <li><strong>Capacity</strong>: traffic peaks, a full disk, connection pools or file handles running out.</li>
  <li><strong>Dependencies</strong>: a database, cache, cloud service or third-party API slowing down (see <a href="#timeouts">timeouts</a> and <a href="#circuit-breakers">circuit breakers</a>).</li>
  <li><strong>Expiry</strong>: TLS certificates, domain names, API keys and tokens with an end date nobody tracked.</li>
</ul>

<h3>Measuring incidents</h3>
<p>Common metrics, shown on the timeline above: <strong>MTTD</strong> (mean time to detect), <strong>MTTA</strong> (mean time to acknowledge the page) and <strong>MTTR</strong>. Be careful with the last one. Atlassian's metrics guide notes the R can stand for "repair, recovery, respond, or resolve", four different measurements, so agree on which one you mean. Some teams measure from impact start, others from detection; the second hides slow detection.</p>
<p>Averages of incident durations also mislead. Verica's VOID report (Courtney Nash; the 2022 edition covered about 10,000 incidents from nearly 600 companies) found that durations are positively skewed, that the mean poorly represents such data, and that there was no correlation between duration and severity. It recommended moving away from MTTR towards SLOs and learning from individual incidents. Use the durations of each incident as questions for its review ("why did detection take 5 minutes?"), not as a team score.</p>

<h2>Example</h2>
<p>During an incident the scribe (or a chat bot) records events with timestamps. After it, someone computes the key durations by hand, and usually gets one wrong. This small Go package does it from the structured log: it finds the first time of each milestone, checks they are in order, and estimates how many requests failed by integrating the sampled error rate over the impact window (from impact start to mitigation).</p>
<pre><code>// Event is one line of the incident log, as the scribe or a bot records it.
type Event struct {
	At   time.Time &#96;json:"at"&#96;
	Kind string    &#96;json:"kind"&#96; // impact_start, detected, acked, declared, mitigated, resolved, sample
	Note string    &#96;json:"note,omitempty"&#96;
	// ErrorRate is set on "sample" events: share of requests failing from At on.
	ErrorRate float64 &#96;json:"error_rate,omitempty"&#96;
}

// Summary holds the key durations, all measured from impact_start.
type Summary struct {
	Detect, Ack, Mitigate, Resolve time.Duration
	PeakErrorRate                  float64
	FailedRequests                 int // estimate: error rate × traffic over the impact window
}

var required = []string{"impact_start", "detected", "acked", "mitigated", "resolved"}

// Summarize computes the durations. rps is the service's normal request rate.
func Summarize(raw []byte, rps float64) (Summary, error) {
	var evs []Event
	if err := json.Unmarshal(raw, &amp;evs); err != nil {
		return Summary{}, err
	}
	sort.SliceStable(evs, func(i, j int) bool { return evs[i].At.Before(evs[j].At) })

	first := map[string]time.Time{} // first time each milestone happened
	for _, e := range evs {
		if _, ok := first[e.Kind]; !ok {
			first[e.Kind] = e.At
		}
	}
	// (check every required milestone exists and they are in order: not shown)

	start, end := first["impact_start"], first["mitigated"]
	s := Summary{
		Detect:   first["detected"].Sub(start),
		Ack:      first["acked"].Sub(start),
		Mitigate: end.Sub(start),
		Resolve:  first["resolved"].Sub(start),
	}

	// Error rate is a step function: each sample holds until the next one.
	// Users stop failing at mitigation, so integrate only up to there.
	var failed float64
	for i, e := range evs {
		if e.Kind != "sample" || !e.At.Before(end) {
			continue
		}
		next := end
		for _, n := range evs[i+1:] {
			if n.Kind == "sample" &amp;&amp; n.At.Before(end) {
				next = n.At
				break
			}
		}
		failed += e.ErrorRate * rps * next.Sub(e.At).Seconds()
		s.PeakErrorRate = max(s.PeakErrorRate, e.ErrorRate)
	}
	s.FailedRequests = int(failed + 0.5)
	return s, nil
}</code></pre>
<p>The input is a <strong>hypothetical</strong> SEV2: at 14:02 a config push cuts a payment client's timeout from 2 s to 200 ms. 12% of requests fail, rising to 18% as retries pile up. A burn-rate alert fires at 14:07, the on-call acks at 14:09 and declares at 14:11. A config rollback reaches half the pods at 14:21 and all of them at 14:24. The service stays at baseline until 14:40, when the IC resolves it.</p>
<pre><code>const incident = &#96;[
 {"at":"2026-03-10T14:02:00Z","kind":"impact_start","note":"config push: payment timeout 2s -&gt; 200ms"},
 {"at":"2026-03-10T14:02:00Z","kind":"sample","error_rate":0.12},
 {"at":"2026-03-10T14:07:00Z","kind":"detected","note":"burn-rate alert fires"},
 {"at":"2026-03-10T14:09:00Z","kind":"acked","note":"on-call acks page"},
 {"at":"2026-03-10T14:11:00Z","kind":"declared","note":"SEV2, IC = on-call"},
 {"at":"2026-03-10T14:15:00Z","kind":"sample","error_rate":0.18},
 {"at":"2026-03-10T14:21:00Z","kind":"sample","error_rate":0.02,"note":"half the pods rolled back"},
 {"at":"2026-03-10T14:24:00Z","kind":"mitigated","note":"config rollback complete"},
 {"at":"2026-03-10T14:40:00Z","kind":"resolved","note":"error rate at baseline for 15 min"}
]&#96;</code></pre>
<pre><code>// Output: (pinned in ExampleSummarize, checked by go test)
time to detect:   5m0s
time to ack:      7m0s
time to mitigate: 22m0s
time to resolve:  38m0s
peak error rate:  18%
failed requests:  129600</code></pre>
<p>Reading the numbers at 800 requests per second:</p>
<ul>
  <li><strong>Detection took 5 minutes</strong> of the 22 minutes of user impact. Without a symptom alert it could have been a customer email an hour later.</li>
  <li><strong>From ack to mitigation took 15 minutes</strong> for a one-line config revert. That is the place to ask the review questions: did the on-call know a config push had just happened? Was there a one-click config rollback? The answers become action items.</li>
  <li><strong>129,600 failed requests</strong>: 0.12 × 800 × 780 s + 0.18 × 800 × 360 s + 0.02 × 800 × 180 s. Each minute shaved off mitigation saves about 8,600 failures at the 18% peak. Nothing between 14:24 and 14:40 counts against users: resolution can take its time.</li>
</ul>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Heroics without an IC.</strong> The most senior engineer dives into logs, everyone watches, nobody coordinates, nobody updates support. Name an IC in the first minutes, even if it is the same person for now, and make them hand off the debugging.</li>
  <li><strong>Debugging root cause while users burn.</strong> "Let me just understand why first" is the most expensive sentence in an incident. If a rollback or flag flip is safe, do it, then investigate on a healthy system.</li>
  <li><strong>Not declaring, or declaring late.</strong> People fear the overhead or the attention. Make declaring cheap (one chat command) and praised; downgrade or cancel freely.</li>
  <li><strong>Silent incidents.</strong> Engineers fixed it, customers saw errors for an hour, and nobody told them. Support learns from tickets, trust drops. Post on the status page early, even with "investigating".</li>
  <li><strong>Too many people in the channel.</strong> Fifty observers asking for updates slow the five people working. Keep a separate channel for watchers, and let the comms lead answer them.</li>
  <li><strong>Two people changing prod at once.</strong> One restarts pods while another rolls back, and nobody knows which action helped. Only the ops group changes production, and every change is announced first.</li>
</ul>

<div class="callout warn"><strong>Mitigated is not resolved.</strong> After a rollback, the graph looks green, but caches may still hold bad data, queues may hold failed messages, and a retry storm may come back. Watch the system for a set period before declaring the all-clear, and list the leftovers (replay the dead-letter queue, invalidate the cache) as tasks in the incident doc.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Declare early with clear criteria, pick the higher severity when unsure, and downgrade later. Declaring is cheap; a slow start is not.</li>
  <li>One incident commander coordinates; one ops group changes production; a comms lead updates on a fixed cadence; a scribe keeps the timeline.</li>
  <li>Mitigate first with the fastest lever you can undo (rollback, flag off, failover, shed load). Find the root cause after users are safe.</li>
  <li>Record a timestamped timeline: it gives you TTD, TTA, TTM and TTR per incident and feeds the postmortem. Use durations as review questions, not as averages to chase.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#on-call">On-Call</a> · <a href="#postmortems">Postmortems</a> · <a href="#alerts">Alerts</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#feature-flags">Feature Flags</a> · <a href="#real-world-incident-response">Real-World Incident Response</a></p>
`;

