CONTENT["horizontal-scaling"] = `
<p class="tldr"><strong>TL;DR</strong>: Horizontal scaling ("scaling out") means running <em>more copies</em> of the same service behind a load balancer, instead of buying one bigger machine. It is opening more checkout lanes in a supermarket. It only works if any lane can serve any customer, so the copies must be <strong>stateless</strong>: sessions, uploads, caches and locks live in shared services, not in one instance's memory.</p>

<h2>The problem it solves</h2>
<p>One instance has a ceiling. It has a fixed number of cores, a fixed amount of memory and one network card. When traffic grows past what it can serve, requests queue, latency climbs and eventually requests time out. You have two ways out: make the machine bigger (<a href="#vertical-scaling">vertical scaling</a>) or add more machines. Adding machines has three big advantages:</p>
<ul>
  <li><strong>No hard ceiling</strong> for the stateless tier. You can keep adding instances long after the biggest machine you can rent is full.</li>
  <li><strong>Redundancy.</strong> With 4 instances, losing one costs 25% of capacity, not 100%. Rolling deploys become possible: replace one instance at a time while the others serve.</li>
  <li><strong>Elastic cost.</strong> You can add instances at 09:00 and remove them at 18:00. That is what <a href="#autoscaling">autoscaling</a> automates.</li>
</ul>
<p>The catch is that most services are not born ready for it. The first version keeps sessions in a map, writes uploads to local disk and uses a <code>sync.Mutex</code> to make sure a job runs once. Each of those breaks the moment there are two copies.</p>

<h2>How it works</h2>
<p>A <a href="#load-balancing">load balancer</a> spreads requests across N identical instances. Each instance runs the same binary with the same config. Anything that must outlive a request, or be seen by more than one instance, moves to a shared tier that is built to be shared.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Clients send requests to a load balancer, which spreads them across four identical stateless instances. All instances read and write a shared state tier: a session store or cache such as Redis, object storage for uploads, a lock or lease service, and the database. The database is drawn in red as the shared bottleneck that scaling out does not fix.">
  <defs><marker id="arr-hscale-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="20" y="130" width="90" height="44" rx="8"/><text x="65" y="157" text-anchor="middle">clients</text>
  <rect class="box accent" x="150" y="122" width="120" height="60" rx="8"/><text x="210" y="148" text-anchor="middle">load</text><text x="210" y="166" text-anchor="middle">balancer</text>
  <path class="line" d="M110 152 H148" marker-end="url(#arr-hscale-1)"/>
  <text x="400" y="30" text-anchor="middle" class="title">stateless tier: add or remove copies freely</text>
  <rect class="box ok" x="330" y="46" width="140" height="40" rx="6"/><text x="400" y="71" text-anchor="middle">instance 1</text>
  <rect class="box ok" x="330" y="102" width="140" height="40" rx="6"/><text x="400" y="127" text-anchor="middle">instance 2</text>
  <rect class="box ok" x="330" y="158" width="140" height="40" rx="6"/><text x="400" y="183" text-anchor="middle">instance 3</text>
  <rect class="box muted" x="330" y="214" width="140" height="40" rx="6"/><text x="400" y="239" text-anchor="middle">instance N</text>
  <path class="line" d="M270 140 L328 66" marker-end="url(#arr-hscale-1)"/>
  <path class="line" d="M270 148 L328 122" marker-end="url(#arr-hscale-1)"/>
  <path class="line" d="M270 158 L328 178" marker-end="url(#arr-hscale-1)"/>
  <path class="line dashed" d="M270 166 L328 234" marker-end="url(#arr-hscale-1)"/>
  <text x="650" y="30" text-anchor="middle" class="title">shared state</text>
  <rect class="box" x="560" y="46" width="180" height="40" rx="6"/><text x="650" y="64" text-anchor="middle">session store / cache</text><text x="650" y="79" text-anchor="middle" class="small">e.g. Redis</text>
  <rect class="box" x="560" y="102" width="180" height="40" rx="6"/><text x="650" y="127" text-anchor="middle">object storage (uploads)</text>
  <rect class="box" x="560" y="158" width="180" height="40" rx="6"/><text x="650" y="183" text-anchor="middle">locks / leases</text>
  <rect class="box bad" x="560" y="214" width="180" height="40" rx="6"/><text x="650" y="232" text-anchor="middle">database</text><text x="650" y="247" text-anchor="middle" class="small">one primary: the next limit</text>
  <path class="line" d="M470 66 H558" marker-end="url(#arr-hscale-1)"/>
  <path class="line" d="M470 122 H558" marker-end="url(#arr-hscale-1)"/>
  <path class="line" d="M470 178 H558" marker-end="url(#arr-hscale-1)"/>
  <path class="line bad" d="M470 234 H558" marker-end="url(#arr-hscale-1)"/>
  <text x="400" y="290" text-anchor="middle" class="small">Any instance can serve any request, so the balancer can use round robin, least-connections</text>
  <text x="400" y="306" text-anchor="middle" class="small">or anything else, and an instance can die or be replaced without losing a user's data.</text>
</svg>
<figcaption>Scale out the green tier; the shared tier on the right has to be scaled by its own means (replicas, sharding, a cluster mode).</figcaption>
</figure>

<h3>Making an instance stateless</h3>
<p>"Stateless" does not mean the service has no state. It means no state <em>lives only in one instance</em> beyond a single request. Go through what your process remembers and give each item a home:</p>
<table>
  <tr><th>State in one instance</th><th>Why it breaks with N copies</th><th>Move it to</th></tr>
  <tr><td>Login sessions in a map</td><td>The next request lands on another copy that never saw the login</td><td>A shared session store (Redis, a DB table), or a signed token the client carries (e.g. a JWT with an expiry)</td></tr>
  <tr><td>Uploaded files on local disk</td><td>The download request goes to a copy without the file; the disk dies with the instance</td><td>Object storage (S3, GCS, Azure Blob); return a key or URL</td></tr>
  <tr><td>In-process cache</td><td>Each copy caches separately: N times the misses, and copies disagree after a write</td><td>Fine for small, read-mostly data with a short TTL; otherwise a shared <a href="#caching">cache</a></td></tr>
  <tr><td><code>sync.Mutex</code> guarding "run once"</td><td>A mutex only excludes goroutines in the same process</td><td>A DB constraint or row lock, or a <a href="#distributed-locks">distributed lock</a> / lease</td></tr>
  <tr><td>In-memory job queue, timers</td><td>Jobs are lost when the instance stops; each copy runs its own timers</td><td>A <a href="#message-queues">message queue</a>; one scheduler (<a href="#cron-jobs">cron jobs</a> with leader election)</td></tr>
  <tr><td>WebSocket / long-lived connections</td><td>The connection is pinned to one copy; messages for that user arrive elsewhere</td><td>Keep the connection, but fan out through <a href="#pub-sub">pub/sub</a> so any copy can reach it</td></tr>
</table>
<p><strong>Sticky sessions</strong> (session affinity: the balancer pins a client to one instance, usually by cookie or client IP) are the shortcut. They make a stateful service <em>look</em> horizontally scalable. The problems show up later: when that instance dies or is drained for a deploy, its users lose their sessions; load becomes uneven because a few heavy clients stick to one box; and new instances added by an autoscaler get only new users, so they help slowly. Affinity is fine as a performance hint (warm local cache), not as the only place the data lives.</p>
<p><strong>Shared-nothing</strong> is the end state: instances share no memory and no disk, and talk only through the network to services designed for it. It is the reason a Go HTTP service is usually the easiest tier to scale: give it no package-level mutable state that matters and it is already there.</p>

<h3>Where scaling out stops</h3>
<p>Doubling instances doubles throughput only while the instances are the bottleneck. Two things bend the curve.</p>
<ul>
  <li><strong>The shared tier.</strong> Ten app instances still write to one database primary. Each instance also opens its own connection pool, so 10 instances × 20 connections each is 200 connections, more than PostgreSQL's default <code>max_connections</code> of 100. Read traffic can move to <a href="#read-replicas">read replicas</a>, writes need <a href="#sharding">sharding</a>, and connections need a pooler (<a href="#connection-pooling">connection pooling</a>).</li>
  <li><strong>Coordination.</strong> Any work that must be serialized (one counter, one lock, one leader) does not speed up, and work that needs every node to agree gets slower as you add nodes.</li>
</ul>
<p><strong>Amdahl's law</strong> captures the first: if a fraction <em>p</em> of the work can run in parallel, the speed-up on N nodes is <code>S(N) = 1 / ((1 − p) + p / N)</code>, and it can never exceed <code>1 / (1 − p)</code>. With 5% serial work the ceiling is 20×, no matter how many nodes you add.</p>
<p><strong>The Universal Scalability Law</strong> (Neil Gunther) adds the second. Relative capacity is <code>C(N) = N / (1 + α(N − 1) + βN(N − 1))</code>, where α is <em>contention</em> (waiting in a queue for a shared resource) and β is <em>coherency</em> (the cost of nodes exchanging data to stay consistent). With β = 0 it reduces to Amdahl's law. With β &gt; 0 capacity peaks at <code>N = √((1 − α) / β)</code> and then <em>falls</em>: adding nodes makes the system slower. Gunther fits α and β to measured throughput at a few sizes to predict where the peak is.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Chart of speed-up against number of nodes from 1 to 128. The ideal linear line rises steeply and leaves the chart at 20 nodes. Amdahl's law with 5 percent serial work bends and flattens toward a ceiling of 20 times, reaching about 17 times at 128 nodes. The Universal Scalability Law with alpha 0.05 and beta 0.001 peaks at about 9 times near 31 nodes and then declines to about 5 times at 128 nodes.">
  <defs><marker id="arr-hscale-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M80 250 H745"/>
  <path class="line" d="M80 250 V25"/>
  <path class="line" d="M80.0 250 V255"/><text x="80.0" y="270" text-anchor="middle" class="small">0</text>
  <path class="line" d="M162.5 250 V255"/><text x="162.5" y="270" text-anchor="middle" class="small">16</text>
  <path class="line" d="M245.0 250 V255"/><text x="245.0" y="270" text-anchor="middle" class="small">32</text>
  <path class="line" d="M410.0 250 V255"/><text x="410.0" y="270" text-anchor="middle" class="small">64</text>
  <path class="line" d="M575.0 250 V255"/><text x="575.0" y="270" text-anchor="middle" class="small">96</text>
  <path class="line" d="M740.0 250 V255"/><text x="740.0" y="270" text-anchor="middle" class="small">128</text>
  <path class="line" d="M75 250.0 H80"/><text x="70" y="254.0" text-anchor="end" class="small">0×</text>
  <path class="line" d="M75 195.0 H80"/><text x="70" y="199.0" text-anchor="end" class="small">5×</text>
  <path class="line" d="M75 140.0 H80"/><text x="70" y="144.0" text-anchor="end" class="small">10×</text>
  <path class="line" d="M75 85.0 H80"/><text x="70" y="89.0" text-anchor="end" class="small">15×</text>
  <path class="line" d="M75 30.0 H80"/><text x="70" y="34.0" text-anchor="end" class="small">20×</text>
  <path class="line dashed" d="M85.2 239.0 L183.1 30.0"/>
  <path class="line ok" d="M85.2 239.0 L90.3 229.0 L95.5 220.0 L100.6 211.7 L110.9 197.2 L121.2 184.8 L131.6 174.1 L141.9 164.8 L162.5 149.4 L183.1 137.2 L203.8 127.2 L224.4 118.9 L245.0 112.0 L265.6 106.0 L286.2 100.8 L327.5 92.4 L368.8 85.7 L410.0 80.4 L492.5 72.2 L575.0 66.3 L657.5 61.9 L740.0 58.4"/>
  <path class="line bad" d="M85.2 239.0 L90.3 229.1 L95.5 220.2 L100.6 212.1 L110.9 198.4 L121.2 187.4 L131.6 178.6 L141.9 171.5 L162.5 161.6 L183.1 155.6 L203.8 152.3 L224.4 150.8 L245.0 150.6 L265.6 151.2 L286.2 152.4 L327.5 155.8 L368.8 159.8 L410.0 164.0 L492.5 171.9 L575.0 179.0 L657.5 185.1 L740.0 190.4"/>
  <path class="line dashed" d="M238.8 151.0 V250" style="stroke: var(--line)"/>
  <text x="246.8" y="141.0" class="small">USL peak ≈ 31 nodes, 9×</text>
  <text x="191.1" y="40.0" class="small">linear (ideal)</text>
  <text x="600" y="48.6" class="small">Amdahl, 5% serial: ceiling 20×</text>
  <text x="600" y="204.9" class="small">USL, adds crosstalk: goes down</text>
  <text x="412" y="292" text-anchor="middle" class="small">nodes (N)</text>
  <text x="30" y="20" class="small">speed-up</text>
</svg>
<figcaption>Same α = 0.05 for both curves (5% of the work is serial), plus β = 0.001 crosstalk for the USL curve. These are illustrative parameters; the values come from the Go example below.</figcaption>
</figure>

<h3>Horizontal vs vertical, in short</h3>
<table>
  <tr><th></th><th>Scale out (horizontal)</th><th>Scale up (<a href="#vertical-scaling">vertical</a>)</th></tr>
  <tr><td>How</td><td>More identical instances behind a balancer</td><td>A bigger machine: more cores, RAM, IOPS</td></tr>
  <tr><td>Code changes</td><td>Must be stateless; shared state moves out</td><td>Usually none</td></tr>
  <tr><td>Ceiling</td><td>Shared tier and coordination (USL)</td><td>Largest machine available, and its price</td></tr>
  <tr><td>Failure</td><td>Lose 1/N of capacity</td><td>Lose everything unless you add a standby</td></tr>
  <tr><td>Change without downtime</td><td>Yes: add or drain instances</td><td>Often a restart or failover</td></tr>
  <tr><td>Fits</td><td>Stateless APIs, workers, web tier</td><td>Databases, stateful systems, early-stage apps</td></tr>
</table>

<h2>Example</h2>
<p><strong>1. Capacity grows with instances.</strong> Each in-process instance has 4 slots (a buffered channel used as a semaphore) and takes 20 ms per request, so it can do at most 4 / 0.02 s = 200 req/s. A round-robin handler is the load balancer.</p>
<pre><code>// Instance is one copy of the service. It can work on &#96;slots&#96; requests at
// a time (think: cores or worker threads); the rest wait for a free slot.
type Instance struct {
	ID       int
	slots    chan struct{}
	work     time.Duration
	sessions *Sessions
}

func NewInstance(id, slots int, work time.Duration, s *Sessions) *Instance {
	return &amp;Instance{ID: id, slots: make(chan struct{}, slots), work: work, sessions: s}
}

func (in *Instance) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	in.slots &lt;- struct{}{} // acquire a slot (blocks when all are busy)
	defer func() { &lt;-in.slots }()
	time.Sleep(in.work) // simulated service time

	switch r.URL.Path {
	case "/login":
		user := r.URL.Query().Get("user")
		id := "sid-" + user // ponytail: predictable id keeps the demo output stable; use crypto/rand in real code
		in.sessions.Put(id, user)
		http.SetCookie(w, &amp;http.Cookie{Name: "sid", Value: id})
		fmt.Fprintf(w, "logged in as %s (instance %d)", user, in.ID)
	case "/cart":
		c, err := r.Cookie("sid")
		user, ok := "", false
		if err == nil {
			user, ok = in.sessions.Get(c.Value)
		}
		if !ok {
			w.WriteHeader(http.StatusUnauthorized)
			fmt.Fprintf(w, "no session on instance %d", in.ID)
			return
		}
		fmt.Fprintf(w, "cart for %s (instance %d)", user, in.ID)
	default:
		fmt.Fprint(w, "ok")
	}
}

// RoundRobin is the load balancer: request i goes to backend i mod N.
type RoundRobin struct {
	backends []http.Handler
	next     atomic.Uint64
}

func (rr *RoundRobin) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	i := rr.next.Add(1) - 1
	rr.backends[i%uint64(len(rr.backends))].ServeHTTP(w, r)
}

// NewCluster builds n identical instances behind a round-robin balancer.
// shared=false gives each instance its own session map.
func NewCluster(n, slots int, work time.Duration, shared bool) *RoundRobin {
	store := NewSessions()
	rr := &amp;RoundRobin{}
	for i := range n {
		s := store
		if !shared {
			s = NewSessions()
		}
		rr.backends = append(rr.backends, NewInstance(i, slots, work, s))
	}
	return rr
}

// Sessions is a map behind a sync.Mutex with Get and Put (not shown).</code></pre>
<pre><code>// cmd/scaleout: 64 clients send 2,000 requests through the balancer.
// Each instance: 4 slots × 20 ms service time = 200 req/s at most.
const (
	slots    = 4
	work     = 20 * time.Millisecond
	clients  = 64
	requests = 2000
)

func main() {
	fmt.Println("instances  req/s   per instance")
	for _, n := range []int{1, 2, 4, 8} {
		srv := httptest.NewServer(hscale.NewCluster(n, slots, work, true))
		client := &amp;http.Client{Transport: &amp;http.Transport{MaxIdleConnsPerHost: clients}}
		var sent atomic.Int64
		var wg sync.WaitGroup
		start := time.Now()
		for range clients {
			wg.Go(func() {
				for sent.Add(1) &lt;= requests {
					resp, err := client.Get(srv.URL + "/")
					if err != nil {
						panic(err)
					}
					resp.Body.Close()
				}
			})
		}
		wg.Wait()
		rps := requests / time.Since(start).Seconds()
		fmt.Printf("%9d  %5.0f  %6.0f&#92;n", n, rps, rps/float64(n))
		srv.Close()
	}
}</code></pre>
<p>Laptop run (Apple M4 Pro). Per-instance throughput stays at about 190 req/s, just under the 200 req/s ceiling, so total throughput is almost exactly linear in N. That is because nothing here is shared: the shared <code>Sessions</code> map is never touched by <code>/</code>.</p>
<pre><code>$ go run ./cmd/scaleout
instances  req/s   per instance
        1    190     190
        2    381     190
        4    759     190
        8   1495     187</code></pre>
<p><strong>2. In-memory sessions break.</strong> The same cluster with 2 instances, once with a session map per instance and once with one shared map (standing in for Redis). The client logs in, then views its cart three times.</p>
<pre><code>func ExampleNewCluster_sessions() {
	for _, shared := range []bool{false, true} {
		srv := httptest.NewServer(NewCluster(2, 4, 0, shared))
		jar, _ := cookiejar.New(nil)
		c := &amp;http.Client{Jar: jar}
		fmt.Println("shared session store:", shared)
		for _, path := range []string{"/login?user=ana", "/cart", "/cart", "/cart"} {
			resp, err := c.Get(srv.URL + path)
			if err != nil {
				panic(err)
			}
			body, _ := io.ReadAll(resp.Body)
			resp.Body.Close()
			fmt.Printf("  %-16s %d %s&#92;n", path, resp.StatusCode, body)
		}
		srv.Close()
	}
}</code></pre>
<pre><code>$ go test -run Example -v   (output of the example above)
shared session store: false
  /login?user=ana  200 logged in as ana (instance 0)
  /cart            401 no session on instance 1
  /cart            200 cart for ana (instance 0)
  /cart            401 no session on instance 1
shared session store: true
  /login?user=ana  200 logged in as ana (instance 0)
  /cart            200 cart for ana (instance 1)
  /cart            200 cart for ana (instance 0)
  /cart            200 cart for ana (instance 1)</code></pre>
<p>With per-instance maps, every other request fails. This is how the bug looks in production: not "always broken" but "users randomly logged out", and it gets <em>worse</em> as you add instances (with N instances, only 1 request in N hits the right one). Sticky sessions would hide it until the instance restarts. The shared store fixes it, and now instance 1 can serve ana's cart even though instance 0 handled her login.</p>
<p><strong>3. Amdahl and USL numbers.</strong> The formulas in Go, and the values used for the chart above:</p>
<pre><code>// Amdahl: speed-up on n nodes when a fraction p of the work can run in parallel.
func Amdahl(p float64, n int) float64 {
	return 1 / ((1 - p) + p/float64(n))
}

// USL (Gunther): relative capacity C(N) = N / (1 + α(N−1) + βN(N−1)).
// alpha = contention (queueing for shared resources), beta = coherency (crosstalk).
func USL(alpha, beta float64, n int) float64 {
	N := float64(n)
	return N / (1 + alpha*(N-1) + beta*N*(N-1))
}</code></pre>
<pre><code>nodes  linear  Amdahl(p=0.95)  USL(α=0.05,β=0.001)
    1       1             1.0                   1.0
    2       2             1.9                   1.9
    4       4             3.5                   3.4
    8       8             5.9                   5.7
   16      16             9.1                   8.0
   31      31            12.4                   9.0
   64      64            15.4                   7.8
  128     128            17.4                   5.4
USL peak at N = sqrt((1-α)/β) = 30.8 nodes</code></pre>
<p>Look at the jump from 16 to 31 nodes: almost double the cost for 12% more capacity. Past 31, USL capacity goes down. In a real system you would measure throughput at, say, 2, 4 and 8 instances, fit α and β, and use the fit to decide whether more instances or less sharing is the better next move.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A product API runs on 2 instances, each comfortable at 300 req/s. A campaign pushes traffic from 400 to 2,400 req/s. The team scales to 10 instances and app CPU drops to 60%, but p99 latency gets <em>worse</em>. Each instance opens a pool of 20 connections, and 200 connections hit a Postgres with <code>max_connections = 100</code>: new connections fail and queries queue. The fix was not more app instances: smaller pools behind a pooler, reads moved to a replica, and the product page cached for 30 s. With those changes, 8 instances handled the peak.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Hidden local state.</strong> A package-level map, a file in <code>/tmp</code>, a background goroutine with its own ticker. Each works with one instance and fails silently with two. Test with at least 2 instances and round robin, as the example does.</li>
  <li><strong>Sticky sessions as the fix.</strong> They hide state instead of moving it. Deploys and crashes log users out, and load is uneven. Use them only as a cache-warmth hint.</li>
  <li><strong>Scaling the wrong tier.</strong> If the database is the bottleneck, more app instances add connections and contention and make it worse. Find the bottleneck before adding instances.</li>
  <li><strong>Every instance runs the cron.</strong> Scheduled jobs and migrations run N times when every copy starts them. Use a single scheduler, a lease, or an idempotent job (<a href="#idempotency">idempotency</a>).</li>
  <li><strong>Local caches multiply.</strong> N instances with their own cache means N times the cold misses after a deploy and stale reads after a write elsewhere. Keep local caches small with short TTLs, or share them.</li>
  <li><strong>Unready instances get traffic.</strong> A new instance that receives requests before its pools and caches are warm makes p99 spike during every scale-out. Gate on <a href="#liveness-readiness-probes">readiness probes</a>.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Scale out = more identical copies behind a load balancer. It removes the single-machine ceiling and gives you redundancy and elastic cost.</li>
  <li>The price is statelessness: sessions, files, caches, locks and jobs move to shared services built for it. Sticky sessions are a crutch.</li>
  <li>Scaling out stops where the shared tier or coordination starts. Amdahl gives a ceiling of 1/(serial fraction); USL shows capacity can even fall.</li>
  <li>Measure throughput per instance as you add instances. If it drops, find what they share before adding more.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#load-balancing">Load Balancing</a> · <a href="#vertical-scaling">Vertical Scaling</a> · <a href="#autoscaling">Autoscaling</a> · <a href="#distributed-locks">Distributed Locks</a> · <a href="#read-replicas">Read Replicas</a> · <a href="#sharding">Sharding</a></p>
`;
CONTENT["vertical-scaling"] = `
<p class="tldr"><strong>TL;DR</strong>: Vertical scaling ("scaling up") means giving one machine more resources: more cores, more RAM, faster disks, a fatter network link. It is swapping a small van for a lorry instead of buying a second van. No code changes, no distributed-systems problems, and often the right first move, especially for databases. But there is a biggest lorry, it is still one vehicle, and your software has to be able to use the extra cores.</p>

<h2>The problem it solves</h2>
<p>A service or a database is running out of something: CPU at 90%, memory full, disk queue long, network saturated. The quickest fix is often to move it to a bigger machine. On a cloud provider that is a change of instance type; in Kubernetes it is raising the pod's CPU and memory requests and limits.</p>
<p>Vertical scaling shines where <a href="#horizontal-scaling">horizontal scaling</a> is hard:</p>
<ul>
  <li><strong>Databases and other stateful systems.</strong> Splitting a database across machines means <a href="#replication">replication</a>, <a href="#read-replicas">read replicas</a> or <a href="#sharding">sharding</a>, each with real costs. A bigger primary keeps one copy of the truth, transactions stay local, and the working set may suddenly fit in RAM.</li>
  <li><strong>Simplicity.</strong> One box is easier to run, debug and reason about than ten. Early-stage products rarely need more than a well-sized machine and a standby.</li>
  <li><strong>Software that cannot be split</strong>: a single-writer queue, a legacy monolith with in-memory state, an in-memory analytics job that needs all the data at once.</li>
</ul>

<h2>How it works</h2>
<p>A machine has four main resources. Each one runs out with a different symptom, and making the machine bigger only helps if you grow the resource that is actually the bottleneck.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="A small machine with 4 cores, 16 gigabytes of RAM, modest disk IOPS and network is replaced by a bigger machine with 16 cores, 64 gigabytes, more IOPS and more network. An arrow labelled resize (often a restart or failover) connects them. A third, dashed box marks the largest machine the provider offers as the ceiling. Below, a note says the software must use the extra resources: more threads or GOMAXPROCS, larger buffers and caches, and no single lock.">
  <defs><marker id="arr-vscale-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="30" y="90" width="150" height="120" rx="8"/>
  <text x="105" y="114" text-anchor="middle" class="title">small</text>
  <text x="105" y="138" text-anchor="middle">4 cores</text><text x="105" y="156" text-anchor="middle">16 GB RAM</text>
  <text x="105" y="174" text-anchor="middle">3k IOPS</text><text x="105" y="192" text-anchor="middle">1× network</text>
  <path class="line accent" d="M186 150 H272" marker-end="url(#arr-vscale-1)"/>
  <text x="229" y="138" text-anchor="middle" class="small">resize</text>
  <text x="229" y="172" text-anchor="middle" class="small">restart or</text><text x="229" y="186" text-anchor="middle" class="small">failover</text>
  <rect class="box ok" x="280" y="50" width="200" height="200" rx="8"/>
  <text x="380" y="80" text-anchor="middle" class="title">bigger</text>
  <text x="380" y="114" text-anchor="middle">16 cores</text><text x="380" y="140" text-anchor="middle">64 GB RAM</text>
  <text x="380" y="166" text-anchor="middle">16k IOPS</text><text x="380" y="192" text-anchor="middle">4× network</text>
  <text x="380" y="226" text-anchor="middle" class="small">same code, same single copy</text>
  <path class="line dashed" d="M486 150 H562" marker-end="url(#arr-vscale-1)"/>
  <rect class="box muted" x="570" y="30" width="180" height="240" rx="8"/>
  <text x="660" y="62" text-anchor="middle" class="title">largest offered</text>
  <text x="660" y="130" text-anchor="middle" class="small">the hard ceiling:</text>
  <text x="660" y="146" text-anchor="middle" class="small">no bigger box to buy</text>
  <text x="660" y="178" text-anchor="middle" class="small">still one machine:</text>
  <text x="660" y="194" text-anchor="middle" class="small">one failure takes it all</text>
  <text x="390" y="290" text-anchor="middle" class="small">Hypothetical sizes. The bigger box only helps if the software uses it: more cores, more memory for caches, no single lock.</text>
</svg>
<figcaption>Scaling up changes the machine, not the architecture. That is its strength (no code changes) and its limit (one machine, one ceiling).</figcaption>
</figure>
<table>
  <tr><th>Resource</th><th>Symptom when it runs out</th><th>What a bigger machine buys</th><th>When bigger won't help</th></tr>
  <tr><td><strong>CPU</strong></td><td>High CPU, run queue longer than the core count, latency grows with load</td><td>More cores for parallel work; sometimes faster cores</td><td>Single-threaded code, one hot lock, a serial step (Amdahl)</td></tr>
  <tr><td><strong>Memory</strong></td><td>OOM kills, swapping, GC running constantly, low database cache hit rate</td><td>Larger working set in RAM, fewer GCs, bigger DB buffer cache</td><td>A memory leak: it fills any size, only later (<a href="#memory-leaks">memory leaks</a>)</td></tr>
  <tr><td><strong>Disk I/O</strong></td><td>High I/O wait, long disk queue, slow fsync and commits</td><td>More IOPS and throughput (bigger or faster volumes, local NVMe)</td><td>Random I/O from missing indexes (<a href="#database-indexing">database indexing</a>)</td></tr>
  <tr><td><strong>Network</strong></td><td>Bandwidth at the instance cap, packet drops, retransmits</td><td>Higher bandwidth and packet-rate limits on larger instance sizes</td><td>Latency to a far-away dependency; chatty protocols</td></tr>
</table>

<h3>The limits</h3>
<ul>
  <li><strong>A hard ceiling.</strong> Providers publish their largest instance types, and they change every year. When you are on the biggest one, the next step is a redesign, and you will be doing it under pressure.</li>
  <li><strong>Cost.</strong> You pay for the peak size 24 hours a day, even if the peak lasts one hour. The largest and memory-heavy types are specialised hardware. Compare against the price list, not intuition.</li>
  <li><strong>Single point of failure.</strong> A bigger box fails just like a small one. Pair it with a standby and <a href="#failover">failover</a>.</li>
  <li><strong>Resizing often means downtime.</strong> On AWS EC2, the docs say you must stop an instance before changing its type, and stopping moves it to new hardware (a non-Elastic public IPv4 address changes). Some resources do resize online: EBS Elastic Volumes can grow size, change type and adjust IOPS without detaching the volume or restarting the instance (with a limit on how often you can modify a volume). Kubernetes in-place pod resize (stable since v1.35) changes a running container's CPU and memory; a <code>resizePolicy</code> per resource says whether the container must restart. For databases, the usual trick is to resize a standby, fail over to it, then resize the old primary, so the outage is one failover.</li>
</ul>

<h3>Making Go use a bigger box</h3>
<p><strong>Cores: <code>GOMAXPROCS</code>.</strong> It sets how many OS threads can run Go code at the same time. Before Go 1.25 it defaulted to the number of logical CPUs on the <em>machine</em>, so a pod with a 2-CPU limit on a 64-core node ran 64 threads and was throttled by the kernel's CFS quota (the classic fix was the <code>go.uber.org/automaxprocs</code> package). Since Go 1.25, on Linux, the default also respects the cgroup CPU bandwidth limit (in Kubernetes, the CPU <em>limit</em>; CPU <em>requests</em> are ignored), and the runtime updates it periodically if the limit changes. Setting <code>GOMAXPROCS</code> yourself turns both off; the GODEBUG settings <code>containermaxprocs=0</code> and <code>updatemaxprocs=0</code> disable them one by one. Practical upshot: after a vertical resize of a container's CPU limit, a Go 1.25+ binary picks up the new core count by itself.</p>
<p><strong>Memory: <code>GOMEMLIMIT</code>.</strong> Go's GC does not know the container's memory limit. If you give a pod more memory, also raise the soft limit (or set it as a percentage of the container limit in your deploy config) so the GC can use the extra room and run less often. See <a href="#garbage-collection">garbage collection</a>.</p>
<p><strong>Contention.</strong> More cores only help if goroutines can run in parallel. One <code>sync.Mutex</code> held across real work serializes every request, and with more cores it gets <em>worse</em>: more goroutines fight for the lock, and every hand-off moves the lock's cache line between cores. The benchmark below shows it.</p>

<h2>Example</h2>
<p>A CPU-bound unit of work (SHA-256 of a 4 KiB block) and a shared stats struct that every request updates. <code>RecordSlow</code> holds the lock while hashing; <code>RecordFast</code> hashes first and locks only for the two-field update.</p>
<pre><code>// Work is one CPU-bound unit: hash a 4 KiB block.
func Work(block []byte) [32]byte { return sha256.Sum256(block) }

// Stats is shared state that every request updates.
type Stats struct {
	mu     sync.Mutex
	count  int
	lastID byte
}

// RecordSlow holds the lock while doing the work: every core queues on mu.
func (s *Stats) RecordSlow(block []byte) {
	s.mu.Lock()
	defer s.mu.Unlock()
	sum := Work(block)
	s.count++
	s.lastID = sum[0]
}

// RecordFast does the work outside the lock and holds it only for the update.
func (s *Stats) RecordFast(block []byte) {
	sum := Work(block)
	s.mu.Lock()
	s.count++
	s.lastID = sum[0]
	s.mu.Unlock()
}</code></pre>
<pre><code>var block = make([]byte, 4096)

// RunParallel starts GOMAXPROCS goroutines; &#96;go test -cpu 1,2,4,8&#96;
// reruns each benchmark with GOMAXPROCS set to 1, 2, 4 and 8.
func BenchmarkNoShared(b *testing.B) {
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			Work(block)
		}
	})
}

func BenchmarkLockAroundWork(b *testing.B) {
	var s Stats
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			s.RecordSlow(block)
		}
	})
}

func BenchmarkLockAroundUpdate(b *testing.B) {
	var s Stats
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			s.RecordFast(block)
		}
	})
}</code></pre>
<p>Laptop run (Apple M4 Pro, 12 cores). With <code>RunParallel</code>, ns/op is wall time divided by total operations across all goroutines, so lower means more throughput. The <code>-2</code>, <code>-4</code>, <code>-8</code> suffixes are the GOMAXPROCS value.</p>
<pre><code>$ go test -run x -bench . -cpu 1,2,4,8 -benchmem
cpu: Apple M4 Pro
BenchmarkNoShared                852060       1278 ns/op        0 B/op        0 allocs/op
BenchmarkNoShared-2             1881541        645.2 ns/op        0 B/op        0 allocs/op
BenchmarkNoShared-4             3566624        339.5 ns/op        0 B/op        0 allocs/op
BenchmarkNoShared-8             6671548        180.7 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundWork          899887       1295 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundWork-2        762636       1589 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundWork-4        682035       1676 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundWork-8        754519       1691 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundUpdate        931622       1297 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundUpdate-2     1852161        642.8 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundUpdate-4     3471271        344.2 ns/op        0 B/op        0 allocs/op
BenchmarkLockAroundUpdate-8     6456864        186.7 ns/op        0 B/op        0 allocs/op</code></pre>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Chart of throughput relative to one core for GOMAXPROCS 1, 2, 4 and 8, from the benchmark run. Work with no shared state and work with a lock only around the update both scale almost linearly to about 7 times at 8 cores. Work with the lock held around the hashing stays below 1 times and gets slightly slower as cores are added.">
  <defs><marker id="arr-vscale-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M100 250 H710"/>
  <path class="line" d="M100 250 V25"/>
  <path class="line" d="M100.0 250 V255"/><text x="100.0" y="270" text-anchor="middle" class="small">1</text>
  <path class="line" d="M185.7 250 V255"/><text x="185.7" y="270" text-anchor="middle" class="small">2</text>
  <path class="line" d="M357.1 250 V255"/><text x="357.1" y="270" text-anchor="middle" class="small">4</text>
  <path class="line" d="M700.0 250 V255"/><text x="700.0" y="270" text-anchor="middle" class="small">8</text>
  <path class="line" d="M95 250.0 H100"/><text x="90" y="254.0" text-anchor="end" class="small">0×</text>
  <path class="line" d="M95 195.0 H100"/><text x="90" y="199.0" text-anchor="end" class="small">2×</text>
  <path class="line" d="M95 140.0 H100"/><text x="90" y="144.0" text-anchor="end" class="small">4×</text>
  <path class="line" d="M95 85.0 H100"/><text x="90" y="89.0" text-anchor="end" class="small">6×</text>
  <path class="line" d="M95 30.0 H100"/><text x="90" y="34.0" text-anchor="end" class="small">8×</text>
  <path class="line dashed" d="M100.0 222.5 L700.0 30.0"/>
  <path class="line ok" d="M100.0 222.5 L185.7 195.5 L357.1 146.5 L700.0 55.5"/><rect class="box ok" x="97.0" y="219.5" width="6" height="6"/><rect class="box ok" x="182.7" y="192.5" width="6" height="6"/><rect class="box ok" x="354.1" y="143.5" width="6" height="6"/><rect class="box ok" x="697.0" y="52.5" width="6" height="6"/>
  <path class="line accent" d="M100.0 222.9 L185.7 195.3 L357.1 147.9 L700.0 61.8"/><rect class="box accent" x="97.0" y="219.9" width="6" height="6"/><rect class="box accent" x="182.7" y="192.3" width="6" height="6"/><rect class="box accent" x="354.1" y="144.9" width="6" height="6"/><rect class="box accent" x="697.0" y="58.8" width="6" height="6"/>
  <path class="line bad" d="M100.0 222.9 L185.7 227.9 L357.1 229.0 L700.0 229.2"/><rect class="box bad" x="97.0" y="219.9" width="6" height="6"/><rect class="box bad" x="182.7" y="224.9" width="6" height="6"/><rect class="box bad" x="354.1" y="226.0" width="6" height="6"/><rect class="box bad" x="697.0" y="226.2" width="6" height="6"/>
  <path class="line dashed" d="M130 40 H160"/><text x="168" y="44" class="small">ideal (linear)</text>
  <path class="line ok" d="M130 58 H160"/><text x="168" y="62" class="small">no shared state: 7.1× at 8 cores</text>
  <path class="line accent" d="M130 76 H160"/><text x="168" y="80" class="small">lock around the update only: 6.8×</text>
  <path class="line bad" d="M130 94 H160"/><text x="168" y="98" class="small">lock around the work: 0.76×, slower than 1 core</text>
  <text x="405" y="292" text-anchor="middle" class="small">GOMAXPROCS (cores the Go scheduler uses)</text>
  <text x="40" y="20" class="small">throughput vs 1 core</text>
</svg>
<figcaption>The same numbers as a chart (throughput = 1 / ns per op, relative to <code>NoShared</code> on 1 core). Holding the lock across the work turns an 8-core machine into a slower 1-core machine.</figcaption>
</figure>
<ul>
  <li><strong>No shared state</strong>: 1,278 ns/op on 1 core, 181 on 8. That is 7.1× on 8 cores. A bigger box pays off.</li>
  <li><strong>Lock around the update only</strong>: practically the same. The critical section is a few nanoseconds against about 1.3 µs of hashing, so the lock is almost never contended.</li>
  <li><strong>Lock around the work</strong>: flat at best: each operation takes about 30% longer at 8 cores than at 1. Buying a machine with 8× the cores would have made this service slower. Profiling it would show low CPU per core and goroutines waiting in <code>sync.(*Mutex).Lock</code> (use the mutex profile: <code>runtime.SetMutexProfileFraction</code>).</li>
</ul>
<p><strong>Real-world scenario (hypothetical).</strong> A PostgreSQL primary runs on 8 vCPUs and 32 GB of RAM. The hot data is 60 GB, so many reads go to disk: CPU sits at 50% but I/O wait is high, and p99 for the product query is 180 ms. Adding app instances does nothing. Moving to a 128 GB instance (via the standby: resize it, fail over, resize the old primary) lets the hot data fit in memory. Disk reads drop, p99 falls to around 20 ms, and CPU becomes the next limit, months away at current growth. That buys time to plan read replicas properly.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Scaling the wrong resource.</strong> Doubling CPU for a service that waits on disk or a lock changes nothing. Look at what is saturated (CPU, memory, I/O wait, network, lock wait) before choosing a size.</li>
  <li><strong>The software can't use the cores.</strong> One global mutex, a single goroutine consuming a channel, or a single-threaded runtime makes extra cores idle. Benchmark with <code>-cpu 1,2,4,8</code> before buying them.</li>
  <li><strong>Stale <code>GOMAXPROCS</code> or <code>GOMEMLIMIT</code>.</strong> A hard-coded <code>GOMAXPROCS=4</code> survives a resize to 16 cores. A <code>GOMEMLIMIT</code> set for the old memory size keeps the GC busy in the new one.</li>
  <li><strong>Forgetting the failure domain.</strong> A huge single instance is a huge single point of failure. Always have a tested standby.</li>
  <li><strong>Staying vertical too long.</strong> It is easy to keep resizing until there is no bigger box. Track headroom, and plan the horizontal step while one or two sizes are still left.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Scale up = a bigger machine. No code changes, and often the right first move for databases and stateful systems.</li>
  <li>Grow the resource that is actually saturated: CPU, memory, disk I/O or network each fail differently.</li>
  <li>Limits: a largest instance, paying for the peak all day, one failure domain, and resizes that usually need a restart or failover.</li>
  <li>In Go, more cores help only without a hot lock. Go 1.25+ sets <code>GOMAXPROCS</code> from the container CPU limit; set <code>GOMEMLIMIT</code> to match the new memory.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#horizontal-scaling">Horizontal Scaling</a> · <a href="#autoscaling">Autoscaling</a> · <a href="#garbage-collection">Garbage Collection</a> · <a href="#thread-safety">Thread Safety</a> · <a href="#read-replicas">Read Replicas</a> · <a href="#failover">Failover</a></p>
`;
CONTENT["autoscaling"] = `
<p class="tldr"><strong>TL;DR</strong>: Autoscaling adds and removes capacity automatically, based on a metric. It is a thermostat: measure, compare with the target, act, wait, repeat. In Kubernetes the Horizontal Pod Autoscaler (HPA) runs this loop every 15 seconds with <code>desiredReplicas = ceil(currentReplicas × currentMetric / targetMetric)</code>. The hard parts are not the formula: they are picking a signal that reflects demand, and the delay between deciding to add a pod and that pod serving traffic.</p>

<h2>The problem it solves</h2>
<p>Traffic is not flat: daily curves, weekly curves, spikes from a campaign. Without autoscaling you choose between two bad options: size for the peak and pay for idle machines most of the day, or size for the average and fall over at the peak.</p>
<p>Autoscaling ties capacity to load. It needs a service that can be scaled out safely (stateless, see <a href="#horizontal-scaling">horizontal scaling</a>), and it works on several levels at once: pods, the pods' sizes, and the nodes they run on.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="The autoscaling control loop. Pods report metrics to a metrics API. Every 15 seconds the HPA reads the metric, computes desired replicas with the formula, applies tolerance, stabilization window and rate policies, and updates the Deployment's replica count. New pods are scheduled; if no node has room they stay Pending and the Cluster Autoscaler or Karpenter adds a node. Pods then pull the image, start and pass readiness before they receive traffic and lower the metric. The wait between decision and effect is highlighted as the dangerous part.">
  <defs><marker id="arr-ascale-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="30" y="40" width="170" height="60" rx="8"/><text x="115" y="66" text-anchor="middle" class="title">1. measure</text><text x="115" y="84" text-anchor="middle" class="small">metrics API (CPU, RPS, lag)</text>
  <rect class="box accent" x="300" y="30" width="200" height="80" rx="8"/><text x="400" y="54" text-anchor="middle" class="title">2. decide (HPA)</text><text x="400" y="72" text-anchor="middle" class="small">ceil(current × metric / target)</text><text x="400" y="88" text-anchor="middle" class="small">tolerance · window · policies</text>
  <rect class="box" x="590" y="40" width="160" height="60" rx="8"/><text x="670" y="66" text-anchor="middle" class="title">3. act</text><text x="670" y="84" text-anchor="middle" class="small">set Deployment replicas</text>
  <path class="line" d="M200 70 H298" marker-end="url(#arr-ascale-1)"/>
  <text x="249" y="62" text-anchor="middle" class="small">every 15 s</text>
  <path class="line" d="M500 70 H588" marker-end="url(#arr-ascale-1)"/>
  <rect class="box bad" x="300" y="180" width="450" height="70" rx="8"/>
  <text x="525" y="202" text-anchor="middle" class="title">4. wait: the lag that hurts</text>
  <text x="525" y="222" text-anchor="middle" class="small">schedule → (no room? node autoscaler adds a node) → pull image</text>
  <text x="525" y="238" text-anchor="middle" class="small">→ start process → warm up → pass readiness → get traffic</text>
  <path class="line" d="M670 100 V178" marker-end="url(#arr-ascale-1)"/>
  <path class="line" d="M298 215 H115 V102" marker-end="url(#arr-ascale-1)"/>
  <text x="200" y="208" text-anchor="middle" class="small">new pods lower the metric</text>
  <rect class="box muted" x="30" y="236" width="200" height="34" rx="8"/><text x="130" y="257" text-anchor="middle" class="small">Cluster Autoscaler / Karpenter</text><path class="line dashed" d="M230 253 H298" marker-end="url(#arr-ascale-1)"/>
  <text x="390" y="290" text-anchor="middle" class="small">The loop only sees the effect of a decision after step 4. If step 4 takes minutes, the loop decides</text>
  <text x="390" y="306" text-anchor="middle" class="small">on stale data: too little during a spike, and it keeps scaling down too soon after it.</text>
</svg>
<figcaption>Every autoscaler is this loop with different metrics and step-4 delays.</figcaption>
</figure>

<h3>The HPA algorithm in detail</h3>
<p>The Kubernetes docs give the core formula: <code>desiredReplicas = ceil(currentReplicas × currentMetricValue / desiredMetricValue)</code>. With 6 pods at 90% CPU and a 70% target: ceil(6 × 90 / 70) = ceil(7.7) = 8 pods. Around it sit these rules (defaults from the docs):</p>
<ul>
  <li><strong>Sync period: 15 s</strong> (<code>--horizontal-pod-autoscaler-sync-period</code> on the controller manager).</li>
  <li><strong>Tolerance: 10%.</strong> If the ratio metric/target is within 0.1 of 1.0, nothing happens. The cluster default is set with <code>--horizontal-pod-autoscaler-tolerance</code>; newer versions also accept a per-direction <code>tolerance</code> in <code>behavior</code>.</li>
  <li><strong>Resource requests are required.</strong> CPU utilization is a percentage of the pod's CPU <em>request</em>. Without a request it is undefined and the HPA does nothing for that metric.</li>
  <li><strong>Not-ready pods dampen scale-up.</strong> For CPU, pods that are not Ready yet (or whose last sample predates readiness) are set aside; when scaling up they are assumed to use 0%. It stops booting pods from triggering another burst, but slow starters also hold back further scale-up. The windows for this are controller flags: <code>cpu-initialization-period</code> (5 min) and <code>initial-readiness-delay</code> (30 s).</li>
  <li><strong>Several metrics: the largest wins.</strong> The HPA computes desired replicas per metric and takes the maximum. If some metrics are unavailable it can still scale up, but it will not scale down.</li>
  <li><strong>Scale-down stabilization: 300 s.</strong> The HPA remembers its recommendations and, when scaling down, uses the <em>highest</em> one in the window. Scale-up has a window of 0: it acts immediately.</li>
  <li><strong>Rate policies.</strong> By default, scale-up may add 100% of current pods or 4 pods per 15 s, whichever is more (<code>selectPolicy: Max</code>); scale-down may remove 100% per 15 s. <code>selectPolicy: Min</code> picks the most cautious policy; <code>Disabled</code> turns a direction off.</li>
</ul>

<h3>Choosing the signal</h3>
<table>
  <tr><th>Signal</th><th>Good for</th><th>Watch out</th></tr>
  <tr><td><strong>CPU utilization</strong></td><td>CPU-bound services; built in via Metrics Server</td><td>Caps at 100%, so it under-reports a big spike; misleading for I/O-bound services that wait on a DB</td></tr>
  <tr><td><strong>Memory</strong></td><td>Rarely a good scaling signal</td><td>Tracks heap size and GC settings more than load, and freed memory goes back to the OS slowly: easy to scale up, slow to scale down</td></tr>
  <tr><td><strong>Requests per second per pod</strong></td><td>HTTP APIs with fairly uniform requests; tracks demand directly</td><td>Needs a custom metrics adapter (e.g. from Prometheus); mixed cheap and expensive endpoints skew it</td></tr>
  <tr><td><strong>Queue depth / consumer lag</strong></td><td>Workers reading from a <a href="#message-queues">queue</a> or Kafka</td><td>Use backlog <em>per replica</em>; partitions cap useful consumer count</td></tr>
  <tr><td><strong>External metric</strong></td><td>Anything outside the cluster: a cloud queue, a SaaS API</td><td>Metric delay adds to the loop's delay</td></tr>
  <tr><td><strong>Schedule</strong></td><td>Known peaks (09:00 opening, a planned launch)</td><td>Doesn't help with surprises; combine with a reactive signal</td></tr>
</table>

<h3>The other autoscalers</h3>
<ul>
  <li><strong>VPA (Vertical Pod Autoscaler)</strong> changes pods' CPU and memory requests instead of their count (<a href="#vertical-scaling">vertical scaling</a>). It is installed separately. Its <code>Off</code> mode only writes recommendations: a cheap right-sizing tool. Don't let VPA and HPA both act on the same CPU or memory metric: they fight.</li>
  <li><strong>Node autoscaling.</strong> HPA creates pods; if no node has room, they stay <code>Pending</code>. The Cluster Autoscaler grows a node group when pods can't be scheduled and removes underused nodes. Karpenter provisions nodes directly from the pending pods' requirements. A new node adds a lot to step 4.</li>
  <li><strong>KEDA</strong> scales on event sources (queues, streams, cron, many others). It handles 0 ↔ 1 replicas itself and creates an HPA for 1 ↔ N, which is how queue workers <strong>scale to zero</strong>. Kubernetes 1.37 also enables HPA scale-to-zero by default (beta), for object and external metrics only.</li>
  <li><strong>Cloud autoscalers.</strong> AWS EC2 Auto Scaling <em>target tracking</em> keeps a metric (average CPU, ALB requests per target) near a target, like a thermostat; it scales out quickly and in gradually, and ignores new instances in their <em>warm-up</em> time. <em>Step scaling</em> adds fixed amounts at alarm thresholds; <em>predictive scaling</em> forecasts recurring peaks from history.</li>
</ul>

<h2>Example</h2>
<p>A seeded simulation of the HPA loop above (the Kubernetes rules, simplified to one metric). Each pod serves 100 req/s at 100% CPU, the target is 70%, and clients give up after waiting 10 s. Traffic jumps from 400 to 2,400 req/s for 5 minutes. A tick is one 15 s sync period.</p>
<pre><code>// Desired is the HPA formula: ceil(current × currentMetric / desiredMetric),
// skipped when the ratio is within the tolerance.
func Desired(current int, metric, target, tolerance float64) int {
	ratio := metric / target
	if math.Abs(ratio-1) &lt;= tolerance {
		return current
	}
	return int(math.Ceil(float64(current) * ratio))
}

// scaleUpLimit is the default scaleUp policy: per 15 s, add 100% or 4 pods,
// whichever is more (selectPolicy: Max).
func scaleUpLimit(current int) int { return current + max(current, 4) }

// Run simulates &#96;ticks&#96; HPA sync periods. load(t) is the arrival rate in req/s.
func Run(c Config, ticks int, load func(tick int) float64) Result {
	var r Result
	ready, starting := c.Min, []int{} // starting holds the tick each new pod becomes Ready
	queue := 0.0
	var history []int // recent recommendations, for the stabilization window
	for i := range ticks {
		for len(starting) &gt; 0 &amp;&amp; starting[0] &lt;= i {
			ready, starting = ready+1, starting[1:]
		}
		total := ready + len(starting)

		// Serve this tick's arrivals plus the backlog with the Ready pods only.
		arrived := load(i) * c.TickSeconds
		capacity := float64(ready) * c.PodCapacity * c.TickSeconds
		util := math.Min(1, (arrived+queue)/capacity)
		queue = math.Max(0, queue+arrived-capacity)
		if maxQueue := float64(ready) * c.PodCapacity * c.Timeout; queue &gt; maxQueue {
			r.TimedOut += queue - maxQueue // waited too long: the client sees an error
			queue = maxQueue
		}

		// CPU: not-ready pods count as 0% when scaling up, which dampens it,
		// and a saturated pod reports 100% however much work is waiting.
		metric := util * float64(ready) / float64(total)
		if c.OnRPS { // RPS per pod keeps growing with demand, it never saturates
			metric = load(i) / (float64(total) * c.PodCapacity)
		}
		want := min(max(Desired(total, metric, c.Target, c.Tolerance), c.Min), c.Max)
		history = append(history, want)
		if len(history) &gt; c.DownWindow+1 {
			history = history[1:]
		}
		next := want
		if want &lt; total {
			next = max(slices.Max(history), want) // highest recommendation in the window
			next = min(next, total)
		}
		next = min(next, scaleUpLimit(total))

		switch {
		case next &gt; total:
			for range next - total {
				starting = append(starting, i+1+c.StartupTicks)
			}
			r.ScaleEvents++
		case next &lt; total:
			drop := total - next
			cut := min(drop, len(starting)) // cancel pods still starting first
			starting = starting[:len(starting)-cut]
			ready -= drop - cut
			r.ScaleEvents++
		}
		// … record the tick, peak queue and pod-hours (not shown)
	}
	return r
}</code></pre>
<pre><code>func base() Config {
	return Config{Min: 6, Max: 60, Target: 0.70, Tolerance: 0.1, DownWindow: 20,
		StartupTicks: 0, PodCapacity: 100, TickSeconds: 15, Timeout: 10}
}

// Spike(42): 400 req/s, 2,400 req/s from 120 s to 420 s, ±15% noise from a seeded PCG.</code></pre>
<p><strong>1. One run, tick by tick</strong>, with pods that take 60 s to become Ready. Output is deterministic (seeded noise):</p>
<pre><code>$ go test -run ExampleRun_trace -v   (StartupTicks = 4: pods need 60 s)
  t(s)  load  ready/total  cpu   queued
    90   352      6/6       59%        0
   105   436      6/6       73%        0
   120  2069      6/6      100%     6000
   135  2279      6/9      100%     6000
   150  2662      6/9      100%     6000
   165  2354      6/9      100%     6000
   180  2479      6/9      100%     6000
   195  2119      9/9      100%     9000
   210  2673      9/13     100%     9000
   225  2693      9/13     100%     9000
   240  2324      9/13     100%     9000
   255  2205      9/13     100%     9000
   270  2719     13/13     100%    13000
   285  2675     13/19     100%    13000
   300  2327     13/19     100%    13000
   315  2081     13/19     100%    13000
   330  2124     13/19     100%    13000
   345  2622     19/19     100%    19000
   360  2437     19/28     100%    19000
   375  2423     19/28     100%    19000
   390  2694     19/28     100%    19000
   405  2252     19/28     100%    19000
   420   358     28/28      58%        0
   435   459     28/28      16%        0</code></pre>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Chart of the trace above. Arriving load jumps from about 400 to about 2,400 requests per second at 120 seconds. Capacity of ready pods climbs in steps: 600, then 900 at 195 seconds, 1,300 at 270, 1,900 at 345 and 2,800 at 420, just as the spike ends. The requested capacity line is always one step ahead.">
  <defs><marker id="arr-ascale-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M80 250 H730"/>
  <path class="line" d="M80 250 V25"/>
  <path class="line" d="M80 250 V255"/><text x="80" y="270" text-anchor="middle" class="small">90</text>
  <path class="line" d="M187 250 V255"/><text x="187" y="270" text-anchor="middle" class="small">150</text>
  <path class="line" d="M293 250 V255"/><text x="293" y="270" text-anchor="middle" class="small">210</text>
  <path class="line" d="M400 250 V255"/><text x="400" y="270" text-anchor="middle" class="small">270</text>
  <path class="line" d="M507 250 V255"/><text x="507" y="270" text-anchor="middle" class="small">330</text>
  <path class="line" d="M613 250 V255"/><text x="613" y="270" text-anchor="middle" class="small">390</text>
  <path class="line" d="M720 250 V255"/><text x="720" y="270" text-anchor="middle" class="small">450</text>
  <path class="line" d="M75 250 H80"/><text x="70" y="254" text-anchor="end" class="small">0</text>
  <path class="line" d="M75 177 H80"/><text x="70" y="181" text-anchor="end" class="small">1000</text>
  <path class="line" d="M75 103 H80"/><text x="70" y="107" text-anchor="end" class="small">2000</text>
  <path class="line" d="M75 30 H80"/><text x="70" y="34" text-anchor="end" class="small">3000</text>
  <path class="line accent" d="M80 224 L107 218 L133 98 L160 83 L187 55 L213 77 L240 68 L267 95 L293 54 L320 53 L347 80 L373 88 L400 51 L427 54 L453 79 L480 97 L507 94 L533 58 L560 71 L587 72 L613 52 L640 85 L667 224 L693 216"/>
  <path class="line ok" d="M80 206 H107 V206 H133 V206 H160 V206 H187 V206 H213 V206 H240 V206 H267 V184 H293 V184 H320 V184 H347 V184 H373 V184 H400 V155 H427 V155 H453 V155 H480 V155 H507 V155 H533 V111 H560 V111 H587 V111 H613 V111 H640 V111 H667 V45 H693 V45 H720"/>
  <path class="line dashed" d="M80 206 H107 V206 H133 V206 H160 V184 H187 V184 H213 V184 H240 V184 H267 V184 H293 V155 H320 V155 H347 V155 H373 V155 H400 V155 H427 V111 H453 V111 H480 V111 H507 V111 H533 V111 H560 V45 H587 V45 H613 V45 H640 V45 H667 V45 H693 V45 H720"/>
  <path class="line accent" d="M100 36 H130"/><text x="138" y="40" class="small">arriving load (req/s)</text>
  <path class="line ok" d="M300 36 H330"/><text x="338" y="40" class="small">capacity of Ready pods</text>
  <path class="line dashed" d="M500 36 H530"/><text x="538" y="40" class="small">capacity once all pods are Ready</text>
  <text x="405" y="292" text-anchor="middle" class="small">time (s) · spike starts at 120 s, ends at 420 s</text>
</svg>
<figcaption>The gap between the orange line and the green steps is requests that queue and time out. Capacity catches up at 420 s, exactly when the spike ends.</figcaption>
</figure>
<p>At 120 s CPU hits 100% and the HPA asks for ceil(6 × 1.0 / 0.7) = 9 pods. For the next 60 s those 3 pods are booting. CPU is still 100% on the 6 Ready pods, but the not-ready pods count as 0%, so the average is 67%, within tolerance: <strong>no further scale-up</strong>. Only when the pods are Ready does the next step (13) happen. Each step is capped at ×1.43, because CPU can't report more than 100%, and each step waits for startup.</p>
<p><strong>2. Five variants of the same spike:</strong></p>
<pre><code>$ go test -run ExampleRun_compare -v   (long lines wrapped here)
scenario                          events  max pods  peak queue  timed out  pod-hours
CPU, no down window, instant pods     12        40       19000      50955       3.72
CPU, 300 s window, instant pods        7        40       19000      50955       6.80
CPU, 300 s window, 60 s startup        6        28       19000     351629       4.39
CPU, 300 s window, 120 s startup       4        19       13000     468629       3.16
RPS, 300 s window, 60 s startup        5        39       16096     134416       6.85
pods per tick, t = 180 s .. 735 s:
  no window:    28 40 40 40 40 34 34 39 39 34 30 30 38 38 38 38 33
                6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6
  300 s window: 28 40 40 40 40 40 40 40 40 40 40 40 40 40 40 40 40 40 40 40
                40 40 40 40 40 40 40 40 40 40 40 40 40 40 40 40 33 7</code></pre>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Pods requested per tick from 180 to 735 seconds. Without a scale-down window the count flaps between 30 and 40 during the spike and drops to 6 as soon as it ends. With the default 300 second window it holds 40 for five minutes after the spike, then drops to 33 and 7.">
  <defs><marker id="arr-ascale-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M80 250 H730"/>
  <path class="line" d="M80 250 V25"/>
  <path class="line" d="M80 250 V255"/><text x="80" y="270" text-anchor="middle" class="small">180</text>
  <path class="line" d="M215 250 V255"/><text x="215" y="270" text-anchor="middle" class="small">300</text>
  <path class="line" d="M349 250 V255"/><text x="349" y="270" text-anchor="middle" class="small">420</text>
  <path class="line" d="M484 250 V255"/><text x="484" y="270" text-anchor="middle" class="small">540</text>
  <path class="line" d="M619 250 V255"/><text x="619" y="270" text-anchor="middle" class="small">660</text>
  <path class="line" d="M75 250 H80"/><text x="70" y="254" text-anchor="end" class="small">0</text>
  <path class="line" d="M75 201 H80"/><text x="70" y="205" text-anchor="end" class="small">10</text>
  <path class="line" d="M75 152 H80"/><text x="70" y="156" text-anchor="end" class="small">20</text>
  <path class="line" d="M75 103 H80"/><text x="70" y="107" text-anchor="end" class="small">30</text>
  <path class="line" d="M75 54 H80"/><text x="70" y="58" text-anchor="end" class="small">40</text>
  <path class="line dashed" d="M349 25 V250" style="stroke: var(--line)"/>
  <text x="355" y="70" class="small">spike ends (420 s)</text>
  <path class="line bad" d="M80 113 H97 V54 H114 V54 H131 V54 H147 V54 H164 V84 H181 V84 H198 V59 H215 V59 H232 V84 H248 V103 H265 V103 H282 V64 H299 V64 H316 V64 H333 V64 H349 V89 H366 V221 H383 V221 H400 V221 H417 V221 H434 V221 H451 V221 H467 V221 H484 V221 H501 V221 H518 V221 H535 V221 H552 V221 H568 V221 H585 V221 H602 V221 H619 V221 H636 V221 H653 V221 H669 V221 H686 V221 H703 V221 H720"/>
  <path class="line ok" d="M80 113 H97 V54 H114 V54 H131 V54 H147 V54 H164 V54 H181 V54 H198 V54 H215 V54 H232 V54 H248 V54 H265 V54 H282 V54 H299 V54 H316 V54 H333 V54 H349 V54 H366 V54 H383 V54 H400 V54 H417 V54 H434 V54 H451 V54 H467 V54 H484 V54 H501 V54 H518 V54 H535 V54 H552 V54 H568 V54 H585 V54 H602 V54 H619 V54 H636 V54 H653 V54 H669 V54 H686 V89 H703 V216 H720"/>
  <path class="line bad" d="M440 120 H470"/><text x="478" y="124" class="small">no window: 40→34→39→34→30→38…</text>
  <path class="line ok" d="M440 140 H470"/><text x="478" y="144" class="small">300 s window: holds 40, then drops</text>
  <text x="405" y="292" text-anchor="middle" class="small">time (s) · pods requested per 15 s tick</text>
</svg>
<figcaption>Without stabilization, ±15% noise makes the HPA flap: each scale-down during the spike removes capacity that is needed 15 s later. The window costs pod-hours after the spike (6.80 vs 3.72) to buy stability during it.</figcaption>
</figure>
<ul>
  <li><strong>No window vs 300 s window</strong>: same timeouts here (pods are instant), but 12 scale events instead of 7. The window's price: pod-hours nearly double, as 40 pods idle for 5 minutes after the spike.</li>
  <li><strong>Startup time is the big one</strong>: 0 → 60 → 120 s of startup takes timeouts from about 51,000 to 352,000 to 469,000 requests. Faster startup (<a href="#cold-starts">cold starts</a>) beats any HPA tuning.</li>
  <li><strong>The signal matters</strong>: with the same 60 s startup, scaling on requests per pod sees the full demand (ceil(2,400 / 70) = 35 pods) instead of a saturated 100% CPU, and cuts timeouts from 352,000 to 134,000.</li>
</ul>
<p><strong>Real-world scenario (hypothetical).</strong> At 09:00 traffic jumps from 400 to 2,400 req/s. Six pods at 70% CPU go to 100%, and p99 goes from 120 ms to 1.8 s. The HPA reacts within 15 s, but new pods need 40 s to pull a 900 MB image and 30 s to warm caches, and three of them stay Pending for 90 s until a new node joins. Fixes, by impact: a scheduled scale-up to 20 pods at 08:50, a smaller image, scaling on RPS per pod, and spare node capacity (low-priority placeholder pods that real pods evict).</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Flapping.</strong> Scaling down as soon as load dips, then back up. Keep the scale-down stabilization window, and scale down slowly (a <code>Percent</code> policy of 10–20% per minute).</li>
  <li><strong>Scaling on memory for Go or JVM services.</strong> Memory follows the heap and GC settings more than load, and drops slowly after a peak. Use CPU, RPS or queue lag, and set <code>GOMEMLIMIT</code> (<a href="#garbage-collection">garbage collection</a>).</li>
  <li><strong>Slow startup makes scale-up late.</strong> The loop is only as fast as step 4. Measure "decision to Ready" and shorten it, or keep headroom (a lower target such as 50–60%, a higher <code>minReplicas</code>).</li>
  <li><strong><code>maxReplicas</code> or quotas too low.</strong> The HPA happily stops at max while users time out. Alert when the HPA sits at max (<a href="#alerts">alerts</a>); check quotas and node limits.</li>
  <li><strong>Scaling into the database.</strong> Twice the pods means twice the DB connections and queries. If the database is the bottleneck, autoscaling the app makes it worse. Cap pods or use a pooler (<a href="#connection-pooling">connection pooling</a>).</li>
  <li><strong>Missing or lying readiness.</strong> Without a real probe a pod is Ready before it can serve. Use real <a href="#liveness-readiness-probes">readiness probes</a>, and drain gracefully on scale-down.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Autoscaling is a control loop: measure, decide, act, wait. HPA: <code>ceil(current × metric / target)</code> every 15 s, 10% tolerance, 300 s scale-down window, scale-up capped at max(100%, 4 pods) per 15 s.</li>
  <li>Pick a signal that tracks demand: RPS per pod or queue lag for spiky or I/O-bound services, CPU for CPU-bound ones, almost never memory.</li>
  <li>The delay from decision to Ready decides how much a spike hurts. Shorten it, or pre-scale for known peaks.</li>
  <li>Autoscaling the app tier pushes load downstream; check the database and node capacity before raising <code>maxReplicas</code>.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#horizontal-scaling">Horizontal Scaling</a> · <a href="#cold-starts">Cold Starts</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#liveness-readiness-probes">Liveness &amp; Readiness Probes</a> · <a href="#connection-pooling">Connection Pooling</a> · <a href="#cost-optimization">Cost Optimization</a></p>
`;
CONTENT["latency"] = `
<p class="tldr"><strong>TL;DR</strong>: Latency is how long <em>one</em> operation takes, from the moment the caller asks to the moment it has the answer. Like a pizza delivery: the time on the clock is the phone call, plus the wait for a free oven, plus baking, plus the drive. Making the oven faster doesn't help if the shop is across the city, and most of the time in a web request is "the drive": round trips.</p>

<h2>The problem it solves</h2>
<p>Users feel latency directly. A page that needs 300 ms feels instant; the same page at 3 s feels broken. Inside a system, latency adds up: if a request calls four services one after another, their latencies <em>sum</em>, and any one of them can blow the whole budget. Throughput numbers ("we do 5,000 req/s") say nothing about how long each user waited (see <a href="#throughput">Throughput</a>).</p>
<p>To make something faster you need to know <em>where</em> the time goes. "The API is slow" can mean a cold DNS lookup, a new TLS connection per call, a request stuck in a queue behind 200 others, a slow SQL query, or a server on another continent. Each has a different fix, and most of them have nothing to do with how fast your code runs.</p>

<h2>How it works</h2>
<p>Words first, because people use them loosely:</p>
<ul>
  <li><strong>Response time</strong>: what the client measures, end to end. Network both ways + waiting + work.</li>
  <li><strong>Service time</strong>: time the server actually spends working on the request (your handler, the SQL query).</li>
  <li><strong>Queueing time</strong>: time the request waits for a free worker, connection or CPU before work starts. It is zero when the system is idle and grows fast as it gets busy.</li>
  <li><strong>Latency</strong>: in everyday use, a synonym for response time of one operation. Some authors (for example Kleppmann in <em>Designing Data-Intensive Applications</em>) reserve it for the time a request spends <em>waiting</em> to be handled. On this page, latency = how long one operation takes, as seen by its caller, and we say which part we mean.</li>
</ul>
<p>Here is one fresh HTTPS request to a server 20 ms away (round-trip time, RTT = 20 ms), broken into the phases you can actually measure:</p>
<figure class="diagram">
<svg viewBox="0 0 780 292" role="img" aria-label="Waterfall of one new HTTPS request with a 20 millisecond round trip. DNS lookup, often cached. TCP handshake, one round trip. TLS 1.3 handshake, one round trip. The request travels half a round trip, waits in a queue, the handler runs for 10 ms, the response travels back half a round trip, and the body downloads. About 92 ms total, of which only 10 ms is the handler.">
  <defs><marker id="arr-lat-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="160" y="35" text-anchor="end">DNS lookup</text>
  <rect class="box muted" x="170" y="20" width="55" height="20" rx="3"/>
  <text x="233" y="34" class="small">to a resolver; often cached</text>
  <text x="160" y="65" text-anchor="end">TCP handshake</text>
  <rect class="box accent" x="225" y="50" width="110" height="20" rx="3"/>
  <text x="343" y="64" class="small">1 RTT</text>
  <text x="160" y="95" text-anchor="end">TLS 1.3 handshake</text>
  <rect class="box accent" x="335" y="80" width="110" height="20" rx="3"/>
  <text x="453" y="94" class="small">1 RTT (+ crypto)</text>
  <text x="160" y="125" text-anchor="end">request on the wire</text>
  <rect class="box accent" x="445" y="110" width="55" height="20" rx="3"/>
  <text x="508" y="124" class="small">½ RTT</text>
  <text x="160" y="155" text-anchor="end">waiting in queue</text>
  <rect class="box bad" x="500" y="140" width="33" height="20" rx="3"/>
  <text x="541" y="154" class="small">queueing time</text>
  <text x="160" y="185" text-anchor="end">handler runs</text>
  <rect class="box ok" x="533" y="170" width="55" height="20" rx="3"/>
  <text x="596" y="184" class="small">service time</text>
  <text x="160" y="215" text-anchor="end">response travels back</text>
  <rect class="box accent" x="588" y="200" width="55" height="20" rx="3"/>
  <text x="651" y="214" class="small">½ RTT</text>
  <text x="160" y="245" text-anchor="end">body download</text>
  <rect class="box accent" x="643" y="230" width="33" height="20" rx="3"/>
  <text x="684" y="244" class="small">size/bandwidth</text>
  <path class="line" d="M170 262 V268" style="stroke: var(--line)"/><text x="170" y="282" text-anchor="middle" class="small">0 ms</text>
  <path class="line" d="M280 262 V268" style="stroke: var(--line)"/><text x="280" y="282" text-anchor="middle" class="small">20 ms</text>
  <path class="line" d="M390 262 V268" style="stroke: var(--line)"/><text x="390" y="282" text-anchor="middle" class="small">40 ms</text>
  <path class="line" d="M500 262 V268" style="stroke: var(--line)"/><text x="500" y="282" text-anchor="middle" class="small">60 ms</text>
  <path class="line" d="M610 262 V268" style="stroke: var(--line)"/><text x="610" y="282" text-anchor="middle" class="small">80 ms</text>
  <path class="line" d="M170 262 H700"/>
</svg>
<figcaption>Illustrative numbers. Of about 92 ms, the handler runs for 10. Three round trips (DNS aside) are pure distance, and two and a half of them pass before the server even sees the request. A new connection pays them all again.</figcaption>
</figure>
<ul>
  <li><strong>DNS</strong> turns the hostname into an IP (<a href="#dns">DNS</a>). Usually cached by the OS or resolver; a cold lookup can cost one or more round trips to resolvers.</li>
  <li><strong>TCP connect</strong>: SYN, SYN-ACK, then data. One RTT before the first byte can be sent (<a href="#tcp-vs-udp">TCP vs UDP</a>).</li>
  <li><strong>TLS</strong>: TLS 1.3 needs one more RTT (TLS 1.2 needed two); resumed sessions can send early "0-RTT" data, at the cost of replay risk (<a href="#tls">TLS</a>). HTTP/3 over QUIC merges the transport and TLS handshakes into one RTT (<a href="#http-2-http-3">HTTP/2 &amp; HTTP/3</a>).</li>
  <li><strong>Time to first byte (TTFB)</strong>: request out, queueing, service time, first response byte back. At least one RTT plus whatever the server does.</li>
  <li><strong>Transfer</strong>: the rest of the body. Roughly size ÷ bandwidth, but TCP starts slow (congestion window), so a large response on a new connection takes extra round trips to ramp up.</li>
</ul>

<h3>The network floor: physics</h3>
<p>Light in optical fibre travels at roughly 200,000 km/s, about two thirds of its speed in a vacuum. That gives a hard floor of about <strong>1 ms of RTT per 100 km</strong> of cable, before any router, queue or server adds anything. Real cable paths are longer than the straight line, so real RTTs are higher. No code change beats this; only moving the data closer (a <a href="#cdn">CDN</a>, a region near the user) or making fewer round trips does.</p>
<pre><code>// Light in optical fibre covers roughly 200,000 km/s (about 2/3 of c),
// so every 1,000 km of cable costs at least 5 ms each way.
const fibreKmPerSec = 200_000

func rttFloor(km float64) time.Duration {
	return time.Duration(2 * km / fibreKmPerSec * float64(time.Second))
}

func Example_rttFloor() {
	for _, km := range []float64{1, 100, 1_000, 6_000, 15_000} {
		rtt := rttFloor(km)
		// A fresh HTTPS request needs ~3 round trips before the first byte:
		// TCP handshake, TLS 1.3 handshake, then request and response.
		fmt.Printf("%-9s RTT &gt;= %-6v  new HTTPS request &gt;= %v&#92;n", fmt.Sprintf("%.0f km", km), rtt, 3*rtt)
	}
	// Output:
	// 1 km      RTT &gt;= 10µs    new HTTPS request &gt;= 30µs
	// 100 km    RTT &gt;= 1ms     new HTTPS request &gt;= 3ms
	// 1000 km   RTT &gt;= 10ms    new HTTPS request &gt;= 30ms
	// 6000 km   RTT &gt;= 60ms    new HTTPS request &gt;= 180ms
	// 15000 km  RTT &gt;= 150ms   new HTTPS request &gt;= 450ms
}</code></pre>
<p>So a user 6,000 km from your only region waits at least 180 ms for the first byte of a brand-new HTTPS request, even if your handler takes 0 ms.</p>

<h3>Latency budgets across a call chain</h3>
<p>Behind the first hop, a request fans into other calls. Calls made one after another add up; independent calls made in parallel cost only the slowest one. Give the whole request a budget (a deadline) and pass what's left down the chain, so a deep call doesn't keep working after the user has given up (<a href="#timeouts">Timeouts</a>).</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Two timelines for the same API request with a 300 millisecond budget. Sequential: auth 20 ms, then database 60 ms, then recommendations 120 ms, then 30 ms of own work, finishing at 230 ms, near the budget. Parallel: auth 20 ms, then database and recommendations at the same time, then own work, finishing at 170 ms.">
  <defs><marker id="arr-lat-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="30" class="title">Sequential</text>
  <rect class="box accent" x="100" y="45" width="40" height="28" rx="3"/><text x="120" y="64" text-anchor="middle" class="small">auth</text>
  <rect class="box accent" x="140" y="45" width="120" height="28" rx="3"/><text x="200" y="64" text-anchor="middle">DB 60 ms</text>
  <rect class="box accent" x="260" y="45" width="240" height="28" rx="3"/><text x="380" y="64" text-anchor="middle">recommendations 120 ms</text>
  <rect class="box ok" x="500" y="45" width="60" height="28" rx="3"/><text x="530" y="64" text-anchor="middle" class="small">own work</text>
  <text x="568" y="64" class="small">done at 230 ms</text>

  <text x="20" y="120" class="title">Parallel</text>
  <rect class="box accent" x="100" y="135" width="40" height="28" rx="3"/><text x="120" y="154" text-anchor="middle" class="small">auth</text>
  <rect class="box accent" x="140" y="135" width="120" height="28" rx="3"/><text x="200" y="154" text-anchor="middle">DB 60 ms</text>
  <rect class="box accent" x="140" y="169" width="240" height="28" rx="3"/><text x="260" y="188" text-anchor="middle">recommendations 120 ms</text>
  <rect class="box ok" x="380" y="150" width="60" height="28" rx="3"/><text x="410" y="169" text-anchor="middle" class="small">own work</text>
  <text x="448" y="169" class="small">done at 170 ms</text>

  <path class="line bad dashed" d="M700 20 V215"/>
  <text x="700" y="232" text-anchor="middle" class="small">300 ms budget</text>
  <path class="line" d="M100 215 H690" marker-end="url(#arr-lat-2)"/>
  <text x="100" y="232" class="small">request arrives (0 ms)</text>
</svg>
<figcaption>Hypothetical service. The scale is 2 px per ms. Running independent calls concurrently (for example with <code>errgroup</code>) saves 60 ms; the slowest dependency still sets the floor.</figcaption>
</figure>

<h3>Measuring it honestly</h3>
<ul>
  <li><strong>Client side vs server side.</strong> A server-side timer starts when your handler runs, so it misses the network, TLS, and time spent waiting in the accept queue or load balancer. Only the client sees the full response time. Measure both: the gap between them is network plus queueing.</li>
  <li><strong>Use a monotonic clock.</strong> In Go, <code>time.Now()</code> carries a monotonic reading, and <code>time.Since(start)</code> uses it, so an NTP step of the wall clock can't make a duration negative or huge. Don't subtract Unix timestamps from different machines to time a request: their clocks disagree (<a href="#clock-skew">Clock Skew</a>).</li>
  <li><strong>Break it into phases.</strong> Go's <code>net/http/httptrace</code> fires hooks at DNS start/done, connect start/done, TLS handshake start/done, got connection (with a <code>Reused</code> flag), wrote request and first response byte. That tells you which phase grew. Distributed tracing does the same across services (<a href="#distributed-tracing">Distributed Tracing</a>).</li>
  <li><strong>One number is never enough.</strong> Latency is a distribution. Report percentiles, not the average (<a href="#p99-latency">P99 Latency</a>).</li>
  <li><strong>Coordinated omission.</strong> Gil Tene's name for when the measuring tool unknowingly coordinates with the system it measures and skips the worst samples. Typical case: a load generator that waits for each response before sending the next request. When the server stalls for 2 s, the tool simply stops sending, so it records one slow request instead of the hundreds that real users, arriving at their own pace, would have suffered. Fix: send at a fixed rate and measure from each request's <em>intended</em> send time (P99 Latency covers the correction).</li>
</ul>

<h3>Latency numbers to keep in your head</h3>
<p>These come from the widely shared list "Latency Numbers Every Programmer Should Know", credited to Jeff Dean and originally compiled by Peter Norvig (numbers from about 2012). Hardware has moved since, so treat them as <strong>orders of magnitude</strong>, not specs. What still holds is the ratios.</p>
<table>
  <tr><th>Operation</th><th>Approx. time</th></tr>
  <tr><td>L1 cache reference</td><td>0.5 ns</td></tr>
  <tr><td>Mutex lock/unlock (uncontended)</td><td>25 ns</td></tr>
  <tr><td>Main memory reference</td><td>100 ns</td></tr>
  <tr><td>Compress 1 KB (Zippy/Snappy)</td><td>3 µs</td></tr>
  <tr><td>Send 1 KB over a 1 Gbps network</td><td>10 µs</td></tr>
  <tr><td>Random 4 KB read from SSD</td><td>150 µs</td></tr>
  <tr><td>Read 1 MB sequentially from memory</td><td>250 µs</td></tr>
  <tr><td>Round trip within a datacenter</td><td>500 µs</td></tr>
  <tr><td>Read 1 MB sequentially from SSD</td><td>1 ms</td></tr>
  <tr><td>Disk seek (spinning disk)</td><td>10 ms</td></tr>
  <tr><td>Packet California → Netherlands → California</td><td>150 ms</td></tr>
</table>
<p>The lesson: one network round trip inside a datacenter costs as much as thousands of memory reads. Code that makes 50 sequential calls to Redis "because Redis is fast" spends 25 ms just on the wire.</p>

<h3>How to reduce it</h3>
<table>
  <tr><th>Technique</th><th>What it removes</th><th>Watch out for</th></tr>
  <tr><td>Connection reuse (keep-alive, pooling)</td><td>TCP + TLS handshakes: 2 RTTs per request</td><td>Idle pools too small; bodies not drained (<a href="#connection-pooling">Connection Pooling</a>)</td></tr>
  <tr><td>HTTP/2 multiplexing, HTTP/3</td><td>Extra connections and their handshakes; QUIC saves a handshake RTT</td><td>Server and proxy support (<a href="#http-2-http-3">HTTP/2 &amp; HTTP/3</a>)</td></tr>
  <tr><td>Fewer round trips: batch, pipeline, one query with a JOIN</td><td>N × RTT for N calls (<a href="#n-1-queries">N+1 Queries</a>)</td><td>Bigger single requests</td></tr>
  <tr><td>Parallel calls</td><td>Sum → max of independent calls</td><td>More load downstream at once</td></tr>
  <tr><td>Caching</td><td>The whole call on a hit (<a href="#caching">Caching</a>)</td><td>Staleness, cold cache after deploy</td></tr>
  <tr><td>CDN / edge, regions near users</td><td>Distance: the speed-of-light floor (<a href="#cdn">CDN</a>)</td><td>Cost, data residency, consistency</td></tr>
  <tr><td>Co-location (app and DB in the same zone)</td><td>Cross-zone or cross-region RTT per query</td><td>Less spread across failure domains</td></tr>
  <tr><td>Async work (queue it, reply 202)</td><td>Slow side effects on the user's path (<a href="#message-queues">Message Queues</a>)</td><td>Eventual consistency, a status endpoint</td></tr>
  <tr><td>Lower utilization (more capacity)</td><td>Queueing time</td><td>Cost (<a href="#throughput">Throughput</a>)</td></tr>
</table>

<h2>Example</h2>
<p>A Go client calls an <code>httptest</code> TLS server through a small local proxy that delays every byte by 10 ms in each direction, so the link behaves like a 20 ms RTT. The handler "works" for 5 ms. An <code>httptrace.ClientTrace</code> records when each phase starts and ends.</p>
<pre><code>// phases records when each httptrace hook fired.
type phases struct {
	start, connStart, connDone, tlsStart, tlsDone, wrote, firstByte time.Time

	reused bool
}

func trace(p *phases) *httptrace.ClientTrace {
	return &amp;httptrace.ClientTrace{
		ConnectStart:         func(_, _ string) { p.connStart = time.Now() },
		ConnectDone:          func(_, _ string, _ error) { p.connDone = time.Now() },
		TLSHandshakeStart:    func() { p.tlsStart = time.Now() },
		TLSHandshakeDone:     func(tls.ConnectionState, error) { p.tlsDone = time.Now() },
		GotConn:              func(i httptrace.GotConnInfo) { p.reused = i.Reused },
		WroteRequest:         func(httptrace.WroteRequestInfo) { p.wrote = time.Now() },
		GotFirstResponseByte: func() { p.firstByte = time.Now() },
	}
}

func ms(a, b time.Time) string {
	if a.IsZero() || b.IsZero() {
		return "    -  "
	}
	return fmt.Sprintf("%5.1fms", float64(b.Sub(a).Microseconds())/1000)
}

// (not shown: pipe and linkEmulator, a local TCP proxy that delivers
// every byte 10 ms late in each direction, like a 20 ms RTT link)

func main() {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(5 * time.Millisecond) // service time: the work itself
		io.WriteString(w, "ok")
	}))
	defer srv.Close()
	far := linkEmulator(srv.Listener.Addr().String())

	client := srv.Client()
	tr := client.Transport.(*http.Transport)
	d := net.Dialer{Control: func(_, _ string, _ syscall.RawConn) error {
		time.Sleep(2 * oneWay) // TCP handshake: SYN out, SYN-ACK back = 1 RTT
		return nil
	}}
	tr.DialContext = func(ctx context.Context, network, _ string) (net.Conn, error) {
		return d.DialContext(ctx, network, far) // every byte crosses the "cable"
	}

	fmt.Println("req  reused  connect   tls       wait(TTFB)  total")
	for i := 1; i &lt;= 3; i++ {
		var p phases
		req, _ := http.NewRequest("GET", srv.URL, nil)
		req = req.WithContext(httptrace.WithClientTrace(req.Context(), trace(&amp;p)))
		p.start = time.Now()
		resp, err := client.Do(req)
		if err != nil {
			panic(err)
		}
		io.Copy(io.Discard, resp.Body) // drain, or the connection can't be reused
		resp.Body.Close()
		fmt.Printf("%d    %-6v  %s  %s  %s    %s&#92;n", i, p.reused,
			ms(p.connStart, p.connDone), ms(p.tlsStart, p.tlsDone),
			ms(p.wrote, p.firstByte), ms(p.start, time.Now()))
	}
}</code></pre>
<pre><code>$ go run .     (laptop run, Apple M4 Pro; simulated 20 ms RTT)
req  reused  connect   tls       wait(TTFB)  total
1    false    21.3ms   29.8ms   28.0ms     79.9ms
2    true        -        -     28.1ms     28.3ms
3    true        -        -     28.0ms     28.1ms</code></pre>
<ul>
  <li><strong>Request 1</strong> pays everything: about 20 ms to connect (1 RTT), about 25–30 ms for TLS (1 RTT plus the crypto work), then about 28 ms to the first byte (1 RTT + 5 ms service + scheduling overhead). About 75–80 ms in total for 5 ms of work.</li>
  <li><strong>Requests 2 and 3</strong> report <code>reused=true</code>: no connect and no TLS phase, so they cost one round trip plus the work, about 28 ms. Connection reuse cut the response time by almost two thirds.</li>
  <li>The connection was only reusable because the body was read to EOF and closed. Skip <code>io.Copy(io.Discard, …)</code> or <code>Close</code> and the <code>net/http</code> docs warn the transport may not be able to reuse it; every call then pays the handshakes again.</li>
  <li>Go's default <code>http.Transport</code> keeps at most 2 idle connections per host (<code>DefaultMaxIdleConnsPerHost = 2</code>). A service making 50 concurrent calls to one backend will keep opening and closing connections; raise <code>MaxIdleConnsPerHost</code> to match your concurrency.</li>
</ul>
<p><strong>Real-world scenario (hypothetical).</strong> A checkout API runs in one region; users on another continent see 900 ms p50. Tracing shows the handler takes 60 ms. The rest: the mobile client opens a new connection per call (2 extra RTTs at 140 ms each), and the page makes three API calls in sequence. Reusing one HTTP/2 connection and merging the three calls into one endpoint drops it to about 350 ms. A CDN for static assets and a read-only edge cache for the product catalogue bring the common path to about 200 ms. The Go handler was never changed.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Optimizing code when the time is in the network.</strong> Measure phases first. Shaving 2 ms of CPU off a handler doesn't matter when each request pays 60 ms of handshakes.</li>
  <li><strong>Creating an <code>http.Client</code> (or DB connection) per request.</strong> Each new client means a new connection pool and full handshakes every time. Create clients once and share them; they are safe for concurrent use.</li>
  <li><strong>Timing only on the server.</strong> Handler metrics look great while users wait in a load balancer queue or on a slow TLS handshake. Add client-side or edge measurements.</li>
  <li><strong>Averaging.</strong> A 50 ms mean can hide a 2 s p99. Always look at the distribution (<a href="#p99-latency">P99 Latency</a>, <a href="#tail-latency">Tail Latency</a>).</li>
  <li><strong>Ignoring queueing.</strong> Service time stays flat while response time explodes as utilization nears 100%. Latency problems under load are usually capacity problems (<a href="#throughput">Throughput</a>).</li>
  <li><strong>No deadline propagation.</strong> Without a budget passed down via <code>context</code>, deep calls keep working for a user who left, which adds load and makes the next requests slower too.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Response time = network round trips + queueing time + service time. Find out which one dominates before you change anything.</li>
  <li>Distance sets a floor: about 1 ms of RTT per 100 km of fibre. A new HTTPS connection costs about 3 RTTs before the first byte.</li>
  <li>The cheapest wins are fewer round trips: reuse connections, batch, parallelize independent calls, cache, move data closer.</li>
  <li>Measure from the client with a monotonic clock, split it into phases with <code>httptrace</code> or tracing, and report percentiles.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#throughput">Throughput</a> · <a href="#p99-latency">P99 Latency</a> · <a href="#tail-latency">Tail Latency</a> · <a href="#timeouts">Timeouts</a> · <a href="#tls">TLS</a> · <a href="#cdn">CDN</a></p>
`;
CONTENT["throughput"] = `
<p class="tldr"><strong>TL;DR</strong>: Throughput is how much work a system finishes per unit of time: requests per second, rows per second, jobs per hour. Think of a motorway: throughput is cars per hour past a point, latency is how long one car's trip takes. Adding lanes raises cars per hour without making any car faster, and a jam at one exit sets the pace for everyone behind it.</p>

<h2>The problem it solves</h2>
<p>Capacity questions are throughput questions. "Can we handle the launch?" really means: at the traffic we expect, does every stage finish work at least as fast as it arrives, <em>while keeping latency acceptable</em>? If arrivals outpace completions even slightly, the queue grows without limit and latency grows with it.</p>
<p>Throughput and <a href="#latency">latency</a> are linked but not the same thing. A batch job can have great throughput and terrible latency (a million rows an hour, each waiting 30 minutes). A single-threaded service can answer in 2 ms and still fall over at 600 req/s. You need both numbers, measured together.</p>

<h2>How it works</h2>
<h3>Units: say what you count</h3>
<ul>
  <li><strong>Requests (or operations) per second</strong>: API servers, databases (queries/s, transactions/s).</li>
  <li><strong>Bytes per second</strong>: networks, disks, object storage. A 1 Gbps link is about 125 MB/s before protocol overhead.</li>
  <li><strong>Jobs or messages per second</strong>: queues, batch pipelines. One job may be one row or one million.</li>
</ul>
<p>"Throughput" without the unit, the payload size and the latency it was measured at is not a useful number.</p>

<h3>Little's Law</h3>
<p>For any stable system (work arrives no faster, on average, than it can be finished), John Little proved in 1961 that, averaged over a long period:</p>
<p style="text-align:center"><strong>L = λ × W</strong></p>
<ul>
  <li><strong>L</strong>: average number of items in the system (in flight: waiting plus being served).</li>
  <li><strong>λ</strong> (lambda): average arrival rate, which in a stable system equals throughput.</li>
  <li><strong>W</strong>: average time an item spends in the system (its response time).</li>
</ul>
<p>It holds whatever the arrival pattern or service time distribution. Rearranged, it is the most useful capacity formula you have: <strong>throughput = concurrency ÷ latency</strong>.</p>
<p><strong>Worked example.</strong> A service gets 2,000 req/s and each request takes 50 ms on average. Then on average 2,000 × 0.05 = <strong>100 requests are in flight</strong>. If each in-flight request holds a database connection for the whole 50 ms, a pool of 20 connections caps you at 20 ÷ 0.05 = 400 req/s, and the other requests queue for a connection (<a href="#connection-pooling">Connection Pooling</a>). If you can only run 64 goroutines doing that work, the ceiling is 64 ÷ 0.05 = 1,280 req/s. If latency doubles to 100 ms because a dependency slowed down, the same 64 slots now give only 640 req/s: <strong>slower dependencies cut your throughput</strong>, even though your own code did not change.</p>

<h3>The slowest stage sets the pace</h3>
<p>A request crosses several stages, and each has a maximum rate. End-to-end throughput can't exceed the smallest one, the <strong>bottleneck</strong>. Making any other stage faster changes nothing.</p>
<figure class="diagram">
<svg viewBox="0 30 780 166" role="img" aria-label="A request pipeline with four stages and their maximum rates. Load balancer 20,000 requests per second. API pods 3,000 requests per second. Database pool, 20 connections at 5 ms per query is 4,000 queries per second, and each request makes 2 queries, so 2,000 requests per second: the bottleneck. Cache 50,000 per second. End-to-end throughput is at most 2,000 requests per second.">
  <defs><marker id="arr-thru-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="50" width="140" height="56" rx="8"/><text x="90" y="74" text-anchor="middle">load balancer</text><text x="90" y="94" text-anchor="middle" class="small">20,000 req/s</text>
  <rect class="box" x="210" y="50" width="140" height="56" rx="8"/><text x="280" y="74" text-anchor="middle">API pods</text><text x="280" y="94" text-anchor="middle" class="small">3,000 req/s</text>
  <rect class="box bad" x="400" y="50" width="170" height="56" rx="8"/><text x="485" y="74" text-anchor="middle">DB pool (bottleneck)</text><text x="485" y="94" text-anchor="middle" class="small">2,000 req/s</text>
  <rect class="box muted" x="620" y="50" width="140" height="56" rx="8"/><text x="690" y="74" text-anchor="middle">cache</text><text x="690" y="94" text-anchor="middle" class="small">50,000 req/s</text>
  <path class="line" d="M160 78 H206" marker-end="url(#arr-thru-1)"/>
  <path class="line" d="M350 78 H396" marker-end="url(#arr-thru-1)"/>
  <path class="line dashed" d="M570 78 H616" marker-end="url(#arr-thru-1)"/>
  <text x="485" y="132" text-anchor="middle" class="small">20 conns ÷ 5 ms per query = 4,000 queries/s</text>
  <text x="485" y="148" text-anchor="middle" class="small">÷ 2 queries per request = 2,000 req/s</text>
  <text x="390" y="184" text-anchor="middle" class="title">End-to-end throughput ≤ min(20,000, 3,000, 2,000) = 2,000 req/s</text>
</svg>
<figcaption>Hypothetical numbers. Adding API pods (<a href="#horizontal-scaling">horizontal scaling</a>) does nothing here: it only queues more requests in front of the database pool. Find the bottleneck first, then widen <em>that</em>.</figcaption>
</figure>

<h3>The throughput–latency curve</h3>
<p>Push more load into a system and it goes through three regions. At low load, throughput rises one-for-one with offered load and latency is flat (just service time). Near capacity, throughput flattens and latency rises steeply, because requests now wait in queues. Past capacity, throughput can actually <em>fall</em>: requests time out after using resources, clients retry and add more load, and the system spends its time on work nobody will use.</p>
<figure class="diagram">
<svg viewBox="0 0 780 270" role="img" aria-label="Two charts. Left: throughput rises linearly with offered load up to 100 percent of capacity, then plateaus; past that, a dashed curve shows collapse from timeouts, retries and thrashing. Right: response time in multiples of service time against utilization, from the M/M/1 queue formula one over one minus rho. It is flat at first, 2 times at 50 percent, 5 times at 80 percent, and 20 times at 95 percent.">
  <defs><marker id="arr-thru-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M60 230 V45" marker-end="url(#arr-thru-2)"/>
  <path class="line" d="M60 230 H365" marker-end="url(#arr-thru-2)"/>
  <text x="66" y="54" class="small">throughput</text>
  <text x="360" y="262" text-anchor="end" class="small">offered load (% of capacity)</text>
  <path class="line ok" d="M60 230 L253.333 88.3333 H350"/>
  <path class="line bad dashed" d="M263 88.3333 C292 88.3333 311.333 130.833 346.133 180.417"/>
  <path class="line dashed" d="M60 88.3333 H253.333" style="stroke: var(--line)"/>
  <text x="54" y="92.3333" text-anchor="end" class="small">max</text>
  <text x="114.133" y="142.167" text-anchor="middle" class="small">grows with load</text>
  <text x="301.667" y="80.3333" text-anchor="middle" class="small">plateau</text>
  <text x="268.8" y="179" text-anchor="middle" class="small">collapse: timeouts,</text>
  <text x="268.8" y="193" text-anchor="middle" class="small">retries, thrashing</text>
  <text x="60" y="246" text-anchor="middle" class="small">0</text>
  <text x="156.667" y="246" text-anchor="middle" class="small">50</text>
  <text x="253.333" y="246" text-anchor="middle" class="small">100</text>
  <text x="350" y="246" text-anchor="middle" class="small">150</text>
  <text x="205" y="24" text-anchor="middle" class="title">Throughput vs offered load</text>
  <path class="line" d="M450 230 V45" marker-end="url(#arr-thru-2)"/>
  <path class="line" d="M450 230 H755" marker-end="url(#arr-thru-2)"/>
  <text x="456" y="54" class="small">response time (× service time)</text>
  <text x="750" y="262" text-anchor="end" class="small">utilization ρ</text>
  <path class="line accent" d="M450.0 221.5 L452.9 221.4 L455.8 221.3 L458.7 221.2 L461.6 221.1 L464.5 221.1 L467.4 221.0 L470.3 220.9 L473.2 220.8 L476.1 220.7 L479.0 220.6 L481.9 220.4 L484.8 220.3 L487.7 220.2 L490.6 220.1 L493.5 220.0 L496.4 219.9 L499.3 219.8 L502.2 219.6 L505.1 219.5 L508.0 219.4 L510.9 219.2 L513.8 219.1 L516.7 219.0 L519.6 218.8 L522.5 218.7 L525.4 218.5 L528.3 218.4 L531.2 218.2 L534.1 218.0 L537.0 217.9 L539.9 217.7 L542.8 217.5 L545.7 217.3 L548.6 217.1 L551.5 216.9 L554.4 216.7 L557.3 216.5 L560.2 216.3 L563.1 216.1 L566.0 215.8 L568.9 215.6 L571.8 215.3 L574.7 215.1 L577.6 214.8 L580.5 214.5 L583.4 214.3 L586.3 214.0 L589.2 213.7 L592.1 213.3 L595.0 213.0 L597.9 212.7 L600.8 212.3 L603.7 211.9 L606.6 211.5 L609.5 211.1 L612.4 210.7 L615.3 210.2 L618.2 209.8 L621.1 209.3 L624.0 208.8 L626.9 208.2 L629.8 207.6 L632.7 207.0 L635.6 206.4 L638.5 205.7 L641.4 205.0 L644.3 204.2 L647.2 203.4 L650.1 202.6 L653.0 201.7 L655.9 200.7 L658.8 199.6 L661.7 198.5 L664.6 197.3 L667.5 196.0 L670.4 194.6 L673.3 193.0 L676.2 191.4 L679.1 189.5 L682.0 187.5 L684.9 185.3 L687.8 182.8 L690.7 180.0 L693.6 176.9 L696.5 173.3 L699.4 169.3 L702.3 164.6 L705.2 159.2 L708.1 152.7 L711.0 145.0 L713.9 135.6 L716.8 123.7 L719.7 108.6 L722.6 88.3 L725.5 60.0"/>
  <text x="444" y="225.5" text-anchor="end" class="small">1×</text>
  <text x="444" y="191.5" text-anchor="end" class="small">5×</text>
  <text x="444" y="149" text-anchor="end" class="small">10×</text>
  <text x="444" y="64" text-anchor="end" class="small">20×</text>
  <text x="450" y="246" text-anchor="middle" class="small">0</text>
  <text x="595" y="246" text-anchor="middle" class="small">0.5</text>
  <text x="682" y="246" text-anchor="middle" class="small">0.8</text>
  <text x="740" y="246" text-anchor="middle" class="small">1</text>
  <path class="line dashed" d="M682 230 V187.5" style="stroke: var(--line)"/>
  <text x="674" y="183.5" text-anchor="end" class="small">knee: 80% busy = 5×</text>
  <text x="717.5" y="70" text-anchor="end" class="small">95% = 20×</text>
  <text x="595" y="24" text-anchor="middle" class="title">Response time vs utilization</text>
</svg>
<figcaption>Left: shape only (the collapse is illustrative). Right: computed from the M/M/1 formula W = S ÷ (1 − ρ). Real systems differ in detail, but the knee is always there.</figcaption>
</figure>
<p>The right-hand chart is the classic single-server queue (M/M/1: random arrivals, random service times, one server). With utilization ρ = arrival rate ÷ capacity and average service time S, queueing theory gives an average time waiting in queue of <strong>S × ρ / (1 − ρ)</strong>, so an average response time of <strong>S / (1 − ρ)</strong>:</p>
<table>
  <tr><th>Utilization ρ</th><th>50%</th><th>80%</th><th>90%</th><th>95%</th><th>99%</th></tr>
  <tr><td>Response time (× service time)</td><td>2×</td><td>5×</td><td>10×</td><td>20×</td><td>100×</td></tr>
</table>
<p>This is why "the CPU is only at 85%" is not reassuring, and why capacity plans target 50–70% utilization at peak rather than 95%. Going from 90% to 95% busy doubles the wait. Servers with many workers (M/M/c) stay flat longer and then bend more sharply, but the shape is the same.</p>

<h3>Levers</h3>
<table>
  <tr><th>Lever</th><th>How it helps throughput</th><th>Cost in latency (and other costs)</th></tr>
  <tr><td><strong>More concurrency</strong> (workers, goroutines, pods)</td><td>More items served at once, up to the bottleneck (Little's Law)</td><td>None until contention; past the bottleneck it only grows queues</td></tr>
  <tr><td><strong>Concurrency limit</strong> (semaphore, bounded pool)</td><td>Keeps the system at its best point instead of thrashing</td><td>Excess requests wait or get rejected fast (<a href="#backpressure">Backpressure</a>, <a href="#rate-limiting">Rate Limiting</a>)</td></tr>
  <tr><td><strong>Batching</strong></td><td>Pays the fixed cost (round trip, commit, syscall) once per batch</td><td>Each item waits for the batch to fill or a timer; bigger calls take longer</td></tr>
  <tr><td><strong>Pipelining</strong></td><td>Sends the next request before the previous reply arrives; hides round trips</td><td>Small; ordering and error handling get harder</td></tr>
  <tr><td><strong>Connection pooling</strong></td><td>Removes handshakes from each request</td><td>A too-small pool becomes the bottleneck (<a href="#connection-pooling">Connection Pooling</a>)</td></tr>
  <tr><td><strong>Async queue</strong></td><td>Accepts bursts at intake speed; workers drain at their own rate</td><td>Work completes later; queue can grow without bound (<a href="#message-queues">Message Queues</a>)</td></tr>
  <tr><td><strong>Caching</strong></td><td>Hits skip the slow stage entirely, freeing the bottleneck</td><td>Usually lowers latency too; staleness (<a href="#caching">Caching</a>)</td></tr>
  <tr><td><strong>Less work per item</strong> (better query, fewer allocations)</td><td>Lower service time raises capacity at the same concurrency</td><td>None; usually the best lever, if you can find it</td></tr>
</table>

<h3>Measuring throughput</h3>
<ul>
  <li><strong>Micro-benchmarks</strong> with <code>testing.B</code>. Since Go 1.24, write the loop as <code>for b.Loop() { … }</code>: it runs the body enough times and excludes setup before the loop from the timing. <code>-benchmem</code> adds bytes and allocations per operation, and <code>b.ReportMetric</code> lets you report a custom rate such as rows/s. A benchmark tells you the cost of one operation, not how the whole service behaves under load.</li>
  <li><strong>Load tests</strong> drive the real service with tools such as hey, wrk, k6 or vegeta. Know which model your tool uses. In a <strong>closed model</strong> a fixed number of virtual users each send the next request only after the previous one finishes (k6: "the next iteration doesn't start until the previous one finishes"), so a slow server automatically receives less load. In an <strong>open model</strong> requests arrive at a set rate whatever the response times (k6's arrival-rate executors), like real users on the internet. Closed-model tests hide overload and suffer from coordinated omission (<a href="#p99-latency">P99 Latency</a>).</li>
  <li><strong>Report throughput with latency.</strong> "4,000 req/s" means nothing alone. Report "4,000 req/s at p99 &lt; 150 ms, 0.1% errors", and the highest rate that still meets your <a href="#slos">SLO</a>. That is your usable capacity.</li>
</ul>

<h2>Example</h2>
<p><strong>1. Find the plateau.</strong> A service with 8 workers, each request taking 10 ms of (simulated) work. Its theoretical capacity is 8 ÷ 10 ms = 800 req/s. A closed-loop load test runs 1, 2, 4 … 64 clients for one second each and checks Little's Law on the measured numbers.</p>
<pre><code>const (
	workers     = 8                     // concurrency limit of the service
	serviceTime = 10 * time.Millisecond // work per request
	runFor      = time.Second
)

// pool is the service: a fixed set of workers pulling from one queue.
// Its capacity is workers / serviceTime = 8 / 10 ms = 800 req/s.
func pool(jobs &lt;-chan chan struct{}) {
	for range workers {
		go func() {
			for done := range jobs {
				time.Sleep(serviceTime)
				close(done)
			}
		}()
	}
}

// load runs a closed-loop test: &#96;clients&#96; callers, each sends the next
// request as soon as the previous one returns.
func load(jobs chan&lt;- chan struct{}, clients int) (tput float64, avg, p99 time.Duration) {
	var (
		mu   sync.Mutex
		lats []time.Duration
		wg   sync.WaitGroup
	)
	deadline := time.Now().Add(runFor)
	start := time.Now()
	for range clients {
		wg.Go(func() {
			for time.Now().Before(deadline) {
				t := time.Now()
				done := make(chan struct{})
				jobs &lt;- done
				&lt;-done
				d := time.Since(t) // monotonic clock: safe against wall-clock jumps
				mu.Lock()
				lats = append(lats, d)
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	elapsed := time.Since(start)
	slices.Sort(lats)
	var sum time.Duration
	for _, l := range lats {
		sum += l
	}
	return float64(len(lats)) / elapsed.Seconds(),
		sum / time.Duration(len(lats)), lats[len(lats)*99/100]
}</code></pre>
<pre><code>func main() {
	jobs := make(chan chan struct{}, 1024)
	pool(jobs)
	fmt.Println("clients  throughput  avg latency  p99 latency  Little: λ×W")
	for _, c := range []int{1, 2, 4, 8, 16, 32, 64} {
		tput, avg, p99 := load(jobs, c)
		fmt.Printf("%7d  %6.0f/s   %8.1fms   %8.1fms   %6.1f&#92;n", c, tput,
			ms(avg), ms(p99), tput*avg.Seconds())
	}
}

func ms(d time.Duration) float64 { return float64(d.Microseconds()) / 1000 }</code></pre>
<pre><code>$ go run .     (laptop run, Apple M4 Pro; 1 s per row)
clients  throughput  avg latency  p99 latency  Little: λ×W
      1      92/s       10.9ms       11.6ms      1.0
      2     183/s       10.9ms       13.4ms      2.0
      4     362/s       11.0ms       17.6ms      4.0
      8     733/s       10.9ms       11.3ms      8.0
     16     738/s       21.6ms       22.7ms     15.9
     32     736/s       42.8ms       44.6ms     31.5
     64     734/s       84.1ms       88.7ms     61.7</code></pre>
<ul>
  <li><strong>1 to 8 clients</strong>: throughput doubles with clients and latency stays at the service time. Every client finds a free worker.</li>
  <li><strong>8 clients onward</strong>: throughput is stuck at about 735 req/s. Extra clients just wait in the queue: latency doubles each time clients double (22, 43, 84 ms). That is the knee. (The plateau is below 800 because <code>time.Sleep(10ms)</code> really takes about 10.9 ms on this laptop: 8 ÷ 10.9 ms ≈ 734.)</li>
  <li><strong>Little's Law checks out</strong>: throughput × average latency comes back as roughly the number of clients, which in a closed loop is the number of requests in flight (L). The small gap at high concurrency is the time each client spends between requests and the drain at the end of each run.</li>
  <li>The p99 column climbs with the average because the queue grows with clients. In an open-model test, arriving above 735 req/s would make it grow without limit.</li>
</ul>

<p><strong>2. Batching.</strong> A simulated database insert costs a fixed 2 ms per call (round trip and commit) plus 20 µs per row. The benchmark reports rows per second for batch sizes 1, 10 and 100.</p>
<pre><code>// insert simulates one database round trip: a fixed 2 ms per call
// (network + commit) plus 20 µs per row written.
func insert(rows []int) {
	time.Sleep(2*time.Millisecond + time.Duration(len(rows))*20*time.Microsecond)
}

func BenchmarkInsert(b *testing.B) {
	for _, size := range []int{1, 10, 100} {
		b.Run(fmt.Sprintf("batch=%d", size), func(b *testing.B) {
			rows := make([]int, size)
			for b.Loop() {
				insert(rows)
			}
			b.ReportMetric(float64(b.N*size)/b.Elapsed().Seconds(), "rows/s")
		})
	}
}</code></pre>
<pre><code>$ go test -run '^$' -bench Insert -benchmem
cpu: Apple M4 Pro
BenchmarkInsert/batch=1-12               531    2287655 ns/op        437.1 rows/s        0 B/op        0 allocs/op
BenchmarkInsert/batch=10-12              450    2544850 ns/op       3930 rows/s        0 B/op        0 allocs/op
BenchmarkInsert/batch=100-12             264    4487277 ns/op      22285 rows/s        0 B/op        0 allocs/op</code></pre>
<p>Laptop numbers. Batches of 100 move about 50× more rows per second than single inserts (22,285 vs 437 rows/s), because the 2 ms fixed cost is paid once per 100 rows. The price is in the ns/op column: each call takes 4.5 ms instead of 2.3 ms, and in a real system a row may also wait for its batch to fill. So batchers flush on <em>size or time</em>, whichever comes first (for example 100 rows or 10 ms).</p>

<p><strong>Real-world scenario (hypothetical).</strong> At 09:00 an order API's traffic jumps from 400 to 2,400 req/s. Each request holds a database connection for about 8 ms, and the pool has 20 connections per pod across 6 pods: 120 ÷ 0.008 = 15,000 req/s of pool capacity, so that's fine. But each request also makes a 40 ms call to a pricing service through an <code>http.Client</code> left at the default 2 idle connections per host. New connections pile up, pricing latency climbs to 200 ms, and by Little's Law in-flight requests jump from 2,400 × 0.05 = 120 to 2,400 × 0.21 ≈ 500. The pods hit their worker limits and the API plateaus at about 1,700 req/s while p99 heads past 2 s. Raising <code>MaxIdleConnsPerHost</code> and caching prices for 30 s brings pricing back to 40 ms and the plateau above 4,000 req/s without adding a pod.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Scaling the wrong stage.</strong> More API pods in front of a saturated database just add queueing and connection pressure. Find the stage with the highest utilization first.</li>
  <li><strong>Running at 90%+ utilization.</strong> It looks efficient on a dashboard, but queueing makes latency several times the service time and leaves no room for spikes. Plan for headroom.</li>
  <li><strong>Unbounded queues and goroutines.</strong> Accepting everything doesn't raise throughput past the bottleneck; it only turns overload into memory growth and timeouts. Bound the work in flight and push back (<a href="#backpressure">Backpressure</a>).</li>
  <li><strong>Quoting throughput without latency.</strong> Any system can post a big req/s number if nobody checks how long requests took or how many failed. Always report the pair, plus errors.</li>
  <li><strong>Closed-loop load tests.</strong> They slow down when the server slows down, so they never show overload. Use an open, fixed-rate model to find the real breaking point.</li>
  <li><strong>Batching on the latency-critical path without a timer.</strong> A batch that waits to fill at low traffic adds unbounded delay. Flush on size or time.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Throughput is completed work per unit time; always state the unit and the latency it was measured at.</li>
  <li>Little's Law, L = λW: throughput = concurrency ÷ latency. Slower dependencies cut throughput, and in-flight work tells you pool and worker sizes.</li>
  <li>The slowest stage sets the pace, and latency explodes as utilization nears 100% (S ÷ (1 − ρ)). Keep headroom.</li>
  <li>Levers: bounded concurrency, batching, pipelining, pooling, async queues, caching, less work per item. Each trades a little latency or complexity for capacity.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#latency">Latency</a> · <a href="#p99-latency">P99 Latency</a> · <a href="#backpressure">Backpressure</a> · <a href="#connection-pooling">Connection Pooling</a> · <a href="#message-queues">Message Queues</a> · <a href="#horizontal-scaling">Horizontal Scaling</a></p>
`;
CONTENT["p99-latency"] = `
<p class="tldr"><strong>TL;DR</strong>: A percentile says "this fraction of requests were at least this fast". p99 = 120 ms means 99 out of 100 requests finished within 120 ms and 1 in 100 took longer. The mean hides that slow 1%; the p99 is where it shows. Like judging a commute: "usually 20 minutes" is the p50, "I must leave 45 minutes early to never be late" is the p99.</p>

<h2>The problem it solves</h2>
<p>Latency is not one number. In any real service most requests are fast and a few are very slow: a garbage-collection pause, a cache miss, a lock wait, a retry. The distribution has a long right tail. If you summarize it with the <strong>mean</strong>, two things go wrong:</p>
<ul>
  <li>The mean <strong>describes nobody</strong>. In the example below the mean is 26 ms, but 90% of requests took under 23 ms and the slowest 1% took over 600 ms. No real user had a 26 ms experience.</li>
  <li>The mean <strong>moves too little</strong>. If 1% of requests go from 600 ms to 3 s, the mean rises by about 24 ms. That looks like noise on a dashboard; for those users the page is broken.</li>
</ul>
<p>And one page load makes many requests, so most users meet the p99 often (<a href="#tail-latency">Tail Latency</a> does the maths). Percentiles let you see, alert on and set targets for that tail.</p>

<h2>How it works</h2>
<p>Sort all latencies from fastest to slowest. The <strong>p-th percentile</strong> is the value p% of the way along. With 10,000 samples, p50 (the median) is the 5,000th, p99 the 9,900th, p99.9 the 9,990th, and max the last one: noisy, but the only number that shows the worst.</p>
<ul>
  <li><strong>p50</strong>: the typical request.</li>
  <li><strong>p90 / p95</strong>: the "slow but normal" requests.</li>
  <li><strong>p99</strong>: 1 in 100. Usually where the second mode (GC, cache misses, queueing) appears.</li>
  <li><strong>p99.9 and max</strong>: the outliers. With only 1,000 requests in a window, p99.9 <em>is</em> the max.</li>
</ul>
<figure class="diagram">
<svg viewBox="0 0 780 260" role="img" aria-label="Histogram of 10,000 request latencies on a log time axis. Almost all requests fall between 7.5 and 50 ms, with the peak at 10 to 15 ms. A separate cluster of about 140 slow requests sits between 300 ms and 1.5 s. The median is 12 ms and the mean is 26 ms, both in the fast hump. The p99 is 625 ms and the p99.9 is 1.4 s, both in the slow cluster.">
  <defs><marker id="arr-p99-0" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box ok" x="107" y="89" width="31" height="131"/><text x="122" y="83" text-anchor="middle" class="small">2,749</text><rect class="box ok" x="140" y="83" width="44" height="137"/><text x="162" y="77" text-anchor="middle" class="small">4,078</text><rect class="box ok" x="186" y="97" width="31" height="123"/><text x="201" y="91" text-anchor="middle" class="small">1,705</text><rect class="box ok" x="218" y="105" width="44" height="115"/><text x="240" y="99" text-anchor="middle" class="small">1,082</text><rect class="box ok" x="264" y="130" width="56" height="90"/><text x="292" y="124" text-anchor="middle" class="small">232</text><rect class="box ok" x="322" y="180" width="44" height="40"/><text x="344" y="174" text-anchor="middle" class="small">11</text><rect class="box bad" x="526" y="167" width="56" height="53"/><text x="554" y="161" text-anchor="middle" class="small">25</text><rect class="box bad" x="584" y="161" width="44" height="59"/><text x="606" y="155" text-anchor="middle" class="small">36</text><rect class="box bad" x="630" y="161" width="31" height="59"/><text x="645" y="155" text-anchor="middle" class="small">36</text><rect class="box bad" x="662" y="157" width="44" height="63"/><text x="684" y="151" text-anchor="middle" class="small">46</text>
  <path class="line" d="M60 220 H740"/>
  <path class="line" d="M60 220 V225"/><text x="60" y="239" text-anchor="middle" class="small">5</text><path class="line" d="M139 220 V225"/><text x="139" y="239" text-anchor="middle" class="small">10</text><path class="line" d="M217 220 V225"/><text x="217" y="239" text-anchor="middle" class="small">20</text><path class="line" d="M321 220 V225"/><text x="321" y="239" text-anchor="middle" class="small">50</text><path class="line" d="M400 220 V225"/><text x="400" y="239" text-anchor="middle" class="small">100</text><path class="line" d="M479 220 V225"/><text x="479" y="239" text-anchor="middle" class="small">200</text><path class="line" d="M583 220 V225"/><text x="583" y="239" text-anchor="middle" class="small">500</text><path class="line" d="M661 220 V225"/><text x="661" y="239" text-anchor="middle" class="small">1 s</text><path class="line" d="M740 220 V225"/><text x="740" y="239" text-anchor="middle" class="small">2 s</text>
  <path class="line ok" d="M161 34 V63" marker-end="url(#arr-p99-0)"/><text x="161" y="28" text-anchor="middle" class="small">p50 12 ms</text><path class="line accent" d="M247 52 V85" marker-end="url(#arr-p99-0)"/><text x="247" y="46" text-anchor="middle" class="small">mean 26 ms</text><path class="line bad" d="M608 34 V141" marker-end="url(#arr-p99-0)"/><text x="608" y="28" text-anchor="middle" class="small">p99 625 ms</text><path class="line bad" d="M700 52 V137" marker-end="url(#arr-p99-0)"/><text x="700" y="46" text-anchor="middle" class="small">p99.9 1.4 s</text>
  <text x="740" y="254" text-anchor="end" class="small">latency (ms, log scale)</text>
  <text x="60" y="254" class="small">bar height: request count, log scale</text>
</svg>
<figcaption>The 10,000 samples from the Go example below. The fast hump holds 98.6% of requests; the slow cluster (red) is only 143 requests, but it owns the p99 and everything above it. The mean (26 ms) sits in a gap where almost nobody is: it is slower than 90% of requests and 24× faster than the p99.</figcaption>
</figure>

<h3>Computing percentiles in practice</h3>
<p>Sorting every sample is exact but stores everything. Production systems summarize instead:</p>
<ul>
  <li><strong>Histograms with fixed buckets</strong> (Prometheus "classic" histograms). Each bucket counts observations at or under a bound (<code>le</code>, "less than or equal"). Recording is just incrementing a counter. A percentile is estimated later: <code>histogram_quantile</code> finds the bucket that holds the target rank and <strong>interpolates linearly</strong> inside it. The error is bounded by the width of that bucket.</li>
  <li><strong>Native histograms</strong> (Prometheus). Exponential buckets from a resolution setting, stored as one series. Per the Prometheus docs they became a stable (but opt-in) feature in v3.8, enabled with the <code>scrape_native_histograms</code> setting, and the docs recommend them over classic histograms and summaries where your client library supports them (Go and Java do, via the protobuf format).</li>
  <li><strong>HDR Histogram</strong> (Gil Tene). Bucket width grows with the value, so the <em>relative</em> error is fixed (e.g. 3 significant digits from 1 µs to an hour). HDR histograms merge exactly. Common in load testers.</li>
  <li><strong>Summaries</strong> (Prometheus) compute quantiles inside each process over a sliding window. They are accurate for that one process, but cannot be aggregated across processes.</li>
</ul>
<p>For a dashboard across many pods, the query is always "add up the buckets first, then compute the quantile":</p>
<pre><code># p99 across every pod, per route, over the last 5 minutes (classic histogram)
histogram_quantile(0.99,
  sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))

# WRONG: averaging precomputed quantiles from summaries
avg(http_request_duration_seconds{quantile="0.99"})</code></pre>

<h3>You can't average percentiles</h3>
<p>A percentile is a position in a sorted list. Two lists' 99th positions don't combine into the 99th position of the merged list. The Prometheus docs say averaging quantiles "yields statistically nonsensical values". What <em>does</em> combine is counts: bucket counts add up across hosts, across time windows and across routes. So ship histograms, merge them, and compute the percentile once, at the end.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Four hosts in the middle. Host A has 2,000 requests and a p99 of 1.29 s; hosts B, C and D have 20,000 requests each and a p99 of about 36 to 37 ms. To the left, averaging the four p99 values gives 350 ms, which is wrong. To the right, merging the four histograms bucket by bucket and computing the p99 once gives 37.8 ms, which matches the p99 of all raw samples.">
  <defs><marker id="arr-p99-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box bad" x="315" y="34" width="150" height="48" rx="8"/><text x="390" y="54" text-anchor="middle">host A · 2,000 req</text><text x="390" y="72" text-anchor="middle" class="small">p99 1.29 s</text>
  <path class="line bad" d="M315 58 L274 129" marker-end="url(#arr-p99-1)"/>
  <path class="line ok" d="M465 58 L506 129" marker-end="url(#arr-p99-1)"/>
  <rect class="box" x="315" y="96" width="150" height="48" rx="8"/><text x="390" y="116" text-anchor="middle">host B · 20,000 req</text><text x="390" y="134" text-anchor="middle" class="small">p99 35.8 ms</text>
  <path class="line bad" d="M315 120 L274 143" marker-end="url(#arr-p99-1)"/>
  <path class="line ok" d="M465 120 L506 143" marker-end="url(#arr-p99-1)"/>
  <rect class="box" x="315" y="158" width="150" height="48" rx="8"/><text x="390" y="178" text-anchor="middle">host C · 20,000 req</text><text x="390" y="196" text-anchor="middle" class="small">p99 37.0 ms</text>
  <path class="line bad" d="M315 182 L274 157" marker-end="url(#arr-p99-1)"/>
  <path class="line ok" d="M465 182 L506 157" marker-end="url(#arr-p99-1)"/>
  <rect class="box" x="315" y="220" width="150" height="48" rx="8"/><text x="390" y="240" text-anchor="middle">host D · 20,000 req</text><text x="390" y="258" text-anchor="middle" class="small">p99 37.0 ms</text>
  <path class="line bad" d="M315 244 L274 171" marker-end="url(#arr-p99-1)"/>
  <path class="line ok" d="M465 244 L506 171" marker-end="url(#arr-p99-1)"/>
  <text x="390" y="22" text-anchor="middle" class="title">per-host data</text>
  <text x="145" y="72" text-anchor="middle" class="small">ship p99s, then average</text>
  <rect class="box bad" x="16" y="100" width="256" height="100" rx="8"/>
  <text x="144" y="128" text-anchor="middle" class="title">avg(p99) = 350 ms</text>
  <text x="144" y="152" text-anchor="middle" class="small">wrong: a 2,000-request host</text>
  <text x="144" y="168" text-anchor="middle" class="small">counts as much as a 20,000 one</text>
  <text x="635" y="72" text-anchor="middle" class="small">ship histograms, sum buckets</text>
  <rect class="box ok" x="508" y="100" width="256" height="100" rx="8"/>
  <text x="636" y="128" text-anchor="middle" class="title">merged p99 = 37.8 ms</text>
  <text x="636" y="152" text-anchor="middle" class="small">right: equals the p99 of all</text>
  <text x="636" y="168" text-anchor="middle" class="small">62,000 raw samples</text>
  <text x="636" y="184" text-anchor="middle" class="small">(HDR Merge, or sum by (le) in PromQL)</text>
</svg>
<figcaption>Real numbers from the second Go example. A percentile is not additive: you can merge the <em>counts</em> behind it, never the percentile itself. Here averaging overstates the tail by 9×; with other traffic mixes it understates it just as easily.</figcaption>
</figure>

<h3>Coordinated omission</h3>
<p>A classic load tester sends a request, waits for the response, then sends the next one. If the server freezes for 3 s, the tester freezes with it: it records one 3 s sample and then carries on, as if no one else had wanted the server during those 3 s. Gil Tene named this <strong>coordinated omission</strong>: the load generator coordinates with the server and skips measuring the slow periods. His wrk2 README shows a run with a single 1.4 s stall where the naive p99 is about 6 ms and the corrected p99 is about 1.27 s.</p>
<p>Two fixes: generate load at a <strong>constant rate</strong> (an open model) and measure each request from when it <em>should</em> have been sent; or, if you only have closed-loop data at a known interval, let HDR Histogram <strong>back-fill</strong> the missing samples (<code>RecordCorrectedValue</code>). The library's docs warn that the correction only works for values recorded at an expected interval, not for ad-hoc request latencies.</p>
<figure class="diagram">
<svg viewBox="0 0 780 270" role="img" aria-label="Timeline from 27 to 36 seconds. The server stalls from 30 to 33 seconds. Top lane, closed-loop tester: it sends steadily, then one request waits the whole 3 seconds, and no other requests are sent during the stall, so only one slow sample is recorded. Bottom lane, open-loop tester: requests keep arriving every 10 ms during the stall, all of them wait, so about 300 slow samples are recorded.">
  <defs><marker id="arr-p99-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box bad" x="348" y="40" width="198" height="186" rx="4"/>
  <text x="447" y="32" text-anchor="middle" class="title">server stalled 30 s → 33 s</text>
  <text x="20" y="82" class="small">closed loop</text><path class="line" d="M150 78 H760" style="stroke: var(--line)"/>
  <path class="line ok" d="M150 70 V86"/><path class="line ok" d="M183 70 V86"/><path class="line ok" d="M216 70 V86"/><path class="line ok" d="M249 70 V86"/><path class="line ok" d="M282 70 V86"/><path class="line ok" d="M315 70 V86"/><path class="line ok" d="M546 70 V86"/><path class="line ok" d="M579 70 V86"/><path class="line ok" d="M612 70 V86"/><path class="line ok" d="M645 70 V86"/><path class="line ok" d="M678 70 V86"/><path class="line ok" d="M711 70 V86"/><path class="line ok" d="M744 70 V86"/>
  <path class="line bad" d="M348 104 H542" marker-end="url(#arr-p99-2)"/>
  <text x="447" y="120" text-anchor="middle" class="small">one request waits 3 s</text>
  <text x="447" y="134" text-anchor="middle" class="small">nothing else is sent</text>
  <text x="447" y="148" text-anchor="middle" class="small">→ 1 slow sample of 5,701</text>
  <text x="20" y="182" class="small">open loop</text><path class="line" d="M150 178 H760" style="stroke: var(--line)"/>
  <path class="line ok" d="M150 170 V186"/><path class="line ok" d="M183 170 V186"/><path class="line ok" d="M216 170 V186"/><path class="line ok" d="M249 170 V186"/><path class="line ok" d="M282 170 V186"/><path class="line ok" d="M315 170 V186"/><path class="line bad" d="M348 170 V186"/><path class="line bad" d="M381 170 V186"/><path class="line bad" d="M414 170 V186"/><path class="line bad" d="M447 170 V186"/><path class="line bad" d="M480 170 V186"/><path class="line bad" d="M513 170 V186"/><path class="line ok" d="M546 170 V186"/><path class="line ok" d="M579 170 V186"/><path class="line ok" d="M612 170 V186"/><path class="line ok" d="M645 170 V186"/><path class="line ok" d="M678 170 V186"/><path class="line ok" d="M711 170 V186"/><path class="line ok" d="M744 170 V186"/>
  <text x="447" y="202" text-anchor="middle" class="small">300 requests arrive, all wait</text>
  <text x="447" y="216" text-anchor="middle" class="small">→ 300 slow samples of 6,000</text>
  <text x="249" y="252" text-anchor="middle" class="small">(ticks thinned: 1 drawn per 50 requests)</text>
  <text x="678" y="252" text-anchor="middle" class="small">time →</text>
</svg>
<figcaption>Coordinated omission. A tester that waits for each response before sending the next one politely stops measuring exactly when the system is bad. Real users don't wait for each other; they keep arriving.</figcaption>
</figure>

<h3>Histogram types compared</h3>
<table>
  <tr><th></th><th>Classic histogram</th><th>Native histogram</th><th>Summary</th><th>HDR Histogram</th></tr>
  <tr><td>Configure up front</td><td>Bucket bounds</td><td>Resolution (and a bucket limit)</td><td>Which quantiles and the time window</td><td>Range and significant digits</td></tr>
  <tr><td>Cost to record</td><td>Counter increment</td><td>Counter increment</td><td>Higher: streaming quantile maths</td><td>Counter increment</td></tr>
  <tr><td>Quantile error</td><td>Up to the width of the bucket it falls in</td><td>Limited by the resolution</td><td>Configurable, generally very low</td><td>Fixed relative error (e.g. 0.1%)</td></tr>
  <tr><td>Aggregate across instances</td><td>Yes, if bucket bounds match</td><td>Yes, always compatible</td><td><strong>No</strong></td><td>Yes (<code>Merge</code>)</td></tr>
  <tr><td>Pick a new quantile later</td><td>Yes, in PromQL</td><td>Yes, in PromQL</td><td>No</td><td>Yes</td></tr>
</table>
<p>The first three columns follow the Prometheus "Histograms and summaries" guide.</p>

<h3>Which percentile for what</h3>
<table>
  <tr><th>Use</th><th>Percentile</th><th>Why</th></tr>
  <tr><td>"Is it fast for most people?"</td><td>p50</td><td>The typical experience; catches broad regressions</td></tr>
  <tr><td>User-facing latency <a href="#slos">SLO</a></td><td>p95 or p99 over a window</td><td>Stable enough to alert on, sensitive to the slow mode; or count "requests under 300 ms" as the <a href="#slis">SLI</a></td></tr>
  <tr><td>Backends behind a fan-out</td><td>p99.9</td><td>A page that calls 100 of them sees the backend's p99 on most loads</td></tr>
  <tr><td>Capacity and timeout setting</td><td>p99.9 and max</td><td>A <a href="#timeouts">timeout</a> below the real p99.9 turns slow requests into errors and retries</td></tr>
</table>
<p>SLO trick: instead of "p99 &lt; 300 ms", track "fraction of requests under 300 ms" with a bucket bound at exactly 300 ms. It is exact even with classic buckets and adds up across hosts.</p>

<h2>Example</h2>
<p><strong>1. Mean vs percentiles.</strong> A seeded sample of 10,000 latencies: an 8 ms floor plus an exponential tail, and 1.5% of requests hitting a slow path of 300 ms to 1.5 s. Nearest-rank percentiles on a sorted copy:</p>
<pre><code>// Percentile uses the nearest-rank method on a sorted copy: the smallest
// sample that is &gt;= p% of all samples.
func Percentile(samples []time.Duration, p float64) time.Duration {
	s := slices.Clone(samples)
	slices.Sort(s)
	rank := int(math.Ceil(p / 100 * float64(len(s))))
	return s[max(rank, 1)-1]
}</code></pre>
<pre><code>$ go test -run Example_meanLies -v
mean  25.9ms
p50   12.2ms
p90   22.5ms
p99   625.3ms
p99.9 1.4098s
max   1.4756s</code></pre>
<p>The mean is slower than the p90 and 24× faster than the p99. Alert on the mean and you'll never see the slow path.</p>

<p><strong>2. Averaging p99s vs merging.</strong> Four hosts; host A gets 2,000 requests and has a noisy neighbour (5% slow), B–D get 20,000 each (0.1% slow). Each host builds an HDR histogram; the "collector" merges them:</p>
<pre><code>func Example_averagingPercentiles() {
	r := rand.New(rand.NewPCG(7, 7))
	hosts := [][]time.Duration{
		Sample(r, 2_000, 0.05), // host A: small share of traffic, noisy neighbour
		Sample(r, 20_000, 0.001),
		Sample(r, 20_000, 0.001),
		Sample(r, 20_000, 0.001),
	}
	var all []time.Duration
	var sumP99 time.Duration
	merged := hdrhistogram.New(1, 60_000_000, 3) // µs, 1 µs .. 60 s, 3 significant digits
	for i, h := range hosts {
		p := Percentile(h, 99)
		fmt.Printf("host %c  %5d req  p99 %s&#92;n", 'A'+i, len(h), ms(p))
		sumP99 += p
		all = append(all, h...)
		hh := hdrhistogram.New(1, 60_000_000, 3)
		for _, d := range h {
			hh.RecordValue(d.Microseconds())
		}
		merged.Merge(hh) // what you do with per-host histograms
	}
	fmt.Println("average of p99s     ", ms(sumP99/4))
	fmt.Println("true p99 (all raw)  ", ms(Percentile(all, 99)))
	fmt.Println("merged HDR p99      ", ms(time.Duration(merged.ValueAtQuantile(99))*time.Microsecond))
}</code></pre>
<pre><code>host A   2000 req  p99 1.2904s
host B  20000 req  p99 35.8ms
host C  20000 req  p99 37ms
host D  20000 req  p99 37ms
average of p99s      350ms
true p99 (all raw)   37.8ms
merged HDR p99       37.8ms</code></pre>
<p>Averaging says 350 ms. The true p99 over all 62,000 requests is 37.8 ms, and the merged histogram matches it. (Per-host p99 is still a good way to <em>find</em> host A.)</p>

<p><strong>3. Bucket error.</strong> The same 10,000 samples, estimated with a re-implementation of <code>histogram_quantile</code>'s linear interpolation, using Go client's <code>prometheus.DefBuckets</code> (5 ms … 10 s) and a set tuned to this service:</p>
<pre><code>// BucketQuantile mimics PromQL histogram_quantile on classic buckets:
// find the bucket holding the q-th rank, then interpolate linearly inside it.
func BucketQuantile(q float64, bounds []float64, samples []time.Duration) float64 {
	counts := make([]int, len(bounds)+1) // last one is +Inf
	for _, d := range samples {
		i, _ := slices.BinarySearch(bounds, d.Seconds())
		counts[i]++
	}
	rank := q * float64(len(samples))
	cum := 0.0
	for i, c := range counts {
		if cum+float64(c) &gt;= rank {
			if i == len(bounds) {
				return bounds[i-1] // in +Inf: return the highest finite bound
			}
			lower := 0.0
			if i &gt; 0 {
				lower = bounds[i-1]
			}
			return lower + (bounds[i]-lower)*(rank-cum)/float64(c)
		}
		cum += float64(c)
	}
	return math.NaN()
}</code></pre>
<pre><code>p50  exact 12.2ms  DefBuckets 15.2ms  tuned 12.8ms
p95  exact 27.8ms  DefBuckets 34.5ms  tuned 28.2ms
p99  exact 625.3ms DefBuckets 625ms   tuned 625ms</code></pre>
<p>The p95 (27.8 ms) falls in the 25–50 ms default bucket, where almost all samples sit near the bottom. Interpolation assumes they are spread evenly and reports 34.5 ms, a 24% error. The p99 is accurate by luck: the slow path is uniform, which is exactly what interpolation assumes. Put bucket bounds where your SLO thresholds and typical values are.</p>

<p><strong>4. Coordinated omission.</strong> A deterministic model: the tester wants one request every 10 ms for 60 s, the server answers in 2 ms but stalls completely from 30 s to 33 s.</p>
<pre><code>const (
	interval   = 10 * time.Millisecond // the tester wants one request every 10 ms
	runFor     = 60 * time.Second
	stallStart = 30 * time.Second // the server freezes for 3 s (a long GC, a failover…)
	stallEnd   = 33 * time.Second
)

// serve returns when a request that reaches the server at t finishes.
func serve(t time.Duration) time.Duration {
	if t &gt;= stallStart &amp;&amp; t &lt; stallEnd {
		t = stallEnd // nothing is processed during the stall
	}
	return t + 2*time.Millisecond
}

// ClosedLoop waits for each response before sending the next request, and
// times each request from when it was actually sent.
func ClosedLoop() []time.Duration {
	var out []time.Duration
	for t := time.Duration(0); t &lt; runFor; {
		done := serve(t)
		out = append(out, done-t)
		t = max(t+interval, done) // a late response pushes the next send back
	}
	return out
}

// OpenLoop sends on schedule no matter what, and times each request from its
// intended send time: what a user arriving at that moment would wait.
func OpenLoop() []time.Duration {
	var out []time.Duration
	free := time.Duration(0) // when the single server is next free
	for t := time.Duration(0); t &lt; runFor; t += interval {
		done := serve(max(t, free))
		free = done
		out = append(out, done-t)
	}
	return out
}</code></pre>
<pre><code>func Example_coordinatedOmission() {
	report := func(name string, h *hdrhistogram.Histogram) {
		q := func(p float64) string { return ms(time.Duration(h.ValueAtQuantile(p)) * time.Microsecond) }
		fmt.Printf("%-22s n=%-5d p50=%-6s p99=%-8s p99.9=%-8s max=%s&#92;n",
			name, h.TotalCount(), q(50), q(99), q(99.9), q(100))
	}
	naive := hdrhistogram.New(1, 60_000_000, 3)
	fixed := hdrhistogram.New(1, 60_000_000, 3)
	for _, d := range ClosedLoop() {
		naive.RecordValue(d.Microseconds())
		fixed.RecordCorrectedValue(d.Microseconds(), interval.Microseconds())
	}
	truth := hdrhistogram.New(1, 60_000_000, 3)
	for _, d := range OpenLoop() {
		truth.RecordValue(d.Microseconds())
	}
	report("closed loop (naive)", naive)
	report("closed loop corrected", fixed)
	report("open loop (truth)", truth)
}</code></pre>
<pre><code>closed loop (naive)    n=5701  p50=2ms    p99=2ms      p99.9=2ms      max=3.0024s
closed loop corrected  n=6000  p50=2ms    p99=2.4023s  p99.9=2.943s   max=3.0024s
open loop (truth)      n=6000  p50=2ms    p99=2.5231s  p99.9=2.9553s  max=3.0024s</code></pre>
<p>The closed-loop tester reports p99 = p99.9 = 2 ms: a perfect service, except for one odd max. It simply never sent the 299 requests that would have waited. Open-loop timing (the truth for users arriving at a steady rate) says p99 is 2.5 s. HDR's correction recovers almost all of it from the closed-loop data: 2.4 s.</p>

<p><strong>Real-world scenario (hypothetical).</strong> A checkout API runs on 12 pods. Its dashboard averages per-pod summary p99s and reads a calm 180 ms, yet users report timeouts. Switching to a histogram and <code>histogram_quantile</code> over summed buckets shows the real p99 is 1.4 s. The load test that "proved" a 200 ms p99 used 50 closed-loop connections; rerun at a fixed 800 req/s, p99 under load is 900 ms. Fixing it is <a href="#tail-latency">Tail Latency</a>'s job; finding it took correct percentiles.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Averaging percentiles.</strong> Across hosts, across routes, or across time ("average p99 over the day"). Always merge the underlying counts. For time, compute the percentile over the longer window from the summed histogram.</li>
  <li><strong>Summaries in a multi-instance service.</strong> Each pod's p99 is exact for that pod and useless for the service. Use histograms.</li>
  <li><strong>Default buckets.</strong> Bounds far from your real values give errors of tens of percent, and a quantile in the <code>+Inf</code> bucket is reported as the highest finite bound. Add bounds around your SLO threshold, or use native histograms.</li>
  <li><strong>Too few samples.</strong> p99 of 50 requests is the max. On quiet endpoints, count requests over a threshold instead.</li>
  <li><strong>Closed-loop load tests.</strong> A fixed number of connections that wait for each response hides stalls (coordinated omission). Use a constant-rate tool and time from the intended start.</li>
  <li><strong>Measuring only at the server.</strong> Queueing before the handler and the network are invisible there; measure at the client or edge too (see <a href="#latency">Latency</a>).</li>
  <li><strong>Mixing success and failure.</strong> Fast 500s pull the percentiles down and make an outage look like a speed-up. Label by status, or track errors separately.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Report latency as p50 / p95 / p99 / p99.9 (and max), never just the mean: the mean can sit where no request is.</li>
  <li>Percentiles can't be averaged. Ship histograms, sum the buckets, compute the quantile once.</li>
  <li>Histogram quantiles are estimates; their error is the bucket width around the answer. Tune the bounds or use native/HDR histograms.</li>
  <li>Measure load at a constant rate from the intended send time, or coordinated omission will hide the tail.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#tail-latency">Tail Latency</a> · <a href="#latency">Latency</a> · <a href="#metrics">Metrics</a> · <a href="#slis">SLIs</a> · <a href="#slos">SLOs</a> · <a href="#throughput">Throughput</a></p>
`;
CONTENT["tail-latency"] = `
<p class="tldr"><strong>TL;DR</strong>: Tail latency is the slowest few percent of requests (p99 and beyond). It matters far more than its size suggests, because a page that waits for 100 backend calls is as slow as the slowest one: if 1 call in 100 is slow, 63% of pages are. You can't make every call fast, so you build systems that tolerate slow calls: hedge, balance by load, and budget your time.</p>

<h2>The problem it solves</h2>
<p><a href="#p99-latency">P99 Latency</a> covers measuring the slow 1%; this page covers why it hurts and what to do. Three effects make the tail the common case:</p>
<ul>
  <li><strong>Fan-out.</strong> A search query, a product page or a feed calls many services or shards in parallel and waits for all of them. Its latency is the maximum of theirs.</li>
  <li><strong>Many requests per user.</strong> One page load is dozens of requests; one session is dozens of pages. A user who makes 100 requests has a 63% chance of meeting at least one p99 event.</li>
  <li><strong>Depth.</strong> Each layer (gateway → service → cache → database) adds its own tail, and retries at each layer multiply.</li>
</ul>
<p>Jeffrey Dean and Luiz André Barroso described this in <strong>"The Tail at Scale"</strong> (Communications of the ACM, vol. 56 no. 2, February 2013). Their point: at Google's scale, removing every source of variability is impossible, so, as with fault tolerance, you build <em>tail-tolerant</em> systems out of less predictable parts.</p>

<h2>How it works</h2>
<p>Suppose a backend answers in ~10 ms, but 1% of calls take a second. One call: 1% slow. A parent that calls it N times in parallel is slow if <em>any</em> child is slow:</p>
<p style="text-align:center"><strong>P(parent slow) = 1 − (1 − p)<sup>N</sup></strong></p>
<p>With p = 1%: N = 10 gives 9.6%, N = 100 gives 63%. The paper adds that even if only 1 in 10,000 calls is slow, a service with 2,000 such servers sees almost 1 in 5 user requests over one second.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="A root server receives one user request and sends it to 100 leaf servers in parallel. Ninety-nine leaves answer in 6 to 14 ms; one leaf takes 900 ms. The root must wait for all of them, so the user request takes 900 ms.">
  <defs><marker id="arr-tail-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="300" y="20" width="180" height="64" rx="8"/>
  <text x="390" y="44" text-anchor="middle" class="title">root (page / query)</text>
  <text x="390" y="62" text-anchor="middle" class="small">waits for all 100 answers</text>
  <text x="390" y="76" text-anchor="middle" class="small">latency = max(leaves) = 900 ms</text>
  <rect class="box ok" x="40" y="150" width="60" height="40" rx="6"/><text x="70" y="168" text-anchor="middle" class="small">leaf 1</text><text x="70" y="182" text-anchor="middle" class="small">6 ms</text><path class="line" d="M390 86 L70 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="112" y="150" width="60" height="40" rx="6"/><text x="142" y="168" text-anchor="middle" class="small">leaf 2</text><text x="142" y="182" text-anchor="middle" class="small">13 ms</text><path class="line" d="M390 86 L142 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="184" y="150" width="60" height="40" rx="6"/><text x="214" y="168" text-anchor="middle" class="small">leaf 3</text><text x="214" y="182" text-anchor="middle" class="small">11 ms</text><path class="line" d="M390 86 L214 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="256" y="150" width="60" height="40" rx="6"/><text x="286" y="168" text-anchor="middle" class="small">leaf 4</text><text x="286" y="182" text-anchor="middle" class="small">9 ms</text><path class="line" d="M390 86 L286 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="328" y="150" width="60" height="40" rx="6"/><text x="358" y="168" text-anchor="middle" class="small">leaf 5</text><text x="358" y="182" text-anchor="middle" class="small">7 ms</text><path class="line" d="M390 86 L358 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="400" y="150" width="60" height="40" rx="6"/><text x="430" y="168" text-anchor="middle" class="small">leaf 6</text><text x="430" y="182" text-anchor="middle" class="small">14 ms</text><path class="line" d="M390 86 L430 148" marker-end="url(#arr-tail-1)"/><rect class="box bad" x="472" y="150" width="60" height="40" rx="6"/><text x="502" y="168" text-anchor="middle" class="small">leaf 7</text><text x="502" y="182" text-anchor="middle" class="small">900 ms</text><path class="line bad" d="M390 86 L502 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="544" y="150" width="60" height="40" rx="6"/><text x="574" y="168" text-anchor="middle" class="small">leaf 8</text><text x="574" y="182" text-anchor="middle" class="small">10 ms</text><path class="line" d="M390 86 L574 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="616" y="150" width="60" height="40" rx="6"/><text x="646" y="168" text-anchor="middle" class="small">leaf 9</text><text x="646" y="182" text-anchor="middle" class="small">8 ms</text><path class="line" d="M390 86 L646 148" marker-end="url(#arr-tail-1)"/><rect class="box ok" x="688" y="150" width="60" height="40" rx="6"/><text x="718" y="168" text-anchor="middle" class="small">leaf 100</text><text x="718" y="182" text-anchor="middle" class="small">6 ms</text><path class="line" d="M390 86 L718 148" marker-end="url(#arr-tail-1)"/>
  <text x="616" y="214" text-anchor="middle" class="small">… leaves 10 to 99 not drawn</text>
  <text x="390" y="238" text-anchor="middle" class="small">99 fast answers don't help: one slow leaf sets the response time</text>
</svg>
<figcaption>Fan-out turns a backend's rare slow call into the parent's common case. The parent's latency is the <em>maximum</em> of its children's.</figcaption>
</figure>
<figure class="diagram">
<svg viewBox="0 0 780 268" role="img" aria-label="Chart of the share of parent requests that hit at least one slow child, against fan-out from 1 to 200. With 1 in 100 child calls slow, the curve rises steeply: 9.6 percent at fan-out 10, 63 percent at 100 and 87 percent at 200. With 1 in 1,000 slow, it reaches about 10 percent at 100 and 18 percent at 200.">
  <text x="62" y="224" text-anchor="end" class="small">0%</text>
  <path class="line dashed" d="M70 172 H740" style="stroke: var(--line)"/><text x="62" y="176" text-anchor="end" class="small">25%</text><path class="line dashed" d="M70 125 H740" style="stroke: var(--line)"/><text x="62" y="129" text-anchor="end" class="small">50%</text><path class="line dashed" d="M70 78 H740" style="stroke: var(--line)"/><text x="62" y="82" text-anchor="end" class="small">75%</text><path class="line dashed" d="M70 30 H740" style="stroke: var(--line)"/><text x="62" y="34" text-anchor="end" class="small">100%</text>
  <path class="line" d="M70 220 H740"/><path class="line" d="M70 220 V30"/>
  <path class="line" d="M73 220 V225"/><text x="73" y="239" text-anchor="middle" class="small">1</text><path class="line" d="M238 220 V225"/><text x="238" y="239" text-anchor="middle" class="small">50</text><path class="line" d="M405 220 V225"/><text x="405" y="239" text-anchor="middle" class="small">100</text><path class="line" d="M572 220 V225"/><text x="572" y="239" text-anchor="middle" class="small">150</text><path class="line" d="M740 220 V225"/><text x="740" y="239" text-anchor="middle" class="small">200</text>
  <path class="line bad" d="M73 218 L80 214 L87 211 L93 207 L100 204 L107 200 L114 197 L120 193 L127 190 L134 187 L137 185 L157 176 L177 168 L197 160 L217 152 L238 145 L258 138 L278 132 L298 126 L318 120 L338 115 L358 110 L378 105 L398 101 L418 97 L438 93 L459 89 L479 86 L499 82 L519 79 L539 77 L559 74 L579 71 L599 69 L619 67 L640 64 L660 62 L680 61 L700 59 L720 57 L740 55 L740 55"/>
  <path class="line accent" d="M73 220 L80 219 L87 219 L93 219 L100 218 L107 218 L114 218 L120 217 L127 217 L134 216 L137 216 L157 215 L177 214 L197 213 L217 212 L238 211 L258 210 L278 209 L298 208 L318 206 L338 205 L358 204 L378 203 L398 202 L418 201 L438 200 L459 199 L479 198 L499 197 L519 196 L539 195 L559 194 L579 193 L599 192 L619 191 L640 190 L660 189 L680 188 L700 187 L720 186 L740 186 L740 186"/>
  <circle class="box bad" cx="103.5" cy="201.8" r="4"/>
  <path class="line" d="M103.5 195.8 V167.8" style="stroke: var(--line)"/><text x="98" y="162" class="small">N=10: 9.6%</text>
  <circle class="box bad" cx="405.0" cy="99.5" r="4"/>
  <text x="415" y="116" class="small">N=100: 63%</text>
  <text x="666" y="38" text-anchor="middle" class="small">1 in 100 slow</text>
  <text x="656" y="180" text-anchor="middle" class="small">1 in 1,000 slow</text>
  <text x="740" y="262" text-anchor="end" class="small">fan-out N (parallel child calls per parent request)</text>
  <text x="70" y="18" class="small">parent requests that hit ≥ 1 slow child: 1 − (1 − p)^N</text>
</svg>
<figcaption>The formula behind "The Tail at Scale" figure: if each child call is slow with probability p, a parent waiting for N of them is slow with probability 1 − (1 − p)<sup>N</sup>. At p = 1% and N = 100, that is 63%.</figcaption>
</figure>
<p>The paper also measured a real fan-out tree, from the root: a single random leaf finished in 10 ms at the 99th percentile, but waiting for <em>all</em> leaves took 140 ms at the 99th percentile. Waiting for 95% of them took 70 ms: the last 5% of leaves cost half the p99.</p>

<h3>Where the slow calls come from</h3>
<p>The paper lists shared resources (co-located jobs competing for CPU, caches, memory and network bandwidth), daemons, global resources (switches, shared file systems), maintenance (log compaction, GC), queueing, and hardware effects such as CPU power throttling. In a Go service the usual suspects are:</p>
<ul>
  <li><strong>GC</strong>: mark assists slow down goroutines that allocate during a cycle (see <a href="#garbage-collection">Garbage Collection</a>).</li>
  <li><strong>Queueing</strong>: at high utilization a small burst makes requests wait behind each other; waits grow much faster than load (see <a href="#throughput">Throughput</a>).</li>
  <li><strong>Lock contention</strong>: one hot mutex serializes the unlucky requests.</li>
  <li><strong>Retries</strong>: a retried call costs at least timeout + second attempt, and retries add load exactly when the system is slow (see <a href="#retries">Retries</a>).</li>
  <li><strong>Cold caches and connections</strong>: the first request after a deploy, a scale-up or an eviction pays for the miss and the TCP/TLS handshake.</li>
</ul>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Mindmap of tail latency. Causes: shared resources and noisy neighbours, garbage collection and background jobs, queueing, retries and lock contention, cold caches. Fixes: reduce variability (priorities, throttle background work, smaller units), route around slowness (power of two choices, least outstanding, probation), tolerate it (hedged and tied requests, good-enough results, canary requests), and rebalance data (micro-partitions, selective replication).">
  <path class="line" d="M390 150 L150 50 M390 150 L150 150 M390 150 L150 250 M390 150 L630 50 M390 150 L630 150 M390 150 L630 250"/>
  <ellipse class="box accent" cx="390" cy="150" rx="80" ry="32"/><text x="390" y="155" text-anchor="middle" class="title">Tail latency</text>
  <rect class="box bad" x="20" y="22" width="260" height="56" rx="10"/><text x="150" y="45" text-anchor="middle" class="title">Contention</text><text x="150" y="64" text-anchor="middle" class="small">noisy neighbours · locks · shared disks, NICs</text>
  <rect class="box bad" x="20" y="122" width="260" height="56" rx="10"/><text x="150" y="145" text-anchor="middle" class="title">Periodic work</text><text x="150" y="164" text-anchor="middle" class="small">GC pauses · compaction · cron · daemons</text>
  <rect class="box bad" x="20" y="222" width="260" height="56" rx="10"/><text x="150" y="245" text-anchor="middle" class="title">Queues &amp; retries</text><text x="150" y="264" text-anchor="middle" class="small">queueing · retry storms · cold caches</text>
  <rect class="box ok" x="500" y="22" width="260" height="56" rx="10"/><text x="630" y="45" text-anchor="middle" class="title">Route around it</text><text x="630" y="64" text-anchor="middle" class="small">power of two choices · least outstanding</text>
  <rect class="box ok" x="500" y="122" width="260" height="56" rx="10"/><text x="630" y="145" text-anchor="middle" class="title">Tolerate it</text><text x="630" y="164" text-anchor="middle" class="small">hedged · tied · good-enough · canary</text>
  <rect class="box ok" x="500" y="222" width="260" height="56" rx="10"/><text x="630" y="245" text-anchor="middle" class="title">Rebalance &amp; tame</text><text x="630" y="264" text-anchor="middle" class="small">micro-partitions · replicas · throttle jobs</text>
  <text x="150" y="296" text-anchor="middle" class="small">causes (left)</text>
  <text x="630" y="296" text-anchor="middle" class="small">fixes (right)</text>
</svg>
<figcaption>Causes on the left, families of fixes on the right. You can't remove every source of variability, so the paper's main idea is to build systems that are fast <em>despite</em> it.</figcaption>
</figure>

<h3>Techniques from "The Tail at Scale"</h3>
<ul>
  <li><strong>Hedged requests.</strong> Send to the best replica; if it hasn't answered after a short delay, send a copy to another and use whichever answers first, cancelling the rest. The paper's benchmark read 1,000 keys from a BigTable spread over 100 servers: hedging after a 10 ms delay cut the 99.9th-percentile latency from 1,800 ms to 74 ms while sending just 2% more requests. Waiting for the 95th-percentile latency before hedging caps the extra load at about 5%.</li>
  <li><strong>Tied requests.</strong> Enqueue the request on two servers at once, each tagged with the other. When one <em>starts</em> executing, it cancels its twin. Hedging only fixes slow execution; tying also cuts queueing delay, with almost no duplicate work (the paper measured under 1% extra disk use).</li>
  <li><strong>Micro-partitions.</strong> Split data into many more partitions than machines (BigTable: 20 to 1,000 tablets per machine), so a hot or slow machine sheds load by moving a few small partitions, and recovery after a failure is spread over many machines. Related: <a href="#partitioning">Partitioning</a>, <a href="#sharding">Sharding</a>.</li>
  <li><strong>Selective replication.</strong> Detect or predict hot items and give them extra replicas, so their load spreads further.</li>
  <li><strong>Good-enough results.</strong> In search-like systems, answer once enough leaves have replied, and skip non-essential parts (ads, spelling suggestions) that miss their deadline.</li>
  <li><strong>Canary requests.</strong> Send a new request first to one or two leaves; only fan out to thousands if they respond successfully. This protects against a request that crashes or hangs every server.</li>
</ul>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Timeline of a hedged request. At 0 ms the client sends to replica A, which is stuck for 80 ms. No answer by 10 ms, so the client sends a copy to replica B. B answers at 12 ms. The client uses B's answer and cancels A's request, which stops early.">
  <defs><marker id="arr-tail-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="64" class="title">client</text><path class="line" d="M150 60 H760" style="stroke: var(--line)"/>
  <text x="20" y="144" class="title">replica A</text><path class="line" d="M150 140 H760" style="stroke: var(--line)"/>
  <text x="20" y="224" class="title">replica B</text><path class="line" d="M150 220 H760" style="stroke: var(--line)"/>
  <path class="line" d="M160 62 L177 128" marker-end="url(#arr-tail-2)"/>
  <rect class="box bad" x="177" y="130" width="553" height="20" rx="4"/>
  <text x="310" y="144" text-anchor="middle" class="small">stuck for 80 ms (GC, queue, neighbour)</text>
  <path class="line accent dashed" d="M440 30 V238"/><text x="440" y="22" text-anchor="middle" class="small">10 ms: no answer → hedge</text>
  <path class="line accent" d="M440 62 L457 208" marker-end="url(#arr-tail-2)"/>
  <rect class="box ok" x="457" y="210" width="39" height="20" rx="4"/>
  <path class="line ok" d="M496 210 L513 64" marker-end="url(#arr-tail-2)"/>
  <text x="555" y="84" class="small">12 ms: B answers, client returns</text>
  <path class="line bad dashed" d="M513 64 C541 80 541 100 530 126" marker-end="url(#arr-tail-2)"/>
  <text x="555" y="112" class="small">cancel A via ctx: it stops early</text>
  <path class="line" d="M150 256 H760"/>
  <path class="line" d="M160 256 V262"/><text x="160" y="275" text-anchor="middle" class="small">0</text>
  <path class="line" d="M440 256 V262"/><text x="440" y="275" text-anchor="middle" class="small">10</text>
  <path class="line" d="M496 256 V262"/><text x="496" y="275" text-anchor="middle" class="small">12</text>
  <text x="552" y="261" text-anchor="middle" class="small">//</text>
  <path class="line" d="M730 256 V262"/><text x="730" y="275" text-anchor="middle" class="small">80</text>
  <text x="760" y="294" text-anchor="end" class="small">time (ms), axis compressed after 14 ms</text>
  <text x="160" y="294" class="small">user waits 12 ms instead of 80 ms; cost: one extra request</text>
</svg>
<figcaption>A hedged request. Send to one replica; if it hasn't answered by roughly the p95 of normal latency, send a copy to another; take the first answer and cancel the rest. Only the ~5% of calls that are already slow get hedged, so extra load stays small.</figcaption>
</figure>
<p><strong>Load balancing</strong> also shapes the tail (see <a href="#load-balancing">Load Balancing</a>). Round-robin ignores how busy a server is. <strong>Least outstanding requests</strong> sends to the server with the fewest requests in flight. <strong>Power of two choices</strong> (Mitzenmacher, cited by the paper) picks two servers at random and sends to the less loaded one: nearly as good as checking every server, at O(1) cost, and it avoids every client rushing to the same "least loaded" server. Envoy's least-request balancer does this, sampling 2 hosts by default.</p>
<p>Finally, <strong>budgets</strong>: set a deadline at the edge and pass the remaining time down in the <code>context</code>, so work nobody waits for stops (see <a href="#timeouts">Timeouts</a>).</p>

<table>
  <tr><th>Technique</th><th>Cuts the tail from…</th><th>Extra load</th><th>Requires</th></tr>
  <tr><td>Hedged requests</td><td>Any slow replica (GC, queue, neighbour)</td><td>Small if the delay ≈ p95 (≤ ~5%)</td><td>Replicas; idempotent or read-only calls; cancellation</td></tr>
  <tr><td>Tied requests</td><td>Queueing delay before execution</td><td>Very small (cross-server cancel)</td><td>Server support for peer cancellation</td></tr>
  <tr><td>Power of two choices / least outstanding</td><td>Busy or degraded servers</td><td>None</td><td>Load balancer that tracks in-flight requests</td></tr>
  <tr><td>Micro-partitions + selective replication</td><td>Hot data, uneven load</td><td>Extra replicas (storage)</td><td>A partition-aware data layer</td></tr>
  <tr><td>Latency-induced probation (stop routing to a slow machine, probe it with shadow requests)</td><td>One consistently slow machine</td><td>Shadow requests only</td><td>Per-host latency tracking</td></tr>
  <tr><td>Good-enough results</td><td>The last few slow leaves</td><td>None (less, really)</td><td>A product that accepts partial answers</td></tr>
  <tr><td>Deadlines / timeouts</td><td>Requests nobody is waiting for</td><td>None</td><td>Context propagation through every hop</td></tr>
</table>

<h2>Example</h2>
<p><strong>1. Fan-out amplification (seeded simulation).</strong> Each backend call takes 5 ms plus an exponential tail, and 1% of calls take 200 ms–1 s. A page waits for all N calls:</p>
<pre><code>// Backend is one leaf call: 99% take ~5-20 ms, 1% hit a 200 ms-1 s hiccup.
func Backend(r *rand.Rand) time.Duration {
	ms := 5 + r.ExpFloat64()*3
	if r.Float64() &lt; 0.01 {
		ms = 200 + r.Float64()*800
	}
	return time.Duration(ms * float64(time.Millisecond))
}

// Page waits for all n parallel leaf calls: its latency is the slowest one.
func Page(r *rand.Rand, n int) time.Duration {
	var slowest time.Duration
	for range n {
		slowest = max(slowest, Backend(r))
	}
	return slowest
}</code></pre>
<pre><code>fan-out 1   p50 7ms     p99 255ms   pages &gt;100ms   1.1%  (1-0.99^n =  1.0%)
fan-out 10  p50 14ms    p99 920ms   pages &gt;100ms   9.7%  (1-0.99^n =  9.6%)
fan-out 100 p50 444ms   p99 992ms   pages &gt;100ms  62.7%  (1-0.99^n = 63.4%)</code></pre>
<p>The simulation matches the formula. At fan-out 100 the <em>median</em> page (444 ms) is already in the slow mode: the backend's p99 has become the page's p50.</p>

<p><strong>2. A hedged client.</strong> Two replicas behind <code>httptest</code>. Each answers in 1–2 ms, but 5% of requests stall for 80 ms. The handler stops early if the client cancels. The client hedges after 10 ms, sends the copy to the other replica, and cancels the loser through the shared <code>context</code>. A budget caps hedges at 10% of calls so an overloaded backend isn't hit with double traffic:</p>
<pre><code>// Hedger sends a request to one replica and, if no answer arrives within
// Delay, sends a copy to the next replica. The first success wins; the loser
// is cancelled through the shared context.
type Hedger struct {
	Client   *http.Client
	Replicas []string
	Delay    time.Duration // ~p95 of normal latency
	MaxRatio float64       // hedge budget: at most this share of calls may hedge

	calls, hedges atomic.Int64
}

type result struct {
	body []byte
	err  error
}

func (h *Hedger) Get(ctx context.Context, path string) ([]byte, error) {
	n := h.calls.Add(1)
	ctx, cancel := context.WithCancel(ctx)
	defer cancel() // stops whichever request is still running

	results := make(chan result, len(h.Replicas)) // buffered: losers never block
	send := func(i int) {
		go func() {
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, h.Replicas[i]+path, nil)
			if err != nil {
				results &lt;- result{err: err}
				return
			}
			resp, err := h.Client.Do(req)
			if err != nil {
				results &lt;- result{err: err}
				return
			}
			defer resp.Body.Close()
			body, err := io.ReadAll(resp.Body)
			if err == nil &amp;&amp; resp.StatusCode != http.StatusOK {
				err = errors.New(resp.Status)
			}
			results &lt;- result{body, err}
		}()
	}

	first := int(n) % len(h.Replicas) // round-robin primary
	send(first)
	sent, failed := 1, 0
	timer := time.NewTimer(h.Delay)
	defer timer.Stop()
	for {
		select {
		case r := &lt;-results:
			if r.err == nil {
				return r.body, nil
			}
			if failed++; failed == sent &amp;&amp; !h.tryHedge(n, first, &amp;sent, send) {
				return nil, r.err
			}
		case &lt;-timer.C:
			h.tryHedge(n, first, &amp;sent, send)
		case &lt;-ctx.Done():
			return nil, ctx.Err()
		}
	}
}

// tryHedge sends one extra copy if a replica is left and the budget allows.
// The budget check is approximate: concurrent calls may overshoot it slightly.
func (h *Hedger) tryHedge(n int64, first int, sent *int, send func(int)) bool {
	if *sent == len(h.Replicas) || float64(h.hedges.Load()+1) &gt; h.MaxRatio*float64(n) {
		return false
	}
	h.hedges.Add(1)
	send((first + *sent) % len(h.Replicas))
	*sent++
	return true
}</code></pre>
<p>The test sends 2,000 calls from 8 workers, without and with hedging (<code>go test -race</code> passes; timings from a laptop run, rounded to 0.1 ms):</p>
<pre><code>$ go test -run TestHedging -v
no hedging    p50 2.1ms  p95 3.1ms  p99 80.5ms p99.9 81.5ms hedges   0 (0.0%)  served 2000  cancelled 0
hedge @10ms   p50 2.1ms  p95 3.2ms  p99 12.4ms p99.9 80.2ms hedges  84 (4.2%)  served 2084  cancelled 84</code></pre>
<ul>
  <li><strong>p99 from 80.5 ms to 12.4 ms</strong>: the hedge delay (10 ms) plus a normal answer. p50 doesn't change.</li>
  <li><strong>4.2% extra requests</strong>: only calls already slower than 10 ms get hedged, roughly the 5% slow share. Every loser was cancelled, so the replica stopped its work early.</li>
  <li><strong>p99.9 is still 80 ms</strong>: about 0.25% of the time both copies hit a stall (5% × 5%). Hedging shrinks the tail; it doesn't remove it.</li>
</ul>

<p><strong>Real-world scenario (hypothetical).</strong> A product page calls 30 services in parallel; each has a p99 of 150 ms and a p50 of 20 ms. 1 − 0.99<sup>30</sup> ≈ 26% of page loads wait 150 ms or more, so the page's p75 is set by its backends' p99. The team (1) adds hedging after 40 ms (the backends' p95) on the 20 read-only calls, budgeted at 5%; (2) switches the load balancer from round-robin to least outstanding requests; (3) gives recommendations and reviews a 100 ms deadline and renders the page without them when they miss it. Page p99 drops from 900 ms to 220 ms; backend traffic rises about 4%.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Hedging without a budget.</strong> When a backend is slow because it's overloaded, every call passes the hedge delay, and naive hedging doubles its load right when it can least take it. Cap hedges (a share of calls, or a token bucket) and stop hedging when errors rise.</li>
  <li><strong>Hedging non-idempotent calls.</strong> Two copies of "charge card" can both succeed. Hedge only reads, or calls made safe with an idempotency key (see <a href="#idempotency">Idempotency</a>).</li>
  <li><strong>A hedge delay that is too short.</strong> Hedging at p50 doubles traffic for a small gain. Start near p95 of normal latency, measured continuously, not hard-coded once.</li>
  <li><strong>Not cancelling the loser.</strong> Without cancellation, every hedge is full duplicate work on the server. Propagate <code>context</code> and stop work when it's done.</li>
  <li><strong>Only looking at the backend's p99.</strong> Users experience the parent's latency. Measure at the top of the fan-out and set child targets at p99.9 when fan-out is wide.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Fan-out turns rare slow calls into common slow pages: 1 − (1 − p)<sup>N</sup>; at p = 1%, N = 100, that's 63%.</li>
  <li>Variability comes from contention, GC and background work, queueing and retries; you can reduce it but never remove it.</li>
  <li>Tolerate it: hedged or tied requests on idempotent reads, load-aware balancing (power of two choices), good-enough answers and deadlines.</li>
  <li>Every technique costs some extra load: budget it, cancel losers, and watch the parent's p99, not just the children's.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#p99-latency">P99 Latency</a> · <a href="#load-balancing">Load Balancing</a> · <a href="#timeouts">Timeouts</a> · <a href="#retries">Retries</a> · <a href="#idempotency">Idempotency</a> · <a href="#garbage-collection">Garbage Collection</a></p>
`;
CONTENT["cold-starts"] = `
<p class="tldr"><strong>TL;DR</strong>: A cold start is the extra time the <em>first</em> request to a brand-new instance pays while the platform fetches your code, boots the runtime and runs your setup. Think of a restaurant that opens a new kitchen at the dinner rush: the first customer waits while the ovens heat up. You fix it by keeping a few kitchens hot, by heating them faster, or by making sure no customer is sent to a cold one.</p>

<h2>The problem it solves</h2>
<p>Every platform that adds instances on demand has a gap between "we need another instance" and "that instance can answer quickly". Serverless functions scale to zero and back, autoscalers add pods during a spike, and every deploy replaces warm instances with fresh ones. The request that lands on a fresh instance pays for everything that has not happened yet:</p>
<ul>
  <li><strong>Getting the code</strong>: downloading a zip, or pulling a container image layer by layer.</li>
  <li><strong>Booting the runtime</strong>: starting a microVM or container, loading the language runtime (a JVM, Node.js, Python) or just exec-ing a Go binary.</li>
  <li><strong>Your initialization</strong>: package-level variables and <code>init()</code> in Go, reading config and secrets, creating SDK clients, opening database connections.</li>
  <li><strong>Warming up</strong>: empty in-process caches, a JIT that has not compiled hot paths yet, no TLS sessions or pooled connections.</li>
</ul>
<p>On a steady service this is a rare event. It becomes visible exactly when it hurts: during a traffic spike (many new instances at once), right after a deploy, and on low-traffic functions where most requests find no warm instance. AWS's Lambda guide says cold starts typically occur in under 1% of invocations and range from under 100 ms to over 1 second. That 1% sits squarely in your <a href="#p99-latency">p99</a>.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 280" role="img" aria-label="Timeline comparing a cold and a warm request. Cold: fetch code or image, start runtime, run your init, then the handler; the request waits through all four. Lambda reports runtime start plus init as Init Duration. Warm: only the handler runs, because the environment is reused with its globals, open connections and /tmp.">
  <defs><marker id="arr-cold-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="85" class="title">Cold</text>
  <rect class="box muted" x="110" y="60" width="140" height="40" rx="4"/><text x="180" y="85" text-anchor="middle">fetch code/image</text>
  <rect class="box accent" x="250" y="60" width="130" height="40" rx="4"/><text x="315" y="85" text-anchor="middle">start runtime</text>
  <rect class="box accent" x="380" y="60" width="140" height="40" rx="4"/><text x="450" y="85" text-anchor="middle">run your init</text>
  <rect class="box ok" x="520" y="60" width="100" height="40" rx="4"/><text x="570" y="85" text-anchor="middle">handler</text>
  <path class="line accent" d="M250 52 V42 H520 V52"/>
  <text x="385" y="34" text-anchor="middle" class="small">Lambda reports this part as Init Duration</text>
  <path class="line bad" d="M110 108 V118 H520 V108"/>
  <text x="315" y="136" text-anchor="middle" class="small">cold start: the first request waits through all of this</text>

  <text x="20" y="195" class="title">Warm</text>
  <rect class="box ok" x="110" y="170" width="100" height="40" rx="4"/><text x="160" y="195" text-anchor="middle">handler</text>
  <text x="225" y="187" class="small">environment reused: globals, open connections,</text>
  <text x="225" y="202" class="small">cached data and /tmp are still there</text>

  <path class="line dashed" d="M110 50 V222" style="stroke: var(--line)"/>
  <path class="line" d="M110 238 H740" marker-end="url(#arr-cold-1)"/>
  <text x="110" y="258" class="small">request arrives</text>
  <text x="740" y="258" text-anchor="end" class="small">time</text>
</svg>
<figcaption>A warm request skips straight to the handler. Everything to the left of "handler" on the cold row is the cold start.</figcaption>
</figure>

<h3>What it looks like on each platform</h3>
<ul>
  <li><strong>AWS Lambda.</strong> The execution environment lifecycle has an <code>Init</code> phase (start extensions, bootstrap the runtime, run your static code), then <code>Invoke</code>. On demand, Init is limited to 10 seconds; if it doesn't finish, Lambda retries it during the first invocation under the function timeout. The <code>REPORT</code> log line of a cold invocation carries an <code>Init Duration</code> field; the Lambda docs show this documented example: <code>REPORT RequestId: … Duration: 3016.78 ms Billed Duration: 3101 ms Memory Size: 128 MB Max Memory Used: 31 MB Init Duration: 84.00 ms Status: timeout</code>. After a response, the environment is frozen and may be thawed for the next request, but Lambda still recycles environments every few hours. You are billed for Init time.</li>
  <li><strong>Containers (Cloud Run, Kubernetes, ECS).</strong> The scheduler places the instance (on Kubernetes, possibly after the Cluster Autoscaler or Karpenter adds a node, which is far slower than the pod itself), the image is pulled unless the node has it cached, the process starts, and traffic is routed only once the readiness check passes. Big images and slow startup make <a href="#autoscaling">autoscaling</a> late: the spike is already hitting the old instances while new ones boot.</li>
  <li><strong>Runtimes with a JIT</strong> (JVM, .NET). They pay class loading and framework start-up, then run slower until hot code is compiled. A Go binary is compiled ahead of time, so the runtime part is small; what remains is your own init and the network warm-up.</li>
  <li><strong>After every deploy.</strong> Even with no scale-out, a <a href="#rolling-deployments">rolling deployment</a> swaps warm instances for cold ones: empty caches, no pooled connections.</li>
</ul>

<h3>An instance's life</h3>
<figure class="diagram">
<svg viewBox="0 0 780 260" role="img" aria-label="State machine of an instance. No instance goes to starting on a request or scale-out. Starting goes to ready when init is done and the probe passes. Ready goes to idle when there is no traffic, and idle goes back to ready on the next request, which is a warm start. Idle goes to reclaimed after an idle timeout, a recycle or a deploy. From reclaimed, the next request pays a cold start again.">
  <defs><marker id="arr-cold-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="20" y="60" width="130" height="44" rx="8"/><text x="85" y="87" text-anchor="middle">no instance</text>
  <rect class="box accent" x="230" y="60" width="130" height="44" rx="8"/><text x="295" y="79" text-anchor="middle">starting</text><text x="295" y="95" text-anchor="middle" class="small">fetch · boot · init</text>
  <rect class="box ok" x="440" y="60" width="130" height="44" rx="8"/><text x="505" y="79" text-anchor="middle">ready (warm)</text><text x="505" y="95" text-anchor="middle" class="small">serves requests</text>
  <rect class="box" x="650" y="60" width="110" height="44" rx="8"/><text x="705" y="79" text-anchor="middle">idle</text><text x="705" y="95" text-anchor="middle" class="small">frozen / waiting</text>
  <rect class="box bad" x="650" y="180" width="110" height="40" rx="8"/><text x="705" y="205" text-anchor="middle">reclaimed</text>

  <path class="line" d="M150 82 H228" marker-end="url(#arr-cold-2)"/>
  <text x="190" y="40" text-anchor="middle" class="small">request or</text><text x="190" y="53" text-anchor="middle" class="small">scale-out</text>
  <path class="line" d="M360 82 H438" marker-end="url(#arr-cold-2)"/>
  <text x="400" y="40" text-anchor="middle" class="small">init done,</text><text x="400" y="53" text-anchor="middle" class="small">probe passes</text>
  <path class="line" d="M570 72 H648" marker-end="url(#arr-cold-2)"/>
  <text x="610" y="53" text-anchor="middle" class="small">no traffic</text>
  <path class="line ok" d="M648 94 H572" marker-end="url(#arr-cold-2)"/>
  <text x="610" y="118" text-anchor="middle" class="small">warm start</text>
  <path class="line" d="M705 104 V178" marker-end="url(#arr-cold-2)"/>
  <text x="695" y="148" text-anchor="end" class="small">idle timeout,</text><text x="695" y="162" text-anchor="end" class="small">recycle, deploy</text>
  <path class="line bad dashed" d="M650 200 H85 V106" marker-end="url(#arr-cold-2)"/>
  <text x="370" y="222" text-anchor="middle" class="small">the next request finds nothing warm and pays a cold start again</text>
</svg>
<figcaption>Only the green "warm start" edge is cheap. Every mitigation below either keeps instances in "ready", makes "starting" shorter, or stops traffic from reaching an instance before it is ready.</figcaption>
</figure>

<h3>Mitigations</h3>
<table>
  <tr><th>Technique</th><th>What it removes</th><th>Catch</th></tr>
  <tr><td><strong>Provisioned concurrency</strong> (Lambda)</td><td>Pre-initialized environments; AWS describes them as designed for double-digit millisecond responses</td><td>Charged while allocated, even idle; traffic above it falls back to on-demand environments (and their cold starts). Can be scheduled or target-tracked with Application Auto Scaling</td></tr>
  <tr><td><strong>SnapStart</strong> (Lambda)</td><td>Runs Init once at publish time, snapshots the microVM, and resumes new environments from it</td><td>Supported on Java 11+, Python 3.12+ and .NET 8+ managed runtimes, not on OS-only runtimes such as <code>provided.al2023</code> (where Go runs). Not combinable with provisioned concurrency. Anything unique made during init (IDs, random seeds, connections) is shared by every restored copy</td></tr>
  <tr><td><strong>Min instances</strong> (Cloud Run, or HPA <code>minReplicas</code>)</td><td>Never scales to zero, so a burst finds some warm instances</td><td>Idle instances cost money (on Cloud Run with request-based billing, at a lower idle rate). Only helps up to that count</td></tr>
  <tr><td><strong>Startup CPU boost</strong> (Cloud Run)</td><td>Extra CPU during startup and for 10 s after, so init runs faster</td><td>You pay for the boosted CPU during that window</td></tr>
  <tr><td><strong>Smaller artifact</strong></td><td>Less to download and unpack: small static Go binary, distroless or scratch image, fewer layers, fewer dependencies</td><td>Little; the main cost is build discipline</td></tr>
  <tr><td><strong>Lazy init</strong> (<code>sync.Once</code>, <code>sync.OnceValue</code>)</td><td>Work that only some requests need moves off the start-up path</td><td>The first request that needs it pays instead; on platforms where Init is pre-run (provisioned concurrency, SnapStart) eager init is better</td></tr>
  <tr><td><strong>Reuse globals across invocations</strong></td><td>Clients, pools and TLS sessions survive between requests on a warm instance</td><td>Don't keep request data in globals; check that a reused connection still works</td></tr>
  <tr><td><strong>Readiness gating</strong></td><td>No user request reaches an instance before it is warm (see <a href="#liveness-readiness-probes">probes</a>)</td><td>Doesn't shorten start-up; it hides it. Scale-up still arrives late</td></tr>
  <tr><td><strong>Keep-warm pings</strong></td><td>A scheduled request keeps one environment from being reclaimed</td><td>Weak: one ping keeps roughly one instance warm, a burst still cold-starts the rest, and platforms recycle environments anyway</td></tr>
</table>

<h2>Example</h2>
<p><strong>1. Eager vs lazy init.</strong> A service compiles 10,000 validation rules at start-up. Only <code>/validate</code> needs them; the health check does not. The same binary runs in both modes:</p>
<pre><code>// imports: fmt, net, net/http, os, regexp, sync
const numRules = 10000

func compileRules() []*regexp.Regexp {
	rules := make([]*regexp.Regexp, numRules)
	for i := range rules {
		rules[i] = regexp.MustCompile(fmt.Sprintf(&#96;^(sku|SKU)-%04d-[A-Z]{2,4}-v[0-9]+(&#92;.[0-9]+)*$&#96;, i))
	}
	return rules
}

var (
	eagerRules []*regexp.Regexp               // filled before main listens
	lazyRules  = sync.OnceValue(compileRules) // filled on first call
)

func rules() []*regexp.Regexp {
	if eagerRules != nil {
		return eagerRules
	}
	return lazyRules()
}

func main() {
	if os.Getenv("INIT") == "eager" {
		eagerRules = compileRules()
	}
	http.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "ok") // needs no rules
	})
	http.HandleFunc("/validate", func(w http.ResponseWriter, r *http.Request) {
		sku := r.URL.Query().Get("sku")
		for _, re := range rules() {
			if re.MatchString(sku) {
				fmt.Fprintln(w, "valid")
				return
			}
		}
		fmt.Fprintln(w, "invalid")
	})
	// ... listen on a free port, print it, http.Serve
}</code></pre>
<p>A test builds the binary once, then execs it 7 times per case and measures from process start to the first full response:</p>
<pre><code>$ go test -run TestColdStart -v   (median of 7 process starts, laptop run)
eager /healthz         start-&gt;first response   53.2 ms   second request   0.1 ms
lazy  /healthz         start-&gt;first response    6.7 ms   second request   0.1 ms
eager /validate?sku=x  start-&gt;first response   53.6 ms   second request   0.1 ms
lazy  /validate?sku=x  start-&gt;first response   53.6 ms   second request   0.2 ms</code></pre>
<ul>
  <li>The Go runtime and HTTP server start in about 5 ms. The other ~45 ms is <strong>our</strong> init, not Go.</li>
  <li>Lazy init gets the instance answering health checks (and joining the load balancer) in a tenth of the time. But the first <code>/validate</code> on a lazy instance still pays the full 50 ms: laziness moves the cost to a user request, it doesn't delete it.</li>
  <li>Pick by who pays. If the platform pre-runs init (provisioned concurrency, SnapStart, a readiness probe that waits for it), do expensive work eagerly. If the work is only needed on rare paths, do it lazily.</li>
</ul>
<p>To see what your own package-level variables and <code>init()</code> functions cost, Go has a built-in trace. Here the rules are compiled in a package-level <code>var</code> instead:</p>
<pre><code>$ GODEBUG=inittrace=1 ./inittrace     (last lines, laptop run)
init regexp @3.0 ms, 0 ms clock, 0 bytes, 0 allocs
init main @3.2 ms, 78 ms clock, 112187632 bytes, 1399853 allocs
10000 rules ready</code></pre>
<p>Each line is one package: when its init started, how long it took, and what it allocated. 78 ms and 1.4 million allocations in <code>main</code> stand out at once.</p>

<p><strong>2. Reuse what you built.</strong> The other half of a cold start is network warm-up. A handler that calls a downstream HTTPS service can build its client once per process, or once per invocation:</p>
<pre><code>// imports: crypto/tls, crypto/x509, io, net/http, sync, time
// Downstream is the URL and CA of the service our handler calls.
type Downstream struct {
	URL  string
	Pool *x509.CertPool
}

func newClient(d Downstream) *http.Client {
	return &amp;http.Client{
		Timeout:   2 * time.Second,
		Transport: &amp;http.Transport{TLSClientConfig: &amp;tls.Config{RootCAs: d.Pool}},
	}
}

// Good: one client per process, built on first use, reused by every
// later invocation in the same (warm) instance. Its Transport keeps the
// TLS connection alive between calls.
var (
	clientOnce sync.Once
	client     *http.Client
)

func HandleShared(d Downstream) error {
	clientOnce.Do(func() { client = newClient(d) })
	return call(client, d.URL)
}

// Bad: a new client (and a new connection pool) per invocation, so every
// call pays TCP + TLS setup again, even on a warm instance.
func HandlePerCall(d Downstream) error {
	c := newClient(d)
	defer c.CloseIdleConnections()
	return call(c, d.URL)
}</code></pre>
<pre><code>$ go test -run TestFirstVsLater -v   (laptop run, localhost TLS server)
shared client, 1st call    8089 µs
shared client, call 2       301 µs
shared client, call 3       180 µs
shared client, call 4        95 µs
per-call client, call 1    3393 µs
per-call client, call 2    3896 µs
per-call client, call 3    4021 µs</code></pre>
<p>The first call on the shared client pays client creation, a TCP connect and a TLS handshake. Later calls reuse the kept-alive connection and drop to 0.1–0.3 ms. The per-call client never gets warm: every invocation is a "network cold start", even on a warm instance. Against a real service across a network, each handshake adds round trips on top of this (see <a href="#latency">Latency</a>). The connection counts are deterministic, so they are pinned in an <code>Example</code> test:</p>
<pre><code>func ExampleHandleShared() {
	// ... httptest TLS server that counts new TCP connections in conns ...
	for range 5 {
		HandleShared(d)
	}
	fmt.Println("5 invocations, shared client:   connections =", conns.Swap(0))
	for range 5 {
		HandlePerCall(d)
	}
	fmt.Println("5 invocations, per-call client: connections =", conns.Load())
	// Output:
	// 5 invocations, shared client:   connections = 1
	// 5 invocations, per-call client: connections = 5
}</code></pre>

<p><strong>Real-world scenario (hypothetical numbers).</strong> A product API runs 4 pods. At 09:00 a campaign email lifts traffic from 300 to 1,500 req/s within a minute. The HPA asks for 16 pods, but each new pod takes 40 s: 10 s to pull a 900 MB image, 20 s for the framework to start, 10 s to warm its caches. For those 40 s the 4 old pods run at about 4× their target load and p99 climbs from 150 ms to 3 s. The team cuts the image to 60 MB, moves a catalogue preload behind <code>sync.OnceValue</code>, raises <code>minReplicas</code> to 6 for business hours and adds a readiness probe that passes only after the first cache fill. New pods are ready in 8 s, and the next campaign's p99 peaks at 400 ms.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Measuring only warm latency.</strong> A benchmark against a running instance never sees cold starts. Look at Lambda's <code>Init Duration</code>, pod start-to-ready time and latency right after a deploy or scale-out.</li>
  <li><strong>Creating clients inside the handler.</strong> A new <code>http.Client</code>, SDK client or <code>sql.DB</code> per invocation throws away the connection pool and pays a handshake every time. Create them once, at package level or behind <code>sync.Once</code>.</li>
  <li><strong>Unbounded work in <code>init()</code>.</strong> Network calls, large downloads or "warm the whole cache" at start-up make every scale-out slow, and on Lambda can hit the 10 s Init limit. Fetch what you need, lazily if possible, with a timeout.</li>
  <li><strong>Readiness that lies.</strong> A probe that returns 200 before the instance can serve sends users to a cold instance. One that waits for a remote dependency can take every pod out at once. Check local readiness (see <a href="#liveness-readiness-probes">probes</a>).</li>
  <li><strong>Paying for warmth you don't need.</strong> Provisioned concurrency and min instances bill while idle. Size them from measured concurrency (AWS suggests about 10% above typical peak), schedule them for business hours, and leave asynchronous, latency-tolerant work cold.</li>
  <li><strong>State captured in a snapshot.</strong> With SnapStart, a random seed, unique ID or open socket created during Init is copied into every restored environment. Generate unique values and connections after restore.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>A cold start is fetch + boot + your init + warm-up, paid by the first request on a new instance. It shows up on spikes, deploys and low-traffic functions, right in your p99.</li>
  <li>Go starts in milliseconds; what's slow is usually your own init and the first connection. Measure it with <code>GODEBUG=inittrace=1</code> and start-to-first-response timing.</li>
  <li>Keep instances warm (provisioned concurrency, min instances), make starting cheaper (small images, lazy init), and keep users off cold instances (readiness gating).</li>
  <li>Build clients and pools once per process and reuse them across invocations.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#autoscaling">Autoscaling</a> · <a href="#serverless-limits">Serverless Limits</a> · <a href="#liveness-readiness-probes">Liveness &amp; Readiness Probes</a> · <a href="#latency">Latency</a> · <a href="#tail-latency">Tail Latency</a> · <a href="#docker">Docker</a></p>
`;
CONTENT["serverless-limits"] = `
<p class="tldr"><strong>TL;DR</strong>: Serverless functions (AWS Lambda, Cloud Run and friends) remove servers from your to-do list, but each invocation lives inside a box with hard walls: a maximum duration, a payload size, a memory size that also sets your CPU, a concurrency quota and no life after the response. Design for the walls up front, and serverless is cheap and calm. Hit them in production, and you get timeouts, 413s and a database drowning in connections.</p>

<h2>The problem it solves</h2>
<p>Function-as-a-Service gives you scaling, patching and per-request billing for free. The price is a contract you don't control. A container on your own cluster can run for a week, return a 2 GB response and keep a background goroutine alive forever. A function can't. Most production incidents with serverless are not "Lambda is down"; they are a design that quietly assumed one of these was unlimited:</p>
<ul>
  <li>The request takes longer than the function or gateway timeout.</li>
  <li>The request or response is bigger than the invocation payload.</li>
  <li>Traffic needs more concurrent instances than the account quota, or arrives faster than the platform's scaling rate.</li>
  <li>Each concurrent instance opens its own database connections.</li>
  <li>Work started "in the background" after returning never finishes.</li>
</ul>
<p>This page lists the walls (with numbers checked against the providers' docs) and the code patterns that stay inside them. Start-up latency is a separate topic: see <a href="#cold-starts">Cold Starts</a>.</p>

<h2>How it works</h2>
<p>On Lambda, one execution environment handles <strong>one request at a time</strong>. More concurrent requests mean more environments: concurrency ≈ requests per second × average duration in seconds (the formula from the Lambda docs). 200 req/s at 250 ms needs about 50 environments. Every limit below applies to each of those environments, or to the account as a whole.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="A request path with its limits. Client to API Gateway: 29 second default integration timeout, 10 MB payload, 10,000 requests per second account throttle. API Gateway to a Lambda invocation: up to 30 minutes, 128 to 10,240 MB memory with CPU proportional, 6 MB synchronous payload each way, /tmp 512 MB to 10 GB, one request per environment. Account: 1,000 concurrent executions by default, each function adds at most 1,000 environments every 10 seconds. Lambda to database: every environment holds its own connections.">
  <defs><marker id="arr-sless-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="20" y="70" width="90" height="44" rx="8"/><text x="65" y="97" text-anchor="middle">client</text>
  <rect class="box accent" x="160" y="60" width="150" height="64" rx="8"/><text x="235" y="84" text-anchor="middle" class="title">API Gateway</text><text x="235" y="102" text-anchor="middle" class="small">REST API</text>
  <rect class="box ok" x="360" y="40" width="230" height="104" rx="8"/><text x="475" y="64" text-anchor="middle" class="title">Lambda invocation</text><text x="475" y="84" text-anchor="middle" class="small">one request per environment</text><text x="475" y="100" text-anchor="middle" class="small">frozen after it returns</text><text x="475" y="116" text-anchor="middle" class="small">environments recycled every few hours</text>
  <rect class="box" x="640" y="70" width="120" height="44" rx="8"/><text x="700" y="97" text-anchor="middle">database</text>
  <path class="line" d="M110 92 H158" marker-end="url(#arr-sless-1)"/>
  <path class="line" d="M310 92 H358" marker-end="url(#arr-sless-1)"/>
  <path class="line bad" d="M590 92 H638" marker-end="url(#arr-sless-1)"/>

  <text x="235" y="160" text-anchor="middle" class="small">29 s integration timeout</text>
  <text x="235" y="175" text-anchor="middle" class="small">(default; raisable for</text>
  <text x="235" y="190" text-anchor="middle" class="small">Regional and private APIs)</text>
  <text x="235" y="208" text-anchor="middle" class="small">10 MB payload</text>
  <text x="235" y="223" text-anchor="middle" class="small">10,000 req/s account throttle</text>

  <text x="475" y="160" text-anchor="middle" class="small">timeout up to 30 min</text>
  <text x="475" y="175" text-anchor="middle" class="small">memory 128–10,240 MB; CPU scales with it</text>
  <text x="475" y="190" text-anchor="middle" class="small">6 MB request / 6 MB response (sync)</text>
  <text x="475" y="205" text-anchor="middle" class="small">1 MB async event · /tmp 512 MB–10 GB</text>
  <text x="475" y="220" text-anchor="middle" class="small">1,024 file descriptors and threads</text>

  <text x="700" y="160" text-anchor="middle" class="small">N environments</text>
  <text x="700" y="175" text-anchor="middle" class="small">= N connection pools</text>

  <rect class="box bad" x="160" y="250" width="600" height="56" rx="8"/>
  <text x="460" y="273" text-anchor="middle">Account, per Region: 1,000 concurrent executions by default (shared by all functions)</text>
  <text x="460" y="293" text-anchor="middle" class="small">each function can add at most 1,000 execution environments every 10 seconds; beyond that: 429 throttles</text>
</svg>
<figcaption>Lambda and API Gateway REST API defaults from the AWS quota pages, as of November 2026. The smallest wall on the path wins: a 10-minute function behind API Gateway still answers the client in 29 s or not at all.</figcaption>
</figure>

<h3>The limits, with numbers</h3>
<table>
  <tr><th>Limit</th><th>AWS Lambda</th><th>Google Cloud Run (services)</th><th>What breaks</th></tr>
  <tr><td>Max duration</td><td>1,800 s (30 min) per invocation. Older docs and many articles still say 15 min (900 s)</td><td>60 min per request</td><td>Long exports, big imports, slow third parties</td></tr>
  <tr><td>Front-door timeout</td><td>API Gateway REST: 50 ms–29 s, raisable for Regional/private APIs (may lower your throttle quota)</td><td>(the request timeout above)</td><td>Client sees 504 while the function keeps running and billing</td></tr>
  <tr><td>Memory / CPU</td><td>128–10,240 MB in 1 MB steps; CPU is proportional, 1,769 MB ≈ 1 vCPU</td><td>Up to 32 GiB and 8 vCPU per instance</td><td>A 128 MB function is also a slow one</td></tr>
  <tr><td>Payload</td><td>6 MB request and 6 MB response (sync); 200 MB streamed response; 1 MB async event</td><td>32 MiB HTTP/1 request (no limit for HTTP/2)</td><td>Big uploads, CSV/PDF downloads, batch results</td></tr>
  <tr><td>Local disk</td><td><code>/tmp</code> 512–10,240 MB</td><td>In-memory filesystem (counts against memory)</td><td>Unpacking archives, ML models</td></tr>
  <tr><td>Code size</td><td>50 MB zip upload, 250 MB unzipped incl. layers, 10 GB container image</td><td>Container image</td><td>Fat dependencies, bundled models</td></tr>
  <tr><td>Concurrency</td><td>1,000 per Region per account by default (new accounts start lower); 1 request per environment</td><td>Up to 1,000 concurrent requests per instance (80 by default in the console); instance quota per project and region</td><td>Spikes get 429s; one noisy function starves the others</td></tr>
  <tr><td>Scaling rate</td><td>+1,000 environments per 10 s per function</td><td>(platform-managed)</td><td>A cliff-edge spike queues or throttles</td></tr>
  <tr><td>After the response</td><td>Environment frozen; unfinished goroutines resume only if it is reused</td><td>CPU throttled outside requests unless instance-based billing</td><td>"Fire and forget" work silently lost</td></tr>
</table>
<p>Sources: AWS Lambda quotas, Lambda scaling behaviour and API Gateway quota pages; Google Cloud Run quotas and concurrency pages. Quotas change: check them for your account (the Service Quotas console shows the real values) before you design around a number.</p>

<h3>The connection storm</h3>
<figure class="diagram">
<svg viewBox="0 0 780 270" role="img" aria-label="Before and after. Before: 400 concurrent function environments each open their own connections directly to a database configured for 500 connections; with 2 connections each it is over the limit and new ones are refused. After: the same environments connect to a proxy that keeps a small pool of 50 connections to the database, and reserved concurrency caps the function at 400.">
  <defs><marker id="arr-sless-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="190" y="26" text-anchor="middle" class="title">Before: every environment dials the DB</text>
  <rect class="box ok" x="20" y="50" width="110" height="30" rx="6"/><text x="75" y="70" text-anchor="middle" class="small">fn env 1</text>
  <rect class="box ok" x="20" y="90" width="110" height="30" rx="6"/><text x="75" y="110" text-anchor="middle" class="small">fn env 2</text>
  <text x="75" y="142" text-anchor="middle" class="small">…</text>
  <rect class="box ok" x="20" y="156" width="110" height="30" rx="6"/><text x="75" y="176" text-anchor="middle" class="small">fn env 400</text>
  <rect class="box bad" x="250" y="90" width="120" height="56" rx="8"/><text x="310" y="113" text-anchor="middle">database</text><text x="310" y="131" text-anchor="middle" class="small">max 500 conns</text>
  <path class="line bad" d="M130 65 L248 104" marker-end="url(#arr-sless-2)"/>
  <path class="line bad" d="M130 105 L248 114" marker-end="url(#arr-sless-2)"/>
  <path class="line bad" d="M130 171 L248 132" marker-end="url(#arr-sless-2)"/>
  <text x="190" y="215" text-anchor="middle" class="small">400 envs × 2 pooled conns = 800 &gt; 500</text>
  <text x="190" y="232" text-anchor="middle" class="small">"too many connections", retries make it worse</text>

  <path class="line dashed" d="M400 20 V250" style="stroke: var(--line)"/>

  <text x="590" y="26" text-anchor="middle" class="title">After: proxy + concurrency cap</text>
  <rect class="box ok" x="420" y="50" width="100" height="30" rx="6"/><text x="470" y="70" text-anchor="middle" class="small">fn env 1</text>
  <rect class="box ok" x="420" y="90" width="100" height="30" rx="6"/><text x="470" y="110" text-anchor="middle" class="small">fn env 2</text>
  <text x="470" y="142" text-anchor="middle" class="small">…</text>
  <rect class="box ok" x="420" y="156" width="100" height="30" rx="6"/><text x="470" y="176" text-anchor="middle" class="small">fn env 400</text>
  <rect class="box accent" x="560" y="90" width="90" height="56" rx="8"/><text x="605" y="113" text-anchor="middle">proxy</text><text x="605" y="131" text-anchor="middle" class="small">pools conns</text>
  <rect class="box ok" x="680" y="90" width="90" height="56" rx="8"/><text x="725" y="113" text-anchor="middle">database</text><text x="725" y="131" text-anchor="middle" class="small">50 conns</text>
  <path class="line" d="M520 65 L558 104" marker-end="url(#arr-sless-2)"/>
  <path class="line" d="M520 105 L558 114" marker-end="url(#arr-sless-2)"/>
  <path class="line" d="M520 171 L558 132" marker-end="url(#arr-sless-2)"/>
  <path class="line ok" d="M650 118 H678" marker-end="url(#arr-sless-2)"/>
  <text x="590" y="215" text-anchor="middle" class="small">reserved concurrency caps the function at 400;</text>
  <text x="590" y="232" text-anchor="middle" class="small">the proxy multiplexes them onto a small pool</text>
</svg>
<figcaption>Hypothetical numbers. Functions scale faster than databases. Cap the function (reserved concurrency is both a floor and a ceiling) and put a pooler such as RDS Proxy or PgBouncer between them; see <a href="#connection-pooling">Connection Pooling</a>.</figcaption>
</figure>

<h2>Example</h2>
<p>A report export written as a Lambda-style handler: a plain Go function <code>Handle(ctx, Event) (Response, error)</code>, with no AWS SDK, so it runs in a unit test. (In production, <code>github.com/aws/aws-lambda-go/lambda</code> calls a function of this shape and passes a <code>ctx</code> whose deadline is the function timeout.) It handles three walls:</p>
<ul>
  <li><strong>Duration</strong>: it reads <code>ctx.Deadline()</code>, stops starting new work 300 ms before it, and returns a <code>Next</code> cursor so the caller (a queue, a Step Functions loop) can invoke it again.</li>
  <li><strong>Payload</strong>: results over 6 MB go to object storage, and the response carries only the location.</li>
  <li><strong>Downstream capacity</strong>: the fan-out is capped at 8 in-flight shards with <code>errgroup.SetLimit</code>, whatever the input size.</li>
</ul>
<pre><code>// imports: bytes, context, errors, fmt, sync, sync/atomic, time,
//          golang.org/x/sync/errgroup
const (
	MaxPayload   = 6 &lt;&lt; 20                // sync response limit (6 MB)
	SafetyMargin = 300 * time.Millisecond // stop this long before the deadline
	MaxInFlight  = 8                      // what the database pool can take
)

type Event struct {
	ReportID string
	Shards   int // units of work
	From     int // resume point from a previous invocation
}

type Response struct {
	Done      bool   // false: call again with From = Next
	Next      int    // first shard not processed yet
	Location  string // set when the result went to object storage
	Inline    []byte // set when the result is small enough to return
	MaxActive int64  // peak concurrent shard workers (for the demo)
}

// ObjectStore is the slice of S3/GCS that the handler needs.
type ObjectStore interface {
	Put(ctx context.Context, key string, data []byte) (string, error)
}

// Work processes one shard; in real life a DB query or an API call.
type Work func(ctx context.Context, shard int) ([]byte, error)

func Handle(ctx context.Context, ev Event, work Work, store ObjectStore) (Response, error) {
	deadline, ok := ctx.Deadline()
	if !ok {
		return Response{}, errors.New("no deadline: refusing to run unbounded")
	}
	// Our own budget ends before the platform's hard kill.
	budget, cancel := context.WithDeadline(ctx, deadline.Add(-SafetyMargin))
	defer cancel()

	var (
		mu      sync.Mutex
		results = make(map[int][]byte)
		active  atomic.Int64
		peak    atomic.Int64
	)
	g, gctx := errgroup.WithContext(budget)
	g.SetLimit(MaxInFlight) // fan out, but never more than the DB can take
	next := ev.From
	for ; next &lt; ev.Shards; next++ {
		if gctx.Err() != nil {
			break // out of budget: stop starting new work
		}
		shard := next
		g.Go(func() error {
			n := active.Add(1)
			defer active.Add(-1)
			for p := peak.Load(); n &gt; p &amp;&amp; !peak.CompareAndSwap(p, n); p = peak.Load() {
			}
			out, err := work(gctx, shard)
			if err != nil {
				return err
			}
			mu.Lock()
			results[shard] = out
			mu.Unlock()
			return nil
		})
	}
	err := g.Wait()
	if err != nil &amp;&amp; !errors.Is(err, context.DeadlineExceeded) {
		return Response{}, err
	}
	// Resume from the first shard that has no result.
	done := ev.From
	for done &lt; ev.Shards &amp;&amp; results[done] != nil {
		done++
	}

	var buf bytes.Buffer
	for s := ev.From; s &lt; done; s++ {
		buf.Write(results[s])
	}
	resp := Response{Done: done == ev.Shards, Next: done, MaxActive: peak.Load()}
	if buf.Len() &lt;= MaxPayload {
		resp.Inline = buf.Bytes()
		return resp, nil
	}
	// Too big for the response: write it to storage, return a pointer.
	// Use the parent ctx: the work budget is spent, the upload must still run.
	key := fmt.Sprintf("reports/%s/%d-%d", ev.ReportID, ev.From, done)
	loc, err := store.Put(ctx, key, buf.Bytes())
	if err != nil {
		return Response{}, err
	}
	resp.Location = loc
	return resp, nil
}</code></pre>
<p>An 800-shard report at 50 ms per shard is 40 s of work, or 5 s at 8-way parallelism. With a simulated 3 s timeout it can't finish in one invocation, so it doesn't try:</p>
<pre><code>$ go test -run TestReportAcrossInvocations -v   (laptop run; each invocation gets a simulated 3 s timeout)
invocation 1: shards   0..415 in 2.75s, peak workers 8, done=false -&gt; s3://reports-bucket/reports/r-7/0-416
invocation 2: shards 416..799 in 2.47s, peak workers 8, done=true -&gt; s3://reports-bucket/reports/r-7/416-800</code></pre>
<p>Each invocation ends at about 2.7 s (3 s minus the margin), never in a platform timeout. Each saves a 40 MB chunk to storage instead of failing the 6 MB response limit, and the peak never exceeds 8 workers. The exact split point (416 here) depends on timing; the deterministic parts are pinned in an <code>Example</code>:</p>
<pre><code>func ExampleHandle() {
	store := memStore{}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	small, _ := Handle(ctx, Event{ReportID: "a", Shards: 10}, slowShard, store)
	fmt.Printf("10 shards:  done=%v inline=%d KB location=%q&#92;n", small.Done, len(small.Inline)&gt;&gt;10, small.Location)

	big, _ := Handle(ctx, Event{ReportID: "b", Shards: 100}, slowShard, store)
	fmt.Printf("100 shards: done=%v inline=%d KB location=%q stored=%d KB&#92;n",
		big.Done, len(big.Inline)&gt;&gt;10, big.Location, len(store[big.Location[len("s3://reports-bucket/"):]])&gt;&gt;10)
	fmt.Println("peak workers &lt;= cap:", big.MaxActive &lt;= MaxInFlight)

	_, err := Handle(context.Background(), Event{Shards: 1}, slowShard, store)
	fmt.Println(err)
	// Output:
	// 10 shards:  done=true inline=1000 KB location=""
	// 100 shards: done=true inline=0 KB location="s3://reports-bucket/reports/b/0-100" stored=10000 KB
	// peak workers &lt;= cap: true
	// no deadline: refusing to run unbounded
}</code></pre>
<p>Three details carry the design. The handler <em>refuses</em> a context without a deadline, because unbounded work is the bug. The upload uses the parent <code>ctx</code>, not the spent work budget, so the margin is what pays for it. And the resume point is the first shard <em>without</em> a result, so shards cancelled mid-flight are redone next time rather than lost; that only works because shards are <a href="#idempotency">idempotent</a>.</p>

<p><strong>Real-world scenario (hypothetical numbers).</strong> An "export orders as CSV" endpoint runs on Lambda behind API Gateway. For most customers it takes 2 s and returns 300 KB. The largest customer has 2 million orders: the query takes 45 s and the file is 180 MB. They get a 504 at 29 s, retry three times, and each retry runs a 45 s query against the primary database. The fix: the endpoint enqueues a job and returns <code>202</code> with a job ID; a worker function processes it in deadline-aware chunks, streams the file to object storage, and the client downloads it through a pre-signed URL. Nothing large passes through the gateway or the response payload.</p>

<h3>Serverless or containers?</h3>
<table>
  <tr><th>Situation</th><th>Better fit</th><th>Why</th></tr>
  <tr><td>Spiky or low traffic, idle most of the day</td><td>Serverless</td><td>Scale to zero; you pay per request (see <a href="#cost-optimization">Cost Optimization</a>)</td></tr>
  <tr><td>Event glue: S3 upload, queue message, cron, webhook</td><td>Serverless</td><td>Short, independent, retried by the platform</td></tr>
  <tr><td>Steady high traffic, 24/7</td><td>Containers / VMs</td><td>Per-request pricing loses to a busy, right-sized fleet</td></tr>
  <tr><td>Long-lived connections: WebSockets, gRPC streams, consumers</td><td>Containers</td><td>Functions end per invocation; gateways add their own connection limits</td></tr>
  <tr><td>Jobs longer than the max duration, or needing big local state</td><td>Containers / batch jobs</td><td>Or split them into checkpointed chunks as above</td></tr>
  <tr><td>Strict p99 on every request</td><td>Containers, or functions with provisioned concurrency</td><td>Cold starts and per-environment warm-up hit the tail</td></tr>
  <tr><td>Heavy use of a relational DB</td><td>Containers, or functions behind a pooler with capped concurrency</td><td>Connection storms</td></tr>
</table>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Function timeout longer than the gateway timeout.</strong> The client gave up at 29 s; the function runs on, holds a DB connection and bills you, and the client's retry starts a second copy. Set the function timeout below the front door's, or make the endpoint asynchronous.</li>
  <li><strong>Fire-and-forget goroutines.</strong> <code>go sendAnalytics()</code> before <code>return</code> looks fine locally. On Lambda the environment freezes after the response; the goroutine runs only if and when that environment is reused. Finish the work before returning, or put it on a queue.</li>
  <li><strong>Treating memory as only memory.</strong> CPU scales with the memory setting. A CPU-bound function at 128 MB can be slower <em>and</em> more expensive than at 1,024 MB, because it runs many times longer. Measure duration × memory at a few sizes.</li>
  <li><strong>One function uses the whole account.</strong> The 1,000 concurrency default is shared by every function in the Region. A runaway consumer can throttle your checkout API. Use reserved concurrency to protect critical functions and cap noisy ones.</li>
  <li><strong>Retries multiply load.</strong> Async invocations and event sources retry failures. A function that times out because the DB is slow is retried and makes the DB slower. Use timeouts, <a href="#dead-letter-queues">dead-letter queues</a> and idempotent handlers.</li>
  <li><strong>Observability and lock-in.</strong> No SSH, no long-running profiler, logs per invocation. And the event shapes, triggers and IAM wiring are provider-specific. Keep business logic in plain Go functions (like <code>Handle</code> above) with a thin adapter per platform, so moving to a container is a new <code>main</code>, not a rewrite.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Every invocation lives inside hard limits: duration, payload, memory (and so CPU), disk, concurrency and scaling rate. The tightest one on the whole path wins, often the gateway's 29 s.</li>
  <li>Respect <code>ctx.Deadline()</code>: stop early, checkpoint, and resume in another invocation.</li>
  <li>Large data goes through object storage, not through the response; fan-out goes through a concurrency cap.</li>
  <li>Protect the database with capped concurrency and a connection pooler; serverless scales faster than anything behind it.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#cold-starts">Cold Starts</a> · <a href="#connection-pooling">Connection Pooling</a> · <a href="#timeouts">Timeouts</a> · <a href="#cost-optimization">Cost Optimization</a> · <a href="#message-queues">Message Queues</a> · <a href="#api-gateways">API Gateways</a></p>
`;
CONTENT["cost-optimization"] = `
<p class="tldr"><strong>TL;DR</strong>: Cost is a design property, like latency or availability. The cloud bills you for what you <em>provision and move</em>, not for what you use well. Measure the bill per unit of business (per request, per user, per tenant), find the few line items that dominate, and pull the levers that fit your traffic shape: right-size, scale with demand, buy commitments for the steady base, use spot for interruptible work, and stop paying for bytes and logs nobody needs.</p>

<h2>The problem it solves</h2>
<p>A service can be fast, reliable and scalable and still be a failure if it costs more to run than it earns. Cloud costs drift up quietly: an instance size picked for a launch and never revisited, a dev cluster running all weekend, a debug log level left on, a cross-zone chatty service, an S3 bucket of five-year-old exports. Nobody decided to spend the money; nobody was watching it either.</p>
<p>Two habits fix most of this. First, <strong>unit economics</strong>: divide cost by a business unit. "We spend 40,000 a month" says nothing; "we spend 0.43 per million requests, up from 0.31 last quarter" is a number an engineer can act on, and it separates healthy growth (more users, same unit cost) from waste (same users, higher unit cost). Second, <strong>ownership</strong>: every resource is tagged with a team and service, so each team sees its own bill (showback) and can be asked about it.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Where cloud money goes and how to turn it into a unit cost. Five buckets: compute (instances, containers, functions), storage (disks, object storage, snapshots), data transfer (egress to the internet, cross-zone and cross-region, NAT processing), managed services (databases, queues, caches), and observability (log ingestion and retention, metric series, traces). They add up to the monthly bill, split by tags per team and service, then divided by a business unit such as requests, active users or tenants to get cost per unit.">
  <defs><marker id="arr-cost-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="20" width="230" height="44" rx="6"/><text x="135" y="39" text-anchor="middle">compute</text><text x="135" y="55" text-anchor="middle" class="small">instances · containers · functions</text>
  <rect class="box" x="20" y="74" width="230" height="44" rx="6"/><text x="135" y="93" text-anchor="middle">storage</text><text x="135" y="109" text-anchor="middle" class="small">disks · object storage · snapshots</text>
  <rect class="box bad" x="20" y="128" width="230" height="44" rx="6"/><text x="135" y="147" text-anchor="middle">data transfer</text><text x="135" y="163" text-anchor="middle" class="small">egress · cross-zone · NAT processing</text>
  <rect class="box" x="20" y="182" width="230" height="44" rx="6"/><text x="135" y="201" text-anchor="middle">managed services</text><text x="135" y="217" text-anchor="middle" class="small">databases · queues · caches</text>
  <rect class="box bad" x="20" y="236" width="230" height="44" rx="6"/><text x="135" y="255" text-anchor="middle">observability</text><text x="135" y="271" text-anchor="middle" class="small">log volume · metric series · traces</text>
  <path class="line" d="M250 42 L318 140" marker-end="url(#arr-cost-1)"/>
  <path class="line" d="M250 96 L318 144" marker-end="url(#arr-cost-1)"/>
  <path class="line" d="M250 150 H318" marker-end="url(#arr-cost-1)"/>
  <path class="line" d="M250 204 L318 156" marker-end="url(#arr-cost-1)"/>
  <path class="line" d="M250 258 L318 160" marker-end="url(#arr-cost-1)"/>
  <rect class="box accent" x="320" y="122" width="120" height="56" rx="8"/><text x="380" y="146" text-anchor="middle">monthly bill</text><text x="380" y="164" text-anchor="middle" class="small">split by tags</text>
  <path class="line" d="M440 150 H488" marker-end="url(#arr-cost-1)"/>
  <rect class="box" x="490" y="122" width="110" height="56" rx="8"/><text x="545" y="146" text-anchor="middle">÷ units</text><text x="545" y="164" text-anchor="middle" class="small">requests · users</text>
  <path class="line" d="M600 150 H648" marker-end="url(#arr-cost-1)"/>
  <rect class="box ok" x="650" y="122" width="110" height="56" rx="8"/><text x="705" y="146" text-anchor="middle">unit cost</text><text x="705" y="164" text-anchor="middle" class="small">per 1M requests</text>
  <text x="560" y="214" text-anchor="middle" class="small">Track unit cost per service over time.</text>
  <text x="560" y="230" text-anchor="middle" class="small">Rising unit cost = waste; rising total with flat</text>
  <text x="560" y="246" text-anchor="middle" class="small">unit cost = growth.</text>
</svg>
<figcaption>The red buckets are the ones teams most often forget: they don't show up in a capacity plan, and they grow with traffic and with debugging habits.</figcaption>
</figure>

<h3>The levers</h3>
<table>
  <tr><th>Lever</th><th>What it saves</th><th>Catch</th></tr>
  <tr><td><strong>Right-size</strong></td><td>Instances, pods and databases sized from measured CPU/memory (p95 over weeks), not launch-day guesses. Includes Kubernetes requests: unused requests are paid-for empty space</td><td>Too tight and you lose headroom for spikes and GC; resize in steps and watch p99</td></tr>
  <tr><td><strong>Autoscale, scale to zero</strong></td><td>Pay for the daily curve instead of the peak (<a href="#autoscaling">Autoscaling</a>); dev/test environments off at night; serverless or KEDA for idle workloads</td><td>Cold starts and minimum replicas for availability put a floor under it (<a href="#cold-starts">Cold Starts</a>)</td></tr>
  <tr><td><strong>Spot / preemptible</strong></td><td>AWS quotes spot capacity at up to 90% off on-demand prices</td><td>Can be reclaimed: on AWS with a two-minute notice. Use for stateless, retryable work (batch, CI, stateless web tiers across many instance types), never for the only copy of state</td></tr>
  <tr><td><strong>Commitments</strong></td><td>Savings Plans, Reserved Instances (AWS) or committed-use discounts (GCP) for the always-on base. AWS quotes up to 66% (Compute Savings Plans) and up to 72% (EC2 Instance Savings Plans), for a 1- or 3-year term</td><td>You pay for the commitment whether you use it or not; commit to the floor of your usage, not the average</td></tr>
  <tr><td><strong>ARM instances</strong></td><td>AWS says Graviton instances cost up to 20% less than comparable x86 instances. Go cross-compiles with <code>GOARCH=arm64</code></td><td>Benchmark your workload; check native dependencies and container images are multi-arch</td></tr>
  <tr><td><strong>Storage tiers + lifecycle</strong></td><td>Move old objects to colder tiers, expire temp data, delete orphaned disks and old snapshots</td><td>Cold tiers charge for retrieval and minimum storage time; don't tier data you read daily</td></tr>
  <tr><td><strong>Cache and CDN offload</strong></td><td>Each hit is a request your origin, database and egress don't pay for (<a href="#caching">Caching</a>, <a href="#cdn">CDN</a>)</td><td>Invalidation complexity; the cache itself costs memory</td></tr>
  <tr><td><strong>Cut data transfer</strong></td><td>Keep chatty services in the same zone, compress, use private endpoints instead of NAT for cloud APIs</td><td>Single-zone placement trades away some availability</td></tr>
  <tr><td><strong>Observability budget</strong></td><td>Lower log levels and sample in production, shorter retention, bounded metric labels (<a href="#logging">Logging</a>, <a href="#metrics">Metrics</a>)</td><td>Cut too much and incidents get harder to debug; keep errors and traces of slow requests</td></tr>
  <tr><td><strong>Delete idle resources</strong></td><td>Unattached volumes, idle load balancers, forgotten test clusters, unused IPs</td><td>Needs tags to know who owns what before deleting</td></tr>
</table>
<p>Vendor figures are AWS's own "up to" claims from its Spot, Savings Plans and Graviton pages as of November 2026; your real saving depends on the instance family, region and workload.</p>

<div class="callout warn"><strong>The hidden meter: NAT and egress.</strong> On AWS a NAT gateway is charged for every hour it exists <em>and</em> for every gigabyte it processes, and standard data transfer charges apply on top. A fleet of private pods pulling container images, calling S3 or shipping logs through a NAT gateway pays for every byte twice. VPC endpoints for S3 and other AWS APIs, image caches and same-zone placement often cut a line item nobody budgeted for.</div>

<h3>Cardinality is a cost</h3>
<p>A metric with labels creates one time series per combination of label values. <code>http_requests_total{route, status, customer_id}</code> with 50 routes, 10 status codes and 20,000 customers is up to 10 million series, and metric backends charge (in money or memory) per series. Logs are priced per byte ingested and per day retained. Rules of thumb: no unbounded values (user IDs, request IDs, full URLs) as metric labels; put them in logs or traces instead; log at <code>INFO</code> in production and sample noisy success logs.</p>

<h3>The FinOps loop</h3>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="The FinOps Framework's three phases as a loop. Inform: tag resources, allocate costs to teams, show unit cost and forecasts. Optimize: find savings such as right-sizing, commitments, spot and deleting waste. Operate: put changes into action, add policies, budgets and alerts, and review regularly. Operate feeds back into Inform.">
  <defs><marker id="arr-cost-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="30" y="40" width="200" height="110" rx="10"/>
  <text x="130" y="66" text-anchor="middle" class="title">Inform</text>
  <text x="130" y="88" text-anchor="middle" class="small">tag every resource</text>
  <text x="130" y="104" text-anchor="middle" class="small">allocate cost to teams</text>
  <text x="130" y="120" text-anchor="middle" class="small">unit cost, forecasts</text>
  <rect class="box ok" x="290" y="40" width="200" height="110" rx="10"/>
  <text x="390" y="66" text-anchor="middle" class="title">Optimize</text>
  <text x="390" y="88" text-anchor="middle" class="small">right-size, autoscale</text>
  <text x="390" y="104" text-anchor="middle" class="small">commitments, spot</text>
  <text x="390" y="120" text-anchor="middle" class="small">delete waste</text>
  <rect class="box" x="550" y="40" width="200" height="110" rx="10"/>
  <text x="650" y="66" text-anchor="middle" class="title">Operate</text>
  <text x="650" y="88" text-anchor="middle" class="small">ship the changes</text>
  <text x="650" y="104" text-anchor="middle" class="small">budgets, alerts, policies</text>
  <text x="650" y="120" text-anchor="middle" class="small">review every month</text>
  <path class="line" d="M230 95 H288" marker-end="url(#arr-cost-2)"/>
  <path class="line" d="M490 95 H548" marker-end="url(#arr-cost-2)"/>
  <path class="line dashed" d="M650 150 V200 H130 V152" marker-end="url(#arr-cost-2)"/>
  <text x="390" y="222" text-anchor="middle" class="small">repeat: each pass starts from fresher data and a smaller list of waste</text>
</svg>
<figcaption>The three phases of the FinOps Framework, maintained by the FinOps Foundation (a Linux Foundation project). FinOps is a practice shared by engineering, finance and product, not a tool.</figcaption>
</figure>

<h2>Example</h2>
<p>Which hosting model is cheapest depends on the traffic shape, so model it before you migrate anything. This small Go model compares three ways to run the same service over one day of a shop's traffic (quiet at night, peak at lunch):</p>
<ul>
  <li><strong>Always-on</strong>: a fixed fleet sized for the daily peak plus 20% headroom.</li>
  <li><strong>Autoscaled</strong>: each hour runs just enough instances for that hour, never fewer than 2.</li>
  <li><strong>Serverless</strong>: pay per request and per GB-second (40 ms at 512 MB per request).</li>
</ul>
<pre><code>// imports: math, slices. HYPOTHETICAL prices; the method is the point, not the numbers.
type Prices struct {
	InstanceHour float64 // one instance, per hour
	PerMillion   float64 // serverless: per 1M requests
	PerGBSecond  float64 // serverless: per GB-second of duration
}

type Workload struct {
	Hourly      [24]float64 // average req/s in each hour of the day
	PerInstance float64     // req/s one instance handles at target utilization
	Headroom    float64     // e.g. 1.2 = keep 20% spare
	MinReplicas int         // autoscaler floor (for availability)
	DurationSec float64     // serverless: billed duration per request
	MemoryGB    float64     // serverless: configured memory
}

func (w Workload) requests() (perHour [24]float64, total float64) {
	for h, rps := range w.Hourly {
		perHour[h] = rps * 3600
		total += perHour[h]
	}
	return perHour, total
}

func (w Workload) instancesFor(rps float64) int {
	return int(math.Ceil(rps * w.Headroom / w.PerInstance))
}

// AlwaysOn: a fixed fleet sized for the daily peak, running 24 h.
func AlwaysOn(w Workload, p Prices) float64 {
	n := max(w.instancesFor(slices.Max(w.Hourly[:])), w.MinReplicas)
	return float64(n) * 24 * p.InstanceHour
}

// Autoscaled: each hour runs just enough instances, never below the floor.
func Autoscaled(w Workload, p Prices) float64 {
	var c float64
	for _, rps := range w.Hourly {
		c += float64(max(w.instancesFor(rps), w.MinReplicas)) * p.InstanceHour
	}
	return c
}

// Serverless: pay per request and per GB-second; zero traffic costs zero.
func Serverless(w Workload, p Prices) float64 {
	_, total := w.requests()
	return total/1e6*p.PerMillion + total*w.DurationSec*w.MemoryGB*p.PerGBSecond
}</code></pre>
<p>Inputs. <strong>All prices are hypothetical round numbers</strong>, chosen to be easy to follow; plug in your provider's current prices for a real decision:</p>
<pre><code>var prices = Prices{ // HYPOTHETICAL
	InstanceHour: 0.10,
	PerMillion:   0.20,
	PerGBSecond:  0.000017,
}

var shop = Workload{
	Hourly: [24]float64{20, 20, 20, 20, 20, 20, 20, 80, 200, 400, 500, 550,
		600, 600, 550, 500, 450, 400, 350, 300, 250, 150, 80, 40},
	PerInstance: 100, Headroom: 1.2, MinReplicas: 2,
	DurationSec: 0.040, MemoryGB: 0.5,
}</code></pre>
<p>The <code>Example</code> test scales the traffic curve up and down and finds the break-even point (output pinned in the test, so this is what <code>go test</code> checks):</p>
<pre><code>$ go test -run Example -v
avg req/s  always-on autoscale serverless    cheapest
        5      4.80$     4.80$      0.24$  serverless
       26      4.80$     4.80$      1.19$  serverless
       64      4.80$     4.80$      2.98$  serverless
      256     19.20$     9.50$     11.94$   autoscale
     1023     69.60$    30.80$     47.74$   autoscale

per 1M requests at today's traffic (22.1M req/day):
  always-on 0.869$  autoscale 0.430$  serverless 0.540$

break-even: about 137 req/s average (11.9M req/day)</code></pre>
<figure class="diagram">
<svg viewBox="0 0 780 290" role="img" aria-label="Line chart of daily cost against average requests per second, from the Go model. Always-on is flat at 4.80 dollars until about 65 requests per second, then steps up steeply. Autoscaled is flat at 4.80 dollars, then rises slowly in steps. Serverless starts at zero and rises in a straight line, crossing the autoscaled line at about 137 requests per second.">
  <path class="line" d="M80.0 240 V245"/><text x="80.0" y="258" text-anchor="middle" class="small">0</text>
  <path class="line" d="M232.4 240 V245"/><text x="232.4" y="258" text-anchor="middle" class="small">50</text>
  <path class="line" d="M384.8 240 V245"/><text x="384.8" y="258" text-anchor="middle" class="small">100</text>
  <path class="line" d="M537.1 240 V245"/><text x="537.1" y="258" text-anchor="middle" class="small">150</text>
  <path class="line" d="M689.5 240 V245"/><text x="689.5" y="258" text-anchor="middle" class="small">200</text>
  <path class="line" d="M75 240.0 H80"/><text x="71" y="244.0" text-anchor="end" class="small">$0</text>
  <path class="line" d="M75 173.3 H80"/><text x="71" y="177.3" text-anchor="end" class="small">$5</text>
  <path class="line" d="M75 106.7 H80"/><text x="71" y="110.7" text-anchor="end" class="small">$10</text>
  <path class="line" d="M75 40.0 H80"/><text x="71" y="44.0" text-anchor="end" class="small">$15</text>
  <path class="line bad" d="M80.0 176.0 L119.0 176.0 L158.0 176.0 L197.0 176.0 L236.0 176.0 L275.0 176.0 L314.1 144.0 L352.8 144.0 L391.8 144.0 L430.8 112.0 L469.8 112.0 L508.8 112.0 L547.8 80.0 L586.8 80.0 L625.8 48.0 L664.8 48.0 L703.8 48.0"/>
  <path class="line accent" d="M80.0 176.0 L119.0 176.0 L158.0 176.0 L197.0 176.0 L236.0 176.0 L275.0 176.0 L314.1 173.3 L352.8 168.0 L391.8 166.7 L430.8 161.3 L469.8 157.3 L508.8 154.7 L547.8 149.3 L586.8 144.0 L625.8 137.3 L664.8 134.7 L703.8 132.0"/>
  <path class="line ok" d="M80.0 240.0 L119.0 232.0 L158.0 224.1 L197.0 216.1 L236.0 208.1 L275.0 200.3 L314.1 192.3 L352.8 184.3 L391.8 176.4 L430.8 168.4 L469.8 160.4 L508.8 152.5 L547.8 144.5 L586.8 136.5 L625.8 128.5 L664.8 120.7 L703.8 112.7"/>
  <path class="line dashed" d="M497.5 40 V240" style="stroke: var(--line)"/>
  <text x="491.5" y="48" text-anchor="end" class="small">break-even ≈ 137 req/s</text>
  <path class="line" d="M80 240 H720"/>
  <path class="line" d="M80 40 V240"/>
  <text x="400" y="278" text-anchor="middle" class="small">average req/s over the day (hypothetical prices)</text>
  <text x="90" y="34" class="small">cost per day</text>
  <path class="line bad" d="M560 196 H590"/><text x="596" y="200" class="small">always-on</text>
  <path class="line accent" d="M560 212 H590"/><text x="596" y="216" class="small">autoscaled (min 2)</text>
  <path class="line ok" d="M560 228 H590"/><text x="596" y="232" class="small">serverless</text>
</svg>
<figcaption>Drawn from the model's own output (<code>TestCurve</code>). The flat start of the instance lines is the floor of 2 replicas; serverless has no floor but a steeper slope.</figcaption>
</figure>
<p>What the numbers say:</p>
<ul>
  <li><strong>Low or spiky traffic</strong>: serverless wins by a wide margin, because the instance models pay for 2 idle replicas all night. At 5 req/s it is 20× cheaper.</li>
  <li><strong>Above about 137 req/s average</strong>, a well-autoscaled fleet wins: its cost per million requests (0.43) is lower than serverless (0.54) once the floor is amortized.</li>
  <li><strong>Always-on is the worst at every size</strong> above the floor: it costs twice the autoscaled fleet at today's traffic, because it pays for lunchtime peak at 03:00.</li>
  <li>The model ignores what a real decision must add: cold-start latency, commitments on the autoscaled base, spot for part of the fleet, data transfer, and the engineering time to run a cluster. It is a starting point for a conversation, not an answer.</li>
</ul>

<p><strong>Real-world scenario (hypothetical numbers).</strong> A B2B API's bill grows from 18,000 to 31,000 a month while requests grow only 10%. Unit cost: 0.62 to 0.97 per million requests. Tag-based breakdown shows three causes: log ingestion tripled after a team switched production to <code>DEBUG</code> (5,000), a new metric label with <code>tenant_id</code> created 2 million series (3,500), and services in different zones now call each other on every request (2,500). Reverting the log level with sampling, moving <code>tenant_id</code> to traces, and zone-aware routing bring unit cost back to about 0.63. A Savings Plan on the steady base and spot for the nightly batch take it to 0.51.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Optimizing before measuring.</strong> Teams spend weeks shaving a service that is 3% of the bill. Sort the bill by service and line item first; the top three items are usually most of it.</li>
  <li><strong>Savings that cost reliability.</strong> Spot for a single-instance database, one zone for everything, or right-sizing that removes all headroom saves money until the first incident, which costs more. Price the risk too.</li>
  <li><strong>Committing to the peak.</strong> A 3-year commitment sized for today's average becomes waste after a migration to ARM, serverless or a smaller fleet. Commit to the floor and revisit every quarter.</li>
  <li><strong>Untagged resources.</strong> Without owner tags nobody can be asked about a cost, and nobody dares delete anything. Enforce tags at creation (policy in <a href="#infrastructure-as-code">Infrastructure as Code</a>), not by cleanup sprints.</li>
  <li><strong>Forgetting the per-byte meters.</strong> Egress, cross-zone traffic, NAT processing, log ingestion and metric series all grow with traffic and don't show in CPU dashboards. Put them on the same dashboard as unit cost.</li>
  <li><strong>Treating cost as finance's job.</strong> Engineers choose instance sizes, log levels, retries and data placement; that is where the money is decided. Show each team its own bill and unit cost.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Track cost per business unit (per 1M requests, per user, per tenant), per service, over time. Rising unit cost means waste; rising totals with flat unit cost mean growth.</li>
  <li>Match the model to the traffic shape: serverless for idle or spiky, autoscaled containers for steady volume, commitments for the base and spot for interruptible work.</li>
  <li>Watch the per-byte meters: egress, NAT, cross-zone traffic, logs and metric cardinality.</li>
  <li>Run it as a loop (inform, optimize, operate) with tags and showback, not as a one-off cleanup.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#autoscaling">Autoscaling</a> · <a href="#serverless-limits">Serverless Limits</a> · <a href="#cdn">CDN</a> · <a href="#caching">Caching</a> · <a href="#metrics">Metrics</a> · <a href="#logging">Logging</a></p>
`;
CONTENT["real-world-scaling-playbook"] = `
<p class="tldr"><strong>TL;DR</strong>: Scaling a service for a launch is a sequence, not a single knob. Measure first (p99, throughput, Little's Law), scale up the stateful tier, make the app tier stateless and scale it out, autoscale on a signal that tracks the real bottleneck, make new pods start fast, protect the tail, push spiky async work to functions within their limits, and watch cost per request the whole time. Think of a restaurant before a festival: count how long each table takes, buy a bigger oven, hire cooks who can work any station, call them in when the queue at the door grows (not when the kitchen is hot), and check the cost per plate afterwards.</p>

<h2>The problem it solves</h2>
<p>The ten pages before this one each cover one dimension of scale. A launch tests all of them on the same morning. Scale only the one you know best and the next bottleneck shows up in production: pods waiting on one database, an autoscaler that never fires, a p99 averaged away, a surprise bill.</p>
<p>This page follows one service through a <strong>hypothetical</strong> launch. All numbers are invented for the example, and the Go simulation below replays them. The service is a <strong>product API</strong> written in Go on Postgres:</p>
<ul>
  <li><strong>Product reads</strong> (about 98% of requests): list and detail pages. Cacheable, idempotent.</li>
  <li><strong>Checkout</strong> (about 2%): writes an order and calls a payment provider. Not cacheable, must not run twice.</li>
  <li><strong>Image resizing</strong>: every seller upload is resized into four sizes.</li>
  <li><strong>A nightly batch</strong>: recompute prices and rebuild the search index at 02:00.</li>
</ul>
<p>Today it runs at 400 req/s on 3 pods. Marketing expects launch traffic to reach 2,400 req/s within two minutes of 09:00, hold for an hour, and decay to 1,000 req/s.</p>

<h2>How it works: the architecture</h2>
<figure class="diagram">
<svg viewBox="0 0 780 420" role="img" aria-label="Users, CDN and load balancer in front of stateless Go API pods scaled by an HPA on in-flight requests. Pods use Redis, a connection pooler with a 300-connection budget, a scaled-up Postgres primary and a read replica, and a payment provider. Uploads trigger a resize function; a nightly batch runs on queue-driven functions with a concurrency cap.">
  <defs><marker id="arr-rwsp-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="40" width="100" height="50" rx="8"/>
  <text x="70" y="62" text-anchor="middle" class="title">Users</text>
  <text x="70" y="80" text-anchor="middle" class="small">2,400 req/s</text>
  <path class="line" d="M120 65 H148" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box ok" x="150" y="40" width="100" height="50" rx="8"/>
  <text x="200" y="62" text-anchor="middle" class="title">CDN</text>
  <text x="200" y="80" text-anchor="middle" class="small">images, assets</text>
  <path class="line" d="M250 65 H278" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box" x="280" y="40" width="120" height="50" rx="8"/>
  <text x="340" y="62" text-anchor="middle" class="title">Load balancer</text>
  <text x="340" y="80" text-anchor="middle" class="small">least outstanding</text>
  <path class="line" d="M340 90 V118" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box muted" x="150" y="120" width="380" height="130" rx="12"/>
  <text x="164" y="140" class="title">Product API (Go), stateless</text>
  <rect class="box accent" x="165" y="150" width="70" height="40" rx="6"/><text x="200" y="175" text-anchor="middle" class="small">pod</text>
  <rect class="box accent" x="245" y="150" width="70" height="40" rx="6"/><text x="280" y="175" text-anchor="middle" class="small">pod</text>
  <rect class="box accent" x="325" y="150" width="70" height="40" rx="6"/><text x="360" y="175" text-anchor="middle" class="small">pod ×N</text>
  <rect class="box" x="402" y="150" width="122" height="40" rx="6"/>
  <text x="463" y="166" text-anchor="middle" class="small">HPA: in-flight</text>
  <text x="463" y="181" text-anchor="middle" class="small">60%, min 3, max 30</text>
  <text x="340" y="212" text-anchor="middle" class="small">startup ≈ 20 s · readiness gated · hedge product reads at p95</text>
  <text x="340" y="232" text-anchor="middle" class="small">checkout: timeout budget + idempotency key, never hedged</text>
  <rect class="box" x="560" y="40" width="200" height="50" rx="8"/>
  <text x="660" y="62" text-anchor="middle" class="title">Payment provider</text>
  <text x="660" y="80" text-anchor="middle" class="small">external, can hang</text>
  <path class="line dashed" d="M500 120 L590 92" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box ok" x="560" y="120" width="200" height="46" rx="8"/>
  <text x="660" y="140" text-anchor="middle" class="title">Redis cache</text>
  <text x="660" y="156" text-anchor="middle" class="small">sessions, carts, hot products</text>
  <path class="line" d="M530 165 H558" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box" x="560" y="182" width="200" height="56" rx="8"/>
  <text x="660" y="202" text-anchor="middle" class="title">Connection pooler</text>
  <text x="660" y="220" text-anchor="middle" class="small">budget 300 = 30 pods × 10</text>
  <path class="line" d="M530 196 H558" marker-end="url(#arr-rwsp-1)"/>
  <path class="line" d="M610 238 V268" marker-end="url(#arr-rwsp-1)"/>
  <path class="line" d="M710 238 V268" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box bad" x="560" y="270" width="95" height="56" rx="8"/>
  <text x="607" y="292" text-anchor="middle" class="title">Primary</text>
  <text x="607" y="310" text-anchor="middle" class="small">scaled up</text>
  <rect class="box" x="665" y="270" width="95" height="56" rx="8"/>
  <text x="712" y="292" text-anchor="middle" class="title">Replica</text>
  <text x="712" y="310" text-anchor="middle" class="small">product reads</text>
  <rect class="box" x="20" y="280" width="120" height="50" rx="8"/>
  <text x="80" y="302" text-anchor="middle" class="title">Object storage</text>
  <text x="80" y="320" text-anchor="middle" class="small">seller uploads</text>
  <path class="line" d="M140 305 H168" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box accent" x="170" y="280" width="150" height="50" rx="8"/>
  <text x="245" y="302" text-anchor="middle" class="title">Resize function</text>
  <text x="245" y="320" text-anchor="middle" class="small">on upload event</text>
  <rect class="box" x="20" y="350" width="120" height="50" rx="8"/>
  <text x="80" y="372" text-anchor="middle" class="title">Schedule 02:00</text>
  <text x="80" y="390" text-anchor="middle" class="small">nightly batch</text>
  <path class="line" d="M140 375 H168" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box" x="170" y="350" width="150" height="50" rx="8"/>
  <text x="245" y="372" text-anchor="middle" class="title">Queue → functions</text>
  <text x="245" y="390" text-anchor="middle" class="small">concurrency cap 50</text>
  <path class="line dashed" d="M320 375 H545 V226 H558" marker-end="url(#arr-rwsp-1)"/>
  <rect class="box muted" x="340" y="270" width="190" height="70" rx="8"/>
  <text x="435" y="292" text-anchor="middle" class="title">Metrics</text>
  <text x="435" y="310" text-anchor="middle" class="small">histograms → p50 / p99</text>
  <text x="435" y="326" text-anchor="middle" class="small">pod-hours → $ per 1M req</text>
  <text x="560" y="356" class="small">The batch shares the pooler budget,</text>
  <text x="560" y="372" class="small">so its cap is part of the same sum.</text>
</svg>
<figcaption>Red is the tier you can't simply clone (the primary), so it is scaled up. Accent is what scales out: API pods behind the HPA, and functions for spiky async work. Every path that reaches Postgres shares one connection budget.</figcaption>
</figure>

<h3>The playbook, in order</h3>
<ol>
  <li><strong>Measure before you scale.</strong> Record latency as histograms per endpoint and read p50 and p99 from them, never from averages (<a href="#p99-latency">P99 Latency</a>). Load-test one pod until the curve bends to find its capacity (<a href="#throughput">Throughput</a>). Then size with Little's Law: requests in flight <em>L</em> = arrival rate <em>λ</em> × time in system <em>W</em>. At 2,400 req/s and 65.5 ms, that is about 157 requests in flight.</li>
  <li><strong>Find the tier that limits you, and scale up what can't be cloned.</strong> The Postgres primary takes every write. Give it a bigger instance before launch (<a href="#vertical-scaling">Vertical Scaling</a>), move product reads to a <a href="#read-replicas">read replica</a> and a <a href="#caching">cache</a>, and serve images from a <a href="#cdn">CDN</a>.</li>
  <li><strong>Make the API tier stateless, then scale it out.</strong> Sessions and carts go to Redis, uploads go to object storage, and no pod keeps anything a request needs later. Then any pod can serve any request, and adding pods adds capacity (<a href="#horizontal-scaling">Horizontal Scaling</a>).</li>
  <li><strong>Autoscale on the signal that tracks the bottleneck.</strong> This service waits on I/O: one pod is out of slots at about 37% CPU. Scale on in-flight requests per pod (a custom per-pod metric through a metrics adapter, or KEDA) and derive <code>maxReplicas</code> from the database connection budget (<a href="#autoscaling">Autoscaling</a>, <a href="#connection-pooling">Connection Pooling</a>).</li>
  <li><strong>Make new capacity arrive quickly.</strong> A pod that needs 90 s to pull a large image and warm up arrives after the spike has already built a queue. Slim the image, initialize lazily, and gate traffic on a <a href="#liveness-readiness-probes">readiness probe</a> (<a href="#cold-starts">Cold Starts</a>). For a launch you know about, raise <code>minReplicas</code> ahead of time.</li>
  <li><strong>Protect the tail.</strong> Give every call a <a href="#timeouts">timeout</a> from a budget. Hedge product reads after about their p95, with a cap on extra load. Never hedge checkout: it gets an <a href="#idempotency">idempotency key</a> and a single attempt with a timeout (<a href="#tail-latency">Tail Latency</a>).</li>
  <li><strong>Send spiky async work to functions, within their limits.</strong> Image resizing and the nightly batch are short, bursty and stateless, which fits functions. Cap their concurrency so they can't open more database connections than the budget allows (<a href="#serverless-limits">Serverless Limits</a>).</li>
  <li><strong>Track cost per request.</strong> Divide pod-hours (and function time) by successful requests. A setup that looks cheap because it drops traffic is not cheap (<a href="#cost-optimization">Cost Optimization</a>).</li>
</ol>

<h3>The launch, step by step</h3>
<figure class="diagram">
<svg viewBox="0 0 780 420" role="img" aria-label="Hypothetical launch timeline from four weeks before to the day after: measure, scale up the primary, make pods stateless, autoscale on in-flight with fast startup, protect the tail, launch at 09:00, nightly batch with a cap, cost review.">
  <text x="20" y="24" class="title">When</text>
  <text x="130" y="24" class="title">Step</text>
  <text x="560" y="24" class="title">Evidence</text>
  <text x="20" y="62">T − 4 weeks</text>
  <rect class="box" x="130" y="40" width="415" height="36" rx="6"/>
  <text x="337" y="62" text-anchor="middle">Measure: histograms per endpoint, load-test one pod</text>
  <text x="560" y="62" class="small">1 pod saturates ≈ 244 req/s, 37% CPU</text>
  <text x="20" y="104">T − 3 weeks</text>
  <rect class="box" x="130" y="82" width="415" height="36" rx="6"/>
  <text x="337" y="104" text-anchor="middle">Scale up the primary; replica, cache and CDN for reads</text>
  <text x="560" y="104" class="small">primary CPU and IOPS headroom</text>
  <text x="20" y="146">T − 2 weeks</text>
  <rect class="box" x="130" y="124" width="415" height="36" rx="6"/>
  <text x="337" y="146" text-anchor="middle">Stateless pods: sessions to Redis, uploads to storage</text>
  <text x="560" y="146" class="small">kill any pod, no user notices</text>
  <text x="20" y="188">T − 1 week</text>
  <rect class="box accent" x="130" y="166" width="415" height="36" rx="6"/>
  <text x="337" y="188" text-anchor="middle">HPA on in-flight, max 30; startup 90 s → 20 s</text>
  <text x="560" y="188" class="small">sim: 3 → 20 pods in 60 s</text>
  <text x="20" y="230">T − 1 day</text>
  <rect class="box accent" x="130" y="208" width="415" height="36" rx="6"/>
  <text x="337" y="230" text-anchor="middle">Timeouts, idempotency keys, hedging on product reads</text>
  <text x="560" y="230" class="small">p99 at normal load 328 → 170 ms</text>
  <text x="20" y="272">09:00 launch</text>
  <rect class="box bad" x="130" y="250" width="415" height="36" rx="6"/>
  <text x="337" y="272" text-anchor="middle">400 → 2,400 req/s in 2 min; 3 → 20 pods by 09:01</text>
  <text x="560" y="272" class="small">spike p99 774 ms, 0.08% timeouts</text>
  <text x="20" y="314">10:00 → 12:00</text>
  <rect class="box ok" x="130" y="292" width="415" height="36" rx="6"/>
  <text x="337" y="314" text-anchor="middle">Traffic decays to 1,000 req/s; pods follow after 300 s</text>
  <text x="560" y="314" class="small">avg 11 pods, p99 169 ms</text>
  <text x="20" y="356">02:00 batch</text>
  <rect class="box" x="130" y="334" width="415" height="36" rx="6"/>
  <text x="337" y="356" text-anchor="middle">Nightly batch on functions, concurrency cap 50</text>
  <text x="560" y="356" class="small">pooler stays under 300 conns</text>
  <text x="20" y="398">next day</text>
  <rect class="box ok" x="130" y="376" width="415" height="36" rx="6"/>
  <text x="337" y="398" text-anchor="middle">Cost review: pod-hours ÷ successful requests</text>
  <text x="560" y="398" class="small">$0.112 vs $0.203 per 1M (static)</text>
</svg>
<figcaption>A hypothetical timeline. The launch-morning numbers in the right column come from the simulation in the Example; the earlier rows show what each step should let you prove before launch.</figcaption>
</figure>

<figure class="diagram">
<svg viewBox="0 0 780 320" role="img" aria-label="Chart of replicas from 08:59 to 09:10 in the simulation. The pods needed at 60 percent rise from about 3 to 16.4 between 09:00 and 09:02. Both autoscaled runs go 3, 5, 10, 20 by 09:01. With a 90 second startup the HPA keeps seeing a growing queue and jumps to the 30-pod maximum, staying there until about 09:07 before scale-down to 18. With a 20 second startup it stops at 20 pods.">
  <path class="line" d="M80 30 V270 H740"/>
  <text x="70" y="274.0" text-anchor="end" class="small">0</text><text x="70" y="209.0" text-anchor="end" class="small">10</text><text x="70" y="144.0" text-anchor="end" class="small">20</text><text x="70" y="79.0" text-anchor="end" class="small">30</text><path class="line" d="M80 270 V275"/><text x="80" y="290" text-anchor="middle" class="small">08:59</text><path class="line" d="M140 270 V275"/><text x="140" y="290" text-anchor="middle" class="small">09:00</text><path class="line" d="M260 270 V275"/><text x="260" y="290" text-anchor="middle" class="small">09:02</text><path class="line" d="M380 270 V275"/><text x="380" y="290" text-anchor="middle" class="small">09:04</text><path class="line" d="M500 270 V275"/><text x="500" y="290" text-anchor="middle" class="small">09:06</text><path class="line" d="M620 270 V275"/><text x="620" y="290" text-anchor="middle" class="small">09:08</text><path class="line" d="M740 270 V275"/><text x="740" y="290" text-anchor="middle" class="small">09:10</text>
  <text x="20" y="22" class="small">replicas</text>
  <path class="line dashed" d="M80 252.3 H140 L260 163.4 H740"/>
  <path class="line bad" d="M80 250.5 H170 V237.5 H185 V205.0 H200 V140.0 H215 V75.0 H575 V101.0 H590 V153.0 H740 V153.0"/>
  <path class="line ok" d="M80 250.5 H170 V237.5 H185 V205.0 H200 V140.0 H740 V140.0"/>
  <text x="395" y="68" text-anchor="middle" class="small">90 s startup: queue keeps growing while pods boot → max 30</text>
  <text x="470" y="132" text-anchor="middle" class="small">20 s startup: settles at 20</text>
  <text x="620" y="190" text-anchor="middle" class="small">300 s after the queue drained: down to 18</text>
  <rect class="box muted" x="470" y="204" width="260" height="56" rx="6"/>
  <path class="line dashed" d="M482 218 H512"/><text x="520" y="222" class="small">pods needed at 60% (rps ÷ 244 ÷ 0.6)</text>
  <path class="line bad" d="M482 234 H512"/><text x="520" y="238" class="small">right signal, 90 s startup</text>
  <path class="line ok" d="M482 250 H512"/><text x="520" y="254" class="small">playbook, 20 s startup</text>
</svg>
<figcaption>Replicas during the launch ramp, from the simulation below (sampled every 15 s). Both runs make the same first three decisions. Slow startup turns the backlog into a bigger and bigger HPA signal, so the service overshoots to its maximum and the DB connection budget.</figcaption>
</figure>

<h3>Symptom → metric → lever</h3>
<table>
  <tr><th>Symptom</th><th>Metric that shows it</th><th>Likely cause</th><th>Lever (page)</th></tr>
  <tr><td>p99 climbs, CPU flat, autoscaler idle</td><td>In-flight per pod at the slot limit; queue wait</td><td>Scaling on CPU for an I/O-bound service</td><td>Scale on in-flight or RPS per pod (<a href="#autoscaling">Autoscaling</a>)</td></tr>
  <tr><td>More pods, same throughput</td><td>DB CPU, lock waits, pool wait time</td><td>The shared database is the bottleneck</td><td>Scale up the primary, replicas, cache (<a href="#vertical-scaling">Vertical Scaling</a>, <a href="#read-replicas">Read Replicas</a>)</td></tr>
  <tr><td>Timeouts for the first minutes of every spike</td><td>Time from pod created to Ready</td><td>Slow startup: big image, eager init</td><td>Smaller image, lazy init, pre-scale (<a href="#cold-starts">Cold Starts</a>)</td></tr>
  <tr><td>Replicas jump to max, DB refuses connections</td><td>Pods × pool size vs DB connection limit</td><td>maxReplicas not tied to the connection budget</td><td>Derive max from the budget, use a pooler (<a href="#connection-pooling">Connection Pooling</a>)</td></tr>
  <tr><td>p99 far above p95 at normal load</td><td>Histogram tail; per-dependency latency</td><td>GC pauses, slow dependencies, noisy neighbours</td><td>Hedged reads, timeouts (<a href="#tail-latency">Tail Latency</a>)</td></tr>
  <tr><td>Dashboard p99 looks fine, users complain</td><td>Per-host p99s averaged together</td><td>Averaging percentiles</td><td>Merge histograms, then read the quantile (<a href="#p99-latency">P99 Latency</a>)</td></tr>
  <tr><td>Batch run makes the API slow at night</td><td>DB connections and CPU during the batch</td><td>Unbounded function concurrency</td><td>Concurrency cap, queue in front (<a href="#serverless-limits">Serverless Limits</a>)</td></tr>
  <tr><td>Bill grows faster than traffic</td><td>$ per 1M successful requests, idle pod-hours</td><td>Static peak capacity, idle resources, log volume</td><td>Autoscale down, right-size (<a href="#cost-optimization">Cost Optimization</a>)</td></tr>
</table>

<h3>Defaults to start with</h3>
<p>These are starting points to measure against, not rules. The Kubernetes values are the documented HPA defaults; the rest are what this page's service uses.</p>
<table>
  <tr><th>Setting</th><th>Start with</th><th>Why</th></tr>
  <tr><td>Scaling signal</td><td>CPU for CPU-bound code; in-flight or RPS per pod for I/O-bound code; queue lag for workers</td><td>The signal must rise when users start waiting.</td></tr>
  <tr><td>Target utilization</td><td>About 60% of the signal</td><td>Leaves headroom while new pods start; stays below the knee of the latency curve.</td></tr>
  <tr><td>Scale-up policy</td><td>Default: per 15 s, the larger of +100% or +4 pods</td><td>3 → 5 → 10 → 20 in 45 s, as in the chart above.</td></tr>
  <tr><td>Scale-down stabilization</td><td>300 s (default)</td><td>Stops flapping when traffic dips briefly.</td></tr>
  <tr><td><code>minReplicas</code></td><td>At least 2–3, spread across zones; raise it before a known launch</td><td>One pod is a single point of failure; a cold scale-up is slower than a warm one.</td></tr>
  <tr><td><code>maxReplicas</code></td><td>DB connection budget ÷ pool size per pod</td><td>The cap protects the database, not the pods.</td></tr>
  <tr><td>Pod startup</td><td>Measure created → Ready; aim for seconds, not minutes</td><td>Every second of startup is a second of queue during a spike.</td></tr>
  <tr><td>Hedging</td><td>Idempotent reads only, after about the p95, with a cap on extra load</td><td>Here it cost 5.9% extra requests and halved p99.</td></tr>
  <tr><td>Dashboards</td><td>Histograms; p50, p99 and $ per 1M requests on one screen</td><td>Latency, throughput and cost are judged together.</td></tr>
</table>

<h2>Example</h2>
<p><strong>The launch morning, replayed second by second in Go.</strong> The simulation is seeded, so it prints the same numbers on every run. Each second, it draws the offered load from the hypothetical curve (with ±5% noise), gives every request a service time, queues work that doesn't fit into the ready pods' slots, and times out anything that would wait past 2 s. Every 15 s it runs the HPA formula. It is a model, not a benchmark.</p>
<p>The service's shape. The per-pod capacity comes straight from Little's Law: 16 slots ÷ 65.5 ms ≈ 244 req/s.</p>
<pre><code>// Hypothetical service shape. Every number here is made up for the example.
const (
	slotsPerPod   = 16                       // concurrent requests one pod serves (worker limit)
	meanSvcSec    = 0.0655                   // mean service time of draw(), seconds
	capPerPod     = slotsPerPod / meanSvcSec // Little's Law: λ = L / W ≈ 244 req/s
	cpuPerReq     = 0.0015                   // CPU-seconds per request: the service is I/O-bound
	timeoutMs     = 2000                     // client gives up after 2 s
	dbConnsPerPod = 10
	pricePodHour  = 0.05 // hypothetical $ per pod-hour (1 vCPU, 2 GiB)
	hpaPeriod     = 15   // seconds between HPA decisions (the default sync period)
	tolerance     = 0.1  // HPA default tolerance
)</code></pre>
<p>The back-of-envelope sizing you do before trusting any autoscaler:</p>
<pre><code>func Example_sizing() {
	peak := 2400.0                       // req/s expected at launch (hypothetical)
	inFlight := peak * meanSvcSec        // L = λ × W
	pods := inFlight / slotsPerPod / 0.6 // keep slots 60% busy
	fmt.Printf("in flight %.0f, per-pod capacity %.0f req/s, pods at 60%%: %.1f&#92;n", inFlight, capPerPod, pods)
	// Output:
	// in flight 157, per-pod capacity 244 req/s, pods at 60%: 16.4
}</code></pre>
<p>The HPA formula with the default tolerance and the default scale-up limit:</p>
<pre><code>// desired is the HPA formula, ceil(current × metric / target), with the
// default tolerance and the default scale-up limit: per 15 s period, at most
// double or add 4 pods, whichever is more.
func desired(current int, metric, target float64) int {
	ratio := metric / target
	if math.Abs(ratio-1) &lt;= tolerance {
		return current
	}
	want := int(math.Ceil(float64(current) * ratio))
	return min(want, max(2*current, current+4))
}</code></pre>
<p>Inside the per-second loop, requests queue for slots. A request that would wait past the client's 2 s timeout is shed, and a hedged request puts a second attempt into the queue, so hedging costs capacity:</p>
<pre><code>capacity := float64(ready) * capPerPod
waitMs := queue / capacity * 1000

n := int(math.Round(rps(t) * (0.95 + 0.1*rng.Float64())))
for range n {
	res.Sent++
	if waitMs &gt;= timeoutMs { // would wait past the deadline: shed
		ph.Timeouts++
		continue
	}
	ms := draw(rng)
	queue++
	if c.HedgeAfterMs &gt; 0 &amp;&amp; ms &gt; c.HedgeAfterMs {
		res.Hedges++ // second attempt; the loser is cancelled
		queue++
		ms = min(ms, c.HedgeAfterMs+draw(rng))
	}
	if lat := int(waitMs + ms); lat &gt; timeoutMs {
		ph.Timeouts++
	} else {
		ph.hist[lat]++
		ph.OK++
	}
}
served = min(queue, capacity)
queue -= served</code></pre>
<p>Every 15 s, the autoscaler reads the metric, counts pods that aren't Ready yet as 0% when scaling up (as the HPA does), and applies the scale-down window:</p>
<pre><code>// The metric, averaged over Ready pods.
var metric float64
switch c.Signal {
case CPU:
	metric = served * cpuPerReq / float64(ready)
case InFlight: // Little's Law: busy slots = λ × W, plus the queue
	metric = (served*meanSvcSec + queue) / float64(ready) / slotsPerPod
}
cur := len(readyAt)
if metric &gt; c.Target &amp;&amp; ready &lt; cur {
	// Like the HPA: count not-yet-ready pods as 0% when scaling up.
	metric = metric * float64(ready) / float64(cur)
}
want := max(c.Min, min(c.Max, desired(cur, metric, c.Target)))
recs = append(recs, rec{t, want})
for len(recs) &gt; 0 &amp;&amp; recs[0].t &lt;= t-c.DownWindowSec {
	recs = recs[1:]
}
if want &lt; cur { // scale down only to the highest recent recommendation
	for _, r := range recs {
		want = max(want, r.n)
	}
	want = min(want, cur)
}
for len(readyAt) &lt; want {
	readyAt = append(readyAt, t+c.StartupSec)
}
readyAt = readyAt[:want] // newest (least ready) pods go first</code></pre>
<p>Four ways to run the same morning:</p>
<pre><code>configs := []Config{
	{Name: "before: HPA on CPU 60%, 90 s startup, no hedging",
		Signal: CPU, Target: 0.6, Min: 3, Max: 30, StartupSec: 90},
	{Name: "static: 20 pods all day",
		Static: 20},
	{Name: "right signal: HPA on in-flight 60%, 90 s startup",
		Signal: InFlight, Target: 0.6, Min: 3, Max: 30, StartupSec: 90, DownWindowSec: 300},
	{Name: "playbook: + 20 s startup, hedge at ~p95 (120 ms)",
		Signal: InFlight, Target: 0.6, Min: 3, Max: 30, StartupSec: 20, DownWindowSec: 300, HedgeAfterMs: 120},
}</code></pre>
<p>Real output of <code>go test</code> (pinned in an <code>// Output:</code> block, so the test fails if any number changes):</p>
<pre><code>before: HPA on CPU 60%, 90 s startup, no hedging
  phase              p50     p99  timeouts  avg pods
  08:00 normal       51ms   328ms     0.00%       3.0
  09:00 spike      1488ms  1985ms    68.36%       3.0
  09:10 peak       1527ms  1990ms    71.19%       3.0
  10:00 cool-down  1537ms  1991ms    49.26%       3.0
  peak pods 3 (DB conns 30), pod-hours 12.0, $0.068 per 1M ok, hedges 0.0%
  replicas 09:00→09:05: 3 3 3 3 3 3
static: 20 pods all day
  phase              p50     p99  timeouts  avg pods
  08:00 normal       51ms   328ms     0.00%      20.0
  09:00 spike        51ms   346ms     0.00%      20.0
  09:10 peak         51ms   341ms     0.00%      20.0
  10:00 cool-down    51ms   333ms     0.00%      20.0
  peak pods 20 (DB conns 200), pod-hours 80.0, $0.203 per 1M ok, hedges 0.0%
  replicas 09:00→09:05: 20 20 20 20 20 20
right signal: HPA on in-flight 60%, 90 s startup
  phase              p50     p99  timeouts  avg pods
  08:00 normal       51ms   328ms     0.00%       3.0
  09:00 spike        54ms  1821ms     5.68%      24.5
  09:10 peak         51ms   340ms     0.00%      18.0
  10:00 cool-down    51ms   332ms     0.00%      10.5
  peak pods 30 (DB conns 300), pod-hours 43.2, $0.110 per 1M ok, hedges 0.0%
  replicas 09:00→09:05: 3 20 30 30 30 30
playbook: + 20 s startup, hedge at ~p95 (120 ms)
  phase              p50     p99  timeouts  avg pods
  08:00 normal       51ms   170ms     0.00%       3.0
  09:00 spike        51ms   774ms     0.08%      18.9
  09:10 peak         51ms   169ms     0.00%      18.9
  10:00 cool-down    51ms   169ms     0.00%      11.1
  peak pods 20 (DB conns 200), pod-hours 44.1, $0.112 per 1M ok, hedges 5.9%
  replicas 09:00→09:05: 3 20 20 20 20 20</code></pre>
<p>What the numbers say:</p>
<ul>
  <li><strong>Before: the autoscaler never fired.</strong> A full pod uses 244 × 1.5 ms ≈ 37% of a CPU, below the 60% target, so the HPA saw an idle service while 68–71% of requests timed out. It also looks cheapest per request ($0.068 per 1M), because it served so few. Cost without an error rate is meaningless.</li>
  <li><strong>Static: correct, and 1.8× the cost.</strong> Twenty pods all day have no timeouts, but you pay for peak capacity in quiet hours too: 80 pod-hours against 44.</li>
  <li><strong>Right signal, slow startup: overshoot.</strong> The HPA made the right first three decisions (3 → 5 → 10 → 20). But the new pods needed 90 s, the queue kept growing, and in-flight per pod kept rising, so it went to the 30-pod maximum. That is exactly the 300-connection budget. 5.7% of spike requests still timed out.</li>
  <li><strong>Playbook: fast startup stops the overshoot.</strong> With 20 s startup the pods were Ready before the backlog got large, so the HPA stopped at 20. Spike timeouts fell to 0.08% and peak DB connections to 200.</li>
  <li><strong>Hedging halved the steady-state p99</strong> (328 → about 170 ms) for 5.9% extra requests. They are why the playbook used 44.1 pod-hours, not 43.2.</li>
</ul>
<p>What the model leaves out: the database itself (only its connection budget), variable pod startup, an imperfect load balancer, and the checkout, resize and batch paths. Run a real load test against staging before launch.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Scaling the wrong tier.</strong> Adding API pods when the database is the bottleneck adds connections and lock waits, not throughput. Check where requests spend their time before you add anything.</li>
  <li><strong>Autoscaling on CPU for an I/O-bound service.</strong> The service runs out of slots, connections or threads long before CPU is busy. Scale on in-flight requests, RPS per pod or queue lag, and check that your signal actually moves in a load test.</li>
  <li><strong>Averaging percentiles in dashboards.</strong> The mean of ten hosts' p99s is not the fleet's p99. Store histograms, merge them, then compute the quantile.</li>
  <li><strong>An unlimited <code>maxReplicas</code>.</strong> The autoscaler will happily scale into the database's connection limit. Set the cap from the connection budget, and include functions and batch jobs in that sum.</li>
  <li><strong>Ignoring startup time.</strong> An autoscaler can only react as fast as pods become Ready. A slow start doesn't just delay capacity: the backlog it creates makes the autoscaler overshoot, and you pay for the extra pods.</li>
  <li><strong>Hedging writes, or hedging without a budget.</strong> A hedged checkout can charge a card twice. Hedge only idempotent reads, after a high percentile, and cap the extra load.</li>
  <li><strong>Serverless for everything.</strong> Functions fit bursty, short, stateless work. They have hard limits: on AWS Lambda, as of November 2026, a 1,800 s maximum timeout, a 6 MB synchronous payload and 1,000 concurrent executions per region by default (<a href="https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html">Lambda quotas</a>). At steady high load, they can cost more than pods.</li>
  <li><strong>Cost blind spots.</strong> Pod-hours are visible; data transfer between zones, NAT, log volume and metric cardinality often aren't until the bill arrives. Put cost per successful request on the same dashboard as p99.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Measure first: histograms for p99, a load test for per-pod capacity, and Little's Law for sizing.</li>
  <li>Scale up what you can't clone, make the rest stateless, then scale out on a signal that rises when users wait.</li>
  <li>Startup time and <code>maxReplicas</code> are part of the autoscaler: slow pods cause overshoot, and the cap protects the database.</li>
  <li>Judge every change by p99, error rate and cost per successful request together.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#horizontal-scaling">Horizontal Scaling</a> · <a href="#autoscaling">Autoscaling</a> · <a href="#tail-latency">Tail Latency</a> · <a href="#cost-optimization">Cost Optimization</a> · <a href="#connection-pooling">Connection Pooling</a> · <a href="#real-world-traffic-stack">Real-World Traffic Stack</a></p>
`;
