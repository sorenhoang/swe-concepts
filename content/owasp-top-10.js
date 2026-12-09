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

