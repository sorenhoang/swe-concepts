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
