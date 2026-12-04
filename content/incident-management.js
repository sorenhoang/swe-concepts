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

CONTENT["on-call"] = `
<p class="tldr"><strong>TL;DR</strong>: On-call means a named engineer is reachable and will respond within minutes when production needs a human, at any hour, and the duty rotates across the team. Like a hospital's on-call doctor: the system works only if pages are rare, real and actionable, and the people carrying the pager get enough sleep and enough help.</p>

<h2>The problem it solves</h2>
<p>Systems fail at 03:00 on a Sunday as often as at 11:00 on a Tuesday. Without on-call, either nobody notices until customers complain, or everybody gets alerts and nobody feels responsible ("someone else will look"). On-call fixes the <strong>who</strong>: at every minute there is exactly one person whose job is to acknowledge a page, assess it and start the response, with a backup if they don't.</p>
<p>It also creates a feedback loop. The people who build a service feel its failures directly, so noisy alerts, missing runbooks and fragile deploys get fixed, because the alternative is being woken up by them again.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Paging flow. Alerts from metrics, SLO burn rates and synthetic checks go to a paging tool, which deduplicates by fingerprint, groups by service and routes to the schedule to find who is on call now. Urgent alerts page the primary. If the primary does not acknowledge within 5 minutes, the page escalates to the secondary; after 10 more minutes without an acknowledgement, to the engineering manager. An acknowledgement at any level stops escalation and leads to the runbook and, if needed, an incident. Non-urgent alerts go to a ticket queue for the next working day.">
  <defs><marker id="arr-oc-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="10" y="110" width="124" height="80" rx="8"/><text x="72" y="136" text-anchor="middle" class="title">alerts</text><text x="72" y="156" text-anchor="middle" class="small">metrics, SLO burn,</text><text x="72" y="171" text-anchor="middle" class="small">synthetics</text>
  <path class="line" d="M134 150 H158" marker-end="url(#arr-oc-1)"/>
  <rect class="box accent" x="160" y="86" width="154" height="128" rx="8"/><text x="237" y="110" text-anchor="middle" class="title">paging tool</text><text x="237" y="132" text-anchor="middle" class="small">dedup by fingerprint</text><text x="237" y="150" text-anchor="middle" class="small">group by service</text><text x="237" y="168" text-anchor="middle" class="small">route to a schedule:</text><text x="237" y="186" text-anchor="middle" class="small">who is on call now?</text>
  <path class="line" d="M237 214 V236" marker-end="url(#arr-oc-1)"/>
  <rect class="box muted" x="160" y="238" width="154" height="52" rx="8"/><text x="237" y="260" text-anchor="middle" class="title">ticket queue</text><text x="237" y="278" text-anchor="middle" class="small">not urgent: next day</text>
  <path class="line" d="M314 110 L348 66" marker-end="url(#arr-oc-1)"/><text x="322" y="80" text-anchor="end" class="small">page</text>
  <rect class="box" x="350" y="30" width="150" height="56" rx="8"/><text x="425" y="54" text-anchor="middle" class="title">primary</text><text x="425" y="73" text-anchor="middle" class="small">phone, push, SMS</text>
  <rect class="box" x="350" y="126" width="150" height="56" rx="8"/><text x="425" y="150" text-anchor="middle" class="title">secondary</text><text x="425" y="169" text-anchor="middle" class="small">backup engineer</text>
  <rect class="box" x="350" y="222" width="150" height="56" rx="8"/><text x="425" y="246" text-anchor="middle" class="title">manager</text><text x="425" y="265" text-anchor="middle" class="small">last resort</text>
  <path class="line bad dashed" d="M425 86 V124" marker-end="url(#arr-oc-1)"/><text x="433" y="110" class="small">no ack in 5 min</text>
  <path class="line bad dashed" d="M425 182 V220" marker-end="url(#arr-oc-1)"/><text x="433" y="206" class="small">no ack in 10 min</text>
  <rect class="box ok" x="590" y="100" width="180" height="100" rx="8"/><text x="680" y="126" text-anchor="middle" class="title">acknowledged</text><text x="680" y="148" text-anchor="middle" class="small">escalation stops</text><text x="680" y="166" text-anchor="middle" class="small">open the runbook</text><text x="680" y="184" text-anchor="middle" class="small">declare if needed</text>
  <path class="line ok" d="M500 58 L588 118" marker-end="url(#arr-oc-1)"/>
  <path class="line ok" d="M500 154 H588" marker-end="url(#arr-oc-1)"/>
  <path class="line ok" d="M500 250 L588 184" marker-end="url(#arr-oc-1)"/>
  <text x="560" y="78" text-anchor="middle" class="small">ack</text>
</svg>
<figcaption>From alert to a human. The paging tool turns many alerts into one page for the right person, and keeps escalating until someone owns it.</figcaption>
</figure>
<ol>
  <li><strong>Alert sources</strong> (<a href="#monitoring">monitoring</a>, SLO burn-rate rules, synthetic checks) send alerts to a paging tool.</li>
  <li>The <strong>paging tool</strong> deduplicates repeats of the same alert, groups related alerts into one incident, and looks up the <strong>schedule</strong> to find who is on call right now for that service.</li>
  <li>It <strong>pages the primary</strong> by push notification, SMS or phone call, and waits for an <strong>acknowledgement</strong> ("I've got it").</li>
  <li>If nobody acks within the timeout, the <strong>escalation policy</strong> pages the next level: secondary, then a manager or the whole team. An ack stops the chain.</li>
  <li>The responder opens the <strong>runbook</strong> linked from the alert, checks the impact, and either fixes it or declares a <a href="#production-incidents">production incident</a>.</li>
</ol>

<h3>Page, ticket or log?</h3>
<p>The most important on-call decision is made long before the night: what is allowed to wake someone. Three channels, by urgency:</p>
<ul>
  <li><strong>Page</strong>: users are hurt now or will be soon, and a human must act. Example: checkout error rate burning the monthly <a href="#error-budgets">error budget</a> fast.</li>
  <li><strong>Ticket</strong>: needs a human, but next working day is fine. Example: disk 75% full and growing slowly, a certificate expiring in 20 days.</li>
  <li><strong>Log or dashboard</strong>: useful for debugging, nobody must act. Example: one pod restarted once.</li>
</ul>
<p>Google's SRE book ("Being On-Call") says paging alerts should match symptoms that threaten <a href="#slos">SLOs</a>, and "All paging alerts should also be actionable". Page on <strong>symptoms</strong> users feel (errors, latency, failed checkouts), not on <strong>causes</strong> (CPU at 90%, one replica down) that may never hurt anyone. The <a href="#alerts">alerts</a> page covers burn-rate rules in detail.</p>

<h3>Actionable alerts and runbooks</h3>
<p>Every page should answer, in the notification itself: <em>what is broken, for whom, how bad, and where to start</em>. In practice that means a clear title ("checkout 5xx at 6%, SLO 99.9%"), a link to the dashboard, and a link to a <strong>runbook</strong>: a short page with the first checks and safe actions ("check the last deploy; if it started after one, roll back with ...; if the payment provider is down, enable the fallback flag"). The SRE book's introduction credits written playbooks with "roughly a 3x improvement in MTTR as compared to the strategy of 'winging it.'"</p>
<p>A good test for any alert: if the responder's only action is "look, then go back to sleep", delete it or turn it into a ticket. If the action is always the same command, automate the command.</p>

<h3>Rotations</h3>
<table>
  <tr><th>Design</th><th>How it works</th><th>Good for</th><th>Costs</th></tr>
  <tr><td><strong>Weekly, single site</strong></td><td>One engineer carries the pager for 7 days, 24/7, then hands over</td><td>Small teams in one time zone; simple to run</td><td>Night pages land on the same person; a bad week is exhausting</td></tr>
  <tr><td><strong>Follow-the-sun</strong></td><td>Two or three sites in different time zones each cover their daytime (e.g. 12-hour shifts)</td><td>Avoiding night shifts entirely</td><td>Needs people in several regions; handoffs between sites must be good</td></tr>
  <tr><td><strong>Primary / secondary</strong></td><td>Primary takes pages; secondary is the fallback if the primary misses one (or handles non-urgent work)</td><td>Any team where a missed page is costly</td><td>Two people constrained at once; the secondary must actually be reachable</td></tr>
  <tr><td><strong>Shadow</strong></td><td>A new engineer receives the same pages and follows along, without being responsible</td><td>Training before someone's first real shift</td><td>Extra pages for one person; needs a primary who explains</td></tr>
  <tr><td><strong>Business hours + best effort</strong></td><td>Pages only in working hours; nights are not covered</td><td>Internal tools and services with relaxed SLOs</td><td>Night failures wait; only honest if the SLO says so</td></tr>
</table>
<p>The SRE book prefers multi-site rotations because they can avoid night shifts, and "night shifts have detrimental effects on people's health". It also describes primary and secondary rotations, with the secondary as "a fall-through for the pages the primary on-call misses".</p>

<h3>Handoffs</h3>
<p>At the end of a shift, the outgoing engineer writes a short handoff for the next: open incidents and their state, alerts that fired and what was done, anything flaky to watch ("the queue lag alert fired twice; ticket opened"), and changes in flight. A five-minute call or a standard note in the team channel is enough. Without it, the next person rediscovers the same problem at 02:00 from scratch.</p>

<h3>Sustainable load</h3>
<p>The SRE book's "Being On-Call" chapter gives concrete limits, written for Google's SRE teams but widely copied:</p>
<ul>
  <li><strong>Time:</strong> at least 50% of SRE time on engineering; of the rest, "no more than 25% can be spent on-call".</li>
  <li><strong>Pages:</strong> "The maximum number of incidents per day is 2 per 12-hour on-call shift", because handling one incident well (root cause, fix, postmortem, follow-up) takes about six hours.</li>
  <li><strong>Team size:</strong> "The minimum number of engineers needed for on-call duty from a single-site team is eight"; for a dual-site team, "a reasonable minimum size of each team is six".</li>
  <li><strong>Response time:</strong> "Typical values are 5 minutes for user-facing or otherwise highly time-critical services, and 30 minutes for less time-sensitive systems", agreed with the business.</li>
  <li><strong>Underload is a risk too:</strong> engineers who are on call too rarely lose touch with production; the book suggests each engineer be on call "at least once or twice a quarter".</li>
</ul>
<p>The book also groups related alerts so the alert-to-incident ratio approaches 1:1, and says overload should be measured, for example as pages per shift. That is easy to chart:</p>
<figure class="diagram">
<svg viewBox="0 0 780 354" role="img" aria-label="A hypothetical week of pages as a heatmap: days Monday to Sunday by four-hour bands. 25 pages in total, 13 of them outside working hours. Thursday 00 to 04 had 3 pages and 04 to 08 had 1, so one engineer was woken four times in one night. Tuesday 00 to 04 had 2. Sunday evening had 3.">
  <text x="137" y="40" text-anchor="middle" class="small">00-04</text>
  <text x="237" y="40" text-anchor="middle" class="small">04-08</text>
  <text x="337" y="40" text-anchor="middle" class="small">08-12</text>
  <text x="437" y="40" text-anchor="middle" class="small">12-16</text>
  <text x="537" y="40" text-anchor="middle" class="small">16-20</text>
  <text x="637" y="40" text-anchor="middle" class="small">20-24</text>
  <text x="737" y="40" text-anchor="middle" class="small">total</text>
  <text x="60" y="70" text-anchor="end">Mon</text>
  <rect class="box muted" x="90" y="50" width="94" height="30" rx="4"/>
  <rect class="box" x="190" y="50" width="94" height="30" rx="4"/><text x="237" y="70" text-anchor="middle">1</text>
  <rect class="box" x="290" y="50" width="94" height="30" rx="4"/><text x="337" y="70" text-anchor="middle">1</text>
  <rect class="box accent" x="390" y="50" width="94" height="30" rx="4"/><text x="437" y="70" text-anchor="middle">2</text>
  <rect class="box muted" x="490" y="50" width="94" height="30" rx="4"/>
  <rect class="box muted" x="590" y="50" width="94" height="30" rx="4"/>
  <text x="737" y="70" text-anchor="middle">4</text>
  <text x="60" y="104" text-anchor="end">Tue</text>
  <rect class="box accent" x="90" y="84" width="94" height="30" rx="4"/><text x="137" y="104" text-anchor="middle">2</text>
  <rect class="box muted" x="190" y="84" width="94" height="30" rx="4"/>
  <rect class="box" x="290" y="84" width="94" height="30" rx="4"/><text x="337" y="104" text-anchor="middle">1</text>
  <rect class="box" x="390" y="84" width="94" height="30" rx="4"/><text x="437" y="104" text-anchor="middle">1</text>
  <rect class="box" x="490" y="84" width="94" height="30" rx="4"/><text x="537" y="104" text-anchor="middle">1</text>
  <rect class="box muted" x="590" y="84" width="94" height="30" rx="4"/>
  <text x="737" y="104" text-anchor="middle">5</text>
  <text x="60" y="138" text-anchor="end">Wed</text>
  <rect class="box muted" x="90" y="118" width="94" height="30" rx="4"/>
  <rect class="box muted" x="190" y="118" width="94" height="30" rx="4"/>
  <rect class="box muted" x="290" y="118" width="94" height="30" rx="4"/>
  <rect class="box" x="390" y="118" width="94" height="30" rx="4"/><text x="437" y="138" text-anchor="middle">1</text>
  <rect class="box muted" x="490" y="118" width="94" height="30" rx="4"/>
  <rect class="box" x="590" y="118" width="94" height="30" rx="4"/><text x="637" y="138" text-anchor="middle">1</text>
  <text x="737" y="138" text-anchor="middle">2</text>
  <text x="60" y="172" text-anchor="end">Thu</text>
  <rect class="box bad" x="90" y="152" width="94" height="30" rx="4"/><text x="137" y="172" text-anchor="middle">3</text>
  <rect class="box" x="190" y="152" width="94" height="30" rx="4"/><text x="237" y="172" text-anchor="middle">1</text>
  <rect class="box muted" x="290" y="152" width="94" height="30" rx="4"/>
  <rect class="box accent" x="390" y="152" width="94" height="30" rx="4"/><text x="437" y="172" text-anchor="middle">2</text>
  <rect class="box" x="490" y="152" width="94" height="30" rx="4"/><text x="537" y="172" text-anchor="middle">1</text>
  <rect class="box muted" x="590" y="152" width="94" height="30" rx="4"/>
  <text x="737" y="172" text-anchor="middle">7</text>
  <text x="60" y="206" text-anchor="end">Fri</text>
  <rect class="box muted" x="90" y="186" width="94" height="30" rx="4"/>
  <rect class="box muted" x="190" y="186" width="94" height="30" rx="4"/>
  <rect class="box" x="290" y="186" width="94" height="30" rx="4"/><text x="337" y="206" text-anchor="middle">1</text>
  <rect class="box muted" x="390" y="186" width="94" height="30" rx="4"/>
  <rect class="box" x="490" y="186" width="94" height="30" rx="4"/><text x="537" y="206" text-anchor="middle">1</text>
  <rect class="box" x="590" y="186" width="94" height="30" rx="4"/><text x="637" y="206" text-anchor="middle">1</text>
  <text x="737" y="206" text-anchor="middle">3</text>
  <text x="60" y="250" text-anchor="end">Sat</text>
  <rect class="box" x="90" y="230" width="94" height="30" rx="4"/><text x="137" y="250" text-anchor="middle">1</text>
  <rect class="box muted" x="190" y="230" width="94" height="30" rx="4"/>
  <rect class="box muted" x="290" y="230" width="94" height="30" rx="4"/>
  <rect class="box muted" x="390" y="230" width="94" height="30" rx="4"/>
  <rect class="box muted" x="490" y="230" width="94" height="30" rx="4"/>
  <rect class="box muted" x="590" y="230" width="94" height="30" rx="4"/>
  <text x="737" y="250" text-anchor="middle">1</text>
  <text x="60" y="284" text-anchor="end">Sun</text>
  <rect class="box muted" x="90" y="264" width="94" height="30" rx="4"/>
  <rect class="box muted" x="190" y="264" width="94" height="30" rx="4"/>
  <rect class="box muted" x="290" y="264" width="94" height="30" rx="4"/>
  <rect class="box muted" x="390" y="264" width="94" height="30" rx="4"/>
  <rect class="box" x="490" y="264" width="94" height="30" rx="4"/><text x="537" y="284" text-anchor="middle">1</text>
  <rect class="box accent" x="590" y="264" width="94" height="30" rx="4"/><text x="637" y="284" text-anchor="middle">2</text>
  <text x="737" y="284" text-anchor="middle">3</text>
  <rect class="line accent dashed" x="286" y="46" width="302" height="174" rx="6"/>
  <text x="390" y="18" text-anchor="middle" class="small">dashed box = working hours (Mon-Fri, 08-20): 12 pages</text>
  <text x="390" y="318" text-anchor="middle" class="small">25 pages this week, 13 off-hours; Thursday 00-08 had 4 pages in one night</text>
  <rect class="box muted" x="250" y="330" width="22" height="16" rx="3"/><text x="280" y="343" class="small">0</text>
  <rect class="box" x="330" y="330" width="22" height="16" rx="3"/><text x="360" y="343" class="small">1</text>
  <rect class="box accent" x="410" y="330" width="22" height="16" rx="3"/><text x="440" y="343" class="small">2</text>
  <rect class="box bad" x="490" y="330" width="22" height="16" rx="3"/><text x="520" y="343" class="small">3+</text>
</svg>
<figcaption>Hypothetical data: one engineer's week of pages, in 4-hour bands. The dashed box is working hours. A weekly review of a chart like this shows where the load really falls: here, more than half the pages are off-hours, and Thursday night alone breaks the "2 per shift" guideline.</figcaption>
</figure>
<p>Track a few numbers per week and review them with the team: pages per shift, off-hours pages, pages with no action taken, and the top 3 noisiest alerts. In the week above, the top fix is probably whatever woke someone three times between 00:00 and 04:00 on Thursday.</p>

<h3>Fairness and compensation</h3>
<p>On-call is real work, often outside working hours, and should be treated that way. Common practices: spread shifts evenly (including holidays), let people swap shifts easily, give time off after a bad night, and pay for on-call time or give time in lieu. The SRE book says Google "offers time-off-in-lieu or straight cash compensation, capped at some proportion of overall salary"; the cap also limits how much on-call any one person can take. Rules on standby pay and rest time differ by country and employment contract, so check local rules with HR rather than copying another company's policy.</p>

<h3>Tools</h3>
<ul>
  <li><strong>PagerDuty</strong>: the long-standing commercial paging, scheduling and escalation service.</li>
  <li><strong>Opsgenie</strong> (Atlassian): Atlassian ended new sales on 4 June 2025 and ends support on 5 April 2027, moving customers to Jira Service Management or Compass. Don't start a new setup on it.</li>
  <li><strong>Grafana OnCall OSS</strong>: entered maintenance mode on 11 March 2025 and was archived on 24 March 2026; Grafana points users to Grafana Cloud IRM.</li>
  <li><strong>incident.io</strong>: Slack-centred incident management with an on-call add-on.</li>
  <li><strong>FireHydrant</strong>: incident management with on-call schedules and escalation policies (its "Signals" product).</li>
</ul>
<p>The core features are the same everywhere: schedules, escalation policies, dedup and grouping, multiple notification channels, and reports on pages per person. Pick one that integrates with your alert source and chat tool, and test that a page really reaches a phone in silent mode.</p>

<h2>Example</h2>
<p>A small escalation-policy simulator in Go. It does what a paging tool does with a burst of alerts: <strong>deduplicates</strong> repeats (same service and alert name), <strong>groups</strong> other alerts for the same service into the open incident without paging again, and walks the <strong>escalation policy</strong>: page a level, wait for its ack or its timeout, move to the next level.</p>
<pre><code>type Alert struct {
	At      time.Time
	Service string // grouping key: one incident per service at a time
	Name    string // Service+Name is the fingerprint used for dedup
}

// Level is one step of an escalation policy.
type Level struct {
	Role, Person string
	Timeout      time.Duration // escalate if no ack within this time
}

// AckDelay says how long each person takes to ack a page; missing = never (asleep, no signal).
type AckDelay map[string]time.Duration

const groupWindow = 30 * time.Minute // simplification: real tools close incidents on resolve, not on a timer

// Simulate returns the paging log, one line per action, in time order.
func Simulate(alerts []Alert, policy []Level, acks AckDelay) []string {
	sort.SliceStable(alerts, func(i, j int) bool { return alerts[i].At.Before(alerts[j].At) })
	type incident struct {
		id     int
		opened time.Time
		seen   map[string]bool
	}
	open := map[string]*incident{}
	n := 0
	var log []logLine
	add := func(at time.Time, f string, a ...any) { log = append(log, logLine{at, fmt.Sprintf(f, a...)}) }

	for _, a := range alerts {
		inc := open[a.Service]
		if inc != nil &amp;&amp; a.At.Sub(inc.opened) &lt; groupWindow {
			if inc.seen[a.Name] {
				add(a.At, "dedup: %s/%s already in #%d", a.Service, a.Name, inc.id)
			} else {
				inc.seen[a.Name] = true
				add(a.At, "group: %s/%s added to #%d (no new page)", a.Service, a.Name, inc.id)
			}
			continue
		}
		n++
		inc = &amp;incident{id: n, opened: a.At, seen: map[string]bool{a.Name: true}}
		open[a.Service] = inc
		add(a.At, "open #%d: %s/%s", inc.id, a.Service, a.Name)

		// Walk the policy: page a level, wait for its ack or its timeout.
		t := a.At
		acked := false
		for i, lvl := range policy {
			if i == 0 {
				add(t, "#%d page %s (%s)", inc.id, lvl.Role, lvl.Person)
			} else {
				add(t, "#%d no ack in %v, escalate to %s (%s)", inc.id, policy[i-1].Timeout, lvl.Role, lvl.Person)
			}
			if d, ok := acks[lvl.Person]; ok &amp;&amp; d &lt; lvl.Timeout {
				add(t.Add(d), "#%d ack by %s after %v", inc.id, lvl.Person, d)
				acked = true
				break
			}
			t = t.Add(lvl.Timeout)
		}
		if !acked {
			add(t, "#%d policy exhausted, nobody acked", inc.id)
		}
	}

	// sort log lines by time, format as "15:04 msg": not shown
}</code></pre>
<p>The policy and the night (hypothetical): primary Alice, 5-minute timeout; secondary Bob, 10 minutes; manager Carol, 15 minutes. At 02:14 a bad dependency makes checkout fire three different alerts, one of them twice. Alice's phone is on silent, so she never acks; Bob acks 3 minutes after he is paged. At 02:31 an unrelated search alert opens a second incident.</p>
<pre><code>var policy = []Level{
	{Role: "primary", Person: "alice", Timeout: 5 * time.Minute},
	{Role: "secondary", Person: "bob", Timeout: 10 * time.Minute},
	{Role: "manager", Person: "carol", Timeout: 15 * time.Minute},
}

// 02:14 at night: one bad dependency makes checkout fire three alerts,
// one of them twice. Alice sleeps through the page; Bob acks in 3 minutes.
func ExampleSimulate() {
	alerts := []Alert{
		{at("02:14"), "checkout", "HighErrorRate"},
		{at("02:15"), "checkout", "HighLatency"},
		{at("02:16"), "checkout", "HighErrorRate"},
		{at("02:17"), "checkout", "SLOBurnRate"},
		{at("02:31"), "search", "HighLatency"},
	}
	acks := AckDelay{"bob": 3 * time.Minute, "carol": 4 * time.Minute} // alice: never
	// print Simulate(alerts, policy, acks) line by line
}</code></pre>
<pre><code>// Output: (pinned in ExampleSimulate, checked by go test)
02:14 open #1: checkout/HighErrorRate
02:14 #1 page primary (alice)
02:15 group: checkout/HighLatency added to #1 (no new page)
02:16 dedup: checkout/HighErrorRate already in #1
02:17 group: checkout/SLOBurnRate added to #1 (no new page)
02:19 #1 no ack in 5m0s, escalate to secondary (bob)
02:22 #1 ack by bob after 3m0s
02:31 open #2: search/HighLatency
02:31 #2 page primary (alice)
02:36 #2 no ack in 5m0s, escalate to secondary (bob)
02:39 #2 ack by bob after 3m0s</code></pre>
<p>Five alerts became two incidents and four pages. Without dedup and grouping, the four checkout alerts alone would have been four separate pages to the same sleeping person. The cost of Alice's silent phone is visible too: checkout waited 8 minutes for an owner (02:14 to 02:22), 5 of them spent on the primary timeout.</p>
<p>A second Example test runs the same policy with both Alice and Bob unreachable:</p>
<pre><code>// Output: (pinned in ExampleSimulate_fullChain, checked by go test)
02:14 open #1: checkout/SLOBurnRate
02:14 #1 page primary (alice)
02:19 #1 no ack in 5m0s, escalate to secondary (bob)
02:29 #1 no ack in 10m0s, escalate to manager (carol)
02:33 #1 ack by carol after 4m0s</code></pre>
<p>19 minutes until anyone owned it. Each level's timeout adds directly to time-to-acknowledge, which is why timeouts are short (5 minutes for user-facing services, in line with the SRE book's typical value) and why the secondary must be as reachable as the primary. The <code>simplification:</code> comment in the code marks the shortcut: real tools keep an incident open until it is resolved, not for a fixed 30-minute window.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Alert fatigue.</strong> The SRE book warns that frequent low-value alerts cause fatigue that "can also cause serious alerts to be treated with less attention than necessary". Review every page weekly; delete or demote anything that needed no action.</li>
  <li><strong>Paging on causes, not symptoms.</strong> CPU at 90% or one replica down pages people while users are fine, and misses failures nobody predicted. Page on user-facing symptoms and SLO burn; send causes to dashboards and tickets.</li>
  <li><strong>Single-person rotations.</strong> One engineer "always on call" for a service burns out, and the service becomes unfixable when they leave or go on holiday. Below about six people, share a rotation with a neighbouring team or limit paging to working hours.</li>
  <li><strong>No runbooks.</strong> The responder at 03:00 is not the expert. An alert with no runbook link turns every page into an investigation and every investigation into a call to the one person who knows.</li>
  <li><strong>On-call as punishment.</strong> Putting the newest or "least busy" people on call, or making the author of a bug carry the pager for it, teaches people to hide problems. Rotate fairly, compensate it, and give the on-call time to fix what woke them.</li>
  <li><strong>Untested paging.</strong> A wrong phone number, a muted app or a schedule gap at a time-zone boundary is found during the incident. Send a test page at the start of each shift.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>On-call names exactly one owner at every minute, with an escalation policy (primary, secondary, manager) and short timeouts as the safety net.</li>
  <li>Only page for user-facing symptoms that need a human now; everything else is a ticket or a log. Every page links to a runbook.</li>
  <li>Measure load (pages per shift, off-hours pages, no-action pages) and keep it sustainable: the SRE book's guide is at most 2 incidents per 12-hour shift and at most 25% of time on call.</li>
  <li>Rotate fairly with enough people, hand off in writing, and compensate on-call time.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#alerts">Alerts</a> · <a href="#slos">SLOs</a> · <a href="#production-incidents">Production Incidents</a> · <a href="#postmortems">Postmortems</a> · <a href="#error-budgets">Error Budgets</a> · <a href="#real-world-incident-response">Real-World Incident Response</a></p>
`;

CONTENT["postmortems"] = `
<p class="tldr"><strong>TL;DR</strong>: A postmortem is a written analysis of an incident: what happened, what it cost, why the system allowed it, and what will change so it can't happen the same way again. It is <em>blameless</em>: it asks how the system let a reasonable person do what they did, not who to punish. Think of an air accident investigation: the goal is safer flying for everyone, so the pilots must be able to tell the full truth without fear.</p>

<h2>The problem it solves</h2>
<p>An incident ends when users are fine again (<a href="#production-incidents">Production Incidents</a>). But at that moment, the cause is still in the system. The responders know what happened, but only in their heads and a chat channel. Without a postmortem:</p>
<ul>
  <li>The same incident comes back months later, often to a different on-call engineer who has never heard of the first one.</li>
  <li>The "fix" is one person's memory: "Don't run that script on Fridays."</li>
  <li>If people get blamed, they learn to hide things. The next incident's timeline has gaps exactly where the interesting decisions were.</li>
</ul>
<p>A postmortem turns one painful night into a durable change: a test, a guard in a tool, a better alert, a safer rollout.</p>

<h2>How it works</h2>
<h3>When to write one</h3>
<p>Agree on the triggers <em>before</em> the incident, so nobody has to argue about whether "this one counts". The Google SRE book chapter <a href="https://sre.google/sre-book/postmortem-culture/">Postmortem Culture</a> lists common ones:</p>
<ul>
  <li>User-visible downtime or degradation beyond a certain threshold.</li>
  <li>Data loss of any kind.</li>
  <li>On-call engineer intervention (release rollback, rerouting of traffic, and so on).</li>
  <li>A resolution time above some threshold.</li>
  <li>A monitoring failure, which usually means a human discovered the incident instead of an alert.</li>
</ul>
<p>It adds that any stakeholder may request a postmortem. A good default is: every SEV1 and SEV2 gets one, and lower severities get one when they repeat or when someone asks. Near misses are cheap lessons; write those up too.</p>

<h3>The template</h3>
<p>A template keeps postmortems comparable and stops the writer from skipping the hard parts. Most templates, including the example postmortem in the Google SRE book, share the same core:</p>
<figure class="diagram">
<svg viewBox="0 0 780 410" role="img" aria-label="Postmortem template as seven stacked sections: summary, impact, timeline, contributing factors, what went well, poorly and where we got lucky, action items, supporting material. Each section answers one question. Brackets group them into facts, analysis, change and evidence.">
  <rect class="box" x="20" y="20" width="200" height="46" rx="8"/>
  <text x="120" y="48" text-anchor="middle" class="title">Summary</text>
  <path class="line dashed" d="M220 43 H236"/>
  <text x="244" y="40">What happened, in a few sentences?</text>
  <text x="244" y="57" class="small">written last, read first; no jargon</text>
  <rect class="box" x="20" y="74" width="200" height="46" rx="8"/>
  <text x="120" y="102" text-anchor="middle" class="title">Impact</text>
  <path class="line dashed" d="M220 97 H236"/>
  <text x="244" y="94">Who was hurt, how badly, how long?</text>
  <text x="244" y="111" class="small">users, requests, money, SLO budget used</text>
  <rect class="box" x="20" y="128" width="200" height="46" rx="8"/>
  <text x="120" y="156" text-anchor="middle" class="title">Timeline (UTC)</text>
  <path class="line dashed" d="M220 151 H236"/>
  <text x="244" y="148">What happened when?</text>
  <text x="244" y="165" class="small">detect, ack, mitigate, resolve, decisions</text>
  <rect class="box accent" x="20" y="182" width="200" height="46" rx="8"/>
  <text x="120" y="210" text-anchor="middle" class="title">Contributing factors</text>
  <path class="line dashed" d="M220 205 H236"/>
  <text x="244" y="202">Why did the system allow it?</text>
  <text x="244" y="219" class="small">several factors, not one root cause</text>
  <rect class="box accent" x="20" y="236" width="200" height="46" rx="8"/>
  <text x="120" y="264" text-anchor="middle" class="title">Well / poorly / lucky</text>
  <path class="line dashed" d="M220 259 H236"/>
  <text x="244" y="256">What helped, hurt, saved us?</text>
  <text x="244" y="273" class="small">luck is a risk you haven't fixed yet</text>
  <rect class="box ok" x="20" y="290" width="200" height="46" rx="8"/>
  <text x="120" y="318" text-anchor="middle" class="title">Action items</text>
  <path class="line dashed" d="M220 313 H236"/>
  <text x="244" y="310">What changes, who, by when?</text>
  <text x="244" y="327" class="small">each with owner, due date and ticket</text>
  <rect class="box muted" x="20" y="344" width="200" height="46" rx="8"/>
  <text x="120" y="372" text-anchor="middle" class="title">Supporting material</text>
  <path class="line dashed" d="M220 367 H236"/>
  <text x="244" y="364">Where is the evidence?</text>
  <text x="244" y="381" class="small">graphs, chat log, deploy and ticket links</text>
  <path class="line" d="M590 24 H600 V170 H590"/>
  <text x="614" y="95" class="title">Facts</text>
  <text x="614" y="111" class="small">agreed first</text>
  <path class="line" d="M590 186 H600 V278 H590"/>
  <text x="614" y="230" class="title">Analysis</text>
  <text x="614" y="246" class="small">the learning</text>
  <path class="line" d="M590 294 H600 V332 H590"/>
  <text x="614" y="311" class="title">Change</text>
  <text x="614" y="327" class="small">what gets done</text>
  <path class="line" d="M590 348 H600 V386 H590"/>
  <text x="614" y="365" class="title">Evidence</text>
  <text x="614" y="381" class="small">links, not opinions</text>
</svg>
<figcaption>Seven sections. The facts (impact, timeline) get agreed first, because arguments about analysis usually turn out to be arguments about facts. "Where we got lucky" is the most honest section: each lucky break is an unfixed risk.</figcaption>
</figure>
<p>Write the impact in numbers, for example (hypothetical): "2.1% of checkout requests failed for 19 minutes, about 4,000 orders; 5% of the monthly error budget" (<a href="#error-budgets">Error Budgets</a>), not "some users were affected". Build the timeline from evidence (alerts, deploy logs, chat timestamps, <a href="#metrics">metrics</a>), in UTC, including the decisions and <em>why</em> they made sense at the time.</p>

<h3>The process around the document</h3>
<figure class="diagram">
<svg viewBox="0 0 780 230" role="img" aria-label="Postmortem process as a loop of six steps: incident resolved, draft written, review meeting, publish and share, track action items, verify and close.">
  <defs><marker id="arr-pm-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="24" width="200" height="56" rx="8"/>
  <text x="120" y="47" text-anchor="middle" class="title">1 Incident resolved</text>
  <text x="120" y="66" text-anchor="middle" class="small">trigger met, or anyone asks</text>
  <rect class="box" x="290" y="24" width="200" height="56" rx="8"/>
  <text x="390" y="47" text-anchor="middle" class="title">2 Draft</text>
  <text x="390" y="66" text-anchor="middle" class="small">owner + responders, within days</text>
  <rect class="box accent" x="560" y="24" width="200" height="56" rx="8"/>
  <text x="660" y="47" text-anchor="middle" class="title">3 Review meeting</text>
  <text x="660" y="66" text-anchor="middle" class="small">facilitated, blameless</text>
  <rect class="box ok" x="20" y="140" width="200" height="56" rx="8"/>
  <text x="120" y="163" text-anchor="middle" class="title">6 Verify and close</text>
  <text x="120" y="182" text-anchor="middle" class="small">did the change work?</text>
  <rect class="box" x="290" y="140" width="200" height="56" rx="8"/>
  <text x="390" y="163" text-anchor="middle" class="title">5 Track action items</text>
  <text x="390" y="182" text-anchor="middle" class="small">tickets, owners, due dates</text>
  <rect class="box" x="560" y="140" width="200" height="56" rx="8"/>
  <text x="660" y="163" text-anchor="middle" class="title">4 Publish and share</text>
  <text x="660" y="182" text-anchor="middle" class="small">repo, newsletter, readable by all</text>
  <path class="line" d="M220 52 H288" marker-end="url(#arr-pm-2)"/>
  <path class="line" d="M490 52 H558" marker-end="url(#arr-pm-2)"/>
  <path class="line" d="M660 80 V138" marker-end="url(#arr-pm-2)"/>
  <path class="line" d="M560 168 H492" marker-end="url(#arr-pm-2)"/>
  <path class="line" d="M290 168 H222" marker-end="url(#arr-pm-2)"/>
  <text x="390" y="216" text-anchor="middle" class="small">the output is a changed system (tests, alerts, guards, runbooks), not a document</text>
</svg>
<figcaption>A postmortem is a loop. The document is step 2 of 6; most of the value is in steps 3 to 6. A postmortem that stops after step 2 changes nothing.</figcaption>
</figure>
<ul>
  <li><strong>Draft within days.</strong> Memories fade and chat history scrolls away. The owner is usually the incident commander or a responder.</li>
  <li><strong>Review.</strong> A facilitated meeting walks the timeline, challenges the analysis and agrees the action items. Google's chapter is blunt: "An unreviewed postmortem might as well never have existed." Its review checklist asks, among others, "Was the root cause sufficiently deep?"</li>
  <li><strong>Share widely.</strong> Put it in a searchable repository. Google describes a monthly "postmortem of the month" newsletter that shares a well-written one with the whole organisation.</li>
  <li><strong>Track to done.</strong> Action items live in the normal ticket tracker, not in the document. Someone reviews the open ones regularly.</li>
</ul>

<h3>Blameless, and why it gets better data</h3>
<p>Google's chapter: "A blamelessly written postmortem assumes that everyone involved in an incident had good intentions and did the right thing with the information they had." And: "You can't 'fix' people, but you can fix systems and processes to better support people making the right choices." If people are shamed for doing the "wrong" thing, they stop bringing problems to light.</p>
<p>John Allspaw's 2012 Etsy post <em>Blameless PostMortems and a Just Culture</em> made the same case for web companies: engineers who make mistakes can give a detailed account of what they did and why, without fear of punishment, and the organisation learns from it. A <em>just culture</em> balances safety and accountability. In a blameless culture, accountability means telling the full story and helping to fix the system. It does not mean no consequences for reckless or malicious behaviour; it means an honest mistake isn't treated as one.</p>
<p>Watch for <strong>hindsight bias</strong>. After the fact the right action looks obvious, but the responder at 03:00 had partial dashboards, a noisy channel and no idea how the story would end. Ask "what did you know, and what made that action look right?", not "why didn't you see it?".</p>
<table>
  <tr><th>Blameful phrasing</th><th>Blameless phrasing (asks about the system)</th></tr>
  <tr><td>"Root cause: human error. Dana pushed a bad config."</td><td>"The config pipeline accepted pool size 0. What validation would have rejected it?"</td></tr>
  <tr><td>"The on-call engineer was slow to respond."</td><td>"The page arrived 7 minutes after impact began and took 3 more to acknowledge. Which alert fired, and why not sooner?"</td></tr>
  <tr><td>"The reviewer should have caught it."</td><td>"A one-character change to a critical value looked like a routine diff. How can the diff or the tool flag it?"</td></tr>
  <tr><td>"Lee ran the script on the wrong host."</td><td>"The script took a host name with no confirmation, and prod and staging names differ by one letter."</td></tr>
  <tr><td>"Action: be more careful with production."</td><td>"Action: the tool refuses to remove capacity below the minimum (owner, due date, ticket)."</td></tr>
  <tr><td>"We were unlucky."</td><td>"We were lucky it happened at low traffic. At peak, the same fault would hit several times more users."</td></tr>
</table>

<h3>5 Whys versus contributing factors</h3>
<p><strong>5 Whys</strong> asks "why?" repeatedly until it reaches a root cause. It is quick and fine for a small, simple failure. Its limits show on real incidents: it follows <em>one</em> chain, the answer depends on who is asking, and it tends to stop at a person ("human error"), which is where blame lives.</p>
<p><strong>Contributing-factor analysis</strong> assumes several conditions had to line up. James Reason's <em>Swiss cheese model</em> (from his 1990 work on human error) pictures each defence as a slice of cheese with holes; an accident gets through only when the holes in every slice line up for a moment. Each hole is a fixable factor.</p>
<figure class="diagram">
<svg viewBox="0 0 780 340" role="img" aria-label="Left: a 5 Whys chain for a hypothetical checkout outage, five questions in a single line ending at human error. Right: the Swiss cheese view of the same outage, four defensive layers (config validation, rollout, alerting, rollback) each with holes; the incident happens when the holes line up.">
  <defs><marker id="arr-pm-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="180" y="22" text-anchor="middle" class="title">5 Whys: one chain</text>
  <rect class="box" x="40" y="38" width="280" height="32" rx="6"/>
  <text x="180" y="59" text-anchor="middle">Checkout returns 502s</text>
  <path class="line" d="M180 70 V84" marker-end="url(#arr-pm-3)"/>
  <rect class="box" x="40" y="86" width="280" height="32" rx="6"/>
  <text x="180" y="107" text-anchor="middle">Why? DB pool size was 0</text>
  <path class="line" d="M180 118 V132" marker-end="url(#arr-pm-3)"/>
  <rect class="box" x="40" y="134" width="280" height="32" rx="6"/>
  <text x="180" y="155" text-anchor="middle">Why? A config push set it to 0</text>
  <path class="line" d="M180 166 V180" marker-end="url(#arr-pm-3)"/>
  <rect class="box" x="40" y="182" width="280" height="32" rx="6"/>
  <text x="180" y="203" text-anchor="middle">Why? A typo in the YAML</text>
  <path class="line" d="M180 214 V228" marker-end="url(#arr-pm-3)"/>
  <rect class="box" x="40" y="230" width="280" height="32" rx="6"/>
  <text x="180" y="251" text-anchor="middle">Why? The reviewer missed it</text>
  <path class="line" d="M180 262 V276" marker-end="url(#arr-pm-3)"/>
  <rect class="box bad" x="40" y="278" width="280" height="32" rx="6"/>
  <text x="180" y="299" text-anchor="middle">Root cause: "human error"</text>
  <text x="180" y="332" text-anchor="middle" class="small">fix: "be more careful"; nothing in the system changes</text>
  <path class="line dashed" d="M380 14 V330" style="stroke: var(--line)"/>
  <text x="580" y="22" text-anchor="middle" class="title">Contributing factors: Swiss cheese</text>
  <rect class="box muted" x="440" y="40" width="44" height="230" rx="8"/>
  <ellipse class="box" cx="462" cy="70" rx="12" ry="10"/>
  <ellipse class="box" cx="462" cy="230" rx="12" ry="10"/>
  <ellipse class="box" cx="462" cy="150" rx="12" ry="14"/>
  <text x="462" y="290" text-anchor="middle" class="small">no config</text>
  <text x="462" y="304" text-anchor="middle" class="small">validation</text>
  <rect class="box muted" x="530" y="40" width="44" height="230" rx="8"/>
  <ellipse class="box" cx="552" cy="90" rx="12" ry="10"/>
  <ellipse class="box" cx="552" cy="250" rx="12" ry="10"/>
  <ellipse class="box" cx="552" cy="150" rx="12" ry="14"/>
  <text x="552" y="290" text-anchor="middle" class="small">global push,</text>
  <text x="552" y="304" text-anchor="middle" class="small">no canary</text>
  <rect class="box muted" x="620" y="40" width="44" height="230" rx="8"/>
  <ellipse class="box" cx="642" cy="60" rx="12" ry="10"/>
  <ellipse class="box" cx="642" cy="215" rx="12" ry="10"/>
  <ellipse class="box" cx="642" cy="150" rx="12" ry="14"/>
  <text x="642" y="290" text-anchor="middle" class="small">alert after</text>
  <text x="642" y="304" text-anchor="middle" class="small">7 minutes</text>
  <rect class="box muted" x="710" y="40" width="44" height="230" rx="8"/>
  <ellipse class="box" cx="732" cy="100" rx="12" ry="10"/>
  <ellipse class="box" cx="732" cy="240" rx="12" ry="10"/>
  <ellipse class="box" cx="732" cy="150" rx="12" ry="14"/>
  <text x="732" y="290" text-anchor="middle" class="small">manual</text>
  <text x="732" y="304" text-anchor="middle" class="small">revert</text>
  <text x="404" y="140" text-anchor="middle" class="small">typo</text>
  <path class="line bad" d="M392 150 H770" marker-end="url(#arr-pm-3)"/>
  <text x="580" y="326" text-anchor="middle" class="small">each layer gets an action item; any one of them would have stopped it</text>
</svg>
<figcaption>The same hypothetical outage, analysed two ways. 5 Whys ends at a person and produces one weak action. Swiss cheese finds four layers that each let the typo through, so it produces four strong actions: validate, canary the push, alert faster, make rollback one click.</figcaption>
</figure>
<p>Real postmortems read like the right-hand side. Cloudflare's write-up of its 2 July 2019 outage lists <strong>11</strong> separate things that combined, from a regular expression that could backtrack heavily to a recently removed CPU protection and a procedure that allowed WAF rules to go global without a staged rollout.</p>

<h3>Action items that get done</h3>
<ul>
  <li><strong>Owner, due date, ticket.</strong> A named person (not a team), a date, a link to the tracker. Without all three, assume it won't happen.</li>
  <li><strong>Mix the kinds.</strong> <em>Prevent</em> (validation, safer rollout), <em>detect</em> (a faster or better alert, see <a href="#alerts">Alerts</a>), <em>mitigate</em> (one-command <a href="#rollbacks">rollback</a>, a <a href="#feature-flags">kill switch</a>). Prevention fails eventually; detection and mitigation shrink the next incident.</li>
  <li><strong>Prefer mechanisms to intentions.</strong> "Add a guard to the tool" beats "remind people".</li>
  <li><strong>Size them.</strong> Several small items that ship in weeks beat one "re-architect the platform" item that never ships.</li>
  <li><strong>Close the loop.</strong> When an item is done, check that it works: re-run the failure in staging or a game day (<a href="#chaos-engineering">Chaos Engineering</a>).</li>
</ul>

<h3>Public postmortems worth reading</h3>
<table>
  <tr><th>Incident</th><th>What happened</th><th>Contributing factors</th><th>Notable changes</th></tr>
  <tr><td><a href="https://about.gitlab.com/blog/postmortem-of-database-outage-of-january-31/">GitLab.com, 31 Jan 2017</a></td><td>An engineer wiped the data directory on the primary database instead of the secondary. About 6 hours of database data lost; site down about 18 hours.</td><td>Backups were silently failing (<code>pg_dump</code> 9.2 against PostgreSQL 9.6; failure emails rejected because of DMARC). Recovery came from a 6-hour-old staging snapshot.</td><td>"Backups you have never restored are not backups" (<a href="#backups">Backups</a>).</td></tr>
  <tr><td><a href="https://aws.amazon.com/message/41926/">Amazon S3 us-east-1, 28 Feb 2017</a></td><td>A playbook command was entered with a wrong input and removed far more servers than intended, including the index and placement subsystems. Recovery took about 4 hours.</td><td>The tool allowed large, fast capacity removal; big subsystems restarted slowly; the status dashboard depended on S3.</td><td>Slower removal with a minimum-capacity guard; splitting the index into smaller cells.</td></tr>
  <tr><td><a href="https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/">Cloudflare, 2 Jul 2019</a></td><td>A WAF rule's regex backtracked heavily; CPUs went to nearly 100% worldwide and visitors got 502s for 27 minutes.</td><td>11 listed, including a regex engine with no complexity guarantees and non-staged global rule rollout.</td><td>Profile every rule in tests, move to a regex engine with run-time guarantees, staged rule rollouts.</td></tr>
  <tr><td><a href="https://www.crowdstrike.com/en-us/blog/falcon-content-update-preliminary-post-incident-report/">CrowdStrike, 19 Jul 2024</a></td><td>A content update (Channel File 291) crashed Windows hosts on sensor 7.11+; reverted after 78 minutes, but crashed machines needed manual repair. Microsoft estimated about 8.5 million devices.</td><td>A Content Validator bug let bad content pass; content went to every customer at once.</td><td>Canary-first staggered deployment, customer control over timing, more testing (<a href="#canary-releases">Canary Releases</a>).</td></tr>
</table>
<p>Notice the pattern: in each case one quick action had a far larger blast radius than anyone intended, and none of the fixes reads "be more careful". They are guards in tools, staged rollouts and backups that are actually tested.</p>

<h2>Example</h2>
<p>A postmortem is a document, but its two most error-prone parts are structured data: the timeline (times and offsets drift when people type them by hand) and the action items (the ones without owners rot). This small Go package renders both as Markdown from data your incident tool can export, and lists action items that are likely to rot:</p>
<pre><code>// Action is one follow-up. Kind is "mitigate", "prevent" or "detect".
type Action struct {
	Title, Kind, Owner, Ticket string
	Due                        time.Time
	Done                       bool
}

// Doc holds Title, Events (sorted; Events[0] = impact start) and Actions.

// Markdown writes the timeline (absolute UTC time and offset from the start)
// and the action-item table.
func (d Doc) Markdown() string {
	var b strings.Builder
	fmt.Fprintf(&amp;b, "## %s&#92;n&#92;n### Timeline (UTC)&#92;n&#92;n", d.Title)
	start := d.Events[0].At
	for _, e := range d.Events {
		fmt.Fprintf(&amp;b, "- %s (T+%dm) %s&#92;n", e.At.UTC().Format("15:04"), int(e.At.Sub(start).Minutes()), e.What)
	}
	b.WriteString("&#92;n### Action items&#92;n&#92;n| # | Action | Kind | Owner | Due | Ticket |&#92;n|---|---|---|---|---|---|&#92;n")
	for i, a := range d.Actions {
		due := "-"
		if !a.Due.IsZero() {
			due = a.Due.Format("2006-01-02")
		}
		fmt.Fprintf(&amp;b, "| %d | %s | %s | %s | %s | %s |&#92;n", i+1, a.Title, a.Kind, or(a.Owner), due, or(a.Ticket))
	}
	return b.String()
}

// Problems lists the action items that are likely to rot: no owner, no due
// date, no ticket, or past due and still open.
func (d Doc) Problems(now time.Time) []string {
	var out []string
	for i, a := range d.Actions {
		var p []string
		if a.Owner == "" {
			p = append(p, "no owner")
		}
		if a.Due.IsZero() {
			p = append(p, "no due date")
		} else if !a.Done &amp;&amp; now.After(a.Due) {
			p = append(p, fmt.Sprintf("overdue by %d days", int(now.Sub(a.Due).Hours()/24)))
		}
		if a.Ticket == "" {
			p = append(p, "not tracked")
		}
		if len(p) &gt; 0 {
			out = append(out, fmt.Sprintf("#%d %q: %s", i+1, a.Title, strings.Join(p, ", ")))
		}
	}
	return out
}

// or(s) returns s, or "**MISSING**" when s is empty.</code></pre>
<p>Fed with a <strong>hypothetical</strong> incident: a config push at 14:02 UTC sets a database pool size to 0, and checkout returns 502s until the config is reverted. Two of its four action items are typical of a rushed review:</p>
<pre><code>func ExampleDoc() {
	d := Doc{
		Title: "2026-03-10 checkout 502s after a config push (hypothetical)",
		Events: []Event{
			{at("14:02"), "config push sets pool size 0 on checkout-api"},
			{at("14:09"), "SLO burn-rate alert pages on-call"},
			{at("14:12"), "on-call acks, declares SEV2, takes IC"},
			{at("14:21"), "config reverted; 502s stop"},
			{at("14:51"), "resolved after 30m healthy"},
		},
		Actions: []Action{
			{Title: "Validate pool size &gt; 0 in config CI", Kind: "prevent", Owner: "dana", Ticket: "PLAT-812", Due: day("2026-03-24")},
			{Title: "Roll config out by region, not globally", Kind: "prevent", Owner: "lee", Ticket: "PLAT-813", Due: day("2026-04-07")},
			{Title: "Page on 502 rate within 2 minutes", Kind: "detect", Ticket: "OBS-77", Due: day("2026-03-17")},
			{Title: "Be more careful with config", Kind: "prevent"},
		},
	}
	fmt.Print(d.Markdown())
	// then print each of d.Problems(day("2026-04-01"))
}</code></pre>
<p>Real output from <code>go test</code> (an <code>Example</code> test with this output pinned):</p>
<pre><code>## 2026-03-10 checkout 502s after a config push (hypothetical)

### Timeline (UTC)

- 14:02 (T+0m) config push sets pool size 0 on checkout-api
- 14:09 (T+7m) SLO burn-rate alert pages on-call
- 14:12 (T+10m) on-call acks, declares SEV2, takes IC
- 14:21 (T+19m) config reverted; 502s stop
- 14:51 (T+49m) resolved after 30m healthy

### Action items

| # | Action | Kind | Owner | Due | Ticket |
|---|---|---|---|---|---|
| 1 | Validate pool size &gt; 0 in config CI | prevent | dana | 2026-03-24 | PLAT-812 |
| 2 | Roll config out by region, not globally | prevent | lee | 2026-04-07 | PLAT-813 |
| 3 | Page on 502 rate within 2 minutes | detect | **MISSING** | 2026-03-17 | OBS-77 |
| 4 | Be more careful with config | prevent | **MISSING** | - | **MISSING** |

#1 "Validate pool size &gt; 0 in config CI": overdue by 8 days
#3 "Page on 502 rate within 2 minutes": no owner, overdue by 15 days
#4 "Be more careful with config": no owner, no due date, not tracked</code></pre>
<p>Read it the way a reviewer would. Impact lasted 19 minutes (T+0 to T+19), but the alert took 7 of them: that is an action item (#3), and it has no owner. Item #4 is the "be more careful" non-fix, and the tool catches it because it has no owner, no date and no ticket. Run the <code>Problems</code> check in the weekly review, and the list of rotting items is no longer anyone's memory.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Blame, open or hidden.</strong> Naming a person as the cause, a manager asking "who did this?" in the review, or a quiet note in someone's performance review. People notice, and the next timeline will have gaps. Name roles ("the on-call engineer"), and ask what the system made easy.</li>
  <li><strong>One root cause.</strong> Complex systems fail when several defences fail together. Stopping at one cause (usually the last human action) gives one weak fix. List contributing factors and fix several layers.</li>
  <li><strong>Action items nobody owns.</strong> "The team will look into it" means nobody will. Every item needs a person, a date and a ticket, and someone must review overdue items regularly.</li>
  <li><strong>Postmortems nobody reads.</strong> A document in a private folder teaches nobody. Share it, keep a searchable archive, and pull the best ones into onboarding and on-call training (<a href="#on-call">On-call</a>).</li>
  <li><strong>Writing it a month later.</strong> By then the chat logs are buried, the graphs have been downsampled and memories have been rewritten. Draft within days, even if the analysis needs more time.</li>
  <li><strong>Only the big ones.</strong> Near misses and repeated small incidents are the cheapest lessons. If the same SEV3 happens five times, it deserves a postmortem more than a one-off SEV1.</li>
  <li><strong>Theatre.</strong> A long template filled in for every page, with actions never prioritised. Scale the depth to the impact and reserve roadmap time for the action items.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Agree on triggers in advance (user impact, data loss, manual intervention, missed detection) and draft within days.</li>
  <li>Blameless means asking how the system allowed a reasonable action. That is how you get honest timelines and real fixes.</li>
  <li>Look for several contributing factors, not one root cause; each layer of the Swiss cheese can get an action item.</li>
  <li>An action item without an owner, a due date and a ticket will not get done. Review, share and track them until the system has changed.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#production-incidents">Production Incidents</a> · <a href="#on-call">On-call</a> · <a href="#real-world-incident-response">Real-World Incident Response</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#canary-releases">Canary Releases</a> · <a href="#error-budgets">Error Budgets</a></p>
`;

CONTENT["real-world-incident-response"] = `
<p class="tldr"><strong>TL;DR</strong>: Incident response is one loop: an SLO alert detects user pain, an escalation policy finds a human, the incident process gives that human a role and a team, a pre-built lever (rollback, flag off, failover) stops the pain, and a blameless postmortem turns the night into changes that make the next one shorter or impossible. Think of a hospital emergency department: triage, a clear lead, stabilise the patient first, diagnose later, then a case review that changes procedures, not just the notes.</p>

<h2>The problem it solves</h2>
<p>The three pages before this one each cover one part: <a href="#production-incidents">Production Incidents</a> (declare, roles, mitigate), <a href="#on-call">On-call</a> (who gets woken up, and how to keep that sane) and <a href="#postmortems">Postmortems</a> (learning). Each works alone. Real nights fail at the seams:</p>
<ul>
  <li>The alert fires, but it pages a rotation whose primary is asleep with the phone on silent, and there is no escalation.</li>
  <li>The incident commander decides "roll back now" in 2 minutes, and the pipeline takes 25 minutes to do it.</li>
  <li>Engineers are fixing things, but nobody updates the status page, so support learns about the outage from customers.</li>
  <li>A good postmortem lists five action items. Three months later, none are done, and the same incident happens again.</li>
</ul>
<p>This page connects the pieces with the pages they depend on: <a href="#slos">SLOs</a> and <a href="#alerts">alerts</a> for detection, <a href="#rollbacks">rollbacks</a>, <a href="#feature-flags">feature flags</a> and <a href="#canary-releases">canaries</a> from the release pipeline, and <a href="#failover">failover</a> from disaster recovery. Then it replays one full night in Go.</p>

<h2>How it works: the loop</h2>
<figure class="diagram">
<svg viewBox="0 0 780 370" role="img" aria-label="The incident response loop in six steps: detect with an SLO burn-rate alert, page the on-call through an escalation policy, declare an incident with severity and roles, mitigate with rollback, flag off, failover or load shedding, monitor and resolve, learn with a blameless postmortem. Action items from the postmortem feed back into detection, paging, roles and mitigation. A band underneath shows the levers mitigation needs: fast rollback, kill-switch flags, rehearsed failover.">
  <defs><marker id="arr-rwir-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="24" width="200" height="72" rx="8"/>
  <text x="120" y="48" text-anchor="middle" class="title">1 Detect</text>
  <text x="120" y="68" text-anchor="middle" class="small">SLO burn-rate alert</text>
  <text x="120" y="84" text-anchor="middle" class="small">symptom, not cause</text>
  <rect class="box" x="290" y="24" width="200" height="72" rx="8"/>
  <text x="390" y="48" text-anchor="middle" class="title">2 Page</text>
  <text x="390" y="68" text-anchor="middle" class="small">primary → secondary → manager</text>
  <text x="390" y="84" text-anchor="middle" class="small">ack within minutes</text>
  <rect class="box accent" x="560" y="24" width="200" height="72" rx="8"/>
  <text x="660" y="48" text-anchor="middle" class="title">3 Declare + roles</text>
  <text x="660" y="68" text-anchor="middle" class="small">severity, IC, comms, scribe</text>
  <text x="660" y="84" text-anchor="middle" class="small">channel + incident doc</text>
  <rect class="box ok" x="20" y="190" width="200" height="72" rx="8"/>
  <text x="120" y="214" text-anchor="middle" class="title">6 Learn</text>
  <text x="120" y="234" text-anchor="middle" class="small">blameless postmortem</text>
  <text x="120" y="250" text-anchor="middle" class="small">owned, dated action items</text>
  <rect class="box" x="290" y="190" width="200" height="72" rx="8"/>
  <text x="390" y="214" text-anchor="middle" class="title">5 Monitor + resolve</text>
  <text x="390" y="234" text-anchor="middle" class="small">metrics back at baseline</text>
  <text x="390" y="250" text-anchor="middle" class="small">all-clear on status page</text>
  <rect class="box bad" x="560" y="190" width="200" height="72" rx="8"/>
  <text x="660" y="214" text-anchor="middle" class="title">4 Mitigate</text>
  <text x="660" y="234" text-anchor="middle" class="small">rollback, flag off, failover, shed</text>
  <text x="660" y="250" text-anchor="middle" class="small">before the root cause</text>
  <path class="line" d="M220 60 H288" marker-end="url(#arr-rwir-1)"/>
  <path class="line" d="M490 60 H558" marker-end="url(#arr-rwir-1)"/>
  <path class="line" d="M660 96 V188" marker-end="url(#arr-rwir-1)"/>
  <path class="line" d="M560 226 H492" marker-end="url(#arr-rwir-1)"/>
  <path class="line" d="M290 226 H222" marker-end="url(#arr-rwir-1)"/>
  <path class="line ok dashed" d="M120 190 V98" marker-end="url(#arr-rwir-1)"/>
  <text x="390" y="134" text-anchor="middle">users are hurt from impact start until step 4</text>
  <text x="390" y="154" text-anchor="middle" class="small">action items flow back up and change steps 1 to 4 (dashed)</text>
  <rect class="box muted" x="20" y="298" width="740" height="52" rx="8"/>
  <text x="390" y="319" text-anchor="middle" class="title">Levers that must exist before the night: release pipeline + DR</text>
  <text x="390" y="337" text-anchor="middle" class="small">one-command rollback with a fast path, kill-switch flags, canaries, rehearsed failover, tested backups</text>
  <path class="line dashed" d="M660 298 V264" marker-end="url(#arr-rwir-1)"/>
</svg>
<figcaption>Steps 1 to 4 are the response; 5 and 6 are the follow-through. Speed in step 4 depends almost entirely on work done before the incident: the levers in the bottom band.</figcaption>
</figure>
<ol>
  <li><strong>Detect on symptoms.</strong> Page on what users feel: the SLO error budget burning fast. Google's SRE workbook (<a href="https://sre.google/workbook/alerting-on-slos/">Alerting on SLOs</a>) recommends multiwindow, multi-burn-rate alerts. For a 99.9% SLO it suggests paging when 2% of the 30-day budget burns in 1 hour (burn rate 14.4, with a 5-minute short window) or 5% in 6 hours (burn rate 6, 30-minute short window), and a ticket for 10% in 3 days. The short window, about 1/12 of the long one, makes the alert stop quickly once the problem is fixed. See <a href="#error-budgets">Error Budgets</a>.</li>
  <li><strong>Page a human, reliably.</strong> The alert routes to the service's rotation. If the primary doesn't acknowledge in a few minutes, the policy pages the secondary, then a manager. Each page links to a runbook.</li>
  <li><strong>Declare and assign roles.</strong> The responder picks a severity, opens a channel and an incident doc, and becomes incident commander (IC) or hands that role off. For SEV1/SEV2, a separate comms lead owns the status page.</li>
  <li><strong>Mitigate first.</strong> If impact started right after a change, undo the change. Root cause can wait for the postmortem.</li>
  <li><strong>Monitor, then resolve.</strong> Wait until the metrics are back at baseline for a while, then send the all-clear.</li>
  <li><strong>Learn and change the system.</strong> Postmortem, review, action items with owners and dates, tracked until done.</li>
</ol>

<h3>Who does what, and what it leaves behind</h3>
<table>
  <tr><th>Phase</th><th>Who</th><th>Artifact</th><th>Page</th></tr>
  <tr><td>Detect</td><td>The alerting system, not a human</td><td>Burn-rate alert with a runbook link and a dashboard link</td><td><a href="#alerts">Alerts</a>, <a href="#slos">SLOs</a></td></tr>
  <tr><td>Page and acknowledge</td><td>Primary on-call, then secondary, then manager</td><td>Page and ack times in the paging tool</td><td><a href="#on-call">On-call</a></td></tr>
  <tr><td>Declare</td><td>First responder, who becomes or appoints the IC</td><td>Severity, incident channel, incident doc</td><td><a href="#production-incidents">Production Incidents</a></td></tr>
  <tr><td>Communicate</td><td>Comms lead</td><td>Status page posts and stakeholder updates on a fixed cadence</td><td><a href="#production-incidents">Production Incidents</a></td></tr>
  <tr><td>Mitigate</td><td>Ops / SMEs act, the IC decides</td><td>Rollback, flag change or failover, with times in the incident doc</td><td><a href="#rollbacks">Rollbacks</a>, <a href="#feature-flags">Feature Flags</a>, <a href="#failover">Failover</a></td></tr>
  <tr><td>Resolve</td><td>IC</td><td>All-clear, final status update, incident closed</td><td><a href="#metrics">Metrics</a></td></tr>
  <tr><td>Learn</td><td>Postmortem owner and responders</td><td>Postmortem, review meeting notes, action-item tickets</td><td><a href="#postmortems">Postmortems</a></td></tr>
  <tr><td>Follow through</td><td>Service owner / engineering manager</td><td>Closed tickets, verified in staging or a game day</td><td><a href="#chaos-engineering">Chaos Engineering</a></td></tr>
</table>

<h3>One night, minute by minute</h3>
<p>A <strong>hypothetical</strong> incident, exactly as the Go program in the Example replays it. A release of a checkout service, v2, has a bug on a code path that one request in ten takes. It goes straight to 100% at 02:10.</p>
<figure class="diagram">
<svg viewBox="0 0 780 420" role="img" aria-label="Swimlane timeline of the hypothetical night, 02:05 to 02:50. Service lane: v2 fails 10 percent of requests from 02:10 to 02:32, then v1 is healthy. Alert and pager lane: alert fires and pages alice at 02:18, pages bob at 02:23, alert clears at 02:36. On-call lane: bob acks at 02:25, declares SEV2 as incident commander at 02:27, orders rollback at 02:29. Comms lane: status page at 02:27, all-clear at 02:47. Pipeline lane: deploy v2 at 02:10, rollback from 02:29 to 02:32. Under the axis: time to detect 8 minutes, to mitigate 22 minutes, to resolve 37 minutes.">
  <defs><marker id="arr-rwir-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="16" y="53" class="title">Service</text>
  <text x="16" y="109" class="title">Alert + pager</text>
  <path class="line dashed" d="M12 76 H768" style="stroke: var(--line)"/>
  <text x="16" y="165" class="title">On-call / IC</text>
  <path class="line dashed" d="M12 132 H768" style="stroke: var(--line)"/>
  <text x="16" y="221" class="title">Comms</text>
  <path class="line dashed" d="M12 188 H768" style="stroke: var(--line)"/>
  <text x="16" y="277" class="title">Pipeline</text>
  <path class="line dashed" d="M12 244 H768" style="stroke: var(--line)"/>
  <rect class="box bad" x="205" y="42" width="286" height="16" rx="4"/>
  <text x="348" y="37" text-anchor="middle" class="small">v2: 10% of requests fail (20 per minute)</text>
  <rect class="box ok" x="491" y="42" width="271" height="16" rx="4"/>
  <text x="626" y="37" text-anchor="middle" class="small">v1: healthy</text>
  <circle class="box bad" cx="309" cy="106" r="5"/>
  <text x="309" y="95" text-anchor="middle" class="small">02:18 alert 15x, page alice</text>
  <circle class="box accent" cx="374" cy="106" r="5"/>
  <text x="374" y="127" text-anchor="middle" class="small">02:23 no ack, page bob</text>
  <circle class="box ok" cx="543" cy="106" r="5"/>
  <text x="543" y="95" text-anchor="middle" class="small">02:36 alert clears</text>
  <circle class="box accent" cx="400" cy="162" r="5"/>
  <text x="400" y="151" text-anchor="end" class="small">02:25 bob acks</text>
  <circle class="box accent" cx="426" cy="162" r="5"/>
  <text x="426" y="183" text-anchor="middle" class="small">02:27 SEV2, bob is IC</text>
  <circle class="box accent" cx="452" cy="162" r="5"/>
  <text x="452" y="151" text-anchor="start" class="small">02:29 IC: roll back</text>
  <circle class="box accent" cx="426" cy="218" r="5"/>
  <text x="426" y="207" text-anchor="middle" class="small">02:27 status page: investigating</text>
  <circle class="box ok" cx="686" cy="218" r="5"/>
  <text x="686" y="207" text-anchor="end" class="small">02:47 resolved, all-clear</text>
  <circle class="box bad" cx="205" cy="274" r="5"/>
  <text x="205" y="263" text-anchor="middle" class="small">02:10 deploy v2 to 100%</text>
  <rect class="box accent" x="452" y="267" width="39" height="14" rx="4"/>
  <text x="471" y="261" text-anchor="middle" class="small">rollback, 3 min</text>
  <path class="line" d="M140 306 H770" marker-end="url(#arr-rwir-2)"/>
  <path class="line" d="M205 302 V310"/>
  <text x="205" y="324" text-anchor="middle" class="small">02:10</text>
  <path class="line" d="M270 302 V310"/>
  <text x="270" y="324" text-anchor="middle" class="small">02:15</text>
  <path class="line" d="M335 302 V310"/>
  <text x="335" y="324" text-anchor="middle" class="small">02:20</text>
  <path class="line" d="M400 302 V310"/>
  <text x="400" y="324" text-anchor="middle" class="small">02:25</text>
  <path class="line" d="M465 302 V310"/>
  <text x="465" y="324" text-anchor="middle" class="small">02:30</text>
  <path class="line" d="M530 302 V310"/>
  <text x="530" y="324" text-anchor="middle" class="small">02:35</text>
  <path class="line" d="M595 302 V310"/>
  <text x="595" y="324" text-anchor="middle" class="small">02:40</text>
  <path class="line" d="M660 302 V310"/>
  <text x="660" y="324" text-anchor="middle" class="small">02:45</text>
  <path class="line" d="M725 302 V310"/>
  <text x="725" y="324" text-anchor="middle" class="small">02:50</text>
  <path class="line bad" d="M205 340 V346 H309 V340"/>
  <text x="317" y="350" class="small">detect 8m</text>
  <path class="line bad" d="M205 362 V368 H491 V362"/>
  <text x="499" y="372" class="small">mitigate 22m: users hurt</text>
  <path class="line ok" d="M205 384 V390 H686 V384"/>
  <text x="694" y="394" class="small">resolve 37m</text>
</svg>
<figcaption>Users were hurt for 22 minutes. Only 3 of them were spent on the rollback itself. The rest went to detection (8, set by the alert's windows), finding a human who was awake (7) and getting organised (4).</figcaption>
</figure>
<p>Read the timeline as a list of levers. Detection took 8 minutes because a 10% error rate against a 0.1% budget is a burn rate of 100x, and the 1-hour window only crosses 14.4x after 9 bad minutes. The primary's silent phone cost 5 minutes. A canary would have exposed only a few percent of users to v2 and compared it with v1 (<a href="#canary-releases">Canary Releases</a>), and a feature flag around the new code path would have made mitigation a matter of seconds.</p>

<h3>Defaults to start with</h3>
<table>
  <tr><th>Area</th><th>Starting point</th><th>Tune when</th></tr>
  <tr><td>Severities</td><td>3 or 4 levels. SEV1/SEV2 page on-call at any hour; lower levels are handled in working hours (Atlassian's handbook draws this line; see <a href="#production-incidents">Production Incidents</a>)</td><td>People argue about the level during incidents: add examples, not levels</td></tr>
  <tr><td>Paging alerts</td><td>Burn-rate pages at 14.4x/1h and 6x/6h; 1x/3 days as a ticket (SRE workbook values for 99.9%)</td><td>Pages that need no action: fix or delete the alert</td></tr>
  <tr><td>Rotation</td><td>Primary + secondary, weekly, with a written handoff; enough people that each is on call rarely (see <a href="#on-call">On-call</a>)</td><td>Pages per shift or night-time pages keep growing</td></tr>
  <tr><td>Escalation</td><td>Primary → secondary after 5 minutes without ack → manager (the values used in the Example)</td><td>Escalations happen often: the primary setup is broken, not the people</td></tr>
  <tr><td>Roles</td><td>IC for every declared incident; comms lead for SEV1/SEV2; a scribe once more than a few people join</td><td>The IC keeps debugging: hand off the hands-on work</td></tr>
  <tr><td>Mitigation</td><td>A rollback that the on-call can run in one command and that finishes in minutes; kill-switch flags on risky features</td><td>Any incident where mitigation waited for the pipeline</td></tr>
  <tr><td>Postmortems</td><td>Every SEV1/SEV2, data loss and human-detected outage; drafted within days; reviewed in a meeting</td><td>Repeat incidents: look at the action-item backlog first</td></tr>
  <tr><td>Action items</td><td>Owner, due date, ticket; overdue ones reviewed every week or two</td><td>Items keep slipping: reserve roadmap time</td></tr>
</table>

<h2>Example</h2>
<p>The whole night, reproduced in one Go package. The service is a real <code>net/http</code> handler behind an <code>httptest</code> server, and every request in the simulation is a real HTTP call. Only the clock is simulated: one loop step is one minute with 200 requests. That makes the run deterministic, so its output is pinned in an <code>Example</code> test and the numbers in the diagram above come straight from it.</p>
<p>The service, with the bug that v2 ships:</p>
<pre><code>// Service is the system under test. v2 has a bug on a code path that
// one request in ten takes.
type Service struct {
	version atomic.Value // "v1" or "v2"
	n       atomic.Int64
}

// NewService starts on v1; Deploy(v) swaps the version atomically.

func (s *Service) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if s.version.Load() == "v2" &amp;&amp; s.n.Add(1)%10 == 0 {
		http.Error(w, "pricing: nil map", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusOK)
}</code></pre>
<p>The burn-rate alert, a direct translation of the SRE workbook rule (both windows must burn faster than 14.4x):</p>
<pre><code>// Minute is what the metrics pipeline stores per minute.
type Minute struct{ Total, Errors int }

// BurnAlert is one multiwindow burn-rate rule: it fires only when both the
// long and the short window burn the error budget faster than Threshold.
type BurnAlert struct {
	SLO         float64 // 0.999
	Long, Short int     // window sizes in minutes: 60 and 5
	Threshold   float64 // 14.4 = 2% of a 30-day budget in 1 hour
	hist        []Minute
}

func (b *BurnAlert) Add(m Minute) { b.hist = append(b.hist, m) }

// burn = observed error ratio / allowed error ratio over the last n minutes.
func (b *BurnAlert) burn(n int) float64 {
	var total, errs int
	for _, m := range b.hist[max(0, len(b.hist)-n):] {
		total, errs = total+m.Total, errs+m.Errors
	}
	if total == 0 {
		return 0
	}
	return float64(errs) / float64(total) / (1 - b.SLO)
}

func (b *BurnAlert) Firing() (bool, string) {
	l, s := b.burn(b.Long), b.burn(b.Short)
	return l &gt;= b.Threshold &amp;&amp; s &gt;= b.Threshold, fmt.Sprintf("burn %dm=%.1fx %dm=%.1fx", b.Long, l, b.Short, s)
}</code></pre>
<p>The escalation policy from the <a href="#on-call">On-call</a> page, reduced to its core: page step 0, move to the next step when the timeout passes without an ack:</p>
<pre><code>// Step is one level of an escalation policy: page Who, and move on to the
// next step if nobody has acknowledged within Timeout.
type Step struct {
	Who     string
	Timeout time.Duration
}

// Pager walks the policy. AckAfter says how long each person takes to
// acknowledge once paged; a missing entry means they never do.
type Pager struct {
	Policy   []Step
	AckAfter map[string]time.Duration
	step     int
	pagedAt  time.Time
	acked    string
}

// Tick returns what happened at time now: a page, an escalation or an ack.
func (p *Pager) Tick(now time.Time, alerting bool) []string {
	if p.acked != "" {
		return nil
	}
	if p.pagedAt.IsZero() {
		if !alerting {
			return nil
		}
		p.pagedAt = now
		return []string{"page " + p.Policy[0].Who}
	}
	who := p.Policy[p.step]
	if d, ok := p.AckAfter[who.Who]; ok &amp;&amp; now.Sub(p.pagedAt) &gt;= d {
		p.acked = who.Who
		return []string{who.Who + " acks"}
	}
	if now.Sub(p.pagedAt) &gt;= who.Timeout &amp;&amp; p.step+1 &lt; len(p.Policy) {
		p.step++
		p.pagedAt = now
		return []string{fmt.Sprintf("no ack in %dm, page %s", int(who.Timeout.Minutes()), p.Policy[p.step].Who)}
	}
	return nil
}</code></pre>
<p>The night itself. The humans and the pipeline are the <code>switch</code>: two minutes from ack to declaring, two more to the rollback decision, and <code>rollbackTook</code> for the pipeline:</p>
<pre><code>// Run replays the night minute by minute and prints the timeline and the
// durations. rollbackTook is how long the deploy pipeline needs to roll back.
func Run(start time.Time, rollbackTook time.Duration) {
	svc := NewService()
	srv := httptest.NewServer(svc)
	defer srv.Close()

	alert := &amp;BurnAlert{SLO: 0.999, Long: 60, Short: 5, Threshold: 14.4}
	pager := &amp;Pager{
		Policy: []Step{
			{"alice (primary)", 5 * time.Minute},
			{"bob (secondary)", 5 * time.Minute},
			{"eng manager", 0},
		},
		AckAfter: map[string]time.Duration{"bob (secondary)": 2 * time.Minute}, // alice's phone is on silent
	}
	const perMinute = 200
	var log []Event
	var deployAt, alertAt, clearedAt, ackAt, declareAt, rollbackAt, fixedAt, resolvedAt time.Time
	totalErrors, healthy := 0, 0
	note := func(t time.Time, f string, a ...any) { log = append(log, Event{t, fmt.Sprintf(f, a...)}) }

	for t := start; resolvedAt.IsZero(); t = t.Add(time.Minute) {
		switch { // the humans and the pipeline
		case t.Equal(start.Add(70 * time.Minute)):
			svc.Deploy("v2")
			deployAt = t
			note(t, "deploy v2 (bad) to 100%%")
		case !ackAt.IsZero() &amp;&amp; declareAt.IsZero() &amp;&amp; t.Sub(ackAt) &gt;= 2*time.Minute:
			declareAt = t
			note(t, "SEV2 declared: IC bob, comms carol; status page updated")
		case !declareAt.IsZero() &amp;&amp; rollbackAt.IsZero() &amp;&amp; t.Sub(declareAt) &gt;= 2*time.Minute:
			rollbackAt = t
			note(t, "IC: roll back to v1 (mitigate first, debug later)")
		case !rollbackAt.IsZero() &amp;&amp; fixedAt.IsZero() &amp;&amp; t.Sub(rollbackAt) &gt;= rollbackTook:
			svc.Deploy("v1")
			fixedAt = t
			note(t, "rollback done, v1 serving")
		}

		m := Minute{Total: perMinute}
		for range perMinute { // one minute of real HTTP traffic
			resp, err := http.Get(srv.URL)
			if err != nil || resp.StatusCode &gt;= 500 {
				m.Errors++
			}
			if err == nil {
				resp.Body.Close()
			}
		}
		alert.Add(m)
		totalErrors += m.Errors

		firing, burn := alert.Firing()
		if firing &amp;&amp; alertAt.IsZero() {
			alertAt = t
			note(t, "alert fires: %s", burn)
		} else if !firing &amp;&amp; !alertAt.IsZero() &amp;&amp; clearedAt.IsZero() {
			clearedAt = t
			note(t, "alert clears: %s", burn)
		}
		for _, e := range pager.Tick(t, firing) {
			if e == "bob (secondary) acks" {
				ackAt = t
			}
			note(t, "%s", e)
		}
		if !fixedAt.IsZero() &amp;&amp; t.After(fixedAt) {
			if m.Errors == 0 {
				healthy++
			}
			if healthy == 15 {
				resolvedAt = t
				note(t, "resolved: 15 healthy minutes since the rollback")
			}
		}
	}
	// … print the log, the durations and the share of the error budget
}</code></pre>
<p>Real output from <code>go test</code> (<code>ExampleRun</code>, with a 3-minute rollback):</p>
<pre><code>02:10  deploy v2 (bad) to 100%
02:18  alert fires: burn 60m=15.0x 5m=100.0x
02:18  page alice (primary)
02:23  no ack in 5m, page bob (secondary)
02:25  bob (secondary) acks
02:27  SEV2 declared: IC bob, comms carol; status page updated
02:29  IC: roll back to v1 (mitigate first, debug later)
02:32  rollback done, v1 serving
02:36  alert clears: burn 60m=36.7x 5m=0.0x
02:47  resolved: 15 healthy minutes since the rollback
detect 8m | ack 7m after first page | mitigate 22m | resolve 37m
failed requests 440 = 5.1% of the 30-day error budget</code></pre>
<p>Check the numbers by hand. The alert fires at 02:18 with 9 bad minutes in the window: 9 × 20 = 180 errors out of 60 × 200 = 12,000 requests is 1.5%, which is 15x a 0.1% budget. The 5-minute window is at 100x. After the rollback, the 5-minute window drops to 0 and the alert clears at 02:36, even though the 1-hour window is still at 36.7x: that is the point of the short window. The 30-day budget at 200 requests a minute is 8,640 failed requests, so this one night used 5.1% of it.</p>
<p>Now the same night with a slow pipeline: the rollback needs a full 25-minute build and deploy instead of a 3-minute fast path (<code>ExampleRun_slowPipeline</code>, same program, last lines):</p>
<pre><code>…
02:29  IC: roll back to v1 (mitigate first, debug later)
02:54  rollback done, v1 serving
02:58  alert clears: burn 60m=73.3x 5m=0.0x
03:09  resolved: 15 healthy minutes since the rollback
detect 8m | ack 7m after first page | mitigate 44m | resolve 59m
failed requests 880 = 10.2% of the 30-day error budget</code></pre>
<p>Everything the humans did was identical, and the impact doubled. The pipeline is part of incident response.</p>

<h3>The postmortem's action items</h3>
<p>A blameless review of this night (<a href="#postmortems">Postmortems</a>) would not end at "the bug in v2". Each lever on the timeline becomes an item with an owner and a date, for example:</p>
<ul>
  <li><strong>Prevent:</strong> a test for the pricing code path; v2 reached 100% at once, so deploys go through a canary that compares error rates with v1.</li>
  <li><strong>Detect and respond:</strong> the paging app must override do-not-disturb, checked at every handoff; the escalation worked, but cost 5 minutes.</li>
  <li><strong>Mitigate:</strong> a rollback fast path that skips the build (the image of v1 already exists), with a target of under 5 minutes; new code paths behind a flag.</li>
</ul>
<p>Then the loop closes: rerun the scenario (here, the Go test with the new values; in production, a game day) to prove each change actually shortens the next night.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Mitigation blocked by a slow pipeline.</strong> The Example's slow run doubled the impact with the same humans. Keep a rollback path that redeploys an existing image, practise it, and make it something the on-call can run alone.</li>
  <li><strong>No comms.</strong> Engineers fixing in silence leave support, customers and executives guessing, and they start interrupting the responders. Name a comms lead early and update on a fixed cadence, even when the update is "no change".</li>
  <li><strong>Action items not tracked.</strong> Items in a document, not in the tracker with an owner and a date, don't get done. The cost shows up later as a repeat incident.</li>
  <li><strong>Repeat incidents.</strong> If the same cause shows up twice, the first postmortem's items either didn't happen or didn't work. Search past postmortems at declare time, and treat a repeat as a reason to escalate the follow-up, not to blame the team.</li>
  <li><strong>Alerting on causes.</strong> CPU, memory or a single failed pod page people for things users never feel, and the real burn-rate alert drowns in the noise. Page on SLO symptoms; send causes to dashboards or tickets.</li>
  <li><strong>Escalation that is never tested.</strong> A secondary who isn't reachable, or a policy that ends at "page the primary again", fails exactly when it is needed. Test the whole chain with a test page now and then.</li>
  <li><strong>Debugging before mitigating.</strong> If impact started after a change, undo the change first. The diff, logs and traces will still be there after users are safe (<a href="#distributed-tracing">Distributed Tracing</a>).</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Incident response is one loop: detect on SLO symptoms, page with escalation, declare with roles, mitigate first, resolve, then learn.</li>
  <li>Time to mitigate is mostly decided before the incident: burn-rate windows, a reachable on-call, and a fast rollback or kill switch.</li>
  <li>Measure every night (detect, ack, mitigate, resolve, budget used), and use the numbers to choose action items.</li>
  <li>A postmortem only counts when its action items, owned and tracked, have changed the system.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#production-incidents">Production Incidents</a> · <a href="#on-call">On-call</a> · <a href="#postmortems">Postmortems</a> · <a href="#slos">SLOs</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#real-world-release-pipeline">Real-World Release Pipeline</a></p>
`;

