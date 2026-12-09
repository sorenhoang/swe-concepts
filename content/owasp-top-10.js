CONTENT["broken-access-control"] = `
<p class="tldr"><strong>TL;DR</strong>: Broken access control (A01:2025, #1) means a user can do or see something their role or ownership should forbid: read another customer's invoice, call an admin endpoint, or make the server fetch an internal URL. Being logged in answers "who are you?"; access control answers "may <em>you</em> touch <em>this</em>?", and that question must be asked on the server, for every request and every object. Think of a hotel key card that opens the front door but should still only open your own room.</p>

<h2>What it is</h2>
<p>Authentication proves identity. Authorization (access control) decides what that identity may do. A01 covers every way that second check is missing, wrong, or done somewhere an attacker can change it (the browser, a hidden field, a token they can edit). OWASP says it <q>maintains its position at #1</q> in 2025, and that <q>100% of the applications tested were found to have some form of broken access control</q>. It maps 40 CWEs, among them CWE-862 (missing authorization), CWE-863 (incorrect authorization), CWE-639 (authorization bypass through a user-controlled key) and CWE-22 (path traversal).</p>
<p><strong>What changed vs 2021:</strong> same name, same rank. The big change is that <a href="#ssrf">Server-Side Request Forgery</a> (A10:2021, CWE-918) <q>has been rolled into this category</q>. OWASP also lists <a href="#csrf">CSRF</a> (CWE-352) as a notable CWE here.</p>
<ul>
  <li><strong>IDOR</strong>: change <code>?id=1001</code> to <code>?id=1002</code> and get someone else's record, because the server only checked that you are logged in.</li>
  <li><strong>Missing function-level checks</strong>: the admin button is hidden in the UI, but <code>POST /admin/users/delete</code> works for any user who sends it. Often the <code>GET</code> is protected and the <code>PUT</code>/<code>DELETE</code> are not.</li>
  <li><strong>Privilege escalation via tampering</strong>: flipping <code>"role":"user"</code> to <code>"admin"</code> in a request body, a cookie, or an unsigned token, or a refresh token that keeps working after logout.</li>
  <li><strong>Path traversal and forced browsing</strong>: <code>/files?name=../../etc/passwd</code>, or just guessing <code>/backup.zip</code>, <code>/.git/</code>, <code>/admin</code>.</li>
  <li><strong>CORS and SSRF</strong>: a <a href="#cors">CORS</a> policy that lets any origin read authenticated API responses, or a URL parameter that makes the server fetch <code>http://10.0.0.5/</code> on the attacker's behalf.</li>
</ul>

<h2>How it happens</h2>
<p>The typical bug is not a missing login check. It is a handler that loads the object the client asked for and never compares it with the caller:</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Alice, logged in, requests invoice inv-1002 which belongs to Bob. The vulnerable handler checks login, loads the invoice by id and returns 200 with Bob's data. The fixed handler checks login, loads the invoice and compares its owner with the caller; the owner is Bob, so it returns 404.">
  <defs><marker id="arr-bac-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="120" width="170" height="64" rx="8"/>
  <text x="105" y="146" text-anchor="middle" class="title">alice (logged in)</text>
  <text x="105" y="166" text-anchor="middle" class="small">GET /invoices?id=inv-1002</text>
  <text x="390" y="22" text-anchor="middle" class="title">vulnerable handler</text>
  <rect class="box" x="250" y="36" width="140" height="56" rx="8"/>
  <text x="320" y="60" text-anchor="middle">logged in?</text>
  <text x="320" y="78" text-anchor="middle" class="small">yes</text>
  <rect class="box" x="420" y="36" width="150" height="56" rx="8"/>
  <text x="495" y="60" text-anchor="middle">load invoice</text>
  <text x="495" y="78" text-anchor="middle" class="small">by id only</text>
  <rect class="box bad" x="600" y="36" width="160" height="56" rx="8"/>
  <text x="680" y="60" text-anchor="middle">200 OK</text>
  <text x="680" y="78" text-anchor="middle" class="small">bob's invoice leaks</text>
  <path class="line" d="M190 140 L248 72" marker-end="url(#arr-bac-1)"/>
  <path class="line" d="M390 64 H418" marker-end="url(#arr-bac-1)"/>
  <path class="line bad" d="M570 64 H598" marker-end="url(#arr-bac-1)"/>
  <text x="390" y="200" text-anchor="middle" class="title">fixed handler</text>
  <rect class="box" x="250" y="214" width="140" height="56" rx="8"/>
  <text x="320" y="238" text-anchor="middle">logged in?</text>
  <text x="320" y="256" text-anchor="middle" class="small">yes</text>
  <rect class="box" x="420" y="214" width="150" height="56" rx="8"/>
  <text x="495" y="238" text-anchor="middle">owner == alice?</text>
  <text x="495" y="256" text-anchor="middle" class="small">no, owner is bob</text>
  <rect class="box ok" x="600" y="214" width="160" height="56" rx="8"/>
  <text x="680" y="238" text-anchor="middle">404 Not Found</text>
  <text x="680" y="256" text-anchor="middle" class="small">same as "no such id"</text>
  <path class="line" d="M190 164 L248 236" marker-end="url(#arr-bac-1)"/>
  <path class="line" d="M390 242 H418" marker-end="url(#arr-bac-1)"/>
  <path class="line ok" d="M570 242 H598" marker-end="url(#arr-bac-1)"/>
  <text x="390" y="306" text-anchor="middle" class="small">Authentication passes in both cases. Only the per-object ownership check stops the leak.</text>
</svg>
<figcaption>IDOR in one picture: the client controls the id, so the server must check that the object belongs to the caller.</figcaption>
</figure>

<table>
  <tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr>
  <tr><td>Missing object-level check (IDOR, CWE-639)</td><td><code>GET /invoices?id=inv-1002</code> returns another user's invoice</td><td>Scope every query to the caller (<code>WHERE id = ? AND owner_id = ?</code>); return 404 for "not yours"</td></tr>
  <tr><td>Missing function-level check (CWE-862)</td><td>Admin API reachable by any logged-in user; only the button is hidden</td><td>Deny by default; one middleware or policy layer per route group, tested per role</td></tr>
  <tr><td>Trusting client-side state (CWE-863)</td><td><code>role=admin</code> in a cookie, hidden field or unsigned JWT claim</td><td>Derive roles from the server session or a verified token; never from request fields</td></tr>
  <tr><td>Path traversal (CWE-22)</td><td><code>?file=../../etc/passwd</code></td><td>Map ids to files on the server; in Go, <code>os.Root</code> (Go 1.24+) or <code>filepath.IsLocal</code> before opening</td></tr>
  <tr><td>CORS misconfiguration</td><td>Reflecting any <code>Origin</code> with <code>Allow-Credentials: true</code></td><td>Exact origin allowlist; use CORS as little as possible (see <a href="#cors">CORS</a>)</td></tr>
  <tr><td>SSRF (CWE-918, new here)</td><td><code>?url=http://10.0.0.5/admin</code> fetched by the server</td><td>Allowlist destinations, check the resolved IP at dial time (see <a href="#ssrf">SSRF</a>)</td></tr>
  <tr><td>Sessions outliving logout</td><td>Long-lived JWT still accepted after logout or role change</td><td>Invalidate server sessions on logout; short-lived JWTs plus refresh-token revocation (see <a href="#jwt-rotation">JWT rotation</a>)</td></tr>
</table>

<h2>Example</h2>
<p>An invoice endpoint in Go. The vulnerable handler is identical except for one condition: it checks <code>!ok</code> but not <code>inv.Owner != user</code>. Here is the fixed one:</p>
<pre><code>// Fixed: the lookup is scoped to the caller. Someone else's
// invoice looks exactly like one that does not exist.
func InvoiceFixed(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r)
	if user == "" {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	inv, ok := invoices[r.URL.Query().Get("id")]
	if !ok || inv.Owner != user {
		http.NotFound(w, r)
		return
	}
	json.NewEncoder(w).Encode(inv)
}</code></pre>
<p>An <code>Example</code> test drives both handlers through <code>httptest</code>, as alice, asking for her invoice and then bob's:</p>
<pre><code>func get(h http.HandlerFunc, user, id string) {
	req := httptest.NewRequest("GET", "/invoices?id="+id, nil)
	if user != "" {
		req.Header.Set("X-User", user)
	}
	rec := httptest.NewRecorder()
	h(rec, req)
	fmt.Printf("%-5s id=%s -&gt; %d %s&#92;n", user, id, rec.Code, strings.TrimSpace(rec.Body.String()))
}

func Example() {
	fmt.Println("vulnerable:")
	get(InvoiceVulnerable, "alice", "inv-1001")
	get(InvoiceVulnerable, "alice", "inv-1002") // bob's invoice
	fmt.Println("fixed:")
	get(InvoiceFixed, "alice", "inv-1001")
	get(InvoiceFixed, "alice", "inv-1002")
	get(InvoiceFixed, "", "inv-1001")
}</code></pre>
<pre><code>$ go test -run Example -v
vulnerable:
alice id=inv-1001 -&gt; 200 {"id":"inv-1001","owner":"alice","amount":120}
alice id=inv-1002 -&gt; 200 {"id":"inv-1002","owner":"bob","amount":9800}
fixed:
alice id=inv-1001 -&gt; 200 {"id":"inv-1001","owner":"alice","amount":120}
alice id=inv-1002 -&gt; 404 404 page not found
      id=inv-1001 -&gt; 401 unauthorized</code></pre>
<p>Real output from <code>go test</code> on Go 1.27.1 (the output is pinned, so the test fails if it changes). The vulnerable handler hands alice bob's 9800 invoice; the fixed one answers 404, exactly as if the id did not exist, so an attacker can't even learn which ids are valid. A 403 is also fine when existence is not a secret. <strong>Hypothetical scenario:</strong> a billing app uses sequential invoice numbers, and one script looping over <code>?id=1..100000</code> downloads every customer's invoice in an afternoon.</p>

<h2>Prevention checklist</h2>
<ul>
  <li><strong>Deny by default.</strong> A new route is private until someone writes its rule. People get this wrong by adding checks route by route and forgetting one.</li>
  <li><strong>Check on the server, every request.</strong> Hiding a button or a menu item is UX, not security. The client controls ids, roles in request bodies, and anything in the URL.</li>
  <li><strong>Check ownership of every object.</strong> Put the caller in the query (<code>AND owner_id = ?</code> or a tenant id), not in an <code>if</code> after a fetch that someone may skip next time.</li>
  <li><strong>Centralize the policy.</strong> One authorization layer (middleware, a policy function, <a href="#iam">IAM</a>-style rules) reused everywhere beats checks copied into 60 handlers.</li>
  <li><strong>Test it like a feature.</strong> For each endpoint, a test as "other user" and as "lower role" that expects 403/404. OWASP explicitly asks for functional access-control tests in unit and integration suites.</li>
  <li><strong>Unguessable ids help, but are not a fix.</strong> UUIDs stop enumeration, not a leaked or shared id. You still need the ownership check.</li>
  <li><strong>Log and rate-limit denials.</strong> Many 403/404s from one account in a row is someone walking ids. Alert on it.</li>
  <li><strong>Keep secrets out of the web root.</strong> Disable directory listing; never deploy <code>.git/</code>, backups or <code>.env</code> where a static file server can reach them.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Logged in is not allowed. Ask "may this caller do this to this object?" on the server, every time.</li>
  <li>Scope data access to the caller and answer "not yours" the same way as "doesn't exist".</li>
  <li>In 2025, A01 also covers SSRF and CORS mistakes, so review outbound fetches and origin policies as access-control code.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#iam">IAM</a> · <a href="#cors">CORS</a> · <a href="#csrf">CSRF</a> · <a href="#ssrf">SSRF</a> · <a href="#jwt-rotation">JWT Rotation</a> · <a href="#real-world-security-review">Real-World Security Review</a></p>
`;

CONTENT["security-misconfiguration"] = `
<p class="tldr"><strong>TL;DR</strong>: Security misconfiguration (A02:2025, #2) is a system that is built correctly but set up badly: default passwords, debug endpoints left on, stack traces shown to users, missing security headers, a storage bucket open to the internet. The code can be perfect and the house still unlocked because someone left the spare key under the mat.</p>

<h2>What it is</h2>
<p>Every layer has settings: the framework, the HTTP server, the container, the database, the cloud account. A02 covers any of them left insecure, at a default, or more open than needed. OWASP reports that <q>100% of the applications tested were found to have some form of misconfiguration</q> and links the rise to software that increasingly bases its behaviour on configuration. 16 CWEs are mapped; the notable ones are CWE-16 (Configuration) and CWE-611 (XML External Entity, XXE: an XML parser that resolves external entities can be made to read local files or call internal URLs).</p>
<p><strong>What changed vs 2021:</strong> same name, <q>moving up from #5 in the previous edition</q> to #2. XXE was already folded into this category in 2021 and stays here.</p>
<ul>
  <li><strong>Default accounts</strong>: an admin console still on its factory username and password.</li>
  <li><strong>Debug and sample features in production</strong>: profiling endpoints, sample apps, test tools, open admin ports.</li>
  <li><strong>Verbose errors</strong>: stack traces, SQL errors or framework versions returned to the user.</li>
  <li><strong>Directory listing</strong> left on, so anyone can browse and download files the app never links to.</li>
  <li><strong>Missing or weak security headers</strong>, and <strong>over-broad cloud permissions</strong> such as a public storage bucket or a role with <code>*</code> actions.</li>
</ul>

<h2>How it happens</h2>
<p>A classic Go version: importing <code>net/http/pprof</code> registers its handlers under <code>/debug/pprof/</code> on <code>http.DefaultServeMux</code> as a side effect. If the app also serves the default mux (for example <code>http.ListenAndServe(addr, nil)</code>), the profiler is now public. Nobody wrote a route for it, so nobody reviews it.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="An attacker probes /debug/pprof/. Vulnerable app: the pprof import registered handlers on DefaultServeMux and the app serves DefaultServeMux, so the probe gets 200 with goroutine stacks and heap profiles. Fixed app: a dedicated ServeMux only has the routes the team wrote, so the probe gets 404; pprof, if needed, runs on a separate listener bound to localhost.">
  <defs><marker id="arr-smis-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="116" width="170" height="64" rx="8"/>
  <text x="105" y="142" text-anchor="middle" class="title">attacker</text>
  <text x="105" y="162" text-anchor="middle" class="small">GET /debug/pprof/</text>
  <rect class="box bad" x="270" y="24" width="250" height="84" rx="8"/>
  <text x="395" y="48" text-anchor="middle" class="title">serves DefaultServeMux</text>
  <text x="395" y="70" text-anchor="middle" class="small">routes: / (ours)</text>
  <text x="395" y="88" text-anchor="middle" class="small">+ /debug/pprof/* (from the import)</text>
  <rect class="box bad" x="580" y="36" width="180" height="60" rx="8"/>
  <text x="670" y="60" text-anchor="middle">200 OK</text>
  <text x="670" y="80" text-anchor="middle" class="small">stacks, heap, cmdline</text>
  <rect class="box ok" x="270" y="188" width="250" height="84" rx="8"/>
  <text x="395" y="212" text-anchor="middle" class="title">serves its own ServeMux</text>
  <text x="395" y="234" text-anchor="middle" class="small">routes: GET / only</text>
  <text x="395" y="252" text-anchor="middle" class="small">+ security headers middleware</text>
  <rect class="box ok" x="580" y="200" width="180" height="60" rx="8"/>
  <text x="670" y="224" text-anchor="middle">404 Not Found</text>
  <text x="670" y="244" text-anchor="middle" class="small">nothing to find</text>
  <path class="line bad" d="M190 136 L268 72" marker-end="url(#arr-smis-1)"/>
  <path class="line ok" d="M190 160 L268 226" marker-end="url(#arr-smis-1)"/>
  <path class="line bad" d="M520 66 H578" marker-end="url(#arr-smis-1)"/>
  <path class="line ok" d="M520 230 H578" marker-end="url(#arr-smis-1)"/>
  <text x="395" y="146" text-anchor="middle" class="small">need pprof? serve it on a second listener</text>
  <text x="395" y="164" text-anchor="middle" class="small">bound to 127.0.0.1, never on the public mux</text>
</svg>
<figcaption>Same binary, same import. What is exposed depends only on which mux the server is given.</figcaption>
</figure>

<table>
  <tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr>
  <tr><td>Default credentials (CWE-1392)</td><td>Database or admin UI still on its shipped password</td><td>Force a change on first run; generate credentials per environment; keep them in <a href="#secrets-management">a secrets manager</a></td></tr>
  <tr><td>Unneeded features enabled</td><td><code>/debug/pprof/</code>, sample apps, open admin ports</td><td>Minimal images and platforms; explicit route lists; separate internal listeners</td></tr>
  <tr><td>Verbose errors (CWE-209)</td><td>Stack trace or SQL error in the HTTP response</td><td>One central error handler: log details, return a generic message and a request id</td></tr>
  <tr><td>Directory listing (CWE-548)</td><td><code>http.FileServer</code> on a folder with backups in it</td><td>Serve a dedicated static folder; disable listings; keep <code>.git</code> and backups out</td></tr>
  <tr><td>Missing security headers</td><td>No CSP, no <code>nosniff</code>, no HSTS</td><td>Set them in one middleware or at the proxy; check with a scanner in CI</td></tr>
  <tr><td>XXE (CWE-611)</td><td>XML parser that resolves external entities</td><td>Disable DTDs and external entities (Go's <code>encoding/xml</code> does not resolve them)</td></tr>
  <tr><td>Over-broad cloud permissions</td><td>Public storage bucket, wildcard IAM policy</td><td>Least-privilege <a href="#iam">IAM</a>, policies in <a href="#terraform">Terraform</a> with plan review and policy checks</td></tr>
</table>

<h2>Example</h2>
<p>The vulnerable and fixed setup side by side. The only difference that matters is the mux; the fixed version also adds baseline headers:</p>
<pre><code>import (
	"net/http"
	_ "net/http/pprof" // a profiling import, added "just for a quick look"
)

func hello(w http.ResponseWriter, r *http.Request) { w.Write([]byte("hello&#92;n")) }

// Vulnerable: routes go on the global DefaultServeMux, which is also
// where the pprof import registered /debug/pprof/ on init.
func VulnerableHandler() http.Handler {
	http.HandleFunc("/", hello)
	return http.DefaultServeMux // same as http.ListenAndServe(addr, nil)
}

// Fixed: a dedicated mux serves only the routes we list,
// and every response gets baseline security headers.
func FixedHandler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", hello)
	return secureHeaders(mux)
}

func secureHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'none'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Strict-Transport-Security", "max-age=31536000")
		h.Set("Referrer-Policy", "no-referrer")
		next.ServeHTTP(w, r)
	})
}</code></pre>
<p>An <code>Example</code> test starts each handler on an <code>httptest.NewServer</code> and probes three paths, printing the status and the first line of the body:</p>
<pre><code>func Example() {
	probe("vuln ", VulnerableHandler(), "/", "/debug/pprof/", "/debug/pprof/goroutine?debug=1")
	probe("fixed", FixedHandler(), "/", "/debug/pprof/", "/debug/pprof/goroutine?debug=1")
}</code></pre>
<pre><code>$ go test -run Example -v
vuln  GET /                              200 "hello"
vuln    nosniff=""
vuln  GET /debug/pprof/                  200 "&lt;html&gt;"
vuln  GET /debug/pprof/goroutine?debug=1 200 "goroutine profile: total"
fixed GET /                              200 "hello"
fixed   nosniff="nosniff"
fixed GET /debug/pprof/                  404 "404 page not found"
fixed GET /debug/pprof/goroutine?debug=1 404 "404 page not found"</code></pre>
<p>Real output from <code>go test</code> on Go 1.27.1, pinned. The vulnerable server answers the pprof index and dumps every goroutine stack; it would also serve heap profiles and the process command line. The fixed one returns 404 and sends <code>nosniff</code>. The header values are a starting point: a real <code>Content-Security-Policy</code> depends on what your pages load (see <a href="#xss">XSS</a>). <strong>Hypothetical scenario:</strong> a team adds the pprof import to chase a memory leak, ships it, and months later a scanner finds <code>/debug/pprof/cmdline</code> printing the service's startup flags, including a database URL.</p>

<h2>Prevention checklist</h2>
<ul>
  <li><strong>Automate hardening.</strong> Build environments from code (<a href="#terraform">Terraform</a>, <a href="#kubernetes">Kubernetes</a> manifests, Dockerfiles) so dev, staging and prod are set up the same way, with different credentials. Hand-tuned servers drift.</li>
  <li><strong>Start minimal.</strong> Small base images, no sample apps, no unused modules or ports. What isn't installed can't be misconfigured.</li>
  <li><strong>Never serve <code>http.DefaultServeMux</code> in Go.</strong> Any imported package can register routes on it. Create your own <code>http.NewServeMux()</code>.</li>
  <li><strong>Fail quietly to users, loudly to logs.</strong> A central error handler that returns a generic message and logs the detail with a request id.</li>
  <li><strong>Send security headers</strong> from one middleware or the reverse proxy, and test that they are present.</li>
  <li><strong>Least privilege in the cloud.</strong> Block public access on storage by default; no wildcard IAM; prefer short-lived credentials and workload identity over static keys.</li>
  <li><strong>Check config continuously.</strong> Scanners, policy-as-code and a <a href="#waf">WAF</a> catch some of it; a yearly manual review catches what they miss. People get this wrong by checking once at launch.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Correct code on a badly configured platform is still vulnerable; config is part of the attack surface.</li>
  <li>Defaults are made for getting started, not for production: change credentials, turn off debug, close what you don't use.</li>
  <li>Make config reproducible and reviewable (code, diffs, CI checks) so one forgotten setting can't hide.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#secrets-management">Secrets Management</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#terraform">Terraform</a> · <a href="#waf">WAF</a> · <a href="#xss">XSS</a> · <a href="#real-world-security-review">Real-World Security Review</a></p>
`;

CONTENT["software-supply-chain-failures"] = `
<p class="tldr"><strong>TL;DR</strong>: Software supply chain failures (A03:2025, #3) happen when something you did not write, but do ship, is vulnerable or malicious: a dependency, a base image, a build tool, a CI runner, a registry. You can lock your own front door and still be robbed through the delivery van. Defend by knowing exactly what you ship (SBOM), pinning and verifying it (checksums, signatures, provenance), and patching on a risk-based schedule.</p>

<h2>What it is</h2>
<p>A03 grew out of A06:2021 <em>Vulnerable and Outdated Components</em> (which started in 2013 as <em>Using Components with Known Vulnerabilities</em>). OWASP widened it <q>to include a broader scope of compromises</q> across the software ecosystem, build systems and distribution infrastructure. In the community survey, exactly 50% of respondents ranked it #1, even though few CVEs map to its CWEs. OWASP says its limited presence in the collected data is due to how hard it is to test for, and notes it has the highest average exploit and impact scores. Notable CWEs: CWE-1104 (unmaintained third-party components), CWE-1329 (component that cannot be updated), CWE-1395 (dependency on a vulnerable third-party component).</p>
<ul>
  <li><strong>Known-vulnerable or unmaintained dependencies</strong>, including transitive ones you never chose directly.</li>
  <li><strong>Compromised packages</strong>: a maintainer account is taken over and a malicious version is published. OWASP cites the 2025 Shai-Hulud attack, <q>the first successful self-propagating npm worm</q>.</li>
  <li><strong>Typosquatting and dependency confusion</strong>: a look-alike name, or a public package that shadows an internal one.</li>
  <li><strong>Build and CI compromise</strong>: a poisoned build server or pipeline injects code into a signed release (OWASP cites SolarWinds).</li>
  <li><strong>Unsigned, unverifiable artifacts</strong>: nobody can prove the image in production came from the commit that was reviewed.</li>
</ul>

<h2>How it happens</h2>
<p>An attacker does not need your repository. Any link between "source someone reviewed" and "binary in production" works. Each link needs its own check:</p>
<figure class="diagram">
<svg viewBox="0 0 780 290" role="img" aria-label="Pipeline from upstream package through registry and proxy, your build or CI, artifact, to production. Attack points in red below: hijacked or typosquatted package, tampered download, poisoned CI runner, swapped image. Matching checks in green above: pinning and govulncheck, go.sum and checksum database, isolated CI with reviewed changes and SLSA provenance, signature verification with cosign at deploy.">
  <defs><marker id="arr-ssc-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box ok" x="10" y="14" width="140" height="56" rx="8"/>
  <text x="80" y="38" text-anchor="middle" class="small">pin versions,</text>
  <text x="80" y="54" text-anchor="middle" class="small">govulncheck, SBOM</text>
  <rect class="box ok" x="210" y="14" width="140" height="56" rx="8"/>
  <text x="280" y="38" text-anchor="middle" class="small">go.sum +</text>
  <text x="280" y="54" text-anchor="middle" class="small">checksum database</text>
  <rect class="box ok" x="410" y="14" width="140" height="56" rx="8"/>
  <text x="480" y="38" text-anchor="middle" class="small">review, isolated CI,</text>
  <text x="480" y="54" text-anchor="middle" class="small">SLSA provenance</text>
  <rect class="box ok" x="610" y="14" width="160" height="56" rx="8"/>
  <text x="690" y="38" text-anchor="middle" class="small">verify signature</text>
  <text x="690" y="54" text-anchor="middle" class="small">before deploy (cosign)</text>
  <rect class="box" x="10" y="116" width="140" height="56" rx="8"/>
  <text x="80" y="140" text-anchor="middle">upstream</text>
  <text x="80" y="158" text-anchor="middle" class="small">package author</text>
  <rect class="box" x="210" y="116" width="140" height="56" rx="8"/>
  <text x="280" y="140" text-anchor="middle">registry / proxy</text>
  <text x="280" y="158" text-anchor="middle" class="small">download</text>
  <rect class="box" x="410" y="116" width="140" height="56" rx="8"/>
  <text x="480" y="140" text-anchor="middle">your build / CI</text>
  <text x="480" y="158" text-anchor="middle" class="small">compile, image</text>
  <rect class="box accent" x="610" y="116" width="160" height="56" rx="8"/>
  <text x="690" y="140" text-anchor="middle">production</text>
  <text x="690" y="158" text-anchor="middle" class="small">signed artifact</text>
  <path class="line" d="M150 144 H208" marker-end="url(#arr-ssc-1)"/>
  <path class="line" d="M350 144 H408" marker-end="url(#arr-ssc-1)"/>
  <path class="line" d="M550 144 H608" marker-end="url(#arr-ssc-1)"/>
  <path class="line ok dashed" d="M80 114 V72" marker-end="url(#arr-ssc-1)"/>
  <path class="line ok dashed" d="M280 114 V72" marker-end="url(#arr-ssc-1)"/>
  <path class="line ok dashed" d="M480 114 V72" marker-end="url(#arr-ssc-1)"/>
  <path class="line ok dashed" d="M690 114 V72" marker-end="url(#arr-ssc-1)"/>
  <rect class="box bad" x="10" y="218" width="140" height="56" rx="8"/>
  <text x="80" y="242" text-anchor="middle" class="small">hijacked account,</text>
  <text x="80" y="258" text-anchor="middle" class="small">typosquat, old CVE</text>
  <rect class="box bad" x="210" y="218" width="140" height="56" rx="8"/>
  <text x="280" y="242" text-anchor="middle" class="small">tampered zip,</text>
  <text x="280" y="258" text-anchor="middle" class="small">dependency confusion</text>
  <rect class="box bad" x="410" y="218" width="140" height="56" rx="8"/>
  <text x="480" y="242" text-anchor="middle" class="small">poisoned runner,</text>
  <text x="480" y="258" text-anchor="middle" class="small">leaked CI token</text>
  <rect class="box bad" x="610" y="218" width="160" height="56" rx="8"/>
  <text x="690" y="242" text-anchor="middle" class="small">image swapped</text>
  <text x="690" y="258" text-anchor="middle" class="small">in the registry</text>
  <path class="line bad" d="M80 216 V176" marker-end="url(#arr-ssc-1)"/>
  <path class="line bad" d="M280 216 V176" marker-end="url(#arr-ssc-1)"/>
  <path class="line bad" d="M480 216 V176" marker-end="url(#arr-ssc-1)"/>
  <path class="line bad" d="M690 216 V176" marker-end="url(#arr-ssc-1)"/>
</svg>
<figcaption>The delivery path. Red: where code gets swapped or a known-bad version slips in. Green: the check that catches it at that step.</figcaption>
</figure>

<table>
  <tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr>
  <tr><td>Known-vulnerable dependency (CWE-1395)</td><td>An old <code>golang.org/x/net</code> whose HTML parser has published advisories</td><td><code>govulncheck</code> in CI; Dependabot/Renovate PRs; patch by risk, not by calendar</td></tr>
  <tr><td>Unmaintained component (CWE-1104)</td><td>Library with no release in years and an open security issue</td><td>Inventory with an SBOM (CycloneDX or SPDX) tracked in a tool like OWASP Dependency-Track; plan replacements</td></tr>
  <tr><td>Tampered or swapped download</td><td>Proxy or mirror serves a modified module zip</td><td>Commit lock files (<code>go.sum</code>); Go checks downloads against it and the public checksum database (<code>sum.golang.org</code>)</td></tr>
  <tr><td>Malicious new version / typosquat</td><td>Auto-upgrade pulls a hijacked release the day it is published</td><td>Pin exact versions; upgrade on purpose through reviewed PRs; prefer few, well-known dependencies</td></tr>
  <tr><td>Build or CI compromise</td><td>Runner or pipeline step injects code into the release</td><td>Ephemeral runners, least-privilege CI tokens, reviewed pipeline changes, SLSA provenance</td></tr>
  <tr><td>Unsigned artifacts</td><td>Production pulls <code>:latest</code> from a registry anyone in CI can push to</td><td>Sign images (Sigstore/cosign), verify at deploy, deploy by digest</td></tr>
</table>

<h2>Example</h2>
<p>Two real Go checks on a tiny module that depends on <code>golang.org/x/time v0.16.0</code>. All of it runs in a throwaway module cache and a local <code>file://</code> proxy under <code>$T</code>, never the real <code>~/go</code>:</p>
<pre><code>export GOMODCACHE=$T/modcache GOFLAGS=-modcacherw GOTOOLCHAIN=local
M=golang.org/x/time@v0.16.0
go mod download  # fresh copy from proxy.golang.org
echo '$ go mod verify'; go mod verify
echo; echo '# attacker edits the module in the local cache'
chmod u+w $GOMODCACHE/$M/rate/rate.go
echo 'func init() { println("pwned") }' &gt;&gt; $GOMODCACHE/$M/rate/rate.go
echo '$ go run .'; go run .
echo '$ go mod verify'; go mod verify
echo; echo '# a tampered zip served by a (local, file://) module proxy'
rm -rf $T/proxy; mkdir -p $T/proxy/golang.org/x/time
cp -R $GOMODCACHE/cache/download/golang.org/x/time/@v $T/proxy/golang.org/x/time/
python3 -I tamper.py $T/proxy/golang.org/x/time/@v/v0.16.0.zip
go clean -modcache
echo '$ GOPROXY=file://$T/proxy go mod download'
GOPROXY=file://$T/proxy go mod download
echo "exit status $?"</code></pre>
<pre><code>$ go mod verify
all modules verified

# attacker edits the module in the local cache
$ go run .
pwned
burst allowed: 3
$ go mod verify
golang.org/x/time v0.16.0: dir has been modified ($T/modcache/golang.org/x/time@v0.16.0)

# a tampered zip served by a (local, file://) module proxy
$ GOPROXY=file://$T/proxy go mod download
verifying golang.org/x/time@v0.16.0: checksum mismatch
    downloaded: h1:6Ao2fSNk8Ju/wrc8iuYymKJiaYXu7REaFfr9nS3Z6nI=
    go.sum:     h1:vMb6ptszcQMkcwiRTAuNNU50gom6++Q/6gY2hDM6VDE=

SECURITY ERROR
This download does NOT match an earlier download recorded in go.sum.
The bits may have been replaced on the origin server, or an attacker may
have intercepted the download attempt.

For more information, see 'go help module-auth'.
exit status 1</code></pre>
<p>Real output (Go 1.27.1, laptop run, temp path shortened to <code>$T</code>). Two lessons. First, <strong><code>go run</code> did not notice</strong> the edited cache and happily ran the injected <code>init</code>; only <code>go mod verify</code> caught it, so run it in CI on a clean cache. Second, a tampered download is refused outright, because <code>go.sum</code> already pins the module's hash. Then <code>govulncheck</code> on a second module that calls <code>html.Parse</code> from an old <code>golang.org/x/net</code>:</p>
<pre><code>$ go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./...   # x/net v0.30.0
=== Symbol Results ===

Vulnerability #1: GO-2026-6860
    Avoid quadratic complexity when coalescing text nodes in html in
    golang.org/x/net
  More info: https://pkg.go.dev/vuln/GO-2026-6860
  Module: golang.org/x/net
    Found in: golang.org/x/net@v0.30.0
    Fixed in: golang.org/x/net@v0.62.0
    Example traces found:
      #1: main.go:11:24: vulndemo.main calls html.Parse

…  (#2 to #9 trimmed)

Vulnerability #10: GO-2024-3333
    Non-linear parsing of case-insensitive content in golang.org/x/net/html
  More info: https://pkg.go.dev/vuln/GO-2024-3333
  Module: golang.org/x/net
    Found in: golang.org/x/net@v0.30.0
    Fixed in: golang.org/x/net@v0.33.0
    Example traces found:
      #1: main.go:11:24: vulndemo.main calls html.Parse

Your code is affected by 10 vulnerabilities from 1 module.
This scan also found 2 vulnerabilities in packages you import and 18
vulnerabilities in modules you require, but your code doesn't appear to call
these vulnerabilities.
exit status 3</code></pre>
<pre><code>$ go get golang.org/x/net@v0.64.0 &amp;&amp; go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./...
No vulnerabilities found.

Your code is affected by 0 vulnerabilities.
This scan also found 1 vulnerability in packages you import and 14
vulnerabilities in modules you require, but your code doesn't appear to call
these vulnerabilities.</code></pre>
<p>govulncheck reports what your code actually <em>calls</em>, with a trace, which keeps the signal high; it exits with status 3 when it finds something, so it can fail a CI job. Upgrading cleared every called vulnerability. Real output, run against the Go vulnerability database on the day this page was written; the advisory list will differ when you run it. <strong>Hypothetical scenario:</strong> a CI job builds with a stolen-token-published patch release of a logging library, and the only reason it is caught is that the deploy step refuses an image without a valid signature from the release pipeline.</p>

<h2>Prevention checklist</h2>
<ul>
  <li><strong>Know what you ship.</strong> Generate an SBOM per build (CycloneDX or SPDX) and keep it, so "are we affected?" takes minutes, not days.</li>
  <li><strong>Pin and commit lock files.</strong> <code>go.mod</code> + <code>go.sum</code>, image digests, action SHAs. Floating tags like <code>:latest</code> or <code>@v4</code> can change under you.</li>
  <li><strong>Scan continuously.</strong> <code>govulncheck</code> (Go), plus a software composition analysis tool for images and other ecosystems, on every PR and on a schedule for code that isn't changing.</li>
  <li><strong>Update on purpose, by risk.</strong> Small, frequent, reviewed upgrades beat a big quarterly bump. See <a href="#semantic-versioning">semantic versioning</a> and <a href="#dependency-hell">dependency hell</a>.</li>
  <li><strong>Harden the pipeline.</strong> Treat <a href="#ci-cd">CI/CD</a> as production: MFA, least-privilege tokens, ephemeral runners, two-person review for pipeline changes. A pipeline weaker than what it deploys is the easy way in.</li>
  <li><strong>Sign and verify.</strong> Sign artifacts in CI (Sigstore/cosign), record SLSA provenance (which source, which builder), and verify both before deploy.</li>
  <li><strong>Roll out gradually.</strong> Canaries and staged rollouts limit how far a compromised update spreads before someone notices.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Your attack surface includes every dependency, tool and pipeline step between reviewed source and production.</li>
  <li>Pin, verify and sign: lock files and checksums stop swaps, signatures and provenance prove where an artifact came from.</li>
  <li>Scanning is only half; a fast, routine way to ship updates is what actually closes the hole.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#dependency-hell">Dependency Hell</a> · <a href="#semantic-versioning">Semantic Versioning</a> · <a href="#ci-cd">CI/CD</a> · <a href="#build-caching">Build Caching</a> · <a href="#docker">Docker</a> · <a href="#software-or-data-integrity-failures">Software or Data Integrity Failures</a></p>
`;

CONTENT["cryptographic-failures"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>A04:2025, #4.</strong> Cryptographic Failures is sensitive data that is not protected, or "protected" with crypto that doesn't hold: plaintext traffic, fast hashes for passwords, predictable random tokens, keys sitting in the source code. It is like a strong safe with the combination taped to the door: the math is fine, the way it is used is not.</p>

<h2>What it is</h2>
<p>This category covers missing cryptography, weak cryptography, leaked keys and the errors around them. In 2021 it was <strong>A02</strong> (and in 2017 it was called "Sensitive Data Exposure"). In 2025 it moves down two places to <strong>#4</strong>; the name is unchanged. OWASP maps 32 CWEs to it, and notes that among the most common are the ones about weak pseudo-random number generators (CWE-327, CWE-331, CWE-1241, CWE-338).</p>
<ul>
  <li><strong>Cleartext in transit</strong>: login over plain HTTP, an internal service called without TLS, or a Go client with <code>InsecureSkipVerify: true</code> that accepts any certificate (CWE-319, CWE-295).</li>
  <li><strong>Fast or unsalted password hashes</strong>: MD5, SHA-1 or a single SHA-256 per password. A leaked table can be attacked with precomputed tables, or cracked on GPUs (CWE-916, CWE-759).</li>
  <li><strong>Predictable randomness</strong>: reset tokens, session ids or API keys from <code>math/rand</code> seeded with the clock (CWE-338).</li>
  <li><strong>Hard-coded or reused keys</strong>: an AES key in a Go constant, the same key in every environment, never rotated (CWE-321).</li>
  <li><strong>Broken or misused algorithms</strong>: DES, RC4, ECB mode, a reused IV or nonce, encryption without authentication (CWE-327, CWE-329).</li>
</ul>

<h2>How it happens</h2>
<p>Crypto fails at three places: on the wire, in the app that makes tokens and holds keys, and in storage. The attacker never "breaks AES"; they read the traffic, guess the seed, or crack the cheap hash.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Three columns: in transit, tokens and keys, at rest. Vulnerable row: HTTP or InsecureSkipVerify leads to a stolen session; math/rand tokens and hard-coded keys lead to a predicted token; unsalted SHA-256 passwords and plaintext cards lead to a cracked dump. Fixed row: TLS 1.2+ with verified certificates and HSTS; crypto/rand tokens and keys in a KMS; Argon2id or bcrypt and AES-GCM with managed keys.">
  <defs><marker id="arr-cryf-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="10" y="10" width="240" height="36" rx="8"/><text x="130" y="33" text-anchor="middle" class="title">In transit</text>
  <rect class="box accent" x="270" y="10" width="240" height="36" rx="8"/><text x="390" y="33" text-anchor="middle" class="title">Tokens and keys</text>
  <rect class="box accent" x="530" y="10" width="240" height="36" rx="8"/><text x="650" y="33" text-anchor="middle" class="title">At rest (DB, backups)</text>

  <rect class="box bad" x="10" y="62" width="240" height="56" rx="8"/><text x="130" y="85" text-anchor="middle">HTTP, TLS 1.0, or</text><text x="130" y="105" text-anchor="middle">InsecureSkipVerify: true</text>
  <rect class="box bad" x="270" y="62" width="240" height="56" rx="8"/><text x="390" y="85" text-anchor="middle">reset tokens from math/rand,</text><text x="390" y="105" text-anchor="middle">AES key hard-coded in source</text>
  <rect class="box bad" x="530" y="62" width="240" height="56" rx="8"/><text x="650" y="85" text-anchor="middle">passwords as SHA-256, no salt,</text><text x="650" y="105" text-anchor="middle">card numbers in plaintext</text>
  <path class="line bad" d="M130 118 V142" marker-end="url(#arr-cryf-1)"/><path class="line bad" d="M390 118 V142" marker-end="url(#arr-cryf-1)"/><path class="line bad" d="M650 118 V142" marker-end="url(#arr-cryf-1)"/>
  <text x="130" y="162" text-anchor="middle" class="title">cookie read, session hijacked</text>
  <text x="390" y="162" text-anchor="middle" class="title">victim's token predicted</text>
  <text x="650" y="162" text-anchor="middle" class="title">leaked dump cracked offline</text>

  <path class="line dashed" d="M10 184 H770" style="stroke: var(--line)"/>

  <rect class="box ok" x="10" y="202" width="240" height="56" rx="8"/><text x="130" y="225" text-anchor="middle">TLS 1.2+ only, cert verified,</text><text x="130" y="245" text-anchor="middle">HSTS, no fallback to HTTP</text>
  <rect class="box ok" x="270" y="202" width="240" height="56" rx="8"/><text x="390" y="225" text-anchor="middle">tokens from crypto/rand,</text><text x="390" y="245" text-anchor="middle">keys in a KMS / secret store</text>
  <rect class="box ok" x="530" y="202" width="240" height="56" rx="8"/><text x="650" y="225" text-anchor="middle">Argon2id / bcrypt, salted, slow,</text><text x="650" y="245" text-anchor="middle">AES-GCM with managed keys</text>
  <path class="line ok" d="M130 258 V282" marker-end="url(#arr-cryf-1)"/><path class="line ok" d="M390 258 V282" marker-end="url(#arr-cryf-1)"/><path class="line ok" d="M650 258 V282" marker-end="url(#arr-cryf-1)"/>
  <text x="130" y="302" text-anchor="middle" class="title">unreadable, untampered</text>
  <text x="390" y="302" text-anchor="middle" class="title">nothing to guess or grep</text>
  <text x="650" y="302" text-anchor="middle" class="title">each guess is expensive</text>
  <text x="390" y="322" text-anchor="middle" class="small">top row: vulnerable · bottom row: fixed</text>
</svg>
<figcaption>Where crypto fails, and the boring fix for each. The algorithms are rarely the weak point; how they are used is.</figcaption>
</figure>

<table>
  <tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr>
  <tr><td>Cleartext or unverified transport (CWE-319, CWE-295)</td><td>Service-to-service calls over HTTP; <code>InsecureSkipVerify</code> "just for staging" that ships</td><td>TLS 1.2 or newer everywhere, verify certificates, HSTS on public sites (<a href="#tls">TLS</a>)</td></tr>
  <tr><td>Weak password hashing (CWE-916, CWE-759)</td><td><code>sha256(password)</code> stored in <code>users.password_hash</code></td><td>A slow, salted, adaptive hash: Argon2id, scrypt or PBKDF2; bcrypt in existing systems</td></tr>
  <tr><td>Predictable randomness (CWE-338)</td><td>Reset tokens from <code>math/rand</code> seeded with <code>time.Now()</code></td><td><code>crypto/rand</code> for every token, key, nonce and salt</td></tr>
  <tr><td>Hard-coded keys (CWE-321)</td><td><code>const aesKey = "..."</code> in the repo, same in prod and dev</td><td>Keys from a KMS or <a href="#secrets-management">secret store</a>, per environment, rotated</td></tr>
  <tr><td>Broken algorithm or mode (CWE-327, CWE-329)</td><td>MD5 signatures, AES-ECB, CBC with a fixed IV, no MAC</td><td>Authenticated encryption (AES-GCM, ChaCha20-Poly1305) from a well-reviewed library</td></tr>
  <tr><td>Sensitive data kept or cached longer than needed</td><td>Full card numbers in logs; account pages cached by a CDN</td><td>Don't store what you don't need; tokenize or truncate; <code>Cache-Control: no-store</code></td></tr>
</table>

<h2>Example</h2>
<p>A password-reset service makes tokens with <code>math/rand</code> seeded with its start time, and stores passwords as one SHA-256 each. Below, the vulnerable and fixed versions side by side (<code>golang.org/x/crypto/bcrypt</code> for the fix):</p>
<pre><code>// Vulnerable: reset tokens from math/rand, seeded with the server start time.
// Returns the first n tokens the server will hand out.
func WeakTokens(seed uint64, n int) []string {
	r := mrand.New(mrand.NewPCG(seed, 0))
	out := make([]string, n)
	for i := range out {
		out[i] = fmt.Sprintf("%016x", r.Uint64())
	}
	return out
}

// Fixed: 128 bits from the OS CSPRNG, base32-encoded (26 chars).
func StrongToken() string { return rand.Text() }

// Vulnerable: fast and unsalted. Equal passwords give equal hashes.
func WeakHash(pw string) string {
	sum := sha256.Sum256([]byte(pw))
	return hex.EncodeToString(sum[:])
}

// Fixed: slow, salted, adaptive. The cost is stored inside the hash.
func StrongHash(pw string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(pw), 12)
	return string(h), err
}</code></pre>
<p>An <code>Example</code> test plays the attacker. It asks for a reset of its own account (token 0), tries every second in a one-hour window as the seed until it reproduces that token, and then computes the next token, which went to the victim. It also hashes <code>hunter2</code> twice with each scheme. Pinned output from <code>go test</code>:</p>
<pre><code>seed found after 1801 guesses; victim token predicted: true
strong token: 26 chars
sha256 equal for equal passwords: true
bcrypt equal for equal passwords: false | cost: 12 | prefix: $2a$12$
right password: &lt;nil&gt;
wrong password: crypto/bcrypt: hashedPassword is not the hash of the given password</code></pre>
<p>The seed space was 3,600 values, so the search is instant. SHA-256 gives the same hash for the same password, so one cracked hash cracks every user who chose it, and precomputed tables work. bcrypt adds a random salt (different hashes for the same password) and stores the cost (<code>$2a$12$</code>) in the hash. A benchmark on a laptop measured about <strong>75 ns</strong> per SHA-256 and about <strong>180 ms</strong> per bcrypt at cost 12: millions of times more work per guess. OWASP's 2025 page lists Argon2, yescrypt, scrypt or PBKDF2-HMAC-SHA-512 for password storage and points existing bcrypt systems to the Password Storage Cheat Sheet; <code>golang.org/x/crypto/argon2</code> provides Argon2id.</p>

<h2>Prevention checklist</h2>
<ul>
  <li><strong>Classify data first.</strong> Know which fields are sensitive (passwords, tokens, health, payment, personal data) before arguing about algorithms. What you don't store can't leak.</li>
  <li><strong>TLS on every hop, including internal ones.</strong> TLS 1.2 or newer, certificates verified. <code>InsecureSkipVerify</code> should not exist outside a test file.</li>
  <li><strong>Passwords get a password hash.</strong> Argon2id (or scrypt, PBKDF2, bcrypt), never plain SHA-*. Raise the cost over time and rehash at the next login.</li>
  <li><strong><code>crypto/rand</code> for anything secret.</strong> <code>crypto/rand.Text()</code> gives a 128-bit token. A common mistake is using <code>math/rand</code> "because it's just an id" when the id is a capability.</li>
  <li><strong>Keys live outside the code.</strong> Use a KMS or a <a href="#secrets-management">secret store</a>, one key per environment and purpose, with a rotation plan (<a href="#jwt-rotation">JWT rotation</a> shows the pattern). Envelope encryption for data at rest (<a href="#encryption-at-rest">encryption at rest</a>).</li>
  <li><strong>Authenticated encryption, from a library.</strong> AES-GCM or ChaCha20-Poly1305 via the standard library. Never reuse a nonce with the same key. Don't invent a scheme.</li>
  <li><strong>Scan for it.</strong> <code>gosec</code> (a Go security linter) flags weak hashes, <code>math/rand</code> imports and <code>InsecureSkipVerify</code>; a secret scanner catches committed keys.</li>
  <li><strong>Plan for post-quantum crypto.</strong> OWASP's 2025 page asks teams to prepare now, so that high-risk systems are safe no later than the end of 2030.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Crypto fails through use, not math: cleartext hops, fast password hashes, guessable randomness, keys in the repo.</li>
  <li>A clock-seeded <code>math/rand</code> token was predicted from 3,600 guesses; <code>crypto/rand</code> has nothing to guess.</li>
  <li>Use a slow, salted password hash (Argon2id or bcrypt): about 180 ms per guess instead of about 75 ns on a laptop.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#tls">TLS</a> · <a href="#encryption-in-transit">Encryption in Transit</a> · <a href="#encryption-at-rest">Encryption at Rest</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#jwt-rotation">JWT Rotation</a> · <a href="#authentication-failures">Authentication Failures</a></p>
`;
CONTENT["injection"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>A05:2025, #5.</strong> Injection happens when untrusted input reaches an interpreter (a SQL engine, a shell, a browser, an LDAP server, a template engine) and part of it runs as code. It is like reading a customer's note aloud to the bank teller, including the line "and also transfer 1,000 to me". The fix is always the same idea: keep data in a separate channel from commands.</p>

<h2>What it is</h2>
<p>OWASP describes an injection vulnerability as "an application flaw that allows untrusted user input to be sent to an interpreter", which then executes parts of that input as commands. In 2021 Injection was <strong>A03</strong>; in 2025 it drops two places to <strong>#5</strong>, with the same name. It still includes <strong>Cross-site Scripting</strong> (CWE-79), which was merged into Injection in 2021. OWASP's page says Injection "is one of the most tested categories with 100% of applications tested for some form of injection", and that it had the greatest number of CVEs of any category, with 37 CWEs mapped. XSS alone has more than 30k CVEs (frequent, lower impact) and SQL injection more than 14k (rarer, higher impact).</p>
<ul>
  <li><strong>SQL injection</strong> (CWE-89): a query built with string concatenation; <code>' OR '1'='1</code> returns every row. Deep dive: <a href="#sql-injection">SQL injection</a>.</li>
  <li><strong>Cross-site scripting</strong> (CWE-79): user text rendered as HTML runs as script in another user's browser. Deep dive: <a href="#xss">XSS</a>.</li>
  <li><strong>OS command injection</strong> (CWE-78, CWE-77): a file name or host name pasted into <code>sh -c</code>. The example below.</li>
  <li><strong>NoSQL, ORM and LDAP injection</strong> (CWE-90): a JSON operator like <code>{"$ne": null}</code> in a Mongo filter, raw HQL, or <code>*)(uid=*</code> in an LDAP filter.</li>
  <li><strong>Expression and template injection</strong> (CWE-917): user input evaluated by an expression language, or used as a template rather than passed into one. OWASP points to its separate LLM Top 10 for prompt injection.</li>
</ul>

<h2>How it happens</h2>
<p>Every injection has the same shape: code and data are joined into one string, and the interpreter can't tell which part was meant to be data.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Vulnerable path: the name 'photo.png; echo INJECTED' is concatenated into a command string, sh -c splits it on the semicolon, and two commands run. Fixed path: the name is checked against an allowlist, then passed as one argv element with no shell, so a bad name is rejected and a good name reads one file.">
  <defs><marker id="arr-inj-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="10" y="24" class="title">Vulnerable: one string, parsed by a shell</text>
  <rect class="box" x="10" y="38" width="170" height="56" rx="8"/><text x="95" y="61" text-anchor="middle">name =</text><text x="95" y="80" text-anchor="middle" class="small">"photo.png; echo INJECTED"</text>
  <rect class="box bad" x="215" y="38" width="190" height="56" rx="8"/><text x="310" y="61" text-anchor="middle">"head -c 64 " + name</text><text x="310" y="80" text-anchor="middle" class="small">code and data in one string</text>
  <rect class="box bad" x="440" y="38" width="130" height="56" rx="8"/><text x="505" y="61" text-anchor="middle">sh -c</text><text x="505" y="80" text-anchor="middle" class="small">splits on ;</text>
  <rect class="box bad" x="605" y="38" width="165" height="56" rx="8"/><text x="687" y="61" text-anchor="middle" class="small">1: head -c 64 photo.png</text><text x="687" y="80" text-anchor="middle" class="small">2: echo INJECTED</text>
  <path class="line bad" d="M180 66 H213" marker-end="url(#arr-inj-1)"/><path class="line bad" d="M405 66 H438" marker-end="url(#arr-inj-1)"/><path class="line bad" d="M570 66 H603" marker-end="url(#arr-inj-1)"/>

  <text x="10" y="144" class="title">Fixed: validate, then pass data as data</text>
  <rect class="box" x="10" y="158" width="170" height="56" rx="8"/><text x="95" y="181" text-anchor="middle">name =</text><text x="95" y="200" text-anchor="middle" class="small">any user input</text>
  <rect class="box accent" x="215" y="158" width="190" height="56" rx="8"/><text x="310" y="181" text-anchor="middle">allowlist [A-Za-z0-9._-]</text><text x="310" y="200" text-anchor="middle" class="small">no leading - or .</text>
  <rect class="box accent" x="440" y="158" width="130" height="56" rx="8"/><text x="505" y="181" text-anchor="middle">exec argv</text><text x="505" y="200" text-anchor="middle" class="small">no shell, then --</text>
  <rect class="box ok" x="605" y="158" width="165" height="56" rx="8"/><text x="687" y="181" text-anchor="middle" class="small">bad name: rejected</text><text x="687" y="200" text-anchor="middle" class="small">good name: one file read</text>
  <path class="line ok" d="M180 186 H213" marker-end="url(#arr-inj-1)"/><path class="line ok" d="M405 186 H438" marker-end="url(#arr-inj-1)"/><path class="line ok" d="M570 186 H603" marker-end="url(#arr-inj-1)"/>

  <rect class="box muted" x="10" y="240" width="760" height="46" rx="8"/>
  <text x="390" y="260" text-anchor="middle" class="small">Same fix, other interpreters: SQL uses placeholders (db.Query("... WHERE id = ?", id)), HTML uses html/template,</text>
  <text x="390" y="276" text-anchor="middle" class="small">LDAP escapes filter values, templates are never built from user input.</text>
</svg>
<figcaption>The shell can't know that <code>; echo INJECTED</code> was meant to be part of a file name. Passing arguments as a list removes the parser from the path.</figcaption>
</figure>

<table>
  <tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr>
  <tr><td>SQL injection (CWE-89)</td><td><code>"SELECT * FROM users WHERE id = " + id</code></td><td>Placeholders (<code>?</code> / <code>$1</code>) in <code>database/sql</code>; allowlist column names for <code>ORDER BY</code></td></tr>
  <tr><td>Cross-site scripting (CWE-79)</td><td>A comment rendered with <code>text/template</code> or <code>innerHTML</code></td><td><code>html/template</code> contextual escaping, a Content Security Policy (<a href="#xss">XSS</a>)</td></tr>
  <tr><td>OS command injection (CWE-78)</td><td><code>exec.Command("sh", "-c", "convert " + name)</code></td><td>No shell: <code>exec.Command(bin, args...)</code>, allowlist input, <code>--</code> before user arguments</td></tr>
  <tr><td>Argument (option) injection (CWE-88)</td><td>A "file name" of <code>--output=/etc/cron.d/x</code></td><td>Reject a leading <code>-</code>, end options with <code>--</code></td></tr>
  <tr><td>NoSQL injection (CWE-943)</td><td>A JSON body field <code>{"$ne": null}</code> passed straight into a query filter</td><td>Decode into typed structs; build filters from typed values only</td></tr>
  <tr><td>LDAP injection (CWE-90)</td><td><code>"(uid=" + user + ")"</code></td><td>Escape filter values (for example <code>ldap.EscapeFilter</code> in go-ldap)</td></tr>
  <tr><td>Template / expression injection (CWE-917, CWE-1336)</td><td><code>template.New("x").Parse(userInput)</code></td><td>Templates are code: only data from users goes into <code>Execute</code></td></tr>
</table>

<h2>Example</h2>
<p>An upload service shows a preview of a file by its name. The vulnerable version builds a shell command line; the fixed one validates the name and runs <code>head</code> directly with an argument list:</p>
<pre><code>// Vulnerable: the file name is pasted into a shell command line.
func PreviewUnsafe(dir, name string) (string, error) {
	cmd := exec.Command("sh", "-c", "head -c 64 "+name)
	cmd.Dir = dir
	out, err := cmd.CombinedOutput()
	return string(out), err
}

var safeName = regexp.MustCompile(&#96;^[A-Za-z0-9._-]+$&#96;)

// Fixed: allowlist the name, no shell, and "--" ends the options.
func PreviewSafe(dir, name string) (string, error) {
	if !safeName.MatchString(name) || name[0] == '-' || name[0] == '.' {
		return "", errors.New("invalid file name")
	}
	cmd := exec.Command("head", "-c", "64", "--", name)
	cmd.Dir = dir
	out, err := cmd.CombinedOutput()
	return string(out), err
}</code></pre>
<p>An <code>Example</code> test writes <code>photo.png</code> into a temporary directory and calls both versions with a normal name and a harmless payload, then the safe one with an option-looking name. Pinned output from <code>go test</code>:</p>
<pre><code>unsafe "photo.png" -&gt; "PNG-DATA&#92;n" err=&lt;nil&gt;
safe   "photo.png" -&gt; "PNG-DATA&#92;n" err=&lt;nil&gt;
unsafe "photo.png; echo INJECTED" -&gt; "PNG-DATA&#92;nINJECTED&#92;n" err=&lt;nil&gt;
safe   "photo.png; echo INJECTED" -&gt; "" err=invalid file name
safe   "--version" -&gt; err=invalid file name</code></pre>
<p>The unsafe version ran a second command the attacker chose. With <code>; curl … | sh</code> instead of <code>echo</code>, that is remote code execution on the server. The safe version never starts a shell, so <code>;</code>, <code>$( )</code> and backticks are just characters; the allowlist rejects them anyway, and <code>--</code> means a name can never be read as a flag.</p>

<h2>Prevention checklist</h2>
<ul>
  <li><strong>Separate data from code.</strong> Use the API that takes data as a parameter: SQL placeholders, an argv list, <code>html/template</code>. This is OWASP's preferred option; escaping is the fallback, and OWASP calls it error-prone.</li>
  <li><strong>Avoid the interpreter altogether.</strong> Need to resize an image? Use an image library instead of a shell-out. No shell means no shell injection.</li>
  <li><strong>Allowlist, don't blocklist.</strong> Define what a valid value looks like (<code>^[A-Za-z0-9._-]+$</code>, a UUID, an enum) and reject the rest. Blocklisting <code>;</code> misses <code>|</code>, <code>&amp;&amp;</code>, newlines and <code>$( )</code>.</li>
  <li><strong>Identifiers can't be parameterized.</strong> Table names, column names and sort directions must come from an allowlist map, never from the request.</li>
  <li><strong>Watch for second-order injection.</strong> Data that was safely stored and later concatenated into a query or command is still untrusted.</li>
  <li><strong>ORMs are not a full guarantee.</strong> Raw-query helpers and string-built filters bring the bug back. So do stored procedures that concatenate.</li>
  <li><strong>Test and scan.</strong> <code>gosec</code> flags SQL string building and <code>exec.Command</code> with variable input; fuzz handlers with payloads. A <a href="#waf">WAF</a> is a backstop, not a fix.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Injection = untrusted data reaching an interpreter in the same string as code; XSS is part of this category.</li>
  <li>The fix is structural: placeholders, argv lists, contextual templates. Validation and escaping are extra layers.</li>
  <li><code>sh -c "head -c 64 " + name</code> ran <code>echo INJECTED</code>; <code>exec.Command("head", …, "--", name)</code> plus an allowlist did not.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#sql-injection">SQL Injection</a> · <a href="#xss">XSS</a> · <a href="#ssrf">SSRF</a> · <a href="#waf">WAF</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;
CONTENT["insecure-design"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>A06:2025, #6.</strong> Insecure Design is a flaw in the plan, not a typo in the code: a control that was never designed, like "a coupon can be used once" written down but not enforced anywhere that two requests can't race past. A perfect implementation of a bad design is still insecure, like a well-built bank vault with a second door nobody drew on the plan.</p>

<h2>What it is</h2>
<p>OWASP calls Insecure Design "a broad category representing different weaknesses, expressed as 'missing or ineffective control design'", and stresses the difference between insecure <em>design</em> and insecure <em>implementation</em>: they have different root causes and different fixes. The category was new in 2021 at <strong>A04</strong>; in 2025 it "slides two spots from #4 to #6", because Security Misconfiguration and Software Supply Chain Failures moved above it. OWASP notes visible progress in threat modeling since 2021, maps 39 CWEs to the category, and names business-logic gaps (such as never defining which state changes are unwanted) as a core part of it.</p>
<ul>
  <li><strong>Business-logic abuse</strong>: a single-use coupon or gift card redeemed twice by two parallel requests; a negative quantity that refunds money.</li>
  <li><strong>No limits on valuable or expensive flows</strong>: OWASP's example is a cinema group discount for up to 15 people, abused to book hundreds of seats in a few requests; scalper bots buying all stock at launch is another.</li>
  <li><strong>Weak recovery by design</strong>: "security questions" as account recovery. OWASP says they cannot prove identity, because more than one person can know the answer.</li>
  <li><strong>Wrong trust boundaries</strong> (CWE-501): the server trusts a price, a role or an "is_verified" flag that the client sent.</li>
  <li><strong>Unsafe features by design</strong>: unrestricted file upload (CWE-434), credentials stored in a recoverable form (CWE-256, CWE-522), no tenant separation.</li>
</ul>

<h2>How it happens</h2>
<p>The coupon rule "once per code" was designed as <em>check, then act</em>: read <code>used</code>, then set it. Two requests that arrive together both pass the check. The fixed design makes "once" a fact the database enforces atomically.</p>
<figure class="diagram">
<svg viewBox="0 0 780 290" role="img" aria-label="Left, check then act: both requests read used = 0, both update used = 1, both credit 50, so 100 is credited. Right, the store enforces once: both insert a redemption row keyed by the code; the first commits and is credited 50, the second hits a primary key violation and is rejected.">
  <defs><marker id="arr-ides-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="192" y="20" text-anchor="middle" class="title">Design A: check, then act</text>
  <text x="588" y="20" text-anchor="middle" class="title">Design B: the store enforces "once"</text>
  <path class="line dashed" d="M390 8 V282" style="stroke: var(--line)"/>
  <rect class="box" x="2" y="34" width="100" height="30" rx="6"/><text x="52" y="54" text-anchor="middle" class="title">Request 1</text>
  <path class="line dashed" d="M52 64 V228" style="stroke: var(--line)"/>
  <rect class="box accent" x="142" y="34" width="100" height="30" rx="6"/><text x="192" y="54" text-anchor="middle" class="title">Database</text>
  <path class="line dashed" d="M192 64 V228" style="stroke: var(--line)"/>
  <rect class="box" x="282" y="34" width="100" height="30" rx="6"/><text x="332" y="54" text-anchor="middle" class="title">Request 2</text>
  <path class="line dashed" d="M332 64 V228" style="stroke: var(--line)"/>
  <rect class="box" x="398" y="34" width="100" height="30" rx="6"/><text x="448" y="54" text-anchor="middle" class="title">Request 1</text>
  <path class="line dashed" d="M448 64 V228" style="stroke: var(--line)"/>
  <rect class="box accent" x="538" y="34" width="100" height="30" rx="6"/><text x="588" y="54" text-anchor="middle" class="title">Database</text>
  <path class="line dashed" d="M588 64 V228" style="stroke: var(--line)"/>
  <rect class="box" x="678" y="34" width="100" height="30" rx="6"/><text x="728" y="54" text-anchor="middle" class="title">Request 2</text>
  <path class="line dashed" d="M728 64 V228" style="stroke: var(--line)"/>
  <path class="line" d="M52 96 H190" marker-end="url(#arr-ides-1)"/><text x="122" y="89" text-anchor="middle" class="small">SELECT used: 0</text>
  <path class="line" d="M332 96 H194" marker-end="url(#arr-ides-1)"/><text x="262" y="89" text-anchor="middle" class="small">SELECT used: 0</text>
  <path class="line" d="M52 140 H190" marker-end="url(#arr-ides-1)"/><text x="122" y="133" text-anchor="middle" class="small">UPDATE used = 1</text>
  <path class="line" d="M332 140 H194" marker-end="url(#arr-ides-1)"/><text x="262" y="133" text-anchor="middle" class="small">UPDATE used = 1</text>
  <path class="line bad" d="M52 184 H190" marker-end="url(#arr-ides-1)"/><text x="122" y="177" text-anchor="middle" class="small">credit +50</text>
  <path class="line bad" d="M332 184 H194" marker-end="url(#arr-ides-1)"/><text x="262" y="177" text-anchor="middle" class="small">credit +50</text>
  <path class="line" d="M448 96 H586" marker-end="url(#arr-ides-1)"/><text x="518" y="89" text-anchor="middle" class="small">INSERT redemption</text>
  <path class="line" d="M728 96 H590" marker-end="url(#arr-ides-1)"/><text x="658" y="89" text-anchor="middle" class="small">INSERT redemption</text>
  <path class="line ok" d="M448 140 H586" marker-end="url(#arr-ides-1)"/><text x="518" y="133" text-anchor="middle" class="small">credit +50, COMMIT</text>
  <path class="line bad dashed" d="M588 140 H726" marker-end="url(#arr-ides-1)"/><text x="658" y="133" text-anchor="middle" class="small">PK violation</text>
  <path class="line ok" d="M588 184 H450" marker-end="url(#arr-ides-1)"/><text x="518" y="177" text-anchor="middle" class="small">accepted</text>
  <rect class="box bad" x="40" y="236" width="304" height="40" rx="8"/><text x="192" y="261" text-anchor="middle" class="title">credited 100 for one coupon</text>
  <rect class="box ok" x="436" y="236" width="304" height="40" rx="8"/><text x="588" y="261" text-anchor="middle" class="title">credited 50, exactly once</text>
</svg>
<figcaption>Design A has a gap between the check and the write; no amount of careful coding inside each step closes it. Design B has no gap: the uniqueness rule and the write are the same statement.</figcaption>
</figure>

<table>
  <tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr>
  <tr><td>Check-then-act on business state (race, TOCTOU, CWE-367)</td><td>Coupon, gift card, last item in stock, withdrawal over balance</td><td>Unique constraints, conditional updates (<code>... WHERE used = 0</code>), <a href="#optimistic-locking">optimistic locking</a></td></tr>
  <tr><td>No limits on expensive or valuable flows (CWE-770)</td><td>Bulk bookings, SMS-sending signup, unlimited free trials</td><td>Quotas per account and per flow, <a href="#rate-limiting">rate limits</a>, human checks where it matters</td></tr>
  <tr><td>Trust boundary violation (CWE-501)</td><td>Server uses the <code>price</code> field from the checkout form</td><td>Recompute every value that matters on the server, from server-side data</td></tr>
  <tr><td>Weak recovery or verification flow</td><td>Security questions; reset link that never expires</td><td>Recovery through a proven channel, short-lived single-use tokens</td></tr>
  <tr><td>Retries that repeat side effects</td><td>A timed-out "pay" retried by the client charges twice</td><td><a href="#idempotency">Idempotency</a> keys on every money-moving endpoint</td></tr>
  <tr><td>No tenant or tier separation</td><td>One shared table, filtered only by a <code>tenant_id</code> the code must remember</td><td>Segregate tenants by design (separate schemas or row-level security), segregate tiers on the network</td></tr>
</table>

<h2>Example</h2>
<p>A shop gives new users a 50-credit coupon. Someone scripts the redeem button to fire twice at once. Both designs below use SQLite (<code>modernc.org/sqlite</code>); <code>pause</code> is a test hook that holds each request until both have arrived, so the race happens on every run instead of once in a while:</p>
<pre><code>// Vulnerable design: "check, then act" as two separate steps.
// pause is a test hook that lets both requests pass the check first.
func RedeemUnsafe(db *sql.DB, code, user string, pause func()) error {
	var used bool
	if err := db.QueryRow(&#96;SELECT used FROM coupons WHERE code = ?&#96;, code).Scan(&amp;used); err != nil {
		return err
	}
	if used {
		return ErrUsed
	}
	pause()
	if _, err := db.Exec(&#96;UPDATE coupons SET used = 1 WHERE code = ?&#96;, code); err != nil {
		return err
	}
	_, err := db.Exec(&#96;INSERT INTO credits VALUES (?, 50)&#96;, user)
	return err
}

// Fixed design: one redemption per code is a rule the database enforces.
// The unique insert and the credit commit together or not at all.
func RedeemSafe(db *sql.DB, code, user string, pause func()) error {
	pause()
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.Exec(&#96;INSERT INTO redemptions(code, user)
		SELECT code, ? FROM coupons WHERE code = ?&#96;, user, code)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE constraint failed") {
			return ErrUsed // the PRIMARY KEY on code allows one row, ever
		}
		return err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ErrUnknown
	}
	if _, err := tx.Exec(&#96;INSERT INTO credits VALUES (?, 50)&#96;, user); err != nil {
		return err
	}
	return tx.Commit()
}</code></pre>
<p>The <code>Example</code> test starts two goroutines per design, both redeeming <code>WELCOME50</code> for the same user, and sums the credits. Pinned output from <code>go test</code> (it also passes 20 runs in a row and under <code>-race</code>):</p>
<pre><code>unsafe: 2 of 2 redemptions accepted, credited 100
safe: rejected: coupon already redeemed
safe: 1 of 2 redemptions accepted, credited 50</code></pre>
<p>Design A has no data race in the Go sense: every statement is safe on its own. The bug is the <a href="#race-conditions">race condition</a> in the business rule, which <code>go test -race</code> cannot see. Design B puts the rule in a <code>PRIMARY KEY</code> on <code>redemptions.code</code>, inside the same transaction as the credit. Across many service instances this still holds, because the database is the single place that decides; you don't need a <a href="#distributed-locks">distributed lock</a> for it.</p>

<h2>Prevention checklist</h2>
<ul>
  <li><strong>Threat-model the critical flows.</strong> Before building login, payment, coupons or file upload, ask "what can go wrong?". STRIDE is a common prompt list: Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege. A whiteboard hour is enough to start.</li>
  <li><strong>Write abuse cases next to user stories.</strong> "As an attacker, I redeem one coupon twice" becomes a test, like OWASP's advice to test the threat model with misuse cases.</li>
  <li><strong>Put invariants in the data layer.</strong> "Once", "never negative", "one per user" belong in unique constraints, conditional updates and transactions, not in an <code>if</code> before a write.</li>
  <li><strong>Limit every valuable flow.</strong> Per-account quotas, <a href="#rate-limiting">rate limits</a>, maximum order sizes, delays on new accounts. The common mistake is limiting only logins.</li>
  <li><strong>Draw the trust boundaries.</strong> Anything that crosses from client to server is input. Recompute prices, roles and states on the server.</li>
  <li><strong>Reuse vetted patterns.</strong> A paved road of secure components (auth, file upload, payments, <a href="#idempotency">idempotency</a>) beats every team designing its own.</li>
  <li><strong>Know what scanners can't see.</strong> SAST and DAST find code bugs; a missing control has no line of code to flag. Design review is the only check.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Insecure design is a missing or wrong control; a perfect implementation of it is still exploitable.</li>
  <li>Check-then-act on business state credited 100 for a 50 coupon; a primary key in the same transaction credited 50, exactly once.</li>
  <li>Threat-model critical flows, write abuse cases as tests, and enforce invariants where all requests meet: the database.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#race-conditions">Race Conditions</a> · <a href="#idempotency">Idempotency</a> · <a href="#rate-limiting">Rate Limiting</a> · <a href="#optimistic-locking">Optimistic Locking</a> · <a href="#distributed-locks">Distributed Locks</a> · <a href="#broken-access-control">Broken Access Control</a></p>
`;
CONTENT["authentication-failures"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>A07:2025, #7.</strong> The app can't reliably tell a real user from someone holding a stolen or guessed password, or it keeps trusting a session after it should have ended. Think of a front desk that says "no guest by that name" to strangers, never notices one person trying 10,000 keys, and never collects keys at checkout.</p>

<h2>What it is</h2>
<p>Authentication Failures covers everything between "who are you?" and "you are logged out": passwords, MFA, recovery and sessions. It keeps the same #7 rank as in 2021. The 2021 name was <em>Identification and Authentication Failures</em>; OWASP shortened it in 2025 to better reflect the 36 CWEs mapped to it. OWASP notes that standard frameworks have helped, but the category stays in the list. Typical cases from the OWASP page:</p>
<ul>
<li><strong>Automated attacks are allowed</strong>: credential stuffing (pairs leaked from other sites), password spraying (one common password across many accounts) and brute force aren't blocked quickly.</li>
<li><strong>Weak passwords are accepted</strong>: default, well-known or already-breached passwords, and default admin accounts shipped with the product.</li>
<li><strong>MFA is missing or ineffective</strong>, or there is a weak fallback when it isn't available.</li>
<li><strong>Weak recovery</strong>: "forgot password" flows built on knowledge-based answers that can't be made safe.</li>
<li><strong>Session mistakes</strong>: session IDs in URLs, the same ID reused after login (session fixation), or sessions and SSO tokens not invalidated on logout or after inactivity.</li>
</ul>

<h2>How it happens</h2>
<figure class="diagram">
<svg viewBox="0 0 780 310" role="img" aria-label="An attacker with a breached password list and many IPs hits a login endpoint. The vulnerable login answers differently for unknown users and allows unlimited tries, so usernames leak and stuffing succeeds. The fixed login limits per IP and per account, uses one message, and adds MFA, so the attacker gets uniform 401s, then 429s, and an alert fires.">
  <defs><marker id="arr-authf-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="115" width="150" height="80" rx="8"/>
  <text x="95" y="142" text-anchor="middle" class="title">attacker</text>
  <text x="95" y="162" text-anchor="middle" class="small">breached password list</text>
  <text x="95" y="180" text-anchor="middle" class="small">+ many botnet IPs</text>
  <path class="line bad" d="M170 140 L228 82" marker-end="url(#arr-authf-1)"/>
  <path class="line ok" d="M170 170 L228 228" marker-end="url(#arr-authf-1)"/>
  <rect class="box bad" x="230" y="25" width="230" height="100" rx="8"/>
  <text x="345" y="50" text-anchor="middle" class="title">vulnerable login</text>
  <text x="345" y="72" text-anchor="middle" class="small">"no such user" vs "wrong password"</text>
  <text x="345" y="90" text-anchor="middle" class="small">unlimited tries, password only</text>
  <text x="345" y="108" text-anchor="middle" class="small">session ID kept after login</text>
  <path class="line bad" d="M460 75 H518" marker-end="url(#arr-authf-1)"/>
  <rect class="box bad" x="520" y="25" width="240" height="100" rx="8"/>
  <text x="640" y="50" text-anchor="middle" class="title">account takeover</text>
  <text x="640" y="72" text-anchor="middle" class="small">valid usernames leaked</text>
  <text x="640" y="90" text-anchor="middle" class="small">reused passwords found</text>
  <text x="640" y="108" text-anchor="middle" class="small">nobody notices</text>
  <rect class="box ok" x="230" y="170" width="230" height="120" rx="8"/>
  <text x="345" y="195" text-anchor="middle" class="title">fixed login</text>
  <text x="345" y="217" text-anchor="middle" class="small">limit per IP and per account</text>
  <text x="345" y="235" text-anchor="middle" class="small">one message for every failure</text>
  <text x="345" y="253" text-anchor="middle" class="small">MFA + breached-password check</text>
  <text x="345" y="271" text-anchor="middle" class="small">new session ID after login</text>
  <path class="line ok" d="M460 230 H518" marker-end="url(#arr-authf-1)"/>
  <rect class="box ok" x="520" y="170" width="240" height="120" rx="8"/>
  <text x="640" y="195" text-anchor="middle" class="title">attack stalls</text>
  <text x="640" y="217" text-anchor="middle" class="small">401 invalid username or password</text>
  <text x="640" y="235" text-anchor="middle" class="small">429 after a few tries</text>
  <text x="640" y="253" text-anchor="middle" class="small">a stolen password alone isn't enough</text>
  <text x="640" y="271" text-anchor="middle" class="small">failures logged, alert fires</text>
</svg>
<figcaption>Same attacker, same password list. The vulnerable login is a "password oracle"; the fixed one gives nothing away and slows every guess.</figcaption>
</figure>

<table>
<thead><tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr></thead>
<tbody>
<tr><td>Automated guessing (CWE-287, improper authentication)</td><td>Credential stuffing from 5,000 IPs against <code>/login</code></td><td>Throttle per account <em>and</em> per IP, progressive delays, MFA; see <a href="#rate-limiting">Rate Limiting</a></td></tr>
<tr><td>Account enumeration</td><td>"No such user" vs "wrong password", or a signup form that says "email taken"</td><td>Same message and status for every failure; similar timing (run the hash check even for unknown users)</td></tr>
<tr><td>Default or hard-coded credentials (CWE-798, CWE-259)</td><td><code>admin/admin</code> on an admin panel; a password in the source</td><td>Never ship defaults; force a change on first use; secrets in a manager</td></tr>
<tr><td>Weak or breached passwords</td><td><code>Summer2025!</code> accepted because it meets complexity rules</td><td>Check new passwords against breached and worst-password lists; follow NIST SP 800-63B; no forced periodic rotation</td></tr>
<tr><td>Session fixation (CWE-384)</td><td>Session ID set before login stays valid after login</td><td>Issue a new random session ID at login; keep IDs out of URLs; <code>Secure</code>, <code>HttpOnly</code> cookies</td></tr>
<tr><td>Sessions that never die</td><td>Logout only clears the cookie; SSO session stays open on a shared PC</td><td>Invalidate server side on logout, idle and absolute timeouts</td></tr>
<tr><td>Token intent not checked</td><td>A JWT for service A accepted by service B</td><td>Verify <code>iss</code>, <code>aud</code>, scopes and expiry; see <a href="#jwt-rotation">JWT Rotation</a></td></tr>
</tbody>
</table>

<h2>Example</h2>
<p>Hypothetical scenario: a shop's login says "no such user" for unknown emails, so an attacker first filters a leaked list down to real customers, then replays their reused passwords from a botnet. The leaky handler, then the fixed one. <code>Limits</code> is a small map of <code>golang.org/x/time/rate</code> token buckets keyed by IP or username (here a bucket of 20 per IP and 5 per account, each refilling one token per minute).</p>
<pre><code>// Vulnerable: two different messages tell the attacker which usernames exist.
func LoginLeaky(users Users) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		hash, ok := users[r.FormValue("user")]
		if !ok {
			http.Error(w, "no such user", http.StatusUnauthorized)
			return
		}
		if bcrypt.CompareHashAndPassword(hash, []byte(r.FormValue("pass"))) != nil {
			http.Error(w, "wrong password", http.StatusUnauthorized)
			return
		}
		fmt.Fprintln(w, "welcome")
	}
}

// Fixed: one message for every failure, and throttling per IP and per account.
func Login(users Users, dummy []byte, perIP, perUser *Limits) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user := r.FormValue("user")
		ip, _, _ := net.SplitHostPort(r.RemoteAddr)
		if !perIP.Allow(ip) || !perUser.Allow(user) {
			http.Error(w, "too many attempts, try again later", http.StatusTooManyRequests)
			return
		}
		hash, ok := users[user]
		if !ok {
			hash = dummy // still run bcrypt so a missing user is not faster
		}
		if bcrypt.CompareHashAndPassword(hash, []byte(r.FormValue("pass"))) != nil || !ok {
			http.Error(w, "invalid username or password", http.StatusUnauthorized)
			return
		}
		fmt.Fprintln(w, "welcome")
	}
}</code></pre>
<p>Output of the <code>Example</code> test (real run, <code>go test</code>, using <code>httptest</code>). Five stuffing attempts come from five different IPs, so a per-IP limit alone would never trigger; the per-account bucket does:</p>
<pre><code>leaky  bob/x:   401 no such user
leaky  alice/x: 401 wrong password
fixed  bob/x:   401 invalid username or password
fixed  alice/x: 401 invalid username or password
stuff  198.51.100.1: 401 invalid username or password
stuff  198.51.100.2: 401 invalid username or password
stuff  198.51.100.3: 401 invalid username or password
stuff  198.51.100.4: 401 invalid username or password
stuff  198.51.100.5: 429 too many attempts, try again later
alice  real pw: 429 too many attempts, try again later</code></pre>
<p>Look at the last line: the real user, with the right password, is blocked too. A hard per-account limit lets anyone lock out any user. That is why OWASP says to limit or <em>progressively delay</em> failed logins "without enabling denial of service": count only failures, add delay rather than a long block, offer a step-up (MFA or CAPTCHA) instead of a lockout, and alert on the spike.</p>

<h2>Prevention checklist</h2>
<ul>
<li><strong>Use MFA where possible.</strong> It is what defeats credential stuffing once a password has leaked. Phishing-resistant factors (passkeys, security keys) beat SMS codes.</li>
<li><strong>Don't build auth yourself.</strong> Prefer a well-tested identity provider or library (<a href="#oauth">OAuth</a> / OIDC) over custom login and session code.</li>
<li><strong>One answer for all failures.</strong> "Invalid username or password" on login, and the same neutral reply on signup and password reset. People forget the reset and signup forms.</li>
<li><strong>Throttle per account and per IP.</strong> Per IP alone misses botnets; per account alone can lock out real users. Count failures, add delays, log them and alert.</li>
<li><strong>Screen passwords, don't torture users.</strong> Reject breached and common ones, allow long passphrases and password managers, skip forced rotation unless a breach is suspected.</li>
<li><strong>Rotate session IDs at login and kill them at logout.</strong> Server-side invalidation on logout, idle timeout and absolute timeout, including SSO sessions.</li>
<li><strong>Store passwords with a slow hash</strong> (bcrypt, scrypt, Argon2), never plain, encrypted or fast-hashed; see <a href="#cryptographic-failures">Cryptographic Failures</a>.</li>
<li><strong>Check what a token is for.</strong> Verify issuer, audience, scope and expiry, not just the signature.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong><ul>
<li>Attackers don't guess one password; they replay millions of leaked ones. MFA and throttling are the real defenses.</li>
<li>Every different error message, status code or timing is a free oracle. Make failures look identical.</li>
<li>Authentication isn't over at login: rotate the session ID then, and really end the session at logout.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#oauth">OAuth</a> · <a href="#jwt-rotation">JWT Rotation</a> · <a href="#rate-limiting">Rate Limiting</a> · <a href="#iam">IAM</a> · <a href="#broken-access-control">Broken Access Control</a> · <a href="#security-logging-and-alerting-failures">Security Logging and Alerting Failures</a></p>
`;

CONTENT["software-or-data-integrity-failures"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>A08:2025, #8.</strong> The app trusts code or data it never verified: a cookie, a serialized object, a CDN script, an update or a build artifact. Like a bank that cashes any cheque that <em>looks</em> right without checking the signature. The fix is always the same shape: check a signature, MAC or hash before you trust it.</p>

<h2>What it is</h2>
<p>OWASP describes this category as failing to keep trust boundaries and to verify the integrity of software, code and data. It stays at #8. The only change from 2021 is a clarified name: "Software <em>and</em> Data Integrity Failures" became "Software <em>or</em> Data Integrity Failures". It sits below <a href="#software-supply-chain-failures">Software Supply Chain Failures</a> (A03): A03 is about the whole chain of what you depend on and build; A08 is the specific moment where your code accepts something as genuine without checking. Examples:</p>
<ul>
<li><strong>Client-side state trusted by the server</strong>: a <code>role=user</code> cookie, a hidden price field or a serialized session the browser can edit.</li>
<li><strong>Insecure deserialization</strong>: turning attacker-controlled bytes into objects in a format that can run code or set any field.</li>
<li><strong>Scripts or plugins from untrusted places</strong>: a CDN script with no Subresource Integrity hash, a plugin from an unofficial site.</li>
<li><strong>Auto-updates without signature checks</strong>: firmware or app updates installed because they came from the "right" URL.</li>
<li><strong>CI/CD that accepts unreviewed code or config</strong>, so whoever can push to the pipeline can ship to production.</li>
</ul>

<h2>How it happens</h2>
<figure class="diagram">
<svg viewBox="0 0 780 270" role="img" aria-label="Three untrusted inputs, a cookie or serialized state, a CDN script or plugin, and an update or CI artifact, reach a trust boundary. Without an integrity check they are trusted as-is, leading to privilege escalation, code execution or malware. With an HMAC, signature or SRI hash check, tampered input is rejected.">
  <defs><marker id="arr-sdi-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="20" width="220" height="60" rx="8"/>
  <text x="130" y="45" text-anchor="middle" class="title">cookie / serialized state</text>
  <text x="130" y="65" text-anchor="middle" class="small">role=user edited to role=admin</text>
  <rect class="box" x="20" y="105" width="220" height="60" rx="8"/>
  <text x="130" y="130" text-anchor="middle" class="title">CDN script / plugin</text>
  <text x="130" y="150" text-anchor="middle" class="small">file swapped on the third party</text>
  <rect class="box" x="20" y="190" width="220" height="60" rx="8"/>
  <text x="130" y="215" text-anchor="middle" class="title">update / CI artifact</text>
  <text x="130" y="235" text-anchor="middle" class="small">built from unreviewed code</text>
  <path class="line" d="M240 50 L298 115" marker-end="url(#arr-sdi-1)"/>
  <path class="line" d="M240 135 H298" marker-end="url(#arr-sdi-1)"/>
  <path class="line" d="M240 220 L298 155" marker-end="url(#arr-sdi-1)"/>
  <rect class="box accent" x="300" y="95" width="180" height="80" rx="8"/>
  <text x="390" y="122" text-anchor="middle" class="title">trust boundary</text>
  <text x="390" y="144" text-anchor="middle" class="small">is it what we produced</text>
  <text x="390" y="160" text-anchor="middle" class="small">or approved?</text>
  <path class="line bad" d="M480 115 L528 75" marker-end="url(#arr-sdi-1)"/>
  <text x="476" y="86" text-anchor="end" class="small">no check</text>
  <path class="line ok" d="M480 155 L528 195" marker-end="url(#arr-sdi-1)"/>
  <text x="476" y="194" text-anchor="end" class="small">verify</text>
  <rect class="box bad" x="530" y="30" width="230" height="80" rx="8"/>
  <text x="645" y="55" text-anchor="middle" class="title">trusted as-is</text>
  <text x="645" y="76" text-anchor="middle" class="small">admin access, code execution,</text>
  <text x="645" y="93" text-anchor="middle" class="small">malware in every install</text>
  <rect class="box ok" x="530" y="160" width="230" height="80" rx="8"/>
  <text x="645" y="185" text-anchor="middle" class="title">HMAC / signature / hash</text>
  <text x="645" y="206" text-anchor="middle" class="small">matches: accept</text>
  <text x="645" y="223" text-anchor="middle" class="small">tampered: reject (403, refuse)</text>
</svg>
<figcaption>Different inputs, one rule: anything that crossed a boundary you don't control must prove it is unchanged before you act on it.</figcaption>
</figure>

<table>
<thead><tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr></thead>
<tbody>
<tr><td>Cookie trusted without integrity check (CWE-565)</td><td><code>role=admin</code> typed into DevTools</td><td>Keep state server side (session ID), or MAC/sign the cookie and verify it</td></tr>
<tr><td>Deserialization of untrusted data (CWE-502)</td><td>Serialized user state passed between services, leading to remote code execution</td><td>Accept only plain data formats (JSON) into fixed types; sign anything you must round-trip</td></tr>
<tr><td>Mass assignment (CWE-915)</td><td><code>json.Unmarshal</code> into a <code>User</code> struct that has an <code>IsAdmin</code> field</td><td>Decode into a request DTO with only the allowed fields; copy them over explicitly</td></tr>
<tr><td>Untrusted functionality included (CWE-829)</td><td><code>&lt;script src=&quot;https://cdn…/lib.js&quot;&gt;</code> with no hash</td><td>Self-host, or add an <code>integrity=&quot;sha384-…&quot;</code> SRI attribute</td></tr>
<tr><td>Code downloaded without integrity check (CWE-494)</td><td>Device installs any firmware served from the update URL</td><td>Verify a signature against a pinned public key before installing</td></tr>
<tr><td>Pipeline accepts unreviewed changes</td><td>Anyone with push rights can edit the deploy job</td><td>Required reviews, protected branches, least-privilege CI tokens; see <a href="#ci-cd">CI/CD</a></td></tr>
</tbody>
</table>

<h2>Example</h2>
<p>Hypothetical scenario: an internal tool stores the user's role in a plain cookie, and a curious employee edits it in DevTools and opens the admin panel. The fix signs the value with HMAC-SHA256 and compares MACs with <code>hmac.Equal</code>, which takes the same time whether the first or last byte differs.</p>
<pre><code>// Vulnerable: the server believes whatever role the browser sends back.
func AdminLeaky(w http.ResponseWriter, r *http.Request) {
	c, err := r.Cookie("role")
	if err != nil || c.Value != "admin" {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	fmt.Fprintln(w, "admin panel")
}

// Sign returns "value.MAC" so the server can later prove it wrote value.
func Sign(key []byte, value string) string {
	m := hmac.New(sha256.New, key)
	m.Write([]byte(value))
	return value + "." + base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}

func Verify(key []byte, signed string) (string, bool) {
	value, sig, ok := strings.Cut(signed, ".")
	got, err := base64.RawURLEncoding.DecodeString(sig)
	if !ok || err != nil {
		return "", false
	}
	m := hmac.New(sha256.New, key)
	m.Write([]byte(value))
	return value, hmac.Equal(got, m.Sum(nil)) // constant-time compare
}

// Fixed: the role only counts if its MAC checks out.
func Admin(key []byte) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		c, err := r.Cookie("role")
		if err != nil {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		role, ok := Verify(key, c.Value)
		if !ok || role != "admin" {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		fmt.Fprintln(w, "admin panel")
	}
}</code></pre>
<p>Output of the <code>Example</code> test (real run, <code>go test</code>, using <code>httptest</code>; the key is 32 random bytes made at runtime). The attacker can read the MAC of <code>user</code>, but can't make one for <code>admin</code> without the key:</p>
<pre><code>leaky, role=user:    403 forbidden
leaky, role=admin:   200 admin panel
fixed, issued user:  403 forbidden
fixed, forged admin: 403 forbidden
fixed, no MAC:       403 forbidden
fixed, real admin:   200 admin panel</code></pre>
<p>A MAC proves the server wrote the value; it doesn't hide it or stop replay. Real session cookies also sign an expiry and the user ID, and usually it's simpler to keep the role on the server and give the browser only a random session ID. Signed tokens such as JWTs follow the same rule; see <a href="#jwt-rotation">JWT Rotation</a> for key handling.</p>

<h2>Prevention checklist</h2>
<ul>
<li><strong>Verify, don't assume.</strong> Use signatures, MACs or hashes for anything that crosses a trust boundary: cookies, tokens, webhooks, updates, artifacts. Coming from the "right" URL is not proof.</li>
<li><strong>Prefer server-side state.</strong> A random session ID that points to server data can't be edited into something else. Hidden fields and cookies are user input.</li>
<li><strong>Compare MACs in constant time.</strong> Use <code>hmac.Equal</code>, never <code>==</code> or <code>bytes.Equal</code>, which can stop at the first differing byte.</li>
<li><strong>Don't deserialize untrusted data into rich objects.</strong> In Go, <code>encoding/json</code> into a narrow request type is fine; decoding straight into a domain model invites mass assignment.</li>
<li><strong>Pin third-party scripts.</strong> SRI hashes on CDN scripts, or self-host them.</li>
<li><strong>Sign releases and verify before running.</strong> Sigstore/cosign signs container images and blobs; SLSA provenance records how an artifact was built. More in <a href="#software-supply-chain-failures">Software Supply Chain Failures</a>.</li>
<li><strong>Protect the pipeline.</strong> Code and config changes need review; CI secrets are scoped to the job; only trusted repositories feed dependency managers.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong><ul>
<li>Anything the client holds, the client can change. Trust it only after a cryptographic check, or keep it on the server.</li>
<li>One pattern covers cookies, scripts, updates and builds: verify a signature, MAC or hash at the boundary, and reject on mismatch.</li>
<li>A08 is the "check" step; A03 is the wider chain. Most fixes need both.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#ci-cd">CI/CD</a> · <a href="#jwt-rotation">JWT Rotation</a> · <a href="#csrf">CSRF</a> · <a href="#dependency-hell">Dependency Hell</a> · <a href="#software-supply-chain-failures">Software Supply Chain Failures</a> · <a href="#secrets-management">Secrets Management</a></p>
`;

CONTENT["security-logging-and-alerting-failures"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>A09:2025, #9.</strong> The attack happens, but nothing records it, nobody looks at the records, or no alert wakes anyone up. A burglar alarm that isn't wired to anything. Log security events as structured data, keep secrets and forged lines out of them, and make sure an alert reaches a person who knows what to do.</p>

<h2>What it is</h2>
<p>Without logging, monitoring and alerting, attacks go unnoticed and incident response has nothing to work with. The category stays at #9. Its 2021 name was <em>Security Logging and Monitoring Failures</em>; 2025 swaps "Monitoring" for "Alerting" to stress that logs only help if alerts lead to action. OWASP notes it is hard to test for and underrepresented in the data, but its impact on detection and forensics is large. Typical failures:</p>
<ul>
<li><strong>Security events aren't logged</strong>: logins, failed logins, access denials and high-value transactions are missing or inconsistent.</li>
<li><strong>Logs can be forged or tampered with</strong>: unencoded input injects fake lines; logs live only on the local disk with no backup.</li>
<li><strong>Logs leak secrets</strong>: tokens, passwords and personal or health data end up in log lines or alert messages.</li>
<li><strong>No useful alerting</strong>: no thresholds, no escalation, no playbooks; DAST scans run without anyone noticing.</li>
<li><strong>Alert fatigue</strong>: so many false positives that real alerts are ignored.</li>
</ul>

<h2>How it happens</h2>
<figure class="diagram">
<svg viewBox="0 0 780 275" role="img" aria-label="Two pipelines for the same attack of 500 failed logins. Without logging and alerting: the app logs nothing or free text, the log file is local, editable and contains a token, and nobody is alerted. With logging and alerting: the app writes escaped, redacted slog JSON events to an append-only central store, and an alert rule pages on-call with a runbook.">
  <defs><marker id="arr-slaf-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="10" y="28" class="title">without logging and alerting</text>
  <rect class="box bad" x="10" y="40" width="160" height="80" rx="8"/>
  <text x="90" y="64" text-anchor="middle" class="title">attack</text>
  <text x="90" y="86" text-anchor="middle" class="small">500 failed logins</text>
  <text x="90" y="103" text-anchor="middle" class="small">from one IP</text>
  <path class="line bad" d="M170 80 H208" marker-end="url(#arr-slaf-1)"/>
  <rect class="box bad" x="210" y="40" width="160" height="80" rx="8"/>
  <text x="290" y="64" text-anchor="middle" class="title">app</text>
  <text x="290" y="86" text-anchor="middle" class="small">no event logged, or</text>
  <text x="290" y="103" text-anchor="middle" class="small">free text with raw input</text>
  <path class="line bad" d="M370 80 H408" marker-end="url(#arr-slaf-1)"/>
  <rect class="box bad" x="410" y="40" width="160" height="80" rx="8"/>
  <text x="490" y="64" text-anchor="middle" class="title">log file</text>
  <text x="490" y="86" text-anchor="middle" class="small">local only, editable</text>
  <text x="490" y="103" text-anchor="middle" class="small">token in plain text</text>
  <path class="line bad" d="M570 80 H608" marker-end="url(#arr-slaf-1)"/>
  <rect class="box bad" x="610" y="40" width="160" height="80" rx="8"/>
  <text x="690" y="64" text-anchor="middle" class="title">result</text>
  <text x="690" y="86" text-anchor="middle" class="small">nobody is alerted</text>
  <text x="690" y="103" text-anchor="middle" class="small">breach found months later</text>
  <text x="10" y="168" class="title">with logging and alerting</text>
  <rect class="box ok" x="10" y="180" width="160" height="80" rx="8"/>
  <text x="90" y="204" text-anchor="middle" class="title">attack</text>
  <text x="90" y="226" text-anchor="middle" class="small">500 failed logins</text>
  <text x="90" y="243" text-anchor="middle" class="small">from one IP</text>
  <path class="line ok" d="M170 220 H208" marker-end="url(#arr-slaf-1)"/>
  <rect class="box ok" x="210" y="180" width="160" height="80" rx="8"/>
  <text x="290" y="204" text-anchor="middle" class="title">app</text>
  <text x="290" y="226" text-anchor="middle" class="small">slog JSON event</text>
  <text x="290" y="243" text-anchor="middle" class="small">fields escaped, redacted</text>
  <path class="line ok" d="M370 220 H408" marker-end="url(#arr-slaf-1)"/>
  <rect class="box ok" x="410" y="180" width="160" height="80" rx="8"/>
  <text x="490" y="204" text-anchor="middle" class="title">central store</text>
  <text x="490" y="226" text-anchor="middle" class="small">append-only, retained</text>
  <text x="490" y="243" text-anchor="middle" class="small">parsed by log tools</text>
  <path class="line ok" d="M570 220 H608" marker-end="url(#arr-slaf-1)"/>
  <rect class="box ok" x="610" y="180" width="160" height="80" rx="8"/>
  <text x="690" y="204" text-anchor="middle" class="title">alert → on-call</text>
  <text x="690" y="226" text-anchor="middle" class="small">rule: failures &gt; N/min</text>
  <text x="690" y="243" text-anchor="middle" class="small">runbook says what to do</text>
</svg>
<figcaption>The detection chain only works end to end: an event nobody logs, a log nobody ships, or an alert nobody owns all end the same way.</figcaption>
</figure>

<table>
<thead><tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr></thead>
<tbody>
<tr><td>Insufficient logging (CWE-778)</td><td>Failed logins and 403s are not recorded at all</td><td>Log every auth, access-control and input-validation failure with user, IP and request ID</td></tr>
<tr><td>Log injection (CWE-117)</td><td>A username containing <code>&#92;n</code> writes a fake "login ok" line</td><td>Structured (JSON) logs, or encode input; never concatenate raw input into a line</td></tr>
<tr><td>Sensitive data in logs (CWE-532)</td><td>Full request dumps with <code>Authorization</code> headers and passwords</td><td>Redact at the type (<code>slog.LogValuer</code>), allow-list fields; no body dumps</td></tr>
<tr><td>Security info omitted (CWE-223)</td><td>"Access denied" logged without who, what or which object</td><td>A fixed event schema: <code>event</code>, actor, target, outcome, IP, request ID</td></tr>
<tr><td>Logs can be tampered with</td><td>An attacker with shell access edits the local log file</td><td>Ship off the host quickly to append-only storage; restrict who can delete</td></tr>
<tr><td>No alerting, or too much</td><td>Brute force runs for weeks; or 400 noisy alerts a day are muted</td><td>Few alerts on clear signals, each with an owner and a runbook; see <a href="#alerts">Alerts</a></td></tr>
</tbody>
</table>

<h2>Example</h2>
<p>Hypothetical scenario: an attacker puts a newline in the username field so the audit log shows a fake successful admin login, hiding the real failure from whoever greps it later. The same event through a plain <code>log.Printf</code> and through <code>log/slog</code>'s JSON handler, with a token type that redacts itself:</p>
<pre><code>// Token never prints itself, wherever it ends up in a log call.
type Token string

func (Token) LogValue() slog.Value { return slog.StringValue("&lt;redacted&gt;") }

// Vulnerable: user input is pasted into a free-text line.
func LoginFailedPlain(l *log.Logger, user, ip string) {
	l.Printf("login failed user=%s ip=%s", user, ip)
}

// Fixed: a slog.JSONHandler writes one JSON object per event,
// so input stays inside its field and the token is redacted.
func LoginFailed(l *slog.Logger, user, ip string, tok Token) {
	l.Warn("login failed",
		"event", "auth.login_failed",
		"user", user,
		"ip", ip,
		"token", tok)
}

func Example() {
	evil := "bob ip=203.0.113.7&#92;nlogin ok user=admin"

	plain := log.New(os.Stdout, "", 0) // no timestamp, so the output is stable
	LoginFailedPlain(plain, evil, "203.0.113.7")

	// Drop the time attribute only to keep this example's output fixed.
	noTime := func(_ []string, a slog.Attr) slog.Attr {
		if a.Key == slog.TimeKey {
			return slog.Attr{}
		}
		return a
	}
	l := slog.New(slog.NewJSONHandler(os.Stdout, &amp;slog.HandlerOptions{ReplaceAttr: noTime}))
	LoginFailed(l, evil, "203.0.113.7", Token("example-session-token"))
}</code></pre>
<p>Output of the <code>Example</code> test (real run, <code>go test</code>):</p>
<pre><code>login failed user=bob ip=203.0.113.7
login ok user=admin ip=203.0.113.7
{"level":"WARN","msg":"login failed","event":"auth.login_failed","user":"bob ip=203.0.113.7&#92;nlogin ok user=admin","ip":"203.0.113.7","token":"&lt;redacted&gt;"}</code></pre>
<p>The plain logger produced <em>two</em> lines, and the second one is a lie the attacker wrote. The JSON handler escaped the newline as <code>&#92;n</code> inside the <code>user</code> string, so a log tool sees one event with a strange username, which is itself worth an alert. The token printed as <code>&lt;redacted&gt;</code> because the redaction lives on the type, so it applies in every log call that passes a <code>Token</code>.</p>

<h2>Prevention checklist</h2>
<ul>
<li><strong>Decide what to log up front.</strong> Logins and failures, access denials, password and MFA changes, admin actions, payments and other high-value operations. OWASP also says to log security controls whether they succeed or fail.</li>
<li><strong>Log structured events, not sentences.</strong> One JSON object per event with a stable <code>event</code> name, so tools can parse and count it. See <a href="#logging">Logging</a>.</li>
<li><strong>Treat input in logs as untrusted.</strong> Structured handlers escape it; if you must write text, encode CR/LF and control characters.</li>
<li><strong>Never log secrets.</strong> Redact tokens, passwords and keys by type; mask personal data. People forget error messages and debug dumps, which often contain whole requests.</li>
<li><strong>Get logs off the box.</strong> Ship them to a central, append-only store with retention long enough for forensics; high-value transactions get an audit trail with integrity protection.</li>
<li><strong>Alert on behavior, and keep alerts few.</strong> Failed-login spikes, many 403s from one user, access to a honeytoken (a fake credential or record nobody should touch). Each alert needs an owner and a playbook; see <a href="#alerts">Alerts</a> and <a href="#on-call">On-Call</a>.</li>
<li><strong>Test the chain.</strong> Run a scan or a fake brute force in staging and check that an alert actually reaches someone.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong><ul>
<li>A log that nobody alerts on is only useful after the breach, if at all. The 2025 rename puts the stress on alerting.</li>
<li>Structured logging fixes log injection for free: input stays inside its field.</li>
<li>Logs are a data store too: keep secrets out, keep them tamper-resistant, and keep them long enough.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#logging">Logging</a> · <a href="#alerts">Alerts</a> · <a href="#monitoring">Monitoring</a> · <a href="#observability">Observability</a> · <a href="#production-incidents">Production Incidents</a> · <a href="#authentication-failures">Authentication Failures</a></p>
`;

CONTENT["mishandling-of-exceptional-conditions"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>A10:2025, #10, and new in 2025.</strong> This category is about what your code does when something goes wrong: a dependency is down, a value is missing, a panic happens halfway through. The bug is not the failure itself. It is reacting to it badly: letting the request through, leaking internals, or leaving half-written state behind. Think of a door with an electric lock: when the power fails, it should stay locked, not swing open.</p>

<h2>What it is</h2>
<p>OWASP describes the category as software that fails to <em>prevent</em>, <em>detect</em> or <em>respond</em> to unusual situations, leading to crashes, unexpected behavior and vulnerabilities. Its rule of thumb: whenever an application is unsure what to do next, an exceptional condition was mishandled.</p>
<p><strong>What changed vs 2021:</strong> this is a brand new category. OWASP maps 24 CWEs to it. Some of them used to sit under general "poor code quality", which OWASP found too broad to give useful guidance. Notable CWEs are CWE-209 (error message with sensitive information), CWE-234 (missing parameter), CWE-274 (insufficient privileges), CWE-476 (NULL pointer dereference) and CWE-636 (not failing securely, "failing open").</p>
<ul>
  <li><strong>Failing open:</strong> the authorization service times out, and the code treats "no answer" as "allowed".</li>
  <li><strong>Leaking internals:</strong> a database error or a stack trace goes straight into the HTTP response. An attacker triggers errors on purpose to learn table names and build a better <a href="#sql-injection">SQL injection</a>.</li>
  <li><strong>Unchecked errors:</strong> <code>rows.Scan(&amp;x)</code> with the error ignored, so the code goes on with a zero value.</li>
  <li><strong>Inconsistent state after partial failure:</strong> a transfer debits one account, the network drops, and the credit never happens and is never rolled back.</li>
  <li><strong>Resource exhaustion:</strong> an error path skips cleanup, so each failed upload leaks a file handle or lock until the service stops.</li>
</ul>

<h2>How it happens</h2>
<p>The same event, a dependency failing or a handler panicking, has a safe and an unsafe outcome. The difference is one <code>if</code> and one <code>recover</code>.</p>
<figure class="diagram">
<svg viewBox="0 0 780 440" role="img" aria-label="A delete request asks a policy service, which returns 500. The fail-open check lets it through and the invoice is deleted; the fail-closed check returns 503 and alerts. Below, a handler panic: the leaky recover sends the stack trace to the client, the safe recover logs it and returns a generic 500.">
  <defs><marker id="arr-mec-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="22" width="180" height="56" rx="8"/>
  <text x="110" y="45" text-anchor="middle" class="title">DELETE invoice 42</text>
  <text x="110" y="64" text-anchor="middle" class="small">user: mallory</text>
  <path class="line" d="M200 50 H258" marker-end="url(#arr-mec-1)"/>
  <rect class="box accent" x="260" y="22" width="220" height="56" rx="8"/>
  <text x="370" y="45" text-anchor="middle" class="title">Allowed(user, "delete")</text>
  <text x="370" y="64" text-anchor="middle" class="small">calls the policy service</text>
  <path class="line" d="M480 50 H538" marker-end="url(#arr-mec-1)"/>
  <rect class="box bad" x="540" y="22" width="220" height="56" rx="8"/>
  <text x="650" y="45" text-anchor="middle" class="title">policy service down</text>
  <text x="650" y="64" text-anchor="middle" class="small">500 or timeout: err != nil</text>
  <path class="line" d="M650 78 V105"/>
  <path class="line bad" d="M650 105 H200 V133" marker-end="url(#arr-mec-1)"/>
  <path class="line ok" d="M580 105 V133" marker-end="url(#arr-mec-1)"/>
  <rect class="box bad" x="20" y="135" width="360" height="70" rx="8"/>
  <text x="200" y="157" text-anchor="middle" class="title">fail open (vulnerable)</text>
  <text x="200" y="177" text-anchor="middle">if err == nil &amp;&amp; !ok { deny }</text>
  <text x="200" y="195" text-anchor="middle" class="small">the error matches no branch and falls through</text>
  <rect class="box ok" x="400" y="135" width="360" height="70" rx="8"/>
  <text x="580" y="157" text-anchor="middle" class="title">fail closed (fixed)</text>
  <text x="580" y="177" text-anchor="middle">if err != nil { deny }</text>
  <text x="580" y="195" text-anchor="middle" class="small">only an explicit "yes" lets the request through</text>
  <path class="line bad" d="M200 205 V231" marker-end="url(#arr-mec-1)"/>
  <path class="line ok" d="M580 205 V231" marker-end="url(#arr-mec-1)"/>
  <rect class="box bad" x="20" y="233" width="360" height="44" rx="8"/>
  <text x="200" y="260" text-anchor="middle" class="title">200: invoice deleted</text>
  <rect class="box ok" x="400" y="233" width="360" height="44" rx="8"/>
  <text x="580" y="260" text-anchor="middle" class="title">503 + log + alert</text>
  <path class="line dashed" d="M20 292 H760" style="stroke: var(--line)"/>
  <rect class="box accent" x="290" y="306" width="200" height="40" rx="8"/>
  <text x="390" y="331" text-anchor="middle" class="title">a handler panics</text>
  <path class="line bad" d="M290 326 H200 V366" marker-end="url(#arr-mec-1)"/>
  <path class="line ok" d="M490 326 H580 V366" marker-end="url(#arr-mec-1)"/>
  <rect class="box bad" x="20" y="368" width="360" height="56" rx="8"/>
  <text x="200" y="391" text-anchor="middle" class="title">leaky recover (CWE-209)</text>
  <text x="200" y="410" text-anchor="middle" class="small">panic text and stack trace sent to the client</text>
  <rect class="box ok" x="400" y="368" width="360" height="56" rx="8"/>
  <text x="580" y="391" text-anchor="middle" class="title">safe recover</text>
  <text x="580" y="410" text-anchor="middle" class="small">detail goes to the log; client gets "internal error"</text>
</svg>
<figcaption>Top: the error path decides who wins when a dependency fails. Bottom: the panic path decides what an attacker learns.</figcaption>
</figure>

<table>
  <tr><th>Weakness</th><th>Example</th><th>Prevention</th></tr>
  <tr><td><strong>Failing open</strong> (CWE-636)</td><td>Auth, quota or fraud check errors out and the request continues</td><td>Make "deny" the default; only an explicit success proceeds. Return 503, not 200.</td></tr>
  <tr><td><strong>Sensitive error messages</strong> (CWE-209, CWE-550)</td><td>SQL error text or a stack trace in the response body</td><td>Generic message to the client, full detail in the server log (with a request ID to link them)</td></tr>
  <tr><td><strong>Unchecked errors</strong> (CWE-252, CWE-391)</td><td><code>rows.Scan(&amp;v)</code> or <code>f.Close()</code> on a written file, error ignored</td><td>Handle every error where it happens; let gosec (G104) or errcheck flag the rest in CI</td></tr>
  <tr><td><strong>Uncaught panic</strong> (CWE-248, CWE-476)</td><td>Nil map write or index out of range; a panic in a goroutine you started kills the whole process</td><td>Recover middleware at the edge; a <code>recover</code> in every long-lived goroutine you start</td></tr>
  <tr><td><strong>No cleanup on error</strong> (CWE-460)</td><td>Upload fails after taking a lock or temp file; neither is released</td><td><code>defer</code> the release right after you acquire; limits and quotas on everything</td></tr>
  <tr><td><strong>Partial failure</strong> (CWE-754, CWE-755)</td><td>Debit done, credit failed, no rollback; a retry pays twice</td><td>One DB transaction that rolls back fully; <a href="#idempotency">idempotency keys</a> for retries; sagas across services</td></tr>
  <tr><td><strong>Missing or extra parameters</strong> (CWE-234, CWE-235)</td><td>An empty <code>owner</code> filter is skipped and the query returns everyone's rows</td><td>Validate presence and shape strictly; reject unknown or duplicate parameters</td></tr>
</table>

<h2>Example</h2>
<p>An invoice-delete handler asks a policy service for permission. The vulnerable version only blocks on a clear "no". When the policy service is down, <code>err != nil</code>, so neither branch denies and the delete goes ahead. The fixed version checks the error first. The policy client itself uses a 500 ms <a href="#timeouts">timeout</a> and treats any unexpected status as an error, never as a "yes".</p>
<pre><code>// DeleteFailOpen: only a clear "no" blocks. An error falls through. BAD.
func DeleteFailOpen(policyURL string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ok, err := Allowed(r.Context(), policyURL, r.Header.Get("X-User"), "delete")
		if err == nil &amp;&amp; !ok {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		fmt.Fprintln(w, "deleted invoice 42")
	}
}
// DeleteFailClosed: only a clear "yes" proceeds. GOOD.
func DeleteFailClosed(policyURL string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ok, err := Allowed(r.Context(), policyURL, r.Header.Get("X-User"), "delete")
		if err != nil {
			slog.Error("authz check failed", "err", err)
			http.Error(w, "authorization unavailable", http.StatusServiceUnavailable)
			return
		}
		if !ok {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		fmt.Fprintln(w, "deleted invoice 42")
	}
}</code></pre>
<p>For panics: Go's <code>net/http</code> server already recovers a panicking handler, logs it and drops the connection. Many teams add their own middleware to return a proper 500, and that is where stack traces leak. The safe version logs the detail and sends a generic body. It re-panics <code>http.ErrAbortHandler</code>, the sentinel <code>net/http</code> uses to abort a response on purpose.</p>
<pre><code>// RecoverSafe logs the detail server-side and sends a generic 500. GOOD.
func RecoverSafe(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			v := recover()
			if v == nil {
				return
			}
			if v == http.ErrAbortHandler { // net/http's own "abort" signal: re-panic
				panic(v)
			}
			slog.Error("panic", "path", r.URL.Path, "panic", v, "stack", string(debug.Stack()))
			http.Error(w, "internal error", http.StatusInternalServerError)
		}()
		next.ServeHTTP(w, r)
	})
}</code></pre>
<p>The test points the handlers at two <code>httptest</code> policy servers: one that answers every call with a 500, and a healthy one that says "no". It then sends a request that makes a handler index past the end of a slice, through both recover middlewares. Real output (pinned in an <code>Example</code> test, <code>go test</code> passes):</p>
<pre><code># Example in mec_test.go, pinned // Output: (go test passes)
200 deleted invoice 42
503 authorization unavailable
403 forbidden
500 panic: runtime error: index out of range [3] with length 1
  stack trace in body: true | file paths: true
500 internal error
  stack trace in body: false</code></pre>
<p>Line 1 is the bug: mallory deleted an invoice only because the policy service was down. Lines 2 and 3 show fail-closed: an outage gives 503, a real "no" gives 403. The leaky middleware sends the panic text plus the goroutine stack, with source file paths and line numbers. The safe one sends two words. Real-world scenario (hypothetical): an attacker who notices that a fraud check fails open simply floods the fraud service until it times out, then places orders while it is overloaded.</p>

<h2>Prevention checklist</h2>
<ul>
  <li><strong>Fail closed on security decisions.</strong> Write the check as "proceed only if <code>err == nil &amp;&amp; ok</code>". The common mistake is <code>if err == nil &amp;&amp; !ok { deny }</code>, which looks the same in review.</li>
  <li><strong>Handle errors where they happen.</strong> OWASP warns against handling them late or too high in the call chain. In Go, never drop an error with <code>_</code> on a path that matters; run gosec or errcheck in CI.</li>
  <li><strong>Show users a generic message, log the detail.</strong> No SQL errors, stack traces or file paths in responses. Return a request ID so support can find the log line.</li>
  <li><strong>Have one global safety net.</strong> A single recover middleware and one error-to-response function, not a different style per handler. OWASP calls for one consistent approach to errors, logging and alerting.</li>
  <li><strong>Roll back the whole transaction.</strong> If a multi-step change fails halfway, undo every step and start over; don't try to repair state midway. Make retries safe with <a href="#idempotency">idempotency</a>.</li>
  <li><strong>Put a limit on everything.</strong> <a href="#timeouts">Timeouts</a>, request size limits, <a href="#rate-limiting">rate limits</a>, quotas, <a href="#backpressure">backpressure</a>. OWASP: nothing should be unlimited.</li>
  <li><strong>Alert on error patterns.</strong> A spike in 4xx/5xx from one client is often someone probing your error handling; see <a href="#security-logging-and-alerting-failures">Security Logging and Alerting Failures</a>.</li>
  <li><strong>Test the failure paths.</strong> Unit tests with a fake dependency that returns errors, timeouts and odd status codes. Most fail-open bugs are invisible until the dependency actually fails.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong><ul>
  <li>A10:2025 is new: it covers how code reacts to errors, missing values, panics and partial failure, not the failures themselves.</li>
  <li>When a security check can't get an answer, the answer is "no": 503 or 403, never 200.</li>
  <li>Errors go to the log in full and to the client in a generic form; changes that fail halfway roll back completely.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#timeouts">Timeouts</a> · <a href="#circuit-breakers">Circuit Breakers</a> · <a href="#retries">Retries</a> · <a href="#backpressure">Backpressure</a> · <a href="#idempotency">Idempotency</a> · <a href="#broken-access-control">Broken Access Control</a></p>
`;
CONTENT["real-world-security-review"] = `
<p class="tldr"><strong>TL;DR</strong>: The OWASP Top 10:2025 is most useful as a <strong>review checklist</strong>: for each of the ten categories, ask one sharp question about your service and wire in one automated check where one exists. Here a tiny Go service gets that review: <code>gosec</code> finds 8 issues in the flawed version and 0 in the fixed one, an attack battery proves the fixes, and what no tool sees is left to people.</p>

<h2>The problem it solves</h2>
<p>In a real review you can't reread ten pages per pull request. You need ten questions, a few tools that run on every commit, and a clear idea of what those tools miss. The 2025 list is the 8th edition. OWASP's site calls it the "OWASP Top 10:2025 Release". Each category page says what changed since 2021.</p>

<h2>Where each category shows up</h2>
<p>The pipeline carries A02, A03 and A08. The request path carries A01, A02, A04, A05, A07 and A10. A09 watches every step, and A06 sits under all of them.</p>
<figure class="diagram">
<svg viewBox="0 0 780 390" role="img" aria-label="Top: the delivery pipeline (code and deps, CI build, artifact, deploy config) with A03, A08 and A02. It deploys a running service whose request path is TLS and headers (A04, A02), authN (A07), authZ (A01), handler (A05), error path (A10), data (A04). Every step feeds logs and alerts (A09). Insecure Design (A06) spans everything.">
  <defs><marker id="arr-rwsr-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="22" class="title">delivery pipeline</text>
  <rect class="box" x="20" y="34" width="165" height="56" rx="8"/>
  <text x="102" y="57" text-anchor="middle" class="title">code + deps</text>
  <text x="102" y="76" text-anchor="middle" class="small">A03 vulnerable deps</text>
  <path class="line" d="M185 62 H208" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box accent" x="210" y="34" width="165" height="56" rx="8"/>
  <text x="292" y="57" text-anchor="middle" class="title">CI build</text>
  <text x="292" y="76" text-anchor="middle" class="small">A03, A08 untrusted steps</text>
  <path class="line" d="M375 62 H398" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box" x="400" y="34" width="165" height="56" rx="8"/>
  <text x="482" y="57" text-anchor="middle" class="title">artifact</text>
  <text x="482" y="76" text-anchor="middle" class="small">A08 unsigned, unverified</text>
  <path class="line" d="M565 62 H588" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box" x="590" y="34" width="170" height="56" rx="8"/>
  <text x="675" y="57" text-anchor="middle" class="title">deploy config</text>
  <text x="675" y="76" text-anchor="middle" class="small">A02 defaults, debug on</text>
  <path class="line" d="M675 90 V120" marker-end="url(#arr-rwsr-1)"/>
  <text x="667" y="110" text-anchor="end" class="small">runs as</text>
  <rect class="box muted" x="10" y="122" width="760" height="180" rx="12"/>
  <text x="20" y="142" class="title">running service: one request</text>
  <rect class="box" x="20" y="154" width="110" height="60" rx="8"/>
  <text x="75" y="178" text-anchor="middle" class="title">TLS, headers</text>
  <text x="75" y="198" text-anchor="middle" class="small">A04, A02</text>
  <path class="line" d="M130 184 H144" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box" x="146" y="154" width="110" height="60" rx="8"/>
  <text x="201" y="178" text-anchor="middle" class="title">authN</text>
  <text x="201" y="198" text-anchor="middle" class="small">A07 sessions</text>
  <path class="line" d="M256 184 H270" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box" x="272" y="154" width="110" height="60" rx="8"/>
  <text x="327" y="178" text-anchor="middle" class="title">authZ</text>
  <text x="327" y="198" text-anchor="middle" class="small">A01 owner check</text>
  <path class="line" d="M382 184 H396" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box" x="398" y="154" width="110" height="60" rx="8"/>
  <text x="453" y="178" text-anchor="middle" class="title">handler</text>
  <text x="453" y="198" text-anchor="middle" class="small">A05 input as code</text>
  <path class="line" d="M508 184 H522" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box" x="524" y="154" width="110" height="60" rx="8"/>
  <text x="579" y="178" text-anchor="middle" class="title">error path</text>
  <text x="579" y="198" text-anchor="middle" class="small">A10 fail closed</text>
  <path class="line" d="M634 184 H648" marker-end="url(#arr-rwsr-1)"/>
  <rect class="box" x="650" y="154" width="110" height="60" rx="8"/>
  <text x="705" y="178" text-anchor="middle" class="title">data</text>
  <text x="705" y="198" text-anchor="middle" class="small">A04 hashes, keys</text>
  <path class="line dashed" d="M75 214 V242"/>
  <path class="line dashed" d="M201 214 V242"/>
  <path class="line dashed" d="M327 214 V242"/>
  <path class="line dashed" d="M453 214 V242"/>
  <path class="line dashed" d="M579 214 V242"/>
  <path class="line dashed" d="M705 214 V242"/>
  <rect class="box accent" x="20" y="244" width="740" height="44" rx="8"/>
  <text x="390" y="271" text-anchor="middle" class="title">A09 logs and alerts: logins, denials, errors and admin actions from every step</text>
  <rect class="box bad" x="10" y="318" width="760" height="56" rx="10"/>
  <text x="390" y="341" text-anchor="middle" class="title">A06 Insecure Design: trust boundaries, limits, abuse cases</text>
  <text x="390" y="361" text-anchor="middle" class="small">decided before any code exists; no scanner can find a missing requirement</text>
</svg>
<figcaption>Review the pipeline and the request path separately. A09 collects evidence from every step; A06 is the ground they stand on.</figcaption>
</figure>

<h2>The review checklist</h2>
<table>
  <tr><th>Category</th><th>Question to ask in review</th><th>Automated check</th><th>Page</th></tr>
  <tr><td>A01 Broken Access Control</td><td>Does every handler check that <em>this</em> user may touch <em>this</em> object? Is the default "deny"?</td><td>Two-user tests per endpoint (IDOR); scanners rarely catch it</td><td><a href="#broken-access-control">A01</a></td></tr>
  <tr><td>A02 Security Misconfiguration</td><td>What is on by default: debug endpoints, sample accounts, verbose errors? Are security headers set?</td><td>gosec G108; a header scan or DAST baseline (e.g. ZAP); IaC policy checks</td><td><a href="#security-misconfiguration">A02</a></td></tr>
  <tr><td>A03 Software Supply Chain Failures</td><td>Do we know every dependency and toolchain version? Are they pinned, checked and patched?</td><td><code>govulncheck</code>, <code>go mod verify</code>, an SBOM fed to Dependency-Track</td><td><a href="#software-supply-chain-failures">A03</a></td></tr>
  <tr><td>A04 Cryptographic Failures</td><td>Which data is sensitive? Is it encrypted in transit and at rest? How are passwords hashed and tokens generated?</td><td>gosec G401, G404, G501, G402 (TLS <code>InsecureSkipVerify</code>)</td><td><a href="#cryptographic-failures">A04</a></td></tr>
  <tr><td>A05 Injection</td><td>Where does user input meet an interpreter: SQL, a shell, a template?</td><td>gosec G201/G202, G204, taint rules like G701; Semgrep</td><td><a href="#injection">A05</a></td></tr>
  <tr><td>A06 Insecure Design</td><td>What are the abuse cases? What stops one user from running an expensive flow a million times?</td><td>None. Threat modeling and design review.</td><td><a href="#insecure-design">A06</a></td></tr>
  <tr><td>A07 Authentication Failures</td><td>Are login, MFA, lockout, sessions and recovery safe? Do responses leak which users exist?</td><td>Tests for rate limits and uniform login errors; secret scanning for hard-coded credentials</td><td><a href="#authentication-failures">A07</a></td></tr>
  <tr><td>A08 Software or Data Integrity Failures</td><td>What do we accept without verifying it: cookies, artifacts, plugins, CI steps?</td><td>Signature checks at deploy (cosign), provenance (SLSA), protected branches</td><td><a href="#software-or-data-integrity-failures">A08</a></td></tr>
  <tr><td>A09 Security Logging and Alerting Failures</td><td>Would we notice a brute force or an IDOR spree today? Who gets paged?</td><td>Tests that assert the security log line; alert rules tested with fake events</td><td><a href="#security-logging-and-alerting-failures">A09</a></td></tr>
  <tr><td>A10 Mishandling of Exceptional Conditions</td><td>What happens when each dependency errors, times out or panics? Does anything fail open?</td><td>gosec G104, G114; fault-injection tests with fake dependencies</td><td><a href="#mishandling-of-exceptional-conditions">A10</a></td></tr>
</table>
<p>In one line each: <strong>gosec</strong> is a static analyzer for Go security bugs; <strong>govulncheck</strong> reports known Go vulnerabilities your code can actually reach; <strong>Semgrep</strong> is pattern-based static analysis; <strong>ZAP</strong> scans a running web app; <strong>Dependency-Track</strong> tracks risk from SBOMs; <strong>cosign</strong> (Sigstore) signs and verifies artifacts; <strong>OWASP ASVS</strong> is the long list of testable requirements for when ten questions are not enough.</p>

<h2>Example</h2>
<p>A tiny invoice service, written twice. Users authenticate with a bearer token; alice owns invoices 1 and 3, bob owns invoice 2. The flawed version packs in one bug for several categories (all storage is in-memory SQLite via <code>modernc.org/sqlite</code>):</p>
<pre><code>// vuln/app.go (excerpt)
import (
	"crypto/md5"
	"database/sql"
	"encoding/hex"
	"fmt"
	"math/rand"
	"net/http"
	_ "net/http/pprof" // registers /debug/pprof/* on http.DefaultServeMux
)

const adminPassword = "example-admin-password"

var tokens = map[string]string{"alice-token": "alice", "bob-token": "bob"}

func user(r *http.Request) string { return tokens[r.Header.Get("Authorization")] }

func NewSessionID() string { return fmt.Sprint(rand.Int63()) }

func HashPassword(p string) string { s := md5.Sum([]byte(p)); return hex.EncodeToString(s[:]) }

func IsAdmin(p string) bool { return p == adminPassword }

func Handler(db *sql.DB) http.Handler {
	mux := http.DefaultServeMux
	// …
	mux.HandleFunc("/search", func(w http.ResponseWriter, r *http.Request) {
		q := fmt.Sprintf("SELECT memo FROM invoices WHERE owner = '%s' AND memo LIKE '%%%s%%'",
			user(r), r.URL.Query().Get("q"))
		rows, err := db.Query(q)
	// …</code></pre>
<p>The fixed version uses its own mux, puts the owner into every query, uses placeholders, generic errors, <code>crypto/rand</code>, bcrypt and a deny-by-default middleware, and sets server timeouts:</p>
<pre><code>// fixed/app.go (excerpt)
func NewSessionID() string { return rand.Text() }

func Handler(db *sql.DB) http.Handler {
	mux := http.NewServeMux() // own mux: nothing registered behind our back
	mux.HandleFunc("GET /invoice", func(w http.ResponseWriter, r *http.Request) {
		var memo string
		err := db.QueryRow("SELECT memo FROM invoices WHERE id = ? AND owner = ?",
			r.URL.Query().Get("id"), user(r)).Scan(&amp;memo)
	// …

// secure denies unauthenticated requests by default and sets baseline headers.
func secure(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'none'")
		if user(r) == "" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}</code></pre>
<p><strong>Step 1: static analysis.</strong> Real <code>gosec</code> runs (file paths shortened, log lines removed, confidence/severity shortened to [severity]):</p>
<pre><code>$ go run github.com/securego/gosec/v2/cmd/gosec@v2.30.0 ./vuln/...
[vuln/app.go:20] - G404 (CWE-338): Use of weak random number generator (math/rand or math/rand/v2 instead of crypto/rand) [HIGH]
[vuln/app.go:44] - G701 (CWE-89): SQL injection via taint analysis: (*database/sql.DB).Query [HIGH]
[vuln/app.go:11] - G108 (CWE-200): Profiling endpoint is automatically exposed on /debug/pprof [HIGH]
[vuln/app.go:22] - G401 (CWE-328): Use of weak cryptographic primitive [MEDIUM]
[vuln/app.go:59] - G114 (CWE-676): Use of net/http serve function that has no support for setting timeouts [MEDIUM]
[vuln/app.go:42-43] - G201 (CWE-89): SQL string formatting [MEDIUM]
[vuln/app.go:5] - G501 (CWE-327): Blocklisted import crypto/md5: weak cryptographic primitive [MEDIUM]
[vuln/app.go:52] - G104 (CWE-703): Errors unhandled [LOW]
  Issues : 8

$ go run github.com/securego/gosec/v2/cmd/gosec@v2.30.0 ./fixed/...
  Files  : 1
  Issues : 0</code></pre>
<table>
  <tr><th>gosec rule</th><th>What it found</th><th>Category</th></tr>
  <tr><td>G201, G701 (CWE-89)</td><td>SQL built with <code>Sprintf</code> from the query string</td><td>A05 Injection</td></tr>
  <tr><td>G108 (CWE-200)</td><td><code>net/http/pprof</code> exposed on the default mux</td><td>A02 Misconfiguration</td></tr>
  <tr><td>G404 (CWE-338)</td><td>Session IDs from <code>math/rand</code></td><td>A04 Cryptographic Failures</td></tr>
  <tr><td>G401, G501 (CWE-328, CWE-327)</td><td>MD5 password hashes</td><td>A04 Cryptographic Failures</td></tr>
  <tr><td>G104 (CWE-703)</td><td>Ignored <code>rows.Scan</code> error</td><td>A10 Exceptional Conditions</td></tr>
  <tr><td>G114 (CWE-676)</td><td><code>http.ListenAndServe</code> with no timeouts</td><td>A10 / A02 (no limits)</td></tr>
</table>
<p>The mapping follows OWASP's mapped CWE lists (CWE-89 is in A05, CWE-327/328/338 in A04, CWE-703 in A10). G114 is our call: an unsafe default with no limits.</p>

<p><strong>Step 2: an attack battery.</strong> The same five requests go through both handlers in-process with <code>httptest</code>. Real output, pinned in an <code>Example</code> test:</p>
<pre><code># Example_battery in battery_test.go, pinned // Output: (go test passes)
A01 alice reads bob's invoice
  vuln:  200 salary advance
  fixed: 404 404 page not found
A02 pprof, no token
  vuln:  200 &lt;html&gt;, &lt;head&gt;, &lt;title&gt;/debug/pprof/&lt;/title&gt;…
  fixed: 401 unauthorized
A05 SQLi in search
  vuln:  200 hosting, salary advance, domains
  fixed: 200 (no rows)
A05 SQLi, no token
  vuln:  200 hosting, salary advance, domains
  fixed: 401 unauthorized
A10 quote -&gt; error text
  vuln:  500 SQL logic error: unrecognized token: "'" (1)
  fixed: 200 (no rows)</code></pre>
<p>The first row matters most: <strong>gosec said nothing about it</strong>. The IDOR in <code>/invoice</code> is a missing <code>AND owner = ?</code>, and no static rule knows that invoices belong to users.</p>

<p><strong>Step 3: dependencies.</strong> <code>govulncheck</code> on the same module, trimmed (real laptop run):</p>
<pre><code>$ go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./...
Vulnerability #1: GO-2026-6859
    HTTP/1 server crash due to MaxBytesReader header race in net/http
  More info: https://pkg.go.dev/vuln/GO-2026-6859
  Standard library
    Found in: net/http@go1.27.1
    Fixed in: net/http@go1.27.4
    Example traces found:
      #1: store.go:7:2: review.init calls sqlite.init, which eventually calls http.CanonicalHeaderKey
      …
Your code is affected by 7 vulnerabilities from the Go standard library.
This scan also found 6 vulnerabilities in packages you import and 2
vulnerabilities in modules you require, but your code doesn't appear to call
these vulnerabilities.</code></pre>
<p>Both versions are "affected", because the finding is in the <strong>Go toolchain</strong> (1.27.1 on this laptop), not in either app's code. The fix is a toolchain upgrade and a rebuild. That is A03 in one line: code review would never find it, and the fixed code inherits it.</p>

<h3>What the tools could not find</h3>
<ul>
  <li><strong>The hard-coded <code>adminPassword</code></strong> was not flagged by gosec in this run. Use a dedicated secret scanner in CI as well, and keep secrets in a <a href="#secrets-management">secrets manager</a>.</li>
  <li><strong>Access rules (A01):</strong> the IDOR and the unauthenticated <code>/search</code>. Only tests acting as two users, or none, find them.</li>
  <li><strong>Design (A06):</strong> no tool knows that a coupon should be redeemable once, or that a report export needs a rate limit.</li>
  <li><strong>Failing open (A10):</strong> <code>if err == nil &amp;&amp; !ok</code> is valid, vet-clean Go. G104 catches ignored errors, not wrong decisions about them.</li>
</ul>

<h2>Defaults to start with</h2>
<ul>
  <li><strong>Own <code>http.ServeMux</code></strong>, an <code>http.Server</code> with read, write and idle timeouts, and request body limits.</li>
  <li><strong>Deny-by-default middleware</strong> for authentication; ownership in every query (<code>WHERE id = ? AND owner = ?</code>); 404 for "not yours".</li>
  <li><strong>Placeholders for all SQL</strong>; <code>exec.Command</code> with an argument list, never <code>sh -c</code>.</li>
  <li><strong><code>crypto/rand</code> for tokens, bcrypt or Argon2id for passwords</strong>, TLS everywhere, secrets from a secrets manager.</li>
  <li><strong>One error helper:</strong> log the detail, return a generic message, fail closed on security checks.</li>
  <li><strong>Structured security logs</strong> with alerts that have an owner.</li>
  <li><strong>CI gates:</strong> <code>go vet</code>, gosec, govulncheck, the attack battery, and a toolchain and dependency update policy.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong><ul>
  <li>Use the Top 10 as ten review questions, each with an automated check where one exists, and run those checks on every commit.</li>
  <li>gosec found 8 issues in the flawed service and 0 in the fixed one, but missed the IDOR, the missing auth on a route and the hard-coded password: tests that act like an attacker are not optional.</li>
  <li>A01, A06, A09 and the decision logic of A10 need people: threat models, design reviews and failure-path tests.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#broken-access-control">Broken Access Control</a> · <a href="#injection">Injection</a> · <a href="#software-supply-chain-failures">Software Supply Chain Failures</a> · <a href="#insecure-design">Insecure Design</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a> · <a href="#real-world-auth-encryption-stack">Real-World Auth &amp; Encryption Stack</a></p>
`;
