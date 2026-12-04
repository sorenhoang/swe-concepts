CONTENT["waf"] = `
<p class="tldr"><strong>TL;DR</strong>: A web application firewall (WAF) sits in front of your app and inspects every HTTP request (URL, headers, cookies, body) against attack rules, then blocks, logs or lets it through. It's an airport security scanner for requests: it catches known dangerous shapes like <code>' OR '1'='1</code> or <code>&lt;script&gt;</code>, buys you time when a new vulnerability drops, and sometimes stops an innocent passenger. It reduces risk; it doesn't fix the bug behind it.</p>

<h2>The problem it solves</h2>
<ul>
  <li><strong>Constant automated probing.</strong> Any public endpoint receives scanner traffic: SQL injection strings, path traversal (<code>../../etc/passwd</code>), requests for <code>/.env</code> and <code>/wp-admin</code>. Most of it is noise, but it only takes one hit.</li>
  <li><strong>Bugs you haven't found yet.</strong> Your code has injection or XSS holes you don't know about. A generic rule set catches many common exploit shapes before they reach that code.</li>
  <li><strong>Bugs you can't fix today.</strong> A critical CVE lands in a library or a vendor product, and the patch takes days to roll out everywhere. A WAF rule can block the exploit pattern within hours: <strong>virtual patching</strong>.</li>
  <li><strong>One place to see attacks.</strong> WAF logs show who is attacking what, with which payloads, across every service behind it.</li>
</ul>
<p>Network firewalls can't do this: they see IPs and ports, and port 443 must be open. A WAF works at layer 7, after TLS is terminated, where the request is readable.</p>

<h2>How it works</h2>
<p>The WAF runs where TLS ends: at a CDN edge, in a load balancer, in a <a href="#reverse-proxies">reverse proxy</a> or <a href="#api-gateways">API gateway</a>, or as middleware inside your process. For each request it parses the parts, <strong>decodes</strong> them (URL-decoding, HTML entities, lowercasing, removing comments) so <code>%27%20OR</code> and <code>' or</code> look the same, runs the rules, and acts on the result.</p>

<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="A request passes TLS termination into the WAF. The WAF parses method and URI, query arguments, headers and cookies, and the body, normalises them, runs rules, and decides: allow to the app, block with 403, or log only. All decisions go to a log.">
  <defs><marker id="arr-waf-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="10" y="130" width="110" height="60" rx="8"/>
  <text x="65" y="156" text-anchor="middle" class="title">client</text>
  <text x="65" y="175" text-anchor="middle" class="small">HTTPS request</text>
  <path class="line" d="M120 160 H158" marker-end="url(#arr-waf-1)"/>
  <rect class="box muted" x="160" y="130" width="90" height="60" rx="8"/>
  <text x="205" y="156" text-anchor="middle" class="small">TLS</text>
  <text x="205" y="172" text-anchor="middle" class="small">terminated</text>
  <path class="line" d="M250 160 H278" marker-end="url(#arr-waf-1)"/>

  <rect class="box accent" x="280" y="20" width="270" height="290" rx="10"/>
  <text x="415" y="44" text-anchor="middle" class="title">WAF</text>
  <text x="300" y="70" class="small">1. parse what L7 exposes</text>
  <rect class="box" x="300" y="78" width="115" height="26" rx="4"/><text x="357" y="95" text-anchor="middle" class="small">method + path</text>
  <rect class="box" x="420" y="78" width="115" height="26" rx="4"/><text x="477" y="95" text-anchor="middle" class="small">query args</text>
  <rect class="box" x="300" y="110" width="115" height="26" rx="4"/><text x="357" y="127" text-anchor="middle" class="small">headers, cookies</text>
  <rect class="box" x="420" y="110" width="115" height="26" rx="4"/><text x="477" y="127" text-anchor="middle" class="small">body (form, JSON)</text>
  <text x="300" y="162" class="small">2. decode / normalise</text>
  <text x="415" y="182" text-anchor="middle" class="small">%27 → '  ·  SeLeCt → select  ·  /**/ → space</text>
  <text x="300" y="210" class="small">3. run rules on each part</text>
  <text x="415" y="230" text-anchor="middle" class="small">SQLi, XSS, RCE, LFI, scanners, protocol</text>
  <text x="300" y="258" class="small">4. decide</text>
  <text x="415" y="280" text-anchor="middle" class="small">score ≥ threshold? → disruptive action</text>

  <path class="line ok" d="M550 80 H618" marker-end="url(#arr-waf-1)"/>
  <rect class="box ok" x="620" y="55" width="150" height="50" rx="8"/>
  <text x="695" y="77" text-anchor="middle" class="title">allow</text>
  <text x="695" y="95" text-anchor="middle" class="small">→ your app</text>
  <path class="line bad" d="M550 160 H618" marker-end="url(#arr-waf-1)"/>
  <rect class="box bad" x="620" y="135" width="150" height="50" rx="8"/>
  <text x="695" y="157" text-anchor="middle" class="title">block</text>
  <text x="695" y="175" text-anchor="middle" class="small">403, app never runs</text>
  <path class="line dashed" d="M550 240 H618" marker-end="url(#arr-waf-1)"/>
  <rect class="box muted" x="620" y="215" width="150" height="50" rx="8"/>
  <text x="695" y="237" text-anchor="middle" class="title">log</text>
  <text x="695" y="255" text-anchor="middle" class="small">rule ids, score, data</text>
</svg>
<figcaption>A WAF sees the decrypted request, normalises it and matches rules on each part. It can't see what your code does with the data, only what the data looks like.</figcaption>
</figure>

<h3>Negative vs positive security model</h3>
<ul>
  <li><strong>Negative model (blocklist)</strong>: "block what looks like an attack". Generic rule sets work this way. Easy to deploy in front of any app, but it can only catch what its patterns describe, and attackers search for encodings the patterns miss.</li>
  <li><strong>Positive model (allowlist)</strong>: "allow only what the app expects": these paths, these methods, <code>id</code> is digits, the body matches this JSON schema. Much stronger, but it must change with every release. API gateways that validate against an OpenAPI spec are a positive model.</li>
</ul>
<p>Most real deployments run a negative rule set everywhere plus a few positive rules on high-value endpoints (login, payments, admin).</p>

<h3>Rule sets and anomaly scoring: the OWASP CRS</h3>
<p>The <strong>OWASP Core Rule Set (CRS)</strong> is the standard open-source rule set, written in SecLang, the ModSecurity rule language. Rules are grouped by file: <code>920</code> protocol enforcement, <code>930</code> LFI, <code>932</code> remote command execution, <code>941</code> XSS, <code>942</code> SQL injection, <code>949</code> the blocking decision. CRS runs in <strong>anomaly scoring mode</strong>: a matching rule doesn't block by itself; it adds points by severity (critical 5, error 4, warning 3, notice 2), and rule <code>949110</code> blocks the request at the end of phase 2 if the total reaches the inbound threshold (CRS recommends 5). One critical hit is enough; several weak hints add up.</p>
<p><strong>Paranoia levels</strong> (PL1 to PL4) choose how many rules run. Each level is a superset of the previous one. PL1 is the baseline with few false positives; PL2 suits apps with real user data and needs some tuning; PL3 and PL4 add aggressive rules with many false positives, for very high-value targets. You can set an <em>executing</em> level above the <em>blocking</em> level: the extra rules run and log but don't count toward blocking, which lets you measure a higher level before switching it on.</p>

<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Anomaly scoring for a forum comment 'A sleep(5) call in my script hangs': rule 942100 libinjection SQLi adds 5, rule 942160 sleep or benchmark adds 5, total 10 is at least threshold 5, so 949110 blocks with 403. After an exclusion removes SQLi rules from ARGS:comment on /comments, the score is 0 and the request is allowed.">
  <defs><marker id="arr-waf-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="10" y="40" width="170" height="80" rx="8"/>
  <text x="95" y="64" text-anchor="middle" class="title">POST /comments</text>
  <text x="95" y="84" text-anchor="middle" class="small">comment="A sleep(5) call</text>
  <text x="95" y="100" text-anchor="middle" class="small">in my script hangs"</text>
  <path class="line" d="M180 80 H218" marker-end="url(#arr-waf-2)"/>
  <rect class="box bad" x="220" y="20" width="200" height="50" rx="6"/>
  <text x="320" y="41" text-anchor="middle" class="small">942100 SQLi via libinjection</text>
  <text x="320" y="59" text-anchor="middle" class="title">+5 critical</text>
  <rect class="box bad" x="220" y="80" width="200" height="50" rx="6"/>
  <text x="320" y="101" text-anchor="middle" class="small">942160 sleep() / benchmark()</text>
  <text x="320" y="119" text-anchor="middle" class="title">+5 critical</text>
  <path class="line" d="M420 75 H458" marker-end="url(#arr-waf-2)"/>
  <rect class="box" x="460" y="45" width="130" height="60" rx="8"/>
  <text x="525" y="70" text-anchor="middle" class="title">score 10</text>
  <text x="525" y="90" text-anchor="middle" class="small">threshold 5</text>
  <path class="line bad" d="M590 75 H628" marker-end="url(#arr-waf-2)"/>
  <rect class="box bad" x="630" y="45" width="140" height="60" rx="8"/>
  <text x="700" y="70" text-anchor="middle" class="title">403</text>
  <text x="700" y="90" text-anchor="middle" class="small">949110 blocks</text>
  <text x="390" y="160" text-anchor="middle" class="small">a false positive: a real user on a developer forum, blocked</text>

  <path class="line accent dashed" d="M390 172 V196" marker-end="url(#arr-waf-2)"/>
  <rect class="box accent" x="180" y="198" width="420" height="40" rx="8"/>
  <text x="390" y="215" text-anchor="middle" class="small">tuning: on /comments only, remove attack-sqli rules</text>
  <text x="390" y="230" text-anchor="middle" class="small">from ARGS:comment (every other rule and field still checked)</text>
  <path class="line" d="M390 238 V252" marker-end="url(#arr-waf-2)"/>
  <rect class="box ok" x="230" y="254" width="320" height="38" rx="8"/>
  <text x="390" y="278" text-anchor="middle" class="title">score 0 → 200, XSS in the same field still 403</text>
</svg>
<figcaption>Real numbers from the Go example below: two critical SQLi rules fire on an innocent comment. A narrow exclusion fixes it without turning the WAF off.</figcaption>
</figure>

<h3>Detection first, then blocking</h3>
<p>Every WAF has a mode where rules run and log but don't block (<code>SecRuleEngine DetectionOnly</code> in SecLang, "Count" in AWS WAF, "Log" in others). Turning on blocking on day one guarantees you break a checkout form or an admin page. The usual rollout:</p>
<figure class="diagram">
<svg viewBox="0 0 780 150" role="img" aria-label="Rollout timeline: week 1 to 2 detection only at PL1, collect logs; week 2 to 3 tune exclusions for false positives; week 3 blocking at PL1 with a high threshold lowered step by step to 5; later raise paranoia level using executing level first.">
  <defs><marker id="arr-waf-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M20 40 H760" marker-end="url(#arr-waf-3)"/>
  <rect class="box muted" x="20" y="60" width="170" height="78" rx="8"/>
  <text x="105" y="82" text-anchor="middle" class="title">1. detect only</text>
  <text x="105" y="102" text-anchor="middle" class="small">PL1, log everything</text>
  <text x="105" y="120" text-anchor="middle" class="small">real traffic, 1–2 weeks</text>
  <rect class="box accent" x="210" y="60" width="170" height="78" rx="8"/>
  <text x="295" y="82" text-anchor="middle" class="title">2. tune</text>
  <text x="295" y="102" text-anchor="middle" class="small">narrow exclusions</text>
  <text x="295" y="120" text-anchor="middle" class="small">per path + field + rule</text>
  <rect class="box ok" x="400" y="60" width="170" height="78" rx="8"/>
  <text x="485" y="82" text-anchor="middle" class="title">3. block</text>
  <text x="485" y="102" text-anchor="middle" class="small">start with a high threshold,</text>
  <text x="485" y="120" text-anchor="middle" class="small">lower it step by step to 5</text>
  <rect class="box" x="590" y="60" width="170" height="78" rx="8"/>
  <text x="675" y="82" text-anchor="middle" class="title">4. raise PL</text>
  <text x="675" y="102" text-anchor="middle" class="small">executing PL2 first,</text>
  <text x="675" y="120" text-anchor="middle" class="small">block at PL2 when quiet</text>
  <circle class="box" cx="105" cy="40" r="5"/><circle class="box" cx="295" cy="40" r="5"/><circle class="box" cx="485" cy="40" r="5"/><circle class="box" cx="675" cy="40" r="5"/>
</svg>
<figcaption>Each step is reversible. Watch false-positive rate and blocked requests per rule on a dashboard while you go.</figcaption>
</figure>

<h3>Virtual patching</h3>
<p>When a vulnerability is public before you can patch, a WAF rule that matches the exploit buys time. Log4Shell (CVE-2021-44228, December 2021) is the classic case: the exploit was a string like <code>&#36;{jndi:ldap://…}</code> in any logged field (a header, a username), and Cloudflare shipped WAF rules for it on 10 December 2021, within a day of public disclosure. Attackers then spent days finding encodings that slipped past the first rules (nested lookups like <code>&#36;{&#36;{lower:j}ndi:…}</code>), and the rules were updated repeatedly. Virtual patches are a bridge to the real fix, never the fix.</p>

<h3>Managed vs self-hosted</h3>
<table>
  <tr><th>Option</th><th>Where it runs</th><th>Rules</th><th>Good for</th><th>Watch out for</th></tr>
  <tr><td>Cloudflare WAF</td><td>CDN edge, in front of your origin</td><td>vendor managed rules + a CRS-based ruleset, custom rules</td><td>sites already on Cloudflare; fast vendor rules for new CVEs</td><td>origin must only accept traffic from the edge</td></tr>
  <tr><td>AWS WAF</td><td>attached to CloudFront, ALB, API Gateway</td><td>AWS and Marketplace managed rule groups, custom rules, rate rules</td><td>AWS-native stacks; rules as code with Terraform</td><td>body inspection is limited to the first part of large bodies; price per rule and request</td></tr>
  <tr><td>Akamai App &amp; API Protector</td><td>Akamai edge</td><td>vendor managed, adaptive</td><td>large enterprises already on Akamai</td><td>tuning goes through Akamai's tooling and services</td></tr>
  <tr><td>Azure WAF (Front Door, App Gateway)</td><td>Azure edge or regional gateway</td><td>Microsoft rule sets based on CRS, custom rules</td><td>Azure-native stacks</td><td>separate configs for edge and regional</td></tr>
  <tr><td>ModSecurity + CRS</td><td>inside nginx / Apache</td><td>CRS, your SecLang</td><td>existing nginx/Apache setups</td><td>Trustwave ended support on 1 July 2024; the project moved to OWASP in January 2024</td></tr>
  <tr><td>Coraza + CRS</td><td>Go library, Caddy, Envoy/proxy-wasm, HAProxy</td><td>CRS v4, your SecLang</td><td>Go services, self-hosted proxies, full control</td><td>you own updates, tuning and log pipeline</td></tr>
</table>
<p><strong>Coraza</strong> is an OWASP project: a SecLang engine written in Go, compatible with CRS v4, usable as a library. That makes it easy to show here.</p>

<h2>Example</h2>
<p>Coraza (<code>github.com/corazawaf/coraza/v3</code> v3.8.1) with the OWASP CRS v4.25.0 embedded by <code>coraza-coreruleset</code>, wrapped around a plain handler. The error callback records which rules matched, so we can print them.</p>
<pre><code>// Protect puts Coraza with the OWASP CRS in front of app.
// mode is "On" (block) or "DetectionOnly" (log only).
// exclusions are tuning rules that must load before the CRS.
func Protect(app http.Handler, mode, exclusions string, hits *Hits) (http.Handler, error) {
	directives := fmt.Sprintf(&#96;
Include @coraza.conf-recommended
SecRuleEngine %s
Include @crs-setup.conf.example
%s
Include @owasp_crs/*.conf
&#96;, mode, exclusions)

	waf, err := coraza.NewWAF(coraza.NewWAFConfig().
		WithRootFS(coreruleset.FS).
		WithDirectives(directives).
		WithErrorCallback(hits.add))
	if err != nil {
		return nil, err
	}
	return txhttp.WrapHandler(waf, app), nil
}</code></pre>
<p><strong>Blocking mode.</strong> A normal request, a SQL injection in a query parameter, an XSS payload and a harmless comment, sent through <code>httptest</code>:</p>
<pre><code>func Example_blocking() {
	hits := &amp;Hits{}
	h, err := Protect(app, "On", "", hits)
	if err != nil {
		panic(err)
	}
	send(h, hits, "GET", "/products?id=42", "")
	send(h, hits, "GET", "/products?id="+url.QueryEscape("1' OR '1'='1"), "")
	send(h, hits, "GET", "/search?q="+url.QueryEscape("&lt;script&gt;alert(1)&lt;/script&gt;"), "")
	send(h, hits, "POST", "/comments", comment("Great article, thanks!"))
}</code></pre>
<pre><code>GET  /products 200 rules=[]
GET  /products 403 rules=[942100 949110] Inbound Anomaly Score Exceeded (Total Score: 5)
GET  /search   403 rules=[941100 941110 941160 941390 949110] Inbound Anomaly Score Exceeded (Total Score: 20)
POST /comments 200 rules=[]</code></pre>
<p>The SQLi hits one critical rule (score 5, exactly the threshold). The <code>&lt;script&gt;</code> payload hits four XSS rules (score 20). Blocked requests never reach the handler.</p>
<p><strong>Detection mode</strong> (<code>Protect(app, "DetectionOnly", "", hits)</code>) runs the same rules on the same SQLi request, logs the same match and lets it through. That's the log you study during rollout:</p>
<pre><code>GET  /products 200 rules=[942100 949110] Inbound Anomaly Score Exceeded (Total Score: 5)</code></pre>
<p><strong>A real false positive and its fix.</strong> On a developer support forum, people paste code. "A sleep(5) call in my script hangs" matches rule <code>942160</code>, which looks for blind time-based SQLi with <code>sleep()</code>. The tuning removes SQLi rules from one field on one path, loaded before the CRS:</p>
<pre><code>// A support forum: users paste code, so "sleep(5)" is a normal comment.
const exclusion = &#96;
SecRule REQUEST_FILENAME "@streq /comments" &#92;
    "id:10010,phase:1,pass,nolog,&#92;
    ctl:ruleRemoveTargetByTag=attack-sqli;ARGS:comment"
&#96;</code></pre>
<pre><code>func Example_falsePositive() {
	fp := comment("A sleep(5) call in my script hangs")
	for _, tuning := range []string{"", exclusion} {
		hits := &amp;Hits{}
		h, err := Protect(app, "On", tuning, hits)
		if err != nil {
			panic(err)
		}
		fmt.Println("tuned:", tuning != "")
		send(h, hits, "POST", "/comments", fp)
		send(h, hits, "POST", "/comments", comment("&lt;script&gt;alert(1)&lt;/script&gt;"))
		send(h, hits, "GET", "/products?id="+url.QueryEscape("1' OR '1'='1"), "")
	}
}</code></pre>
<pre><code>tuned: false
POST /comments 403 rules=[942100 942160 949110] Inbound Anomaly Score Exceeded (Total Score: 10)
POST /comments 403 rules=[941100 941110 941160 941390 949110] Inbound Anomaly Score Exceeded (Total Score: 20)
GET  /products 403 rules=[942100 949110] Inbound Anomaly Score Exceeded (Total Score: 5)
tuned: true
POST /comments 200 rules=[]
POST /comments 403 rules=[941100 941110 941160 941390 949110] Inbound Anomaly Score Exceeded (Total Score: 20)
GET  /products 403 rules=[942100 949110] Inbound Anomaly Score Exceeded (Total Score: 5)</code></pre>
<p>After tuning, the comment passes, XSS in the same field is still blocked (only <code>attack-sqli</code> rules were removed) and SQLi on <code>/products</code> is still blocked. That's what narrow means. The lazy alternative, raising the threshold or turning off rule <code>942100</code> everywhere, would have opened SQLi on every endpoint.</p>
<p>All outputs above are pinned <code>// Output:</code> blocks of <code>Example</code> tests that pass with <code>go test</code>.</p>

<p><strong>Hypothetical scenario.</strong> A shop puts a CRS WAF in blocking mode at PL2 on a Friday. By Saturday, support has 40 tickets: the address form rejects "O'Brien, 1st floor; door code 12--34" and the gift-message field rejects anything with "select" and "from". The team switches to detection, collects a week of logs (most hits come from 3 rules on 2 fields), writes 5 exclusions, returns to blocking at PL1 with threshold 5, and moves to PL2 a month later. Meanwhile the WAF blocks ~2,000 scanner requests a day, none of which mattered, and one that did: an SQLi probe against a forgotten <code>/legacy/export</code> endpoint, which then got a real fix.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Using the WAF instead of fixing code.</strong> A WAF matches the shape of known payloads; your code still has the hole, and someone will find an encoding the rules miss. Fix the code with parameterised queries (<a href="#sql-injection">SQL Injection</a>) and contextual escaping (<a href="#xss">XSS</a>); keep the WAF as a second layer.</li>
  <li><strong>Blocking mode on day one.</strong> You will block real users, someone will turn the WAF off "temporarily", and it stays off. Run detection first, tune, then block.</li>
  <li><strong>Broad exclusions.</strong> Disabling a rule globally or adding the whole app to an allowlist to silence one false positive removes protection everywhere. Exclude by path + field + rule or tag.</li>
  <li><strong>Encoding and parser differences.</strong> If the WAF decodes differently from your app (double URL-encoding, Unicode tricks, JSON vs form parsing, duplicate parameters), the payload looks harmless to the WAF and dangerous to the app. Make sure the WAF parses the content types you actually accept.</li>
  <li><strong>Inspecting only part of the body.</strong> Body limits are normal: Coraza's recommended config rejects bodies over 12.5 MB, and managed WAFs often inspect only the first few KB of the body. An attacker pads the payload past the limit. Decide what happens to oversized bodies: reject them, or know they are not inspected.</li>
  <li><strong>Rules nobody owns.</strong> Managed rule updates change behaviour silently, exclusions pile up without comments, and nobody watches the logs. Keep WAF config in code review, version-pin rule sets, and alert on block-rate spikes (<a href="#alerts">Alerts</a>, <a href="#logging">Logging</a>).</li>
  <li><strong>Origin reachable directly.</strong> An edge WAF protects nothing if the origin accepts traffic from anyone. Allow only the WAF/CDN's IP ranges or require an authenticated origin connection (see <a href="#ddos-protection">DDoS Protection</a>).</li>
  <li><strong>Latency and cost.</strong> Hundreds of regexes per request cost CPU, more with big bodies and higher paranoia levels. Measure p99 with and without it (<a href="#p99-latency">p99 Latency</a>).</li>
</ul>

<div class="callout warn"><strong>A WAF can make you feel safe while doing nothing.</strong> Check it's actually in blocking mode, actually in the request path for every hostname, and actually inspecting the body. Send a harmless test payload through production regularly and expect a 403.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>A WAF inspects decoded L7 requests against rules and allows, blocks or logs. It sees data shapes, not your code's behaviour.</li>
  <li>OWASP CRS uses anomaly scoring: rules add points, block at threshold 5; paranoia levels trade coverage for false positives.</li>
  <li>Roll out detection → tune with narrow exclusions → block. Virtual patches buy days, not immunity.</li>
  <li>It's a layer in front of secure code, not a replacement for it.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#sql-injection">SQL Injection</a> · <a href="#xss">XSS</a> · <a href="#ddos-protection">DDoS Protection</a> · <a href="#reverse-proxies">Reverse Proxies</a> · <a href="#api-gateways">API Gateways</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;
