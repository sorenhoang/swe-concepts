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
CONTENT["ddos-protection"] = `
<p class="tldr"><strong>TL;DR</strong>: A distributed denial-of-service (DDoS) attack floods you from many machines until real users can't get through: it fills your pipe, exhausts connection tables, or makes your app do expensive work. Defense is layered like flood control: a huge anycast edge absorbs the volume, the load balancer and kernel drop protocol abuse, rate limits and timeouts stop request floods, and your origin stays hidden behind it all.</p>

<h2>The problem it solves</h2>
<p>Every server has a finite budget: bandwidth on the link, packets per second, connection-table slots, file descriptors, threads or goroutines, CPU, database connections, and money. A DoS attack exhausts one of them. "Distributed" means the traffic comes from thousands of sources (botnets of hijacked devices, rented servers, or open reflectors on the internet), so blocking one IP does nothing.</p>
<ul>
  <li><strong>You can't out-provision it alone.</strong> In February 2018 GitHub was hit by 1.35 Tbps from a memcached amplification attack, with 126.9 million packets per second. Few companies have a 1 Tbps uplink.</li>
  <li><strong>Small attacks work too.</strong> A few hundred slow connections or a few thousand requests per second to an expensive search endpoint can take down an app that handles normal load fine.</li>
  <li><strong>Downtime is the goal</strong>, sometimes with a ransom note, sometimes as cover for another intrusion.</li>
</ul>

<h2>How it works</h2>
<p>Attacks fall into three classes by which budget they target. Each is stopped at a different layer:</p>
<table>
  <tr><th>Class</th><th>Targets</th><th>Examples</th><th>Measured in</th><th>Stopped at</th></tr>
  <tr><td><strong>Volumetric</strong> (L3/L4)</td><td>link bandwidth</td><td>UDP floods, DNS / NTP / memcached reflection-amplification</td><td>bits per second (Gbps, Tbps)</td><td>anycast network + scrubbing centres, upstream filtering; never at your server</td></tr>
  <tr><td><strong>Protocol</strong> (L3/L4)</td><td>connection state in kernels, firewalls, load balancers</td><td>SYN flood, ACK/fragment floods, connection exhaustion</td><td>packets per second</td><td>edge, SYN cookies, stateless filtering, LB connection limits</td></tr>
  <tr><td><strong>Application</strong> (L7)</td><td>CPU, memory, DB, goroutines, money</td><td>HTTP GET/POST floods, expensive search queries, slowloris, HTTP/2 Rapid Reset, login floods</td><td>requests per second</td><td>CDN cache, WAF / bot rules, <a href="#rate-limiting">rate limiting</a>, server timeouts, cheap rejection in the app</td></tr>
</table>

<figure class="diagram">
<svg viewBox="0 0 780 360" role="img" aria-label="Layered DDoS defense. Botnet and reflectors plus real users send traffic to an anycast edge with many points of presence, which absorbs volumetric floods and scrubs. Then the load balancer handles SYN cookies and connection limits. Then the WAF, rate limits and cache handle L7 floods. Then the app with timeouts, header limits and cheap rejection. The origin accepts traffic only from the edge; a direct path from the attacker to the origin IP is blocked.">
  <defs><marker id="arr-ddos-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box ok" x="10" y="40" width="130" height="50" rx="8"/>
  <text x="75" y="70" text-anchor="middle" class="title">real users</text>
  <rect class="box bad" x="10" y="150" width="130" height="60" rx="8"/>
  <text x="75" y="176" text-anchor="middle" class="title">botnet</text>
  <text x="75" y="194" text-anchor="middle" class="small">+ open reflectors</text>
  <path class="line ok" d="M140 65 L178 100" marker-end="url(#arr-ddos-1)"/>
  <path class="line bad" d="M140 180 L178 155" marker-end="url(#arr-ddos-1)"/>

  <rect class="box accent" x="180" y="40" width="150" height="180" rx="10"/>
  <text x="255" y="64" text-anchor="middle" class="title">anycast edge</text>
  <text x="255" y="86" text-anchor="middle" class="small">same IP in 100s of PoPs,</text>
  <text x="255" y="102" text-anchor="middle" class="small">flood split across them</text>
  <text x="255" y="130" text-anchor="middle" class="small">scrubbing: drop UDP</text>
  <text x="255" y="146" text-anchor="middle" class="small">reflection, bad packets</text>
  <text x="255" y="174" text-anchor="middle" class="small">CDN cache answers</text>
  <text x="255" y="190" text-anchor="middle" class="small">cacheable GETs</text>
  <text x="255" y="246" text-anchor="middle" class="small">stops: volumetric</text>
  <path class="line" d="M330 130 H358" marker-end="url(#arr-ddos-1)"/>

  <rect class="box" x="360" y="70" width="120" height="120" rx="10"/>
  <text x="420" y="94" text-anchor="middle" class="title">load balancer</text>
  <text x="420" y="118" text-anchor="middle" class="small">SYN cookies</text>
  <text x="420" y="136" text-anchor="middle" class="small">conn limits</text>
  <text x="420" y="154" text-anchor="middle" class="small">idle timeouts</text>
  <text x="420" y="246" text-anchor="middle" class="small">stops: protocol</text>
  <path class="line" d="M480 130 H508" marker-end="url(#arr-ddos-1)"/>

  <rect class="box" x="510" y="70" width="120" height="120" rx="10"/>
  <text x="570" y="94" text-anchor="middle" class="title">WAF + limits</text>
  <text x="570" y="118" text-anchor="middle" class="small">bot rules</text>
  <text x="570" y="136" text-anchor="middle" class="small">per-IP / per-key</text>
  <text x="570" y="154" text-anchor="middle" class="small">rate limits</text>
  <text x="570" y="246" text-anchor="middle" class="small">stops: L7 floods</text>
  <path class="line" d="M630 130 H658" marker-end="url(#arr-ddos-1)"/>

  <rect class="box ok" x="660" y="70" width="110" height="120" rx="10"/>
  <text x="715" y="94" text-anchor="middle" class="title">app</text>
  <text x="715" y="118" text-anchor="middle" class="small">timeouts</text>
  <text x="715" y="136" text-anchor="middle" class="small">header limits</text>
  <text x="715" y="154" text-anchor="middle" class="small">cheap 429s</text>
  <text x="725" y="246" text-anchor="middle" class="small">stops: slow</text>
  <text x="725" y="262" text-anchor="middle" class="small">+ costly</text>

  <path class="line bad dashed" d="M75 210 V320 H672 V196" marker-end="url(#arr-ddos-1)"/>
  <rect class="box bad" x="300" y="300" width="250" height="40" rx="8"/>
  <text x="425" y="318" text-anchor="middle" class="small">direct to origin IP: bypasses every layer</text>
  <text x="425" y="333" text-anchor="middle" class="small">→ firewall: accept only edge IP ranges</text>
</svg>
<figcaption>Each layer stops the attack class it is cheapest to stop there. The dashed path is why the origin IP must stay secret and firewalled.</figcaption>
</figure>

<h3>Reflection and amplification: the math</h3>
<p>UDP has no handshake, so an attacker can send a small request to a public server (a reflector) with the <em>victim's</em> IP as the source. The reflector sends its (much bigger) reply to the victim. The <strong>amplification factor</strong> is response bytes ÷ request bytes. US-CERT's advisory TA14-017A lists DNS at 28–54× and NTP at 556.9×; GitHub's 2018 report cites up to 51,000× for memcached on UDP port 11211.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Attacker with 1 Gbps sends small spoofed requests with source IP set to the victim to many open reflectors. Reflectors send replies up to 556.9 times larger to the victim. 1 Gbps times 556.9 is about 557 Gbps in theory, for NTP.">
  <defs><marker id="arr-ddos-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box bad" x="10" y="90" width="150" height="70" rx="8"/>
  <text x="85" y="116" text-anchor="middle" class="title">attacker</text>
  <text x="85" y="136" text-anchor="middle" class="small">1 Gbps of requests</text>
  <text x="85" y="150" text-anchor="middle" class="small">src IP = victim (spoofed)</text>
  <rect class="box" x="300" y="20" width="170" height="44" rx="8"/><text x="385" y="47" text-anchor="middle" class="small">open NTP server</text>
  <rect class="box" x="300" y="103" width="170" height="44" rx="8"/><text x="385" y="130" text-anchor="middle" class="small">open DNS resolver</text>
  <rect class="box" x="300" y="186" width="170" height="44" rx="8"/><text x="385" y="213" text-anchor="middle" class="small">exposed memcached</text>
  <path class="line" d="M160 115 L298 45" marker-end="url(#arr-ddos-2)"/>
  <path class="line" d="M160 125 H298" marker-end="url(#arr-ddos-2)"/>
  <path class="line" d="M160 135 L298 205" marker-end="url(#arr-ddos-2)"/>
  <text x="230" y="112" text-anchor="middle" class="small">small</text>
  <path class="line bad" d="M470 42 L618 112" marker-end="url(#arr-ddos-2)" style="stroke-width: 3"/>
  <path class="line bad" d="M470 125 H618" marker-end="url(#arr-ddos-2)" style="stroke-width: 2"/>
  <path class="line bad" d="M470 208 L618 140" marker-end="url(#arr-ddos-2)" style="stroke-width: 4"/>
  <text x="560" y="64" text-anchor="middle" class="small">×556.9</text>
  <text x="545" y="117" text-anchor="middle" class="small">×28–54</text>
  <text x="560" y="194" text-anchor="middle" class="small">up to ×51,000</text>
  <rect class="box bad" x="620" y="90" width="150" height="70" rx="8"/>
  <text x="695" y="116" text-anchor="middle" class="title">victim</text>
  <text x="695" y="136" text-anchor="middle" class="small">NTP alone: 1 × 556.9</text>
  <text x="695" y="150" text-anchor="middle" class="small">≈ 557 Gbps (theory)</text>
</svg>
<figcaption>The attacker's bandwidth is multiplied by other people's misconfigured servers, and the traffic arrives from thousands of legitimate-looking IPs.</figcaption>
</figure>
<p>No server-side setting helps here: the flood fills your link before any packet reaches your code. Only a network bigger than the attack (anycast CDN, cloud DDoS service) or your upstream provider can drop it. Don't run open resolvers or internet-facing memcached yourself, or you become someone else's amplifier.</p>

<h3>SYN floods and SYN cookies</h3>
<p>A TCP handshake normally stores a half-open entry (SYN received, waiting for ACK) in a backlog queue. A SYN flood sends millions of SYNs from spoofed IPs and never completes them, so the queue fills and real clients can't connect. With <strong>SYN cookies</strong> the server stores nothing: it encodes the connection details into the initial sequence number of its SYN-ACK, and rebuilds the entry only when a valid ACK comes back. Linux enables them through <code>net.ipv4.tcp_syncookies</code> and uses them when the backlog overflows. Cloud load balancers and CDNs terminate TCP for you and handle this at their scale.</p>

<h3>Application-layer floods and slow attacks</h3>
<ul>
  <li><strong>Request floods</strong> look like real traffic: valid TLS, valid HTTP, real browsers in a botnet. Cheap requests are absorbed by the CDN cache; expensive ones (search, report export, login with bcrypt, cart pricing) need per-client limits and caching.</li>
  <li><strong>Slowloris</strong> opens many connections and sends request headers one line at a time, never finishing. A server that waits forever runs out of connection slots with almost no bandwidth used. The defense is a deadline on reading the headers.</li>
  <li><strong>HTTP/2 Rapid Reset</strong> (CVE-2023-44487, disclosed October 2023): the client opens a stream and immediately cancels it with <code>RST_STREAM</code>, over and over. The stream limit never fills, but the server keeps starting work for each request. Cloudflare saw a peak above 201 million requests per second from about 20,000 machines. Go's fix (Go 1.21.3 / 1.20.10 and <code>golang.org/x/net</code> v0.17.0) caps running handler goroutines per connection at the concurrent-stream limit (default 250) and closes connections whose queue grows too large. Staying on a patched Go version is part of DDoS defense (<a href="#http-2-http-3">HTTP/2 &amp; HTTP/3</a>).</li>
</ul>

<figure class="diagram">
<svg viewBox="0 0 780 270" role="img" aria-label="Chart of server connection slots held by 200 slowloris connections, with a cap of 100 slots, over 6 seconds. Without ReadHeaderTimeout the line stays at 100 slots, and a normal request fails. With ReadHeaderTimeout of 2 seconds, the first 100 are cut at 2 seconds, the next 100 take the slots, they are cut at 4 seconds, slots drop to 0 and the normal request at 5 seconds gets 200 OK.">
  <defs><marker id="arr-ddos-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M80 220 H700" marker-end="url(#arr-ddos-3)"/>
  <path class="line" d="M80 220 V30" marker-end="url(#arr-ddos-3)"/>
  <text x="70" y="64" text-anchor="end" class="small">100</text>
  <text x="70" y="224" text-anchor="end" class="small">0</text>
  <text x="40" y="140" text-anchor="middle" class="small">slots</text>
  <text x="80" y="240" text-anchor="middle" class="small">0 s</text>
  <text x="180" y="240" text-anchor="middle" class="small">1 s</text>
  <text x="280" y="240" text-anchor="middle" class="small">2 s</text>
  <text x="380" y="240" text-anchor="middle" class="small">3 s</text>
  <text x="480" y="240" text-anchor="middle" class="small">4 s</text>
  <text x="580" y="240" text-anchor="middle" class="small">5 s</text>
  <text x="680" y="240" text-anchor="middle" class="small">6 s</text>
  <path class="line dashed" d="M80 60 H690" style="stroke: var(--line)"/>
  <path class="line bad" d="M80 220 V56 H690" style="stroke-width: 2.5"/>
  <path class="line ok" d="M80 220 V64 H480 V220 H690" style="stroke-width: 2.5"/>
  <path class="line ok dashed" d="M280 64 V130"/>
  <text x="600" y="48" text-anchor="middle" class="small">no timeout: full forever, user times out</text>
  <text x="290" y="120" class="small">2 s: first 100 cut,</text>
  <text x="290" y="136" class="small">next 100 take the slots</text>
  <text x="490" y="120" class="small">4 s: second wave cut</text>
  <text x="590" y="205" text-anchor="middle" class="small">ReadHeaderTimeout 2 s: 0 held</text>
  <circle class="box ok" cx="580" cy="220" r="6"/>
  <text x="580" y="258" text-anchor="middle" class="small">normal request: 200 OK</text>
</svg>
<figcaption>Measured in the Go example below (held slots sampled at 1, 3 and 5 s): 200 slow connections against a server capped at 100 connections.</figcaption>
</figure>

<h3>Hide the origin</h3>
<p>Edge protection only works if attackers can't skip it. Origins leak through old DNS records from before the CDN, mail servers on the same IP, subdomains not behind the CDN (<code>dev.</code>, <code>origin.</code>), TLS certificate scans, and the app itself fetching attacker-supplied URLs. Firewall the origin to accept only the provider's published IP ranges (or use an outbound tunnel or authenticated origin pulls), and move to new IPs once you put a CDN in front.</p>

<h3>Autoscaling is not DDoS protection</h3>
<p><a href="#autoscaling">Autoscaling</a> turns an availability attack into a billing attack: the flood scales you to the maximum instance count, the database behind it still saturates, and the invoice arrives at the end of the month. Set maximum replicas, put limits and caches in front, and keep budget alerts (<a href="#cost-optimization">Cost Optimization</a>). Serverless and pay-per-request services have the same trap.</p>

<table>
  <tr><th>Defense</th><th>Stops</th><th>Doesn't stop</th><th>Cost / effort</th></tr>
  <tr><td>Anycast CDN / cloud DDoS service</td><td>volumetric, protocol, cacheable L7</td><td>uncached expensive requests, direct-to-origin traffic</td><td>basic tiers are often included (e.g. AWS Shield Standard); advanced tiers cost a lot</td></tr>
  <tr><td>SYN cookies, LB connection limits</td><td>SYN floods, connection exhaustion</td><td>completed connections, L7 floods</td><td>a kernel setting / LB default</td></tr>
  <tr><td>WAF + bot rules</td><td>known bad clients, obvious floods</td><td>well-distributed realistic traffic</td><td>tuning, see <a href="#waf">WAF</a></td></tr>
  <tr><td><a href="#rate-limiting">Rate limits</a> (per IP, per key, per endpoint)</td><td>single-source and expensive-endpoint floods</td><td>huge botnets with few requests per IP</td><td>low; needs shared state at scale</td></tr>
  <tr><td>Server <a href="#timeouts">timeouts</a> + header limits</td><td>slowloris, slow bodies, idle hogs</td><td>fast floods</td><td>a few lines of config</td></tr>
  <tr><td>Caching + graceful degradation</td><td>read-heavy floods</td><td>write endpoints</td><td>design work (<a href="#cdn">CDN</a>, <a href="#edge-caching">edge caching</a>)</td></tr>
</table>

<h2>Example</h2>
<p><strong>1. Slowloris against a local server.</strong> 200 attacker connections send half a request and then one header line per second, forever. <code>netutil.LimitListener(ln, 100)</code> stands in for a real resource budget (file-descriptor limit, proxy worker connections). Everything targets <code>127.0.0.1</code>.</p>
<pre><code>const (
	slowConns = 200 // attacker connections
	maxConns  = 100 // stands in for the server's fd / worker budget
)

func run(hardened bool) {
	var open, cut atomic.Int64 // attackers never hang up, so every close is the server's
	srv := &amp;http.Server{
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			fmt.Fprintln(w, "hello")
		}),
		// ConnState: … counts open connections and server-side closes (elided)
	}
	if hardened {
		srv.ReadHeaderTimeout = 2 * time.Second // whole header must arrive in 2 s
		srv.ReadTimeout = 10 * time.Second
		srv.WriteTimeout = 10 * time.Second
		srv.IdleTimeout = 60 * time.Second
		srv.MaxHeaderBytes = 16 &lt;&lt; 10
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		panic(err)
	}
	go srv.Serve(netutil.LimitListener(ln, maxConns))
	defer srv.Close()
	addr := ln.Addr().String()

	// The attacker: open connections, send half a request, then one
	// header line every second so the request never completes.
	start := time.Now()
	stop := make(chan struct{})
	defer close(stop)
	for range slowConns {
		go func() {
			c, err := net.Dial("tcp", addr)
			if err != nil {
				return
			}
			defer c.Close()
			fmt.Fprintf(c, "GET / HTTP/1.1&#92;r&#92;nHost: %s&#92;r&#92;n", addr)
			for i := 0; ; i++ {
				select {
				case &lt;-stop:
					return
				case &lt;-time.After(time.Second):
					if _, err := fmt.Fprintf(c, "X-Pad-%d: a&#92;r&#92;n", i); err != nil {
						return
					}
				}
			}
		}()
	}

	// … print open.Load() at t=1s, 3s, 5s and cut.Load() (elided)

	// A real user with a 3 s patience budget.
	client := &amp;http.Client{Timeout: 3 * time.Second}
	reqStart := time.Now()
	resp, err := client.Get("http://" + addr + "/")
	if err != nil {
		fmt.Printf("  normal request: FAILED after %.1fs (%v)&#92;n", time.Since(reqStart).Seconds(), err)
		return
	}
	resp.Body.Close()
	fmt.Printf("  normal request: %s in %.1fs&#92;n", resp.Status, time.Since(reqStart).Seconds())
}</code></pre>
<pre><code>$ go run ./cmd/slowloris
hardened=false
  held connections: t=1s:100 t=3s:100 t=5s:100  (closed by server: 0)
  normal request: FAILED after 3.0s (Get "http://127.0.0.1:…/": context deadline exceeded (Client.Timeout …))
hardened=true
  held connections: t=1s:100 t=3s:100 t=5s:0  (closed by server: 200)
  normal request: 200 OK in 0.0s</code></pre>
<p>From one laptop run (only the random port is elided). Without timeouts, 100 attackers hold every slot forever and a real user's request times out, while the attack uses almost no bandwidth. With <code>ReadHeaderTimeout: 2s</code>, the server cuts each attacker once its header deadline passes: all 200 are closed by 5 s, and the real user gets <code>200 OK</code>. Without the 100-connection cap, Go itself kept serving (a goroutine per connection) but held all 200 sockets open forever; on a real box that ends at the file-descriptor limit or in your proxy's connection table. <code>ReadHeaderTimeout</code> is a total deadline for the headers, so trickling a byte at a time doesn't extend it.</p>
<p><code>MaxHeaderBytes</code> caps header size (default 1 MB). With 16 KB set, a 64 KB header is rejected before any handler runs (an <code>Example</code> test with pinned output):</p>
<pre><code>1 KB header -&gt; 200 OK
64 KB header -&gt; 431 Request Header Fields Too Large</code></pre>

<p><strong>2. Per-IP limits on an expensive endpoint</strong> with <code>golang.org/x/time/rate</code>. This is the minimum; the <a href="#rate-limiting">Rate Limiting</a> page covers algorithms, eviction and shared counters.</p>
<pre><code>func (p *PerIP) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// RemoteAddr is the TCP peer. Behind a proxy or CDN use the client IP
		// it sets, and only trust that header from your own proxy.
		ip, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil {
			ip = r.RemoteAddr
		}
		p.mu.Lock()
		l, ok := p.ips[ip]
		if !ok {
			l = rate.NewLimiter(p.rate, p.burst)
			p.ips[ip] = l
		}
		p.mu.Unlock()
		if !l.Allow() {
			w.Header().Set("Retry-After", "1")
			http.Error(w, "slow down", http.StatusTooManyRequests)
			return
		}
		next.ServeHTTP(w, r)
	})
}</code></pre>
<pre><code>func Example_perIP() {
	search := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "results") // imagine an expensive query here
	})
	h := NewPerIP(2, 5).Wrap(search) // 2 req/s steady, burst of 5

	hit := func(ip string, n int) {
		var codes []string
		for range n {
			req := httptest.NewRequest("GET", "/search?q=shoes", nil)
			req.RemoteAddr = ip + ":40000"
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, req)
			codes = append(codes, fmt.Sprint(rec.Code))
		}
		fmt.Printf("%-12s %s&#92;n", ip, strings.Join(codes, " "))
	}
	hit("203.0.113.7", 10) // a bot hammering search
	hit("198.51.100.4", 3) // a normal user, same moment
}</code></pre>
<pre><code>203.0.113.7  200 200 200 200 200 429 429 429 429 429
198.51.100.4 200 200 200</code></pre>
<p>The bot gets its burst of 5, then cheap 429s that never touch the search backend; the normal user at the same moment is unaffected. A 20,000-node botnet sending 1 request per second per IP would pass this limiter untouched, which is why per-IP limits sit behind an edge that sees the aggregate.</p>

<p><strong>Hypothetical scenario.</strong> A ticket shop's <code>/search</code> costs ~40 ms of database time per call; the DB handles ~2,000 searches per second. On sale day a botnet of 5,000 IPs sends 2 searches per second each: 10,000 rps of uncached, valid-looking requests. The CDN passes them (they're unique queries), autoscaling adds 30 app pods in 5 minutes, and the database melts anyway, because the bottleneck is behind the pods. What works: cache search results for 30 s at the edge keyed on normalised query, a per-IP limit of 1 search/s with burst 5, a challenge for clients without cookies, and a cap on DB concurrency so excess requests fail fast with 503 instead of queueing. The DB stays under 2,000 qps and real buyers get through.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Exposed origin IP.</strong> The most common way edge protection fails. Old DNS history, a mail server, an unproxied subdomain: the attacker hits the origin directly. Firewall the origin to edge ranges only.</li>
  <li><strong>No server timeouts.</strong> Go's <code>http.Server</code> has no read or idle timeouts unless you set them, and <code>http.ListenAndServe</code> gives you exactly that. Always set <code>ReadHeaderTimeout</code>, <code>ReadTimeout</code> or per-handler body deadlines, <code>WriteTimeout</code> and <code>IdleTimeout</code> (<a href="#timeouts">Timeouts</a>).</li>
  <li><strong>Expensive endpoints without limits.</strong> Login (bcrypt), search, exports, PDF rendering, GraphQL queries: 1% of the requests can be 99% of the cost. Limit and cache by cost, not by request count.</li>
  <li><strong>Relying on autoscaling.</strong> It moves the bottleneck to the database and the bill to finance. Set max replicas and budget alerts.</li>
  <li><strong>Per-IP limits only.</strong> Big botnets spread so thin that each IP looks normal, while NAT and mobile carriers put thousands of real users behind one IP. Combine per-IP, per-account and global limits, and let the edge judge reputation.</li>
  <li><strong>No plan until it happens.</strong> Know in advance who to call at your provider, how to turn on stricter modes (challenge pages, "under attack" modes), which endpoints you can switch off, and what dashboards show attack traffic (<a href="#production-incidents">Production Incidents</a>).</li>
  <li><strong>Unpatched protocol stacks.</strong> Rapid Reset affected many HTTP/2 implementations at once. Keep Go, proxies and load balancers current.</li>
</ul>

<div class="callout warn"><strong>Never test DDoS defenses against someone else's infrastructure</strong>, including your own production behind a provider, without written permission from the provider. Load tests look exactly like attacks. Test locally, as here, or through your provider's approved process.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Volumetric floods need a bigger network (anycast + scrubbing); protocol floods need stateless handling (SYN cookies); L7 floods need caches, limits and timeouts.</li>
  <li>Amplification multiplies attacker bandwidth by 28× to tens of thousands of times; no server setting stops that.</li>
  <li>Set <code>ReadHeaderTimeout</code> and friends: one line beat 200 slowloris connections here.</li>
  <li>Hide and firewall the origin, cap autoscaling, and limit expensive endpoints by cost.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#rate-limiting">Rate Limiting</a> · <a href="#cdn">CDN</a> · <a href="#waf">WAF</a> · <a href="#timeouts">Timeouts</a> · <a href="#autoscaling">Autoscaling</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;
CONTENT["cors"] = `
<p class="tldr"><strong>TL;DR</strong>: Browsers let a page <em>send</em> requests almost anywhere, but by default they will not let its JavaScript <em>read</em> a response from another origin. CORS is how a server says "this other origin may read my responses" using <code>Access-Control-Allow-*</code> headers. Think of a receptionist who passes your letter to anyone, but only hands the reply back to people on the visitor list. CORS loosens the browser's rule; it never protects your server.</p>

<h2>The problem it solves</h2>
<p>You are logged in to your bank in one tab and open a random blog in another. The blog's JavaScript can call <code>fetch("https://bank.example/api/accounts")</code>, and the browser attaches your bank cookies to it. If the blog could also read the answer, every site you visit could read your email, your bank balance and your company wiki. The <strong>same-origin policy</strong> (SOP) stops that: scripts may only read responses from their own origin.</p>
<p>An <strong>origin</strong> is the triple <em>scheme + host + port</em> (RFC 6454). Paths do not matter. Compared with <code>https://app.example.com</code>:</p>
<ul>
  <li><code>https://app.example.com/other/page</code>: same origin.</li>
  <li><code>http://app.example.com</code>: different (scheme).</li>
  <li><code>https://api.example.com</code>: different (host), even though it is the same <em>site</em>.</li>
  <li><code>https://app.example.com:8443</code>: different (port).</li>
</ul>
<p>Modern apps break this rule on purpose: a single-page app on <code>app.example.com</code> calls an API on <code>api.example.com</code>, or a partner's dashboard calls your public API. CORS (part of the WHATWG Fetch standard) is the opt-in: the server lists who may read, the browser enforces it. Note the split of duties. <strong>The browser is the one doing the blocking.</strong> curl, a Go client, or an attacker's script on their own server ignore CORS completely.</p>

<h2>How it works</h2>
<p>Every cross-origin <code>fetch()</code> or <code>XMLHttpRequest</code> carries an <code>Origin</code> header that the page cannot fake. The browser then sorts the request into one of two kinds:</p>
<ul>
  <li><strong>Simple request</strong>: method <code>GET</code>, <code>HEAD</code> or <code>POST</code>; only CORS-safelisted headers (<code>Accept</code>, <code>Accept-Language</code>, <code>Content-Language</code>, <code>Content-Type</code>, plus a simple <code>Range</code>); and a <code>Content-Type</code> of <code>application/x-www-form-urlencoded</code>, <code>multipart/form-data</code> or <code>text/plain</code>. These are requests an HTML form could already send before CORS existed, so the browser sends them straight away and checks the response afterwards.</li>
  <li><strong>Preflighted request</strong>: anything else, for example <code>PUT</code>/<code>DELETE</code>, an <code>Authorization</code> header, or <code>Content-Type: application/json</code>. The browser first sends an <code>OPTIONS</code> request asking for permission, and only sends the real request if the answer allows the origin, method and headers.</li>
</ul>
<figure class="diagram">
<svg viewBox="0 0 780 450" role="img" aria-label="Sequence diagram. Simple request: browser sends GET with Origin header, server answers with Access-Control-Allow-Origin, browser lets JS read. Preflighted request: browser sends OPTIONS with Access-Control-Request-Method and Headers, server answers 204 with Allow headers and Max-Age, then the browser sends the real DELETE and gets the response.">
  <defs><marker id="arr-cors-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="50" y="14" width="220" height="44" rx="8"/>
  <text x="160" y="33" text-anchor="middle" class="title">browser</text>
  <text x="160" y="50" text-anchor="middle" class="small">page: https://app.example.com</text>
  <rect class="box accent" x="510" y="14" width="220" height="44" rx="8"/>
  <text x="620" y="33" text-anchor="middle" class="title">server</text>
  <text x="620" y="50" text-anchor="middle" class="small">https://api.example.com</text>
  <path d="M160 58 V440" style="stroke: var(--line)"/>
  <path d="M620 58 V440" style="stroke: var(--line)"/>
  <text x="390" y="88" text-anchor="middle" class="title">1. simple request</text>
  <text x="390" y="112" text-anchor="middle">GET /me + Origin: https://app.example.com</text>
  <path class="line" d="M162 122 H616" marker-end="url(#arr-cors-1)"/>
  <text x="390" y="150" text-anchor="middle">200 + Access-Control-Allow-Origin: https://app.example.com</text>
  <path class="line ok" d="M618 160 H164" marker-end="url(#arr-cors-1)"/>
  <text x="390" y="180" text-anchor="middle" class="small">browser compares ACAO with the page origin, then hands the body to JS</text>
  <text x="390" y="218" text-anchor="middle" class="title">2. preflighted request (DELETE + Authorization)</text>
  <text x="390" y="244" text-anchor="middle">OPTIONS /items?id=7</text>
  <path class="line accent dashed" d="M162 254 H616" marker-end="url(#arr-cors-1)"/>
  <text x="390" y="272" text-anchor="middle" class="small">Origin, Request-Method: DELETE, Request-Headers: authorization</text>
  <text x="390" y="300" text-anchor="middle">204 No Content</text>
  <path class="line accent dashed" d="M618 310 H164" marker-end="url(#arr-cors-1)"/>
  <text x="390" y="328" text-anchor="middle" class="small">Allow-Origin, Allow-Methods, Allow-Headers, Max-Age: 7200</text>
  <text x="390" y="358" text-anchor="middle">DELETE /items?id=7 + Authorization: Bearer ...</text>
  <path class="line" d="M162 368 H616" marker-end="url(#arr-cors-1)"/>
  <text x="390" y="396" text-anchor="middle">200 + Access-Control-Allow-Origin: https://app.example.com</text>
  <path class="line ok" d="M618 406 H164" marker-end="url(#arr-cors-1)"/>
  <text x="390" y="428" text-anchor="middle" class="small">cached for Max-Age: the next DELETE skips OPTIONS</text>
</svg>
<figcaption>Simple requests go out at once and are checked on the way back. Everything else asks first with an OPTIONS preflight (dashed).</figcaption>
</figure>

<p><strong>Credentials.</strong> By default a cross-origin <code>fetch</code> sends no cookies. With <code>credentials: "include"</code> (or <code>xhr.withCredentials = true</code>) it does, and then the rules get strict: the response must name the exact origin in <code>Access-Control-Allow-Origin</code> (the wildcard <code>*</code> is rejected) and must include <code>Access-Control-Allow-Credentials: true</code>. With credentials, <code>*</code> in <code>Allow-Headers</code>, <code>Allow-Methods</code> and <code>Expose-Headers</code> is treated as a literal header name, not a wildcard. Even without credentials, <code>*</code> in <code>Allow-Headers</code> does not cover <code>Authorization</code>: you must list it.</p>
<p><strong>Caching and <code>Vary</code>.</strong> Two caches matter. The browser caches preflight results per origin and URL for <code>Access-Control-Max-Age</code> seconds, but caps it: Chromium at 7200 s (2 hours) since v76, Firefox at 86400 s (24 hours); the default without the header is 5 seconds. Second, if your response header depends on the request's <code>Origin</code>, any CDN or shared cache must know that, or it will serve <code>app.example.com</code>'s grant to a page from <code>partner.example</code> (which then fails), or the reverse. Send <code>Vary: Origin</code> on every response that might carry a CORS header, including the ones where you decided not to grant.</p>

<figure class="diagram">
<svg viewBox="0 0 780 510" role="img" aria-label="Decision flow in the browser. Is it a simple request? Yes: send with Origin header. No: send preflight; if the preflight does not grant origin, method and headers, the real request is never sent. Otherwise the server runs the handler, then the browser checks Access-Control-Allow-Origin: match lets JS read the body, no match gives a TypeError but the side effects already happened.">
  <defs><marker id="arr-cors-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="250" y="14" width="280" height="42" rx="8"/>
  <text x="390" y="40" text-anchor="middle">JS calls fetch() on another origin</text>
  <path class="line" d="M390 56 V84" marker-end="url(#arr-cors-2)"/>
  <rect class="box" x="220" y="86" width="340" height="56" rx="8"/>
  <text x="390" y="108" text-anchor="middle" class="title">simple request?</text>
  <text x="390" y="128" text-anchor="middle" class="small">GET/HEAD/POST, safelisted headers and Content-Type</text>
  <path class="line" d="M220 114 H160 V178" marker-end="url(#arr-cors-2)"/>
  <text x="196" y="106" text-anchor="middle" class="small">yes</text>
  <path class="line" d="M560 114 H620 V178" marker-end="url(#arr-cors-2)"/>
  <text x="584" y="106" text-anchor="middle" class="small">no</text>
  <rect class="box" x="30" y="180" width="260" height="46" rx="8"/>
  <text x="160" y="208" text-anchor="middle">send request with Origin</text>
  <rect class="box" x="490" y="180" width="260" height="46" rx="8"/>
  <text x="620" y="208" text-anchor="middle">send OPTIONS preflight</text>
  <path class="line" d="M620 226 V264" marker-end="url(#arr-cors-2)"/>
  <rect class="box" x="490" y="266" width="260" height="56" rx="8"/>
  <text x="620" y="290" text-anchor="middle">grants this origin,</text>
  <text x="620" y="308" text-anchor="middle">method and headers?</text>
  <path class="line bad" d="M620 322 V358" marker-end="url(#arr-cors-2)"/>
  <text x="634" y="344" class="small">no</text>
  <rect class="box bad" x="490" y="360" width="260" height="56" rx="8"/>
  <text x="620" y="384" text-anchor="middle">blocked: the real request</text>
  <text x="620" y="402" text-anchor="middle">is never sent</text>
  <path class="line" d="M490 294 H292" marker-end="url(#arr-cors-2)"/>
  <text x="390" y="286" text-anchor="middle" class="small">yes</text>
  <path class="line" d="M160 226 V264" marker-end="url(#arr-cors-2)"/>
  <rect class="box" x="30" y="266" width="260" height="56" rx="8"/>
  <text x="160" y="290" text-anchor="middle">server runs the handler</text>
  <text x="160" y="308" text-anchor="middle" class="small">side effects happen here</text>
  <path class="line" d="M160 322 V358" marker-end="url(#arr-cors-2)"/>
  <rect class="box" x="30" y="360" width="260" height="56" rx="8"/>
  <text x="160" y="384" text-anchor="middle">ACAO matches the origin?</text>
  <text x="160" y="402" text-anchor="middle" class="small">plus ACAC: true if credentials</text>
  <path class="line ok" d="M90 416 V452" marker-end="url(#arr-cors-2)"/>
  <text x="78" y="438" text-anchor="end" class="small">yes</text>
  <path class="line bad" d="M270 416 V452" marker-end="url(#arr-cors-2)"/>
  <text x="282" y="438" class="small">no</text>
  <rect class="box ok" x="10" y="454" width="160" height="44" rx="8"/>
  <text x="90" y="481" text-anchor="middle">JS reads the body</text>
  <rect class="box bad" x="190" y="454" width="230" height="44" rx="8"/>
  <text x="305" y="481" text-anchor="middle">TypeError, body hidden</text>
  <rect class="box muted" x="450" y="440" width="300" height="58" rx="8"/>
  <text x="600" y="463" text-anchor="middle" class="small">a "simple" request from any origin</text>
  <text x="600" y="481" text-anchor="middle" class="small">always reaches your handler</text>
</svg>
<figcaption>What the browser decides. CORS can stop JavaScript from <em>reading</em>; for simple requests it never stops the request from <em>arriving</em>.</figcaption>
</figure>

<p>The server-side headers, in one place:</p>
<table>
  <tr><th>Header</th><th>Sent on</th><th>Meaning</th><th>Common mistake</th></tr>
  <tr><td><code>Access-Control-Allow-Origin</code></td><td>preflight and actual</td><td>The one origin allowed to read, or <code>*</code> for anyone (no credentials)</td><td>Echoing the request's <code>Origin</code> back unchecked; listing several origins in one header (only one value is allowed)</td></tr>
  <tr><td><code>Access-Control-Allow-Credentials</code></td><td>preflight and actual</td><td><code>true</code> lets credentialed requests read the response</td><td>Combining with a reflected origin: any site reads user data</td></tr>
  <tr><td><code>Access-Control-Allow-Methods</code></td><td>preflight</td><td>Methods allowed beyond the simple ones</td><td>Forgetting it, so every <code>PUT</code>/<code>DELETE</code> fails in the browser only</td></tr>
  <tr><td><code>Access-Control-Allow-Headers</code></td><td>preflight</td><td>Request headers the page may set</td><td>Assuming <code>*</code> covers <code>Authorization</code> (it does not)</td></tr>
  <tr><td><code>Access-Control-Max-Age</code></td><td>preflight</td><td>Seconds to cache this preflight</td><td>Setting 86400 and expecting Chrome to honour it (capped at 7200)</td></tr>
  <tr><td><code>Access-Control-Expose-Headers</code></td><td>actual</td><td>Extra response headers JS may read (beyond a small safelist like <code>Content-Type</code>)</td><td>Wondering why <code>X-Request-Id</code> or <code>Link</code> is <code>null</code> in JS</td></tr>
  <tr><td><code>Vary: Origin</code></td><td>every response</td><td>Tells caches the response depends on <code>Origin</code></td><td>Missing it behind a CDN: one origin's grant served to another</td></tr>
</table>
<p>Two extra cases to know. <strong>The <code>null</code> origin</strong>: sandboxed iframes, <code>file:</code> pages and some redirects send <code>Origin: null</code>. An attacker can produce it on purpose with a sandboxed iframe, so never put <code>"null"</code> on an allowlist. <strong>Local network requests</strong>: Chrome's Private Network Access plan (CORS-style preflights before a public site may call a device on your LAN or <code>localhost</code>) was put on hold; Chrome now uses a user permission prompt called Local Network Access instead, launched in Chrome 142.</p>

<h2>Example</h2>
<p>An allowlist middleware with exact string matching. It answers preflights itself, adds <code>Vary</code> every time, and only grants origins on the list:</p>
<pre><code>// Policy is an exact-match allowlist. Origins are "scheme://host[:port]".
type Policy struct {
	Origins     map[string]bool
	Methods     string // e.g. "GET, POST, DELETE"
	Headers     string // e.g. "Content-Type, Authorization"
	MaxAge      int    // seconds; browsers cap it (Chromium 7200, Firefox 86400)
	Credentials bool
}

func (p Policy) Handler(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		// The answer depends on Origin, so caches must key on it.
		h.Add("Vary", "Origin")
		origin := r.Header.Get("Origin")
		allowed := origin != "" &amp;&amp; p.Origins[origin] // exact match; "null" is never listed

		if r.Method == http.MethodOptions &amp;&amp; r.Header.Get("Access-Control-Request-Method") != "" {
			h.Add("Vary", "Access-Control-Request-Method")
			h.Add("Vary", "Access-Control-Request-Headers")
			if allowed {
				h.Set("Access-Control-Allow-Origin", origin)
				h.Set("Access-Control-Allow-Methods", p.Methods)
				h.Set("Access-Control-Allow-Headers", p.Headers)
				h.Set("Access-Control-Max-Age", strconv.Itoa(p.MaxAge))
				if p.Credentials {
					h.Set("Access-Control-Allow-Credentials", "true")
				}
			}
			// A preflight never reaches the real handler.
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if allowed {
			h.Set("Access-Control-Allow-Origin", origin)
			if p.Credentials {
				h.Set("Access-Control-Allow-Credentials", "true")
			}
		}
		next.ServeHTTP(w, r) // runs for disallowed origins too: CORS only hides the response
	})
}</code></pre>
<p>A preflight from the app and one from an attacker. Both get a 204 (a preflight is not an error), but only the listed origin gets permission headers, so the browser blocks the attacker's real request before it is sent:</p>
<pre><code>func Example_preflight() {
	h := policy.Handler(api)
	send(h, "OPTIONS", "https://app.example.com",
		"Access-Control-Request-Method", "DELETE",
		"Access-Control-Request-Headers", "authorization")
	send(h, "OPTIONS", "https://evil.example",
		"Access-Control-Request-Method", "DELETE")
	// Output:
	// OPTIONS from https://app.example.com -&gt; 204, handler ran: false
	//   Access-Control-Allow-Origin: https://app.example.com
	//   Access-Control-Allow-Credentials: true
	//   Access-Control-Allow-Methods: GET, POST, DELETE
	//   Access-Control-Allow-Headers: Content-Type, Authorization
	//   Access-Control-Max-Age: 7200
	//   Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers
	// OPTIONS from https://evil.example -&gt; 204, handler ran: false
	//   Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers
}</code></pre>
<p>Actual requests. Look at <code>handler ran: true</code> for the attacker and for <code>null</code>: the server did the work, and only the missing <code>Access-Control-Allow-Origin</code> stops a browser from showing the result to the page.</p>
<pre><code>func Example_actualRequest() {
	h := policy.Handler(api)
	send(h, "GET", "https://app.example.com")
	send(h, "GET", "https://evil.example")
	send(h, "GET", "null")
	// Output:
	// GET from https://app.example.com -&gt; 200, handler ran: true
	//   Access-Control-Allow-Origin: https://app.example.com
	//   Access-Control-Allow-Credentials: true
	//   Vary: Origin
	// GET from https://evil.example -&gt; 200, handler ran: true
	//   Vary: Origin
	// GET from null -&gt; 200, handler ran: true
	//   Vary: Origin
}</code></pre>
<p>Two vulnerable patterns that show up in real code, and the attacks on them:</p>
<pre><code>// ReflectAny is the vulnerable pattern: echo whatever Origin arrives, with credentials.
func ReflectAny(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if o := r.Header.Get("Origin"); o != "" {
			w.Header().Set("Access-Control-Allow-Origin", o)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
		}
		next.ServeHTTP(w, r)
	})
}

// SuffixAllowed is the vulnerable "allow our domain" check.
func SuffixAllowed(origin string) bool {
	return strings.HasSuffix(origin, "example.com")
}</code></pre>
<pre><code>func Example_reflectAnyOrigin() {
	// Vulnerable: evil.example gets permission to read alice's data with her cookies.
	send(ReflectAny(api), "GET", "https://evil.example")
	// Fixed: same request, no grant, the browser hides the body from evil.example.
	send(policy.Handler(api), "GET", "https://evil.example")
	// Output:
	// GET from https://evil.example -&gt; 200, handler ran: true
	//   Access-Control-Allow-Origin: https://evil.example
	//   Access-Control-Allow-Credentials: true
	//   (no Vary header)
	// GET from https://evil.example -&gt; 200, handler ran: true
	//   Vary: Origin
}

func Example_suffixCheck() {
	for _, o := range []string{
		"https://app.example.com",
		"https://evil-example.com",      // anyone can register this
		"https://example.com.evil.test", // fools Contains, not HasSuffix
	} {
		fmt.Printf("%-30s suffix: %-5v exact: %v&#92;n", o, SuffixAllowed(o), policy.Origins[o])
	}
	// Output:
	// https://app.example.com        suffix: true  exact: true
	// https://evil-example.com       suffix: true  exact: false
	// https://example.com.evil.test  suffix: false exact: false
}</code></pre>
<p>The reflecting middleware hands <code>evil.example</code> a credentialed grant (and forgets <code>Vary</code>); the allowlist gives nothing. The suffix check accepts <code>https://evil-example.com</code>, a domain anyone can register. All four <code>Example</code> tests pass with <code>go test</code> on Go 1.27.1; the outputs are pinned.</p>
<p><strong>The same thing in a real browser.</strong> A small Go program serves an identical page on two ports (<code>:8711</code> is on the allowlist, <code>:8712</code> is not) and the API on <code>:8713</code>. The page runs:</p>
<pre><code>fetch("http://127.0.0.1:8713/me", {method: "POST",
  headers: {"Content-Type": new URLSearchParams(location.search).get("ct")},
  body: "{}"})
  .then(r =&gt; r.text()).then(t =&gt; out.textContent = "read: " + t)
  .catch(e =&gt; out.textContent = "blocked: " + e);</code></pre>
<pre><code># go run ./cmd/browserdemo: pages on :8711 (allowed) and :8712 (not allowed),
# API on :8713 with the Policy above. Headless Chrome 158, laptop run, trimmed.
$ chrome --headless=new --dump-dom 'http://127.0.0.1:8711/?ct=application/json'
&lt;pre id="out"&gt;read: {"email":"alice@example.com"}

$ chrome --headless=new --dump-dom 'http://127.0.0.1:8712/?ct=application/json'
&lt;pre id="out"&gt;blocked: TypeError: Failed to fetch
CONSOLE: "Access to fetch at 'http://127.0.0.1:8713/me' from origin 'http://127.0.0.1:8712'
  has been blocked by CORS policy: Response to preflight request doesn't pass access
  control check: No 'Access-Control-Allow-Origin' header is present on the requested resource."

$ chrome --headless=new --dump-dom 'http://127.0.0.1:8712/?ct=text/plain'
&lt;pre id="out"&gt;blocked: TypeError: Failed to fetch
CONSOLE: "Access to fetch at 'http://127.0.0.1:8713/me' from origin 'http://127.0.0.1:8712'
  has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present
  on the requested resource."

# the API's own log for those three page loads
api: OPTIONS /me Origin=http://127.0.0.1:8711
api: POST /me Origin=http://127.0.0.1:8711
api: OPTIONS /me Origin=http://127.0.0.1:8712
api: POST /me Origin=http://127.0.0.1:8712</code></pre>
<p>The JSON request from the unlisted origin was stopped at the preflight, so the API never saw the <code>POST</code>. The <code>text/plain</code> request is "simple": the browser sent it, the API handled it (last log line), and only the reading was blocked. If that endpoint changed data, the change happened. That is <a href="#csrf">CSRF</a>, and CORS does nothing about it.</p>
<p><strong>Real-world scenario (hypothetical).</strong> An API serves 3 front-ends and allows them with "reflect the Origin if it ends with <code>example.com</code>", plus <code>Allow-Credentials: true</code>. A researcher registers <code>notexample.com</code> and shows that a page there can read <code>/api/me</code> for any logged-in visitor: name, email, API keys. Fix: an exact allowlist of 3 strings loaded from config, <code>Vary: Origin</code>, and moving API keys out of a cookie-authenticated endpoint. As a bonus, the app's <code>Max-Age</code> goes from 0 to 7200, which removes one preflight per API call: on a page that makes 20 JSON calls, that is 20 fewer round trips on every load after the first.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Reflecting any <code>Origin</code> with credentials.</strong> It is the most common CORS bug, usually added to "make the error go away". It turns off the same-origin policy for your API, for every site on the internet. Use an exact allowlist.</li>
  <li><strong>Loose matching.</strong> <code>HasSuffix(origin, "example.com")</code> matches <code>evil-example.com</code>; <code>Contains</code> matches <code>example.com.evil.test</code>; an unanchored regex with an unescaped dot matches <code>exampleXcom</code>. Compare whole strings, or parse the origin and compare scheme and host exactly.</li>
  <li><strong>Allowing <code>null</code>.</strong> It looks like "no origin", but any page can produce it from a sandboxed iframe.</li>
  <li><strong>Thinking CORS protects the server.</strong> CORS is enforced by browsers, for browsers. Requests still arrive from curl, scripts and other servers, and simple cross-origin requests still arrive from browsers. Authentication, authorization and <a href="#csrf">CSRF protection</a> are separate jobs.</li>
  <li><strong>Missing <code>Vary: Origin</code>.</strong> Works in testing, fails randomly behind a <a href="#cdn">CDN</a> or <a href="#reverse-proxies">reverse proxy</a> cache once two front-ends share an API.</li>
  <li><strong>CORS set in two places.</strong> The API gateway and the app both add <code>Access-Control-Allow-Origin</code>, the response ends up with two values, and browsers reject it. Pick one layer, usually the <a href="#api-gateways">API gateway</a> or the app, not both.</li>
  <li><strong>Preflight hitting auth.</strong> Browsers send preflights without cookies or <code>Authorization</code>. If your auth middleware runs first and returns 401 to <code>OPTIONS</code>, every non-simple call fails. Put CORS before auth.</li>
  <li><strong><code>Access-Control-Allow-Origin: *</code> on internal APIs.</strong> Fine for truly public, unauthenticated data. Not fine when the "auth" is network location (an intranet service): any page an employee opens can read it.</li>
</ul>
<div class="callout warn"><strong>CORS is not a security boundary for your server.</strong> It decides which pages may <em>read</em> your responses in a browser. It never stops a request from arriving, and for simple requests it does not stop the browser from sending one.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>An origin is scheme + host + port; the same-origin policy blocks reading cross-origin responses, and CORS headers relax that per origin.</li>
  <li>Simple requests are sent immediately; others need an <code>OPTIONS</code> preflight that grants origin, method and headers first.</li>
  <li>Use an exact allowlist, never reflect, never allow <code>null</code>; credentials need an exact origin plus <code>Allow-Credentials: true</code>; always send <code>Vary: Origin</code>.</li>
  <li>CORS limits what pages can read, not what reaches your server; state-changing endpoints still need CSRF protection and real auth.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#csrf">CSRF</a> · <a href="#xss">XSS</a> · <a href="#api-gateways">API Gateways</a> · <a href="#cdn">CDN</a> · <a href="#reverse-proxies">Reverse Proxies</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;

CONTENT["csrf"] = `
<p class="tldr"><strong>TL;DR</strong>: Cross-Site Request Forgery tricks a logged-in user's browser into sending a request your site cannot tell apart from a real one, because the browser attaches the user's cookies automatically. It is a forged letter on real company paper: the signature (the cookie) is genuine, the author is not. Defend by checking where the request came from (<code>Sec-Fetch-Site</code> / <code>Origin</code>, or a token only your pages know) and by setting <code>SameSite</code> on session cookies.</p>

<h2>The problem it solves</h2>
<p>Cookies are <strong>ambient credentials</strong>: the browser sends them with every request to a site, no matter which page started the request. HTML has always let any page submit a form, load an image or follow a link to any other site. Put those together and a page on <code>evil.example</code> can make your browser send <code>POST https://bank.example/transfer</code> <em>with your bank session cookie</em>. The bank sees a valid session and a well-formed request, so it moves the money.</p>
<p>The attacker never sees the response (the same-origin policy still hides it), and does not need to. The damage is the side effect: a transfer, a changed email address (then a password reset), a new admin user, a deleted repository. CSRF only works against <strong>cookie-based</strong> (or other ambient) authentication: HTTP Basic auth cached by the browser, client TLS certificates, and IP-based trust on an intranet are ambient too. A bearer token that your JavaScript adds to an <code>Authorization</code> header is not sent automatically, so token-only APIs are not CSRF targets (they have other problems, like token theft by <a href="#xss">XSS</a>).</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 440" role="img" aria-label="CSRF sequence. Alice logs in to bank.example and gets a session cookie. Later she opens evil.example, which returns a page with a hidden auto-submitting form. Her browser posts the transfer to bank.example with her session cookie; the bank sees a valid cookie and moves the money.">
  <defs><marker id="arr-csrf-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="40" y="14" width="180" height="44" rx="8"/>
  <text x="130" y="33" text-anchor="middle" class="title">Alice's browser</text>
  <text x="130" y="50" text-anchor="middle" class="small">cookie jar</text>
  <rect class="box bad" x="300" y="14" width="180" height="44" rx="8"/>
  <text x="390" y="41" text-anchor="middle" class="title">evil.example</text>
  <rect class="box accent" x="560" y="14" width="180" height="44" rx="8"/>
  <text x="650" y="41" text-anchor="middle" class="title">bank.example</text>
  <path d="M130 58 V430" style="stroke: var(--line)"/>
  <path d="M390 58 V430" style="stroke: var(--line)"/>
  <path d="M650 58 V430" style="stroke: var(--line)"/>
  <text x="390" y="88" text-anchor="middle">1. POST /login (user and password)</text>
  <path class="line" d="M132 98 H646" marker-end="url(#arr-csrf-1)"/>
  <text x="390" y="124" text-anchor="middle">Set-Cookie: session=alice-session</text>
  <path class="line" d="M648 134 H134" marker-end="url(#arr-csrf-1)"/>
  <text x="260" y="172" text-anchor="middle">2. GET / (a link in a chat)</text>
  <path class="line" d="M132 182 H386" marker-end="url(#arr-csrf-1)"/>
  <text x="260" y="208" text-anchor="middle">page with hidden form</text>
  <path class="line bad" d="M388 218 H134" marker-end="url(#arr-csrf-1)"/>
  <text x="260" y="236" text-anchor="middle" class="small">form.submit() runs on load</text>
  <text x="390" y="276" text-anchor="middle">3. POST /transfer  to=mallory&amp;amount=1000</text>
  <path class="line bad" d="M132 286 H646" marker-end="url(#arr-csrf-1)"/>
  <text x="390" y="304" text-anchor="middle" class="small">Cookie: session=alice-session (added by the browser)</text>
  <text x="390" y="320" text-anchor="middle" class="small">Origin: https://evil.example   Sec-Fetch-Site: cross-site</text>
  <text x="390" y="356" text-anchor="middle">200 ok</text>
  <path class="line" d="M648 366 H134" marker-end="url(#arr-csrf-1)"/>
  <rect class="box bad" x="200" y="384" width="380" height="40" rx="8"/>
  <text x="390" y="409" text-anchor="middle">valid cookie, so the bank moved the money</text>
</svg>
<figcaption>The cookie proves <em>who</em> the user is, not <em>which page</em> sent the request. The two headers on step 3 are what the defenses below look at.</figcaption>
</figure>
<p>The attack page is a few lines of HTML. No JavaScript is even needed if the user clicks a button:</p>
<pre><code>&lt;!-- served by https://evil.example; the victim only has to open the page --&gt;
&lt;form action="https://bank.example/transfer" method="POST"&gt;
  &lt;input type="hidden" name="to" value="mallory"&gt;
  &lt;input type="hidden" name="amount" value="1000"&gt;
&lt;/form&gt;
&lt;script&gt;document.forms[0].submit()&lt;/script&gt;</code></pre>
<p>Every defense answers one question: <em>did this request come from my own pages?</em> They differ in what evidence they use.</p>
<ul>
  <li><strong><code>SameSite</code> cookies</strong> tell the browser not to attach the cookie to cross-site requests at all. <code>Strict</code>: never cross-site. <code>Lax</code>: only on top-level navigations with safe methods (clicking a link, which is a <code>GET</code>). <code>None</code>: always (and requires <code>Secure</code>). Chrome began treating cookies without the attribute as <code>Lax</code> in Chrome 80 (February 2020), paused the rollout in April 2020, and resumed it in July 2020; it reached all Chrome 80+ users by August 2020. Other browsers have not all made it the default, so set it yourself.</li>
  <li><strong>Fetch Metadata</strong>: every modern browser sends <code>Sec-Fetch-Site</code> with one of <code>same-origin</code>, <code>same-site</code>, <code>cross-site</code> or <code>none</code> (typed URL, bookmark). Pages cannot set or change it. Reject unsafe methods unless it is <code>same-origin</code> or <code>none</code>.</li>
  <li><strong>Origin / Referer check</strong>: browsers send <code>Origin</code> on cross-origin requests and on <code>POST</code>s. Compare it with your own origin. This is the fallback for browsers that predate Fetch Metadata.</li>
  <li><strong>Synchronizer token</strong>: the server puts a random per-session value in each form; the attacker's page cannot read your page, so it cannot know the token.</li>
</ul>

<figure class="diagram">
<svg viewBox="0 0 780 360" role="img" aria-label="Grid showing whether the session cookie for bank.example is attached to requests started by another page. Rows: link click (top-level GET), top-level form POST, img, iframe or fetch, and a request from a same-site subdomain. Columns: Strict, Lax, None with Secure, and not set in Chrome. Strict blocks all cross-site rows; Lax allows only the link click; None allows everything; not set behaves like Lax except a POST within two minutes of the cookie being set. Same-site subdomain requests carry the cookie in every column.">
  <text x="135" y="44" text-anchor="middle" class="title">request started by another page</text>
  <rect class="box accent" x="260" y="20" width="120" height="44" rx="6"/>
  <text x="320" y="47" text-anchor="middle" class="title">Strict</text>
  <rect class="box accent" x="390" y="20" width="120" height="44" rx="6"/>
  <text x="450" y="47" text-anchor="middle" class="title">Lax</text>
  <rect class="box accent" x="520" y="20" width="120" height="44" rx="6"/>
  <text x="580" y="47" text-anchor="middle" class="title">None; Secure</text>
  <rect class="box accent" x="650" y="20" width="120" height="44" rx="6"/>
  <text x="710" y="38" text-anchor="middle" class="title">not set</text>
  <text x="710" y="55" text-anchor="middle" class="small">Chrome: Lax*</text>

  <text x="20" y="98" class="title">cross-site</text>
  <text x="20" y="128">link click (top-level GET)</text>
  <rect class="box ok" x="260" y="106" width="120" height="36" rx="6"/><text x="320" y="129" text-anchor="middle">not sent</text>
  <rect class="box bad" x="390" y="106" width="120" height="36" rx="6"/><text x="450" y="129" text-anchor="middle">sent</text>
  <rect class="box bad" x="520" y="106" width="120" height="36" rx="6"/><text x="580" y="129" text-anchor="middle">sent</text>
  <rect class="box bad" x="650" y="106" width="120" height="36" rx="6"/><text x="710" y="129" text-anchor="middle">sent</text>

  <text x="20" y="174">form POST (top-level)</text>
  <rect class="box ok" x="260" y="152" width="120" height="36" rx="6"/><text x="320" y="175" text-anchor="middle">not sent</text>
  <rect class="box ok" x="390" y="152" width="120" height="36" rx="6"/><text x="450" y="175" text-anchor="middle">not sent</text>
  <rect class="box bad" x="520" y="152" width="120" height="36" rx="6"/><text x="580" y="175" text-anchor="middle">sent</text>
  <rect class="box bad" x="650" y="152" width="120" height="36" rx="6"/><text x="710" y="168" text-anchor="middle" class="small">sent if cookie is</text><text x="710" y="182" text-anchor="middle" class="small">under 2 min old</text>

  <text x="20" y="220">img / iframe / fetch</text>
  <rect class="box ok" x="260" y="198" width="120" height="36" rx="6"/><text x="320" y="221" text-anchor="middle">not sent</text>
  <rect class="box ok" x="390" y="198" width="120" height="36" rx="6"/><text x="450" y="221" text-anchor="middle">not sent</text>
  <rect class="box bad" x="520" y="198" width="120" height="36" rx="6"/><text x="580" y="221" text-anchor="middle">sent</text>
  <rect class="box ok" x="650" y="198" width="120" height="36" rx="6"/><text x="710" y="221" text-anchor="middle">not sent</text>

  <path class="line dashed" d="M20 250 H770"/>
  <text x="20" y="276" class="title">same-site</text>
  <text x="20" y="306">from blog.bank.example</text>
  <rect class="box bad" x="260" y="284" width="120" height="36" rx="6"/><text x="320" y="307" text-anchor="middle">sent</text>
  <rect class="box bad" x="390" y="284" width="120" height="36" rx="6"/><text x="450" y="307" text-anchor="middle">sent</text>
  <rect class="box bad" x="520" y="284" width="120" height="36" rx="6"/><text x="580" y="307" text-anchor="middle">sent</text>
  <rect class="box bad" x="650" y="284" width="120" height="36" rx="6"/><text x="710" y="307" text-anchor="middle">sent</text>
  <text x="390" y="346" text-anchor="middle" class="small">* Chrome's "Lax+POST" exception for cookies with no SameSite attribute. Red = the forged request carries the session.</text>
</svg>
<figcaption>What <code>SameSite</code> stops. "Site" means scheme + registrable domain, so a compromised or user-content subdomain is <em>same-site</em> and gets the cookie under every setting.</figcaption>
</figure>

<p>The defenses side by side (based on the OWASP CSRF Prevention Cheat Sheet, which recommends your framework's built-in protection first, and treats <code>SameSite</code> as defense in depth rather than a full fix):</p>
<table>
  <tr><th>Defense</th><th>How it decides</th><th>Strengths</th><th>Gaps</th></tr>
  <tr><td><strong><code>SameSite=Lax</code>/<code>Strict</code></strong></td><td>Browser withholds the cookie on cross-site requests</td><td>One attribute; protects every endpoint at once</td><td>No help against same-site subdomains; <code>Lax</code> still sends on top-level <code>GET</code>; useless when you need <code>None</code> (embedded widgets, some SSO)</td></tr>
  <tr><td><strong>Fetch Metadata</strong> (<code>Sec-Fetch-Site</code>)</td><td>Reject unsafe methods unless <code>same-origin</code> or <code>none</code></td><td>Stateless, no form changes; covers subdomains; built into Go 1.25+</td><td>Old browsers do not send it, so pair it with an <code>Origin</code> check</td></tr>
  <tr><td><strong>Origin / Referer check</strong></td><td>Compare the header with your own origin</td><td>Stateless, simple</td><td>Must decide what to do when both are missing or <code>null</code>; proxies can change <code>Host</code></td></tr>
  <tr><td><strong>Synchronizer token</strong></td><td>Random token in the session, echoed in each form or header</td><td>Works in every browser; classic framework default</td><td>Server state; must be in every form and AJAX call; leaks if put in URLs</td></tr>
  <tr><td><strong>Signed double-submit cookie</strong></td><td>Token in a cookie <em>and</em> in the request; HMAC binds it to the session</td><td>Stateless version of the token</td><td>The unsigned version breaks if an attacker can set cookies (e.g. from a subdomain)</td></tr>
  <tr><td><strong>Custom header</strong> (JSON APIs)</td><td>Require e.g. <code>X-Requested-With</code> or <code>Content-Type: application/json</code></td><td>A cross-origin page cannot add it without a CORS preflight</td><td>Only as strong as your <a href="#cors">CORS</a> policy; breaks if the server also accepts form bodies</td></tr>
</table>
<p><strong>Login CSRF</strong> is the variant people forget. The attacker submits <em>your</em> login form with <em>their</em> username and password, so the victim's browser is now signed in as the attacker. Whatever the victim does next (saves a card, uploads documents, types search history) lands in the attacker's account. Protect the login and signup forms exactly like any other <code>POST</code>, even though there is no session yet.</p>
<p><strong>CSRF vs CORS.</strong> They are easy to mix up and they point in opposite directions. <a href="#cors">CORS</a> decides whether another origin may <em>read</em> your responses in a browser; it is a way to loosen a default. CSRF protection decides whether a request from another origin may <em>change state</em>; it is a check you add. A strict CORS policy does not stop a form <code>POST</code>, and a permissive one (reflecting any origin with credentials) breaks custom-header CSRF defenses.</p>

<h2>Example</h2>
<p>A bank handler that trusts the cookie alone, and the fix: Go 1.25 added <code>http.CrossOriginProtection</code> to the standard library. It allows <code>GET</code>, <code>HEAD</code> and <code>OPTIONS</code>; for other methods it rejects <code>Sec-Fetch-Site</code> values other than <code>same-origin</code> and <code>none</code>; without that header it compares the <code>Origin</code> host with the <code>Host</code> header; and requests with neither header are allowed, as non-browser clients. You can add exact trusted origins and bypass patterns.</p>
<pre><code>// NewBank returns a handler that trusts the session cookie alone.
func NewBank(transfers *[]string) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /transfer", func(w http.ResponseWriter, r *http.Request) {
		if c, err := r.Cookie("session"); err != nil || c.Value != "alice-session" {
			http.Error(w, "login required", http.StatusUnauthorized)
			return
		}
		*transfers = append(*transfers, r.FormValue("to")+":"+r.FormValue("amount"))
		fmt.Fprintln(w, "ok")
	})
	mux.HandleFunc("POST /webhooks/payments", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "webhook accepted") // authenticated by an HMAC signature, not a cookie
	})
	return mux
}

// Protect is the fix: Go 1.25+ cross-origin protection in front of the whole mux.
func Protect(h http.Handler) (http.Handler, error) {
	cop := http.NewCrossOriginProtection()
	if err := cop.AddTrustedOrigin("https://admin.bank.example"); err != nil {
		return nil, err
	}
	cop.AddInsecureBypassPattern("POST /webhooks/")
	return cop.Handler(h), nil
}</code></pre>
<p>The test helper builds the request a browser would send, cookie included:</p>
<pre><code>// post sends a form POST to bank.example with alice's cookie attached,
// as a browser would, plus whatever headers the scenario adds.
func post(h http.Handler, label, path string, hdr ...string) {
	r := httptest.NewRequest("POST", "https://bank.example"+path,
		strings.NewReader("to=mallory&amp;amount=1000"))
	r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	r.AddCookie(&amp;http.Cookie{Name: "session", Value: "alice-session"})
	for i := 0; i &lt; len(hdr); i += 2 {
		r.Header.Set(hdr[i], hdr[i+1])
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	fmt.Printf("%-30s -&gt; %d %s&#92;n", label, w.Code, strings.TrimSpace(w.Body.String()))
}</code></pre>
<p>The attack on the vulnerable version. The forged form <code>POST</code> succeeds:</p>
<pre><code>func Example_vulnerable() {
	var transfers []string
	bank := NewBank(&amp;transfers)
	// evil.example auto-submits a hidden form; the browser adds alice's cookie.
	post(bank, "evil.example form", "/transfer",
		"Sec-Fetch-Site", "cross-site", "Origin", "https://evil.example")
	fmt.Println("transfers:", transfers)
	// Output:
	// evil.example form              -&gt; 200 ok
	// transfers: [mallory:1000]
}</code></pre>
<p>The same attack and eight other cases against the protected version:</p>
<pre><code>func Example_protected() {
	var transfers []string
	h, err := Protect(NewBank(&amp;transfers))
	if err != nil {
		panic(err)
	}
	const sfs, t = "Sec-Fetch-Site", "/transfer"
	post(h, "evil.example form", t, sfs, "cross-site", "Origin", "https://evil.example")
	post(h, "blog.bank.example (subdomain)", t, sfs, "same-site", "Origin", "https://blog.bank.example")
	post(h, "bank.example itself", t, sfs, "same-origin", "Origin", "https://bank.example")
	post(h, "typed URL / bookmark", t, sfs, "none")
	post(h, "old browser, evil Origin", t, "Origin", "https://evil.example")
	post(h, "old browser, own Origin", t, "Origin", "https://bank.example")
	post(h, "curl (no browser headers)", t)
	post(h, "trusted admin origin", t, sfs, "cross-site", "Origin", "https://admin.bank.example")
	post(h, "webhook bypass pattern", "/webhooks/payments", sfs, "cross-site", "Origin", "https://evil.example")
	fmt.Println("transfers:", len(transfers))
	// Output:
	// evil.example form              -&gt; 403 cross-origin request detected from Sec-Fetch-Site header
	// blog.bank.example (subdomain)  -&gt; 403 cross-origin request detected from Sec-Fetch-Site header
	// bank.example itself            -&gt; 200 ok
	// typed URL / bookmark           -&gt; 200 ok
	// old browser, evil Origin       -&gt; 403 cross-origin request detected, and/or browser is out of date: Sec-Fetch-Site is missing, and Origin does not match Host
	// old browser, own Origin        -&gt; 200 ok
	// curl (no browser headers)      -&gt; 200 ok
	// trusted admin origin           -&gt; 200 ok
	// webhook bypass pattern         -&gt; 200 webhook accepted
	// transfers: 5
}</code></pre>
<p>Read the output carefully. The forged form gets a 403, and so does the <em>same-site</em> subdomain, which <code>SameSite</code> cookies would have let through. An old browser with a foreign <code>Origin</code> is caught by the fallback. A request with no browser headers at all is allowed: that is curl or another server, which has no victim's cookies to abuse, though OWASP's cheat sheet is stricter here and rejects missing headers. The trusted origin and the webhook bypass pass on purpose, so keep those lists short and give bypassed routes their own authentication (here, a signature). Both <code>Example</code> tests pass with <code>go test</code> on Go 1.27.1; the outputs are pinned.</p>
<p><strong>"It is a JSON API, so it is safe."</strong> Only if the server insists on <code>Content-Type: application/json</code>. Many JSON decoders ignore the header, and a plain form can send a body that parses as JSON with no preflight:</p>
<pre><code>&lt;!-- a "JSON" body sent by a plain HTML form: no preflight, cookies attached --&gt;
&lt;form action="https://bank.example/api/transfer" method="POST" enctype="text/plain"&gt;
  &lt;input name='{"to":"mallory","amount":1000,"x":"' value='"}'&gt;
&lt;/form&gt;
&lt;!-- body on the wire: {"to":"mallory","amount":1000,"x":"="} --&gt;</code></pre>
<p>Rejecting non-JSON content types, or wrapping the API in <code>CrossOriginProtection</code>, closes this.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A SaaS admin panel uses a session cookie with <code>SameSite=None</code> because it is embedded in a partner portal, and <code>POST /settings/email</code> has no CSRF check. An attacker emails 200 admins a link to a page that changes the account email to theirs; 9 admins open it while logged in. The attacker then uses "forgot password" on 9 accounts. Fix: wrap the mux in <code>CrossOriginProtection</code> with the partner portal as the one trusted origin, set <code>SameSite=Lax</code> on the main session cookie and use a separate, limited cookie for the embed, and require re-authentication to change the account email.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong><code>GET</code> with side effects.</strong> <code>GET /delete?id=7</code> or <code>GET /logout</code> can be triggered by an <code>&lt;img&gt;</code> tag, and <code>Lax</code> cookies ride along on top-level <code>GET</code> navigations. Every CSRF defense (including Go's) lets safe methods through. Use <code>POST</code> for anything that changes state.</li>
  <li><strong><code>SameSite=None</code> with nothing else.</strong> Needed for third-party embeds and some SSO flows, and it turns off the browser's protection completely. Add Fetch Metadata or tokens, and scope the <code>None</code> cookie to as little as possible.</li>
  <li><strong>Relying on <code>SameSite</code> alone.</strong> It does not cover same-site attackers: a forum on <code>forum.example.com</code>, user-uploaded HTML on a subdomain, or a subdomain takeover. Treat it as a second layer.</li>
  <li><strong>Token only in a cookie.</strong> A CSRF token that is only checked as a cookie proves nothing, because the browser sends cookies on forged requests too. The token must come back in a form field or header, compared to the session or a signed cookie.</li>
  <li><strong>"It is a JSON API."</strong> True only if you reject <code>text/plain</code> and form content types; otherwise a plain form can post a JSON-shaped body with the cookie, no preflight.</li>
  <li><strong>Forgetting login, logout and signup.</strong> Login CSRF needs no existing session, and these forms often sit outside the middleware that protects the rest of the app.</li>
  <li><strong>Over-broad bypasses.</strong> A trusted origin or bypass pattern added for one webhook ends up covering <code>/api/</code>. Bypassed routes must authenticate in a way that is not ambient (signatures, bearer tokens).</li>
</ul>
<div class="callout warn"><strong>XSS beats every CSRF defense.</strong> Script running on your own origin sends <code>same-origin</code> requests, can read tokens from the page and carries the cookies. CSRF protection assumes your pages are not compromised; see <a href="#xss">XSS</a>.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>CSRF exists because browsers attach cookies to requests no matter which site started them; the server must check where a state-changing request came from.</li>
  <li>In Go 1.25+, wrap your handler in <code>http.CrossOriginProtection</code>: it uses <code>Sec-Fetch-Site</code>, falls back to <code>Origin</code> vs <code>Host</code>, and allows safe methods.</li>
  <li>Set <code>SameSite=Lax</code> (or <code>Strict</code>) on session cookies as a second layer, and keep side effects off <code>GET</code>.</li>
  <li>CORS is not CSRF protection: it limits reading, not sending. Protect login forms and JSON APIs too.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#cors">CORS</a> · <a href="#xss">XSS</a> · <a href="#oauth">OAuth</a> · <a href="#idempotency">Idempotency</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;

CONTENT["sql-injection"] = `
<p class="tldr"><strong>TL;DR</strong>: SQL injection happens when user input is pasted into the text of a SQL statement, so the database parses part of the input as SQL code. A quote in a name field closes your string and the rest becomes your query. The fix is to never mix the two: send the SQL with <strong>placeholders</strong> and the values separately, use <strong>allowlists</strong> for the parts placeholders can't hold (column names, sort order), and connect with a <strong>least-privilege</strong> database user so a missed bug can't read or drop everything. Think of a bank form with fixed boxes versus a note where the customer can write "and also open the vault".</p>

<h2>The problem it solves</h2>
<p>A database receives one string and parses it into code. If your program builds that string with <code>fmt.Sprintf</code> or <code>+</code>, the boundary between "query I wrote" and "value the user typed" exists only in your head. An attacker who can type a quote, a comment marker (<code>--</code>) or a semicolon can change what the query <em>means</em>: return every row, read another table, change data, or on some setups run commands on the database host.</p>
<p>It is one of the oldest and best-understood web bugs. OWASP's Top 10 groups it under <strong>Injection</strong> (A03 in the 2021 list, A05 in the 2025 list; the category also covers XSS and command injection). It keeps appearing because a single string-built query in a forgotten admin page is enough.</p>

<h2>How it works</h2>
<p>The same lookup, built two ways. With string building, the attacker's quote closes the string literal and <code>OR '1'='1'</code> becomes part of the <code>WHERE</code> clause, which is now true for every row. With a placeholder, the database parses <code>WHERE name = ?</code> first, then receives the value as data. Whatever the value contains, it is only ever compared to <code>name</code>.</p>
<figure class="diagram">
<svg viewBox="0 0 780 370" role="img" aria-label="String building: template plus attacker input produce SQL text where OR '1'='1' is code, returning all rows. Parameterized: SQL with a placeholder is parsed first and the input is bound as a value, returning zero rows.">
  <defs><marker id="arr-sqli-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="24" class="title">string building: fmt.Sprintf("… WHERE name = '%s'", input)</text>
  <rect class="box" x="20" y="44" width="230" height="50" rx="6"/>
  <text x="135" y="66" text-anchor="middle">WHERE name = '%s'</text>
  <text x="135" y="84" text-anchor="middle" class="small">code, written by you</text>
  <rect class="box bad" x="20" y="108" width="230" height="50" rx="6"/>
  <text x="135" y="130" text-anchor="middle">' OR '1'='1</text>
  <text x="135" y="148" text-anchor="middle" class="small">data, typed by the attacker</text>
  <path class="line" d="M250 69 L286 84" marker-end="url(#arr-sqli-1)"/>
  <path class="line bad" d="M250 133 L286 118" marker-end="url(#arr-sqli-1)"/>
  <rect class="box" x="290" y="44" width="220" height="114" rx="6"/>
  <rect class="box muted" x="302" y="56" width="62" height="26" rx="4"/><text x="333" y="74" text-anchor="middle">WHERE</text><rect class="box muted" x="370" y="56" width="50" height="26" rx="4"/><text x="395" y="74" text-anchor="middle">name</text><rect class="box muted" x="426" y="56" width="26" height="26" rx="4"/><text x="439" y="74" text-anchor="middle">=</text><rect class="box accent" x="458" y="56" width="36" height="26" rx="4"/><text x="476" y="74" text-anchor="middle">&#39;&#39;</text><rect class="box bad" x="302" y="92" width="40" height="26" rx="4"/><text x="322" y="110" text-anchor="middle">OR</text><rect class="box bad" x="348" y="92" width="36" height="26" rx="4"/><text x="366" y="110" text-anchor="middle">&#39;1&#39;</text><rect class="box bad" x="390" y="92" width="26" height="26" rx="4"/><text x="403" y="110" text-anchor="middle">=</text><rect class="box bad" x="422" y="92" width="36" height="26" rx="4"/><text x="440" y="110" text-anchor="middle">&#39;1&#39;</text>
  <text x="400" y="140" text-anchor="middle" class="small">one string: the quote closed the literal,</text>
  <text x="400" y="153" text-anchor="middle" class="small">OR '1'='1' is now SQL</text>
  <path class="line bad" d="M510 101 H566" marker-end="url(#arr-sqli-1)"/>
  <text x="538" y="92" text-anchor="middle" class="small">parse</text>
  <rect class="box bad" x="570" y="76" width="190" height="50" rx="6"/>
  <text x="665" y="98" text-anchor="middle">3 rows: every user</text>
  <text x="665" y="116" text-anchor="middle" class="small">name = '' OR true</text>
  <path class="line dashed" d="M20 184 H760" style="stroke: var(--line)"/>
  <text x="20" y="214" class="title">parameterized: db.Query("… WHERE name = ?", input)</text>
  <rect class="box" x="20" y="234" width="230" height="50" rx="6"/>
  <text x="135" y="256" text-anchor="middle">WHERE name = ?</text>
  <text x="135" y="274" text-anchor="middle" class="small">SQL text: contains no data</text>
  <rect class="box bad" x="20" y="298" width="230" height="50" rx="6"/>
  <text x="135" y="320" text-anchor="middle">' OR '1'='1</text>
  <text x="135" y="338" text-anchor="middle" class="small">sent separately, as a value</text>
  <path class="line" d="M250 259 L286 274" marker-end="url(#arr-sqli-1)"/>
  <path class="line" d="M250 323 L286 308" marker-end="url(#arr-sqli-1)"/>
  <rect class="box accent" x="290" y="234" width="220" height="114" rx="6"/>
  <text x="400" y="258" text-anchor="middle" class="title">database</text>
  <text x="400" y="280" text-anchor="middle" class="small">1. parse SQL, plan with a slot ?1</text>
  <text x="400" y="300" text-anchor="middle" class="small">2. bind ?1 = the whole input string</text>
  <text x="400" y="320" text-anchor="middle" class="small">3. compare name to that string</text>
  <text x="400" y="338" text-anchor="middle" class="small">(the value is never parsed)</text>
  <path class="line ok" d="M510 291 H566" marker-end="url(#arr-sqli-1)"/>
  <rect class="box ok" x="570" y="266" width="190" height="50" rx="6"/>
  <text x="665" y="288" text-anchor="middle">0 rows</text>
  <text x="665" y="306" text-anchor="middle" class="small">nobody is named that</text>
</svg>
<figcaption>Injection is a parsing problem: the fix is to keep data out of the text the parser reads, not to clean the data.</figcaption>
</figure>

<p><strong>Why escaping isn't the fix.</strong> "Just double the quotes" works only for one context: a quoted string, in one SQL dialect, with one character set. It does nothing for a number (<code>WHERE id = 0 OR 1=1</code> has no quotes to escape), for an identifier, or for a <code>LIKE</code> pattern; and dialects differ (MySQL also treats backslash as an escape character by default). With placeholders there is no context to get wrong. In Go's <code>database/sql</code>, any query method that takes <code>args ...any</code> does this: the driver either uses a server-side prepared statement or sends the values in a protocol field separate from the SQL text. Placeholder syntax depends on the driver: <code>?</code> for MySQL and SQLite, <code>$1, $2</code> for Postgres (pgx, lib/pq).</p>

<p><strong>Variants.</strong> All of them start with the same bug; they differ in how the attacker gets data back:</p>
<ul>
  <li><strong>In-band</strong>: the result appears in the response. A tautology (<code>' OR '1'='1</code>) returns extra rows; <code>UNION SELECT</code> appends rows from another table if the column count matches.</li>
  <li><strong>Error-based</strong>: the page shows database error messages, and the attacker crafts queries whose errors contain data.</li>
  <li><strong>Blind</strong>: nothing is shown, but the response differs. <em>Boolean</em>: the page changes when a condition is true. <em>Time-based</em>: the query sleeps when it is true (<code>pg_sleep(5)</code> in Postgres, <code>SLEEP(5)</code> in MySQL). One bit per request is slow but fully automatable.</li>
  <li><strong>Stacked queries</strong>: a <code>;</code> adds a second statement (<code>DELETE</code>, <code>DROP</code>). Whether this works depends on the driver.</li>
  <li><strong>Second-order</strong>: the payload is stored safely, then a <em>later</em> query (a report, a batch job) reads it back and string-builds SQL with it, trusting "data from our own database".</li>
</ul>

<table>
  <tr><th>Technique</th><th>Example input</th><th>What the attacker gets</th><th>Defense</th></tr>
  <tr><td>Tautology (in-band)</td><td><code>' OR '1'='1</code></td><td>every row the query can reach</td><td>placeholders</td></tr>
  <tr><td>UNION (in-band)</td><td><code>' UNION SELECT id, label, value FROM secrets --</code></td><td>rows from another table</td><td>placeholders; least privilege on other tables</td></tr>
  <tr><td>Error-based</td><td>input that makes a cast or function fail with data in the message</td><td>data inside error text</td><td>placeholders; generic error responses, details only in logs</td></tr>
  <tr><td>Boolean blind</td><td><code>CASE WHEN (SELECT substr(value,1,1) …)='e' THEN … END</code></td><td>one bit per request, via a visible difference</td><td>placeholders; allowlists for identifiers</td></tr>
  <tr><td>Time-based blind</td><td><code>'; SELECT pg_sleep(5) --</code></td><td>one bit per request, via latency</td><td>placeholders; statement timeouts limit the damage</td></tr>
  <tr><td>Stacked queries</td><td><code>name; DELETE FROM users</code></td><td>writes, deletes, DDL</td><td>placeholders; drivers that reject multiple statements; no DELETE/DDL grants</td></tr>
  <tr><td>Second-order</td><td>a username like <code>x' OR '1'='1</code>, used later by a report job</td><td>whatever the later query can reach</td><td>placeholders <em>everywhere</em>, including for data read from your own DB</td></tr>
  <tr><td>Identifier / ORDER BY</td><td><code>?sort=(CASE WHEN … THEN id ELSE -id END)</code></td><td>blind reads; stacked statements</td><td>allowlist map from input to fixed column names</td></tr>
</table>

<h3>What placeholders can't bind</h3>
<p>A placeholder stands for a <strong>value</strong>. It can't stand for a table or column name, a keyword like <code>ASC</code>/<code>DESC</code>, or a variable-length list. Those are exactly where string building creeps back in:</p>
<ul>
  <li><strong>Sort column and direction</strong>: map the user's choice to a fixed string from a Go map (<code>"newest" → "id DESC"</code>); reject everything else. Never "validate" with a regex and paste the input.</li>
  <li><strong><code>IN (…)</code> lists</strong>: generate one placeholder per value and pass the values as args.</li>
  <li><strong><code>LIKE</code> patterns</strong>: bind the pattern as a value, but escape <code>%</code> and <code>_</code> in the user's part (with an <code>ESCAPE</code> clause), or a search for <code>%</code> matches every row.</li>
  <li><strong>Numbers</strong>: parse them with <code>strconv.Atoi</code> at the boundary and bind the <code>int</code>.</li>
</ul>
<pre><code>// ByIDs handles IN lists: one placeholder per value, never a joined string.
func ByIDs(db *sql.DB, ids []int) ([]User, error) {
	if len(ids) == 0 {
		return []User{}, nil
	}
	ph := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",") // "?,?,?"
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	return scan(db.Query("SELECT id, name, email FROM users WHERE id IN ("+ph+")", args...))
}</code></pre>
<p><strong>ORMs and query builders</strong> use placeholders for normal filters, but all of them have raw escape hatches. GORM's security docs say <code>db.Where("name = ?", x)</code> is safe, while <code>db.Where(fmt.Sprintf(...))</code> is not, and that methods such as <code>Order</code>, <code>Select</code>, <code>Group</code>, <code>Raw</code> and <code>Exec</code> do not escape their string inputs. Code generators like sqlc produce parameterized calls from SQL files, which removes the temptation. Grep for <code>Sprintf</code> near <code>SELECT</code> and for raw-query methods in review.</p>

<h3>Least privilege: the blast radius</h3>
<p>Placeholders stop the bug; database permissions decide how bad a missed one is. If the app connects as the table owner or a superuser, one injectable query can read every table, drop them, or in Postgres run OS commands (<code>COPY … TO PROGRAM</code> needs superuser or the <code>pg_execute_server_program</code> role). A role with only the grants the app needs turns most of those into "permission denied".</p>
<figure class="diagram">
<svg viewBox="0 0 780 318" role="img" aria-label="The same injectable query run as an owner or superuser can read all tables, modify data, drop tables and run OS commands; run as a least-privilege role it can still read the users table but everything else is denied.">
  <text x="30" y="40" class="title">one injectable query can…</text>
  <text x="405" y="40" text-anchor="middle" class="title">app connects as owner</text>
  <text x="405" y="58" text-anchor="middle" class="small">or superuser</text>
  <text x="645" y="40" text-anchor="middle" class="title">least-privilege role</text>
  <text x="645" y="58" text-anchor="middle" class="small">SELECT, INSERT, UPDATE on its tables</text>
  <text x="30" y="90">read the users table</text><rect class="box bad" x="300" y="70" width="210" height="32" rx="6"/><text x="405" y="91" text-anchor="middle">yes</text><rect class="box accent" x="540" y="70" width="210" height="32" rx="6"/><text x="645" y="91" text-anchor="middle">yes: still a breach</text><text x="30" y="134">read the secrets table</text><rect class="box bad" x="300" y="114" width="210" height="32" rx="6"/><text x="405" y="135" text-anchor="middle">yes</text><rect class="box ok" x="540" y="114" width="210" height="32" rx="6"/><text x="645" y="135" text-anchor="middle">permission denied</text><text x="30" y="178">change data in any table</text><rect class="box bad" x="300" y="158" width="210" height="32" rx="6"/><text x="405" y="179" text-anchor="middle">yes</text><rect class="box ok" x="540" y="158" width="210" height="32" rx="6"/><text x="645" y="179" text-anchor="middle">only granted tables</text><text x="30" y="222">DROP TABLE, ALTER</text><rect class="box bad" x="300" y="202" width="210" height="32" rx="6"/><text x="405" y="223" text-anchor="middle">yes</text><rect class="box ok" x="540" y="202" width="210" height="32" rx="6"/><text x="645" y="223" text-anchor="middle">permission denied</text><text x="30" y="266">run OS commands (Postgres</text><text x="30" y="281" class="small">COPY … TO PROGRAM)</text><rect class="box bad" x="300" y="246" width="210" height="32" rx="6"/><text x="405" y="267" text-anchor="middle">superuser: yes</text><rect class="box ok" x="540" y="246" width="210" height="32" rx="6"/><text x="645" y="267" text-anchor="middle">permission denied</text>
  <text x="390" y="308" text-anchor="middle" class="small">Least privilege limits the damage; it does not fix the bug: the app's own data still leaks.</text>
</svg>
<figcaption>Second line of defense: give the runtime role only what the app uses, and run migrations with a separate role.</figcaption>
</figure>
<pre><code>-- Postgres: the app logs in as a role that owns nothing and can do little.
CREATE ROLE app_rw LOGIN PASSWORD 'example-db-password';
GRANT SELECT, INSERT, UPDATE ON users, orders TO app_rw;
-- no grant on secrets, no DELETE, no DDL; migrations use a separate role</code></pre>

<h2>Example</h2>
<p>A user directory on SQLite through the pure-Go driver <code>modernc.org/sqlite</code> (v1.64.0), with a <code>users</code> table and a <code>secrets</code> table holding a fake token. The vulnerable and fixed lookups differ by one line:</p>
<pre><code>// FindVulnerable glues user input into the SQL text. Never do this.
func FindVulnerable(db *sql.DB, name string) ([]User, error) {
	q := fmt.Sprintf("SELECT id, name, email FROM users WHERE name = '%s'", name)
	return scan(db.Query(q))
}

// FindSafe sends the SQL and the value separately; the value is never parsed as SQL.
func FindSafe(db *sql.DB, name string) ([]User, error) {
	return scan(db.Query("SELECT id, name, email FROM users WHERE name = ?", name))
}</code></pre>
<pre><code>// Search serves GET /users?name=… using the given finder.
func Search(db *sql.DB, find finder) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		users, err := find(db, r.URL.Query().Get("name"))
		if err != nil {
			// Log the detail server-side; never echo database errors to the client.
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(users)
	}
}</code></pre>
<p>Each payload goes through the HTTP handler (via <code>httptest</code>) twice, once per finder. Real output, pinned in an <code>Example</code> test:</p>
<pre><code>$ go test -run Example_search -v   # output pinned in the Example
name=alice
  vulnerable 200 [{"id":1,"name":"alice","email":"alice@example.com"}]
  safe       200 [{"id":1,"name":"alice","email":"alice@example.com"}]
name=' OR '1'='1
  vulnerable 200 [{"id":1,"name":"alice","email":"alice@example.com"},{"id":2,"name":"bob","email":"bob@example.com"},{"id":3,"name":"carol","email":"carol@example.com"}]
  safe       200 []
name=' UNION SELECT id, label, value FROM secrets --
  vulnerable 200 [{"id":1,"name":"payments-api","email":"example-api-token"}]
  safe       200 []</code></pre>
<p>The tautology dumps every user; the <code>UNION</code> returns the secrets table through the user API, the token in the <code>email</code> field. The parameterized version returns an empty list for both: nobody is called <code>' OR '1'='1</code>.</p>
<p><strong>Escaping is not enough.</strong> This lookup doubles quotes, which is what "escape the input" usually means. The value sits in a numeric context, so there are no quotes to break out of:</p>
<pre><code>// ByIDEscaped "escapes" quotes, but the value sits in a numeric context with no quotes.
func ByIDEscaped(db *sql.DB, id string) ([]User, error) {
	id = strings.ReplaceAll(id, "'", "''")
	return scan(db.Query("SELECT id, name, email FROM users WHERE id = " + id))
}</code></pre>
<pre><code>id=2          1 rows [bob]
id=0 OR 1=1   3 rows [alice bob carol]</code></pre>
<p><strong>Sorting by user input.</strong> <code>ORDER BY ?</code> would sort by a constant, so people paste the column name. The fix is a map from allowed input to fixed SQL:</p>
<pre><code>// ListSortedVulnerable puts the sort column straight into ORDER BY.
func ListSortedVulnerable(db *sql.DB, sortBy string) ([]User, error) {
	return scan(db.Query("SELECT id, name, email FROM users ORDER BY " + sortBy))
}

// Placeholders bind values, not identifiers: map user input to known column names.
var sortColumns = map[string]string{"name": "name", "email": "email", "newest": "id DESC"}

var ErrBadSort = errors.New("invalid sort field")

func ListSortedSafe(db *sql.DB, sortBy string) ([]User, error) {
	col, ok := sortColumns[sortBy]
	if !ok {
		return nil, fmt.Errorf("%w: %q", ErrBadSort, sortBy)
	}
	return scan(db.Query("SELECT id, name, email FROM users ORDER BY " + col))
}</code></pre>
<pre><code>func Example_orderBy() {
	db, _ := Open()
	defer db.Close()
	// Blind: the row order answers a yes/no question about the secrets table.
	probe := func(c string) string {
		return "(CASE WHEN (SELECT substr(value,1,1) FROM secrets)='" + c + "' THEN id ELSE -id END)"
	}
	stacked := "name; DELETE FROM users"
	// … one Println per case below
}</code></pre>
<pre><code>safe, newest:          3 rows [carol bob alice]
safe, probe 'e':       error: invalid sort field: "(CASE WHEN (SELECT substr(value,1,1) FROM secrets)='e' THEN id ELSE -id END)"
safe, stacked:         error: invalid sort field: "name; DELETE FROM users"
vulnerable, probe 'a': 3 rows [carol bob alice]
vulnerable, probe 'e': 3 rows [alice bob carol]
vulnerable, stacked:   0 rows []
users table afterwards: 0 rows []</code></pre>
<p>Three things to notice. The probe never shows data, but the row order flips when the guess about the secret's first character is right: a <strong>boolean blind</strong> leak through a sort parameter. The "stacked" input deleted every user: this driver ran both statements from a single <code>Query</code> call. Drivers differ (the MySQL driver refuses multiple statements unless the DSN sets <code>multiStatements=true</code>), but don't rely on that. The allowlist rejects both inputs before any SQL exists.</p>

<p><strong>Real-world incident.</strong> In October 2015 an attacker used SQL injection against legacy web pages TalkTalk (a UK telecom) had inherited from an acquisition, and accessed personal data of 156,959 customers. The UK Information Commissioner's Office fined TalkTalk £400,000 in October 2016, noting that SQL injection had been well understood for more than ten years, and that the same vulnerability had already been exploited in July and September 2015 without anyone noticing (<a href="https://ico.org.uk/about-the-ico/media-centre/talktalk-cyber-attack-how-the-ico-investigation-unfolded">ICO</a>).</p>
<p><strong>Scenario (hypothetical): how fast a blind leak is.</strong> A sort parameter like the one above leaks one bit per request. A 32-character hex API key has 16 options per character, so a binary search needs 4 requests per character: 128 requests in total. At a polite 10 requests per second that is about 13 seconds, quiet enough to hide in normal traffic. A <a href="#waf">WAF</a> may flag the <code>CASE WHEN</code>, but the allowlist makes the question moot.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong><code>fmt.Sprintf</code> or <code>+</code> in a query.</strong> Even "just this internal admin page" or "the value is an int". Make it a review rule: SQL text contains only constants and placeholders; every value goes in <code>args</code>.</li>
  <li><strong>Sorting, filtering or selecting columns by user input.</strong> Placeholders can't bind identifiers, so this is where injection survives in "parameterized" codebases. Map input to fixed strings; never paste a validated string.</li>
  <li><strong><code>LIKE</code> wildcards.</strong> A bound <code>%</code> is not injection but still matches every row and can force a full scan on a large table. Escape <code>%</code> and <code>_</code> in user input and cap the result size.</li>
  <li><strong>Dynamic SQL in stored procedures.</strong> "We only call stored procedures" is not a defense if the procedure concatenates its arguments into <code>EXEC</code> / <code>EXECUTE</code>. Bind parameters inside the procedure too.</li>
  <li><strong>Trusting your own database (second-order).</strong> A value that was inserted safely is still attacker-controlled when a report job reads it back. Placeholders everywhere, not just at the HTTP edge.</li>
  <li><strong>Leaking errors and queries.</strong> Returning database errors to the client enables error-based injection. Logging full SQL with bound values can put passwords and tokens in your logs. Return a generic error; log the query shape and an error id (<a href="#logging">logging</a>).</li>
  <li><strong>One all-powerful DB user.</strong> The app runs as the owner, so a single bug becomes "read every table and drop them". Use a runtime role with minimal grants, a separate migration role, and a <code>statement_timeout</code> (<a href="#iam">IAM</a>, <a href="#secrets-management">secrets management</a>).</li>
</ul>
<div class="callout warn"><strong>"Parameterized" is a property of every query, not of the codebase.</strong> One <code>ORDER BY " + sort</code> or one raw ORM call makes the rest irrelevant. Search the code for string-built SQL; don't assume the ORM covers it.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>SQL injection is code/data confusion: the database parses user input as SQL. Escaping patches one context; placeholders remove the confusion.</li>
  <li>Placeholders bind values only. Identifiers, sort directions and lists need allowlists or generated placeholders.</li>
  <li>Blind and second-order variants leak data with no visible error and from "trusted" stored data, so fix every query, not just the obvious ones.</li>
  <li>Least-privilege DB roles and generic error responses limit what a missed bug can do.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#xss">XSS</a> · <a href="#waf">WAF</a> · <a href="#ssrf">SSRF</a> · <a href="#iam">IAM</a> · <a href="#logging">Logging</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;
CONTENT["xss"] = `
<p class="tldr"><strong>TL;DR</strong>: Cross-site scripting (XSS) happens when a page includes attacker-controlled text in a way the browser treats as code: a <code>&lt;script&gt;</code> tag, an event handler, a <code>javascript:</code> URL. The script then runs with the site's full authority, as the logged-in user. The fix is <strong>output encoding for the right context</strong> (Go's <code>html/template</code> does it for you), <strong>sanitizing</strong> when you must accept user HTML, and a <strong>nonce-based Content Security Policy</strong> as a safety net. Think of a newspaper printing a reader's letter: fine as long as the printer never treats the letter as instructions to the press.</p>

<h2>The problem it solves</h2>
<p>A browser runs every script that appears in a page with the authority of that page's origin. It can't tell the site's own code from a comment someone posted. So an attacker who gets markup into your page can read what the user sees, call your API with the user's cookies, change their settings, or show a fake login form, all from your real domain with a valid TLS certificate. XSS is how "a text box that echoes input" turns into account takeover.</p>
<p>OWASP folded XSS into the <strong>Injection</strong> category in its 2021 Top 10 (A03; Injection is A05 in the 2025 list). Like <a href="#sql-injection">SQL injection</a>, it is code/data confusion; here the parser is the browser's HTML, JavaScript, CSS and URL parsers, and there are several of them on one page.</p>

<h2>How it works</h2>
<p>There are three ways the payload gets into the page. They differ in where the bug lives and who is hit:</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Reflected XSS: a link carries a script, the server echoes it into the page. Stored XSS: a posted comment is saved and served to every visitor. DOM-based XSS: page JavaScript copies location.hash into innerHTML, without the server seeing it.">
  <defs><marker id="arr-xss-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="65" class="title">Reflected</text><text x="20" y="83" class="small">one click, one victim</text><rect class="box " x="150" y="40" width="140" height="56" rx="6"/><text x="220" y="64" text-anchor="middle">attacker's link</text><text x="220" y="82" text-anchor="middle" class="small">?q=&lt;script&gt;…</text><path class="line" d="M290 68 H303" marker-end="url(#arr-xss-1)"/><rect class="box " x="305" y="40" width="140" height="56" rx="6"/><text x="375" y="64" text-anchor="middle">victim clicks it</text><text x="375" y="82" text-anchor="middle" class="small">browser sends q</text><path class="line" d="M445 68 H458" marker-end="url(#arr-xss-1)"/><rect class="box " x="460" y="40" width="140" height="56" rx="6"/><text x="530" y="64" text-anchor="middle">server echoes q</text><text x="530" y="82" text-anchor="middle" class="small">into the HTML, raw</text><path class="line bad" d="M600 68 H613" marker-end="url(#arr-xss-1)"/><rect class="box bad" x="615" y="40" width="140" height="56" rx="6"/><text x="685" y="64" text-anchor="middle">script runs</text><text x="685" y="82" text-anchor="middle" class="small">as the site's origin</text><text x="20" y="160" class="title">Stored</text><text x="20" y="178" class="small">every visitor</text><rect class="box " x="150" y="135" width="140" height="56" rx="6"/><text x="220" y="159" text-anchor="middle">attacker posts</text><text x="220" y="177" text-anchor="middle" class="small">a comment with a script</text><path class="line" d="M290 163 H303" marker-end="url(#arr-xss-1)"/><rect class="box " x="305" y="135" width="140" height="56" rx="6"/><text x="375" y="159" text-anchor="middle">server stores it</text><text x="375" y="177" text-anchor="middle" class="small">in the database</text><path class="line" d="M445 163 H458" marker-end="url(#arr-xss-1)"/><rect class="box " x="460" y="135" width="140" height="56" rx="6"/><text x="530" y="159" text-anchor="middle">anyone opens</text><text x="530" y="177" text-anchor="middle" class="small">the page later</text><path class="line bad" d="M600 163 H613" marker-end="url(#arr-xss-1)"/><rect class="box bad" x="615" y="135" width="140" height="56" rx="6"/><text x="685" y="159" text-anchor="middle">script runs</text><text x="685" y="177" text-anchor="middle" class="small">for every viewer</text><text x="20" y="255" class="title">DOM-based</text><text x="20" y="273" class="small">client-side only</text><rect class="box " x="150" y="230" width="140" height="56" rx="6"/><text x="220" y="254" text-anchor="middle">attacker's link</text><text x="220" y="272" text-anchor="middle" class="small">/page#&lt;img onerror=…&gt;</text><path class="line" d="M290 258 H303" marker-end="url(#arr-xss-1)"/><rect class="box " x="305" y="230" width="140" height="56" rx="6"/><text x="375" y="254" text-anchor="middle">server sends a</text><text x="375" y="272" text-anchor="middle" class="small">static page (no #)</text><path class="line" d="M445 258 H458" marker-end="url(#arr-xss-1)"/><rect class="box " x="460" y="230" width="140" height="56" rx="6"/><text x="530" y="254" text-anchor="middle">page JS reads</text><text x="530" y="272" text-anchor="middle" class="small">location.hash</text><path class="line bad" d="M600 258 H613" marker-end="url(#arr-xss-1)"/><rect class="box bad" x="615" y="230" width="140" height="56" rx="6"/><text x="685" y="254" text-anchor="middle">el.innerHTML = it</text><text x="685" y="272" text-anchor="middle" class="small">handler runs</text>
  <text x="460" y="318" text-anchor="middle" class="small">The URL fragment (#…) is never sent to the server, so server-side escaping can't see a DOM-based payload.</text>
</svg>
<figcaption>Reflected and stored XSS are server bugs (fix the template); DOM-based XSS is a JavaScript bug (fix the sink).</figcaption>
</figure>
<ul>
  <li><strong>Reflected</strong>: input from the request (query string, form field, header) is written straight back into the response. The attacker must get each victim to open a crafted link.</li>
  <li><strong>Stored</strong>: input is saved (comment, profile name, file name, support ticket) and rendered later to other users, often to admins with more power. No link needed: the most damaging kind.</li>
  <li><strong>DOM-based</strong>: the server's response is harmless; the page's own JavaScript takes data from a source (<code>location</code>, <code>postMessage</code>, <code>localStorage</code>) and writes it to a dangerous sink (<code>innerHTML</code>, <code>document.write</code>, <code>eval</code>, a <code>javascript:</code> URL).</li>
</ul>

<p><strong>Escaping depends on the context.</strong> "Escape <code>&lt;</code> and <code>&gt;</code>" is enough between tags, but the same value inside an attribute needs its quotes escaped, inside a <code>&lt;script&gt;</code> block it needs JavaScript string escaping, and inside <code>href</code> it must not be a <code>javascript:</code> URL at all, however well-escaped. Go's <code>html/template</code> parses your template, tracks the context at each <code>{{.}}</code>, and picks the escaper for it. Its security model: template authors are trusted, the data passed to <code>Execute</code> is not. <code>text/template</code> has the same syntax and escapes nothing.</p>
<table>
  <tr><th>Context</th><th>Template</th><th>Payload</th><th><code>html/template</code> emits (real run below)</th></tr>
  <tr><td>HTML body</td><td><code>&lt;p&gt;{{.Name}}&lt;/p&gt;</code></td><td><code>&lt;script&gt;…&lt;/script&gt;</code></td><td><code>&amp;lt;script&amp;gt;…</code>: shown as text</td></tr>
  <tr><td>Quoted attribute</td><td><code>alt="{{.Alt}}"</code></td><td><code>x" onerror="…</code></td><td><code>x&amp;#34; onerror=&amp;#34;…</code>: stays inside the attribute</td></tr>
  <tr><td>URL</td><td><code>href="{{.Site}}"</code></td><td><code>javascript:steal(…)</code></td><td><code>#ZgotmplZ</code>: unsafe scheme replaced</td></tr>
  <tr><td>CSS</td><td><code>style="color: {{.Color}}"</code></td><td><code>red; background: url(…)</code></td><td><code>ZgotmplZ</code>: not a safe CSS value</td></tr>
  <tr><td>JavaScript</td><td><code>var q = {{.Query}};</code></td><td><code>"; steal(…); "</code></td><td>a JSON-style quoted string; the quotes are escaped</td></tr>
</table>
<p><code>ZgotmplZ</code> is <code>html/template</code>'s marker for "unsafe content reached a CSS or URL context at runtime". If you see it in a page, a value was blocked, not corrupted.</p>

<p><strong>Typed strings are the escape hatch.</strong> <code>template.HTML</code>, <code>template.HTMLAttr</code>, <code>template.JS</code>, <code>template.CSS</code> and <code>template.URL</code> tell the engine "already safe, emit as-is". They exist for markup you produced yourself. Wrapping user input in one of them switches the protection off for that value: <code>template.HTML(r.FormValue("bio"))</code> is a stored XSS bug written in one line.</p>

<p><strong>When users may write HTML</strong> (rich-text comments, Markdown output), escaping is wrong: you'd show their tags as text. Instead, <strong>sanitize</strong> with an allowlist of elements and attributes, and drop everything else. In Go that is <code>bluemonday</code>: <code>UGCPolicy()</code> allows common formatting and safe links; <code>StrictPolicy()</code> strips all tags. Sanitize when rendering (or both on write and on render), and only then convert to <code>template.HTML</code>.</p>

<h3>CSP: limiting what injected markup can do</h3>
<p>A <strong>Content Security Policy</strong> is a response header that tells the browser which scripts may run. The robust form (CSP Level 3) is nonce-based: each response gets a fresh random nonce, the page's own <code>&lt;script&gt;</code> tags carry it, and <code>'strict-dynamic'</code> lets those scripts load further scripts. Injected inline scripts and inline event handlers have no nonce and are blocked. When a nonce is present, browsers ignore <code>'unsafe-inline'</code>, and with <code>'strict-dynamic'</code> they also ignore host allowlists, which is why older domain-allowlist policies (easily bypassed via a JSONP endpoint on an allowed CDN) are no longer recommended.</p>
<figure class="diagram">
<svg viewBox="0 0 780 345" role="img" aria-label="A response with a CSP nonce header: the app's nonced script runs, scripts it loads run through strict-dynamic, an injected inline script and an injected inline event handler are blocked.">
  <defs><marker id="arr-xss-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="20" width="740" height="62" rx="8"/>
  <text x="390" y="44" text-anchor="middle" class="title">Content-Security-Policy: script-src 'nonce-R4nd' 'strict-dynamic'; object-src 'none'; base-uri 'none'</text>
  <text x="390" y="66" text-anchor="middle" class="small">a new random nonce (here "R4nd") on every response; the same value goes into the page's own script tags</text>
  <rect class="box muted" x="20" y="100" width="280" height="235" rx="8"/>
  <text x="160" y="124" text-anchor="middle" class="title">scripts in the page</text>
  <text x="600" y="124" text-anchor="middle" class="title">browser decision</text>
  <rect class="box " x="30" y="150" width="260" height="38" rx="5"/><text x="160" y="167" text-anchor="middle">&lt;script nonce="R4nd"&gt;</text><text x="160" y="181" text-anchor="middle" class="small">the app's own script</text><path class="line ok" d="M290 169 H446" marker-end="url(#arr-xss-2)"/><rect class="box ok" x="450" y="150" width="300" height="38" rx="5"/><text x="600" y="174" text-anchor="middle">runs: nonce matches</text><rect class="box " x="30" y="196" width="260" height="38" rx="5"/><text x="160" y="213" text-anchor="middle">script it creates at runtime</text><text x="160" y="227" text-anchor="middle" class="small">e.g. a lazy-loaded bundle</text><path class="line ok" d="M290 215 H446" marker-end="url(#arr-xss-2)"/><rect class="box ok" x="450" y="196" width="300" height="38" rx="5"/><text x="600" y="220" text-anchor="middle">runs: 'strict-dynamic' trust</text><rect class="box bad" x="30" y="242" width="260" height="38" rx="5"/><text x="160" y="259" text-anchor="middle">&lt;script&gt;steal()&lt;/script&gt;</text><text x="160" y="273" text-anchor="middle" class="small">injected, no nonce</text><path class="line bad" d="M290 261 H446" marker-end="url(#arr-xss-2)"/><rect class="box ok" x="450" y="242" width="300" height="38" rx="5"/><text x="600" y="266" text-anchor="middle">blocked: inline script</text><rect class="box bad" x="30" y="288" width="260" height="38" rx="5"/><text x="160" y="305" text-anchor="middle">&lt;img onerror="steal()"&gt;</text><text x="160" y="319" text-anchor="middle" class="small">injected handler</text><path class="line bad" d="M290 307 H446" marker-end="url(#arr-xss-2)"/><rect class="box ok" x="450" y="288" width="300" height="38" rx="5"/><text x="600" y="312" text-anchor="middle">blocked: inline event handler</text>
</svg>
<figcaption>A safety net, not the fix: CSP blocks the injected script from running; the template bug that let it in still needs fixing. The two blocked rows are what headless Chrome does in the run below.</figcaption>
</figure>
<p>Two more layers. <strong><code>HttpOnly</code> cookies</strong> can't be read by <code>document.cookie</code>, so XSS can't steal the session token. But the injected script runs inside your origin: it can still call your API, and the browser attaches the cookie. <code>HttpOnly</code> stops theft, not actions. <strong>Trusted Types</strong> (CSP directive <code>require-trusted-types-for 'script'</code>) makes DOM sinks like <code>innerHTML</code> reject plain strings, so only values from a reviewed policy reach them; MDN lists it as Baseline since February 2026, newly available across current browsers.</p>

<table>
  <tr><th>Type</th><th>Source</th><th>Sink</th><th>Primary fix</th><th>Also helps</th></tr>
  <tr><td>Reflected</td><td>query string, form field, header</td><td>server template, error pages</td><td>contextual escaping (<code>html/template</code>)</td><td>CSP nonce; strict input validation</td></tr>
  <tr><td>Stored</td><td>database: comments, names, file names</td><td>server template, admin views, emails</td><td>escaping; sanitizing allowed HTML (bluemonday)</td><td>CSP; <code>HttpOnly</code>; escape in every view, not just the main one</td></tr>
  <tr><td>DOM-based</td><td><code>location</code>, <code>postMessage</code>, <code>localStorage</code></td><td><code>innerHTML</code>, <code>document.write</code>, <code>eval</code>, <code>href</code></td><td>safe sinks: <code>textContent</code>, <code>setAttribute</code> with URL checks</td><td>Trusted Types; CSP</td></tr>
  <tr><td>Via typed strings</td><td>any user input</td><td><code>template.HTML(…)</code>, <code>template.URL(…)</code></td><td>never wrap untrusted data; sanitize first</td><td>code review rule: grep for the conversions</td></tr>
</table>

<h2>Example</h2>
<p>One template with a value in each of five contexts, rendered by both packages. The two parsers share syntax, so the only difference is the import:</p>
<pre><code>// One template, five contexts: HTML body, quoted attribute, URL, CSS, JavaScript.
const page = &#96;&lt;p&gt;Hello, {{.Name}}&lt;/p&gt;
&lt;img alt="{{.Alt}}" src="/a.png"&gt;
&lt;a href="{{.Site}}"&gt;website&lt;/a&gt;
&lt;div style="color: {{.Color}}"&gt;hi&lt;/div&gt;
&lt;script&gt;var q = {{.Query}};&lt;/script&gt;&#96;

type Profile struct {
	Name, Alt, Site, Color, Query string
}

var (
	textT = texttemplate.Must(texttemplate.New("p").Parse(page))
	htmlT = htmltemplate.Must(htmltemplate.New("p").Parse(page))
)

// RenderText uses text/template: no escaping at all. Wrong for HTML.
func RenderText(w io.Writer, p Profile) error { return textT.Execute(w, p) }
// RenderHTML uses html/template: escapes each value for the context it lands in.
func RenderHTML(w io.Writer, p Profile) error { return htmlT.Execute(w, p) }</code></pre>
<pre><code>var attack = Profile{
	Name:  &#96;&lt;script&gt;steal(document.cookie)&lt;/script&gt;&#96;,
	Alt:   &#96;x" onerror="steal(document.cookie)&#96;,
	Site:  &#96;javascript:steal(document.cookie)&#96;,
	Color: &#96;red; background: url(//evil.example/x)&#96;,
	Query: &#96;"; steal(document.cookie); "&#96;,
}</code></pre>
<p><strong>Vulnerable</strong>: with <code>text/template</code>, every payload lands in the page as code. Real output, pinned in an <code>Example</code> test:</p>
<pre><code>$ go test -run Example_textTemplate -v   # text/template
&lt;p&gt;Hello, &lt;script&gt;steal(document.cookie)&lt;/script&gt;&lt;/p&gt;
&lt;img alt="x" onerror="steal(document.cookie)" src="/a.png"&gt;
&lt;a href="javascript:steal(document.cookie)"&gt;website&lt;/a&gt;
&lt;div style="color: red; background: url(//evil.example/x)"&gt;hi&lt;/div&gt;
&lt;script&gt;var q = "; steal(document.cookie); ";&lt;/script&gt;</code></pre>
<p>A browser would run the script in the body, attach an <code>onerror</code> handler to the image, run <code>steal()</code> when the link is clicked, load a URL from the attacker's style, and run the <code>steal()</code> call that broke out of the JavaScript string.</p>
<p><strong>Fixed</strong>: the same data through <code>html/template</code>:</p>
<pre><code>$ go test -run Example_htmlTemplate -v   # html/template
&lt;p&gt;Hello, &amp;lt;script&amp;gt;steal(document.cookie)&amp;lt;/script&amp;gt;&lt;/p&gt;
&lt;img alt="x&amp;#34; onerror=&amp;#34;steal(document.cookie)" src="/a.png"&gt;
&lt;a href="#ZgotmplZ"&gt;website&lt;/a&gt;
&lt;div style="color: ZgotmplZ"&gt;hi&lt;/div&gt;
&lt;script&gt;var q = "&#92;"; steal(document.cookie); &#92;"";&lt;/script&gt;</code></pre>
<p>Each value was escaped for its context: entity-encoded in the body and attribute, replaced with <code>ZgotmplZ</code> in the URL and CSS, quoted and backslash-escaped in the script.</p>
<p><strong>The bypass</strong>: same template, same input, once as a <code>string</code>, once wrapped in <code>template.HTML</code>:</p>
<pre><code>t := template.Must(template.New("x").Parse(&#96;&lt;p&gt;{{.}}&lt;/p&gt;&#96;))
in := &#96;&lt;img src=x onerror="steal(document.cookie)"&gt;&#96;
t.Execute(os.Stdout, in) // string: escaped
fmt.Println()
t.Execute(os.Stdout, template.HTML(in)) // "trusted": emitted as-is
fmt.Println()</code></pre>
<pre><code>&lt;p&gt;&amp;lt;img src=x onerror=&amp;#34;steal(document.cookie)&amp;#34;&amp;gt;&lt;/p&gt;
&lt;p&gt;&lt;img src=x onerror="steal(document.cookie)"&gt;&lt;/p&gt;</code></pre>
<p><strong>Sanitizing user HTML</strong> with <code>bluemonday</code> (v1.0.27) instead:</p>
<pre><code>// UGCPolicy allows common formatting and links, and strips scripts, event handlers
// and javascript: URLs. Build it once: policies are safe for concurrent use.
var ugc = bluemonday.UGCPolicy()

// CommentHTML is the only place where user HTML becomes template.HTML,
// and only after sanitizing.
func CommentHTML(userHTML string) template.HTML {
	return template.HTML(ugc.Sanitize(userHTML))
}</code></pre>
<pre><code>comment := &#96;&lt;b&gt;Great post!&lt;/b&gt; &lt;a href="https://go.dev"&gt;Go&lt;/a&gt;&#96; +
	&#96;&lt;img src=x onerror="steal()"&gt;&lt;a href="javascript:steal()"&gt;click&lt;/a&gt;&lt;script&gt;steal()&lt;/script&gt;&#96;</code></pre>
<pre><code>&lt;b&gt;Great post!&lt;/b&gt; &lt;a href="https://go.dev" rel="nofollow"&gt;Go&lt;/a&gt;&lt;img src="x"&gt;click</code></pre>
<p>Formatting and the https link survive (with <code>rel="nofollow"</code> added). The <code>onerror</code> attribute, the <code>javascript:</code> link and the <code>&lt;script&gt;</code> element are gone; the dead link keeps its text.</p>
<p><strong>CSP with a per-request nonce.</strong> The middleware makes 16 random bytes, encodes them as base64url (CSP accepts it, and <code>html/template</code> leaves it unchanged in an attribute), sets the header, and passes the nonce to the template:</p>
<pre><code>// WithCSP gives every response a fresh nonce and a strict policy: only scripts
// carrying that nonce (and scripts they load) may run.
func WithCSP(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b := make([]byte, 16)
		rand.Read(b)
		nonce := base64.RawURLEncoding.EncodeToString(b) // CSP allows base64url; no "+" or "=" to escape
		w.Header().Set("Content-Security-Policy",
			"script-src 'nonce-"+nonce+"' 'strict-dynamic'; object-src 'none'; base-uri 'none'")
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), nonceKey{}, nonce)))
	})
}

var commentPage = template.Must(template.New("c").Parse(&#96;&lt;!doctype html&gt;
&lt;html&gt;&lt;body&gt;
&lt;h1&gt;Comments&lt;/h1&gt;
&lt;div class="comment"&gt;{{.Comment}}&lt;/div&gt;
&lt;script nonce="{{.Nonce}}"&gt;document.body.dataset.app = "loaded";&lt;/script&gt;
&lt;/body&gt;&lt;/html&gt;&#96;))</code></pre>
<pre><code>nonce length: 22
page script carries it: true
CSP: script-src 'nonce-&lt;random&gt;' 'strict-dynamic'; object-src 'none'; base-uri 'none'</code></pre>
<p><strong>In a real browser.</strong> To see CSP as a safety net, the demo serves a stored comment that skipped sanitizing (a bug), on one route without CSP and one with it, on 127.0.0.1 only:</p>
<pre><code>stored := template.HTML(&#96;&lt;script&gt;document.body.dataset.pwned = "yes";&lt;/script&gt;&#96; +
	&#96;&lt;img src="/nope" onerror="document.body.dataset.img = 'yes'"&gt;&#96;)</code></pre>
<p>Headless Chrome loads each page and prints the final DOM; the payload marks <code>&lt;body&gt;</code> if it runs. Real run on a laptop, trimmed:</p>
<pre><code>$ go run ./cmd/demo          # serves both pages on 127.0.0.1:54063
$ chrome --headless=new --dump-dom http://127.0.0.1:54063/nocsp | grep -o '&lt;body[^&gt;]*&gt;'
&lt;body data-pwned="yes" data-app="loaded" data-img="yes"&gt;

$ chrome --headless=new --enable-logging=stderr --dump-dom http://127.0.0.1:54063/csp
&lt;body data-app="loaded"&gt;
CONSOLE:4] "Executing inline script violates the following Content Security Policy
  directive 'script-src 'nonce-Hb73t5OGvJZZTenP10jbWw' 'strict-dynamic''. …"
CONSOLE:0] "Executing inline event handler violates the following Content Security
  Policy directive 'script-src 'nonce-Hb73t5OGvJZZTenP10jbWw' 'strict-dynamic''. …"</code></pre>
<p>Without CSP both injected payloads ran. With CSP, only the page's nonced script ran (<code>data-app="loaded"</code>), and the browser logged one violation per blocked payload. In production, add <code>report-to</code> to collect those violation reports: each one points at an injection bug to fix.</p>
<p><strong>Scenario (hypothetical).</strong> A support tool shows customer-submitted ticket titles to 40 agents. One title is <code>&lt;img src=x onerror=…&gt;</code> and the agent view uses <code>template.HTML</code> "to allow bold text". Every agent who opens the queue runs the script. Their session cookie is <code>HttpOnly</code>, so it can't be copied, but the script calls the admin API from inside the agent's browser and changes the email on 12 customer accounts. A nonce CSP would have blocked the handler; sanitizing would have removed it; plain escaping would never have let it in.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong><code>text/template</code> for HTML.</strong> Same syntax, zero escaping. Anything that writes HTML must import <code>html/template</code>; check the import in review.</li>
  <li><strong><code>template.HTML(userInput)</code> and friends.</strong> Each conversion is a promise that the value is safe. Allow it only for your own markup or bluemonday output, and grep for <code>template.HTML(</code>, <code>template.JS(</code> and <code>template.URL(</code>.</li>
  <li><strong><code>innerHTML</code> in front-end code.</strong> Server escaping does not help DOM-based XSS. Use <code>textContent</code>; frameworks escape by default, so search for their raw-HTML escape hatches (<code>dangerouslySetInnerHTML</code>, <code>v-html</code>).</li>
  <li><strong><code>javascript:</code> URLs.</strong> A URL can be perfectly HTML-escaped and still be code. Allow only <code>http</code>/<code>https</code> (and maybe <code>mailto</code>) for user-supplied links; <code>html/template</code> does this for <code>href</code> and <code>src</code>.</li>
  <li><strong>CSP with <code>'unsafe-inline'</code> or a static nonce.</strong> <code>'unsafe-inline'</code> without a nonce allows exactly what XSS injects; a nonce reused across responses (or cached in a shared page) can be copied into the payload. Generate a new nonce per response and don't cache nonce pages in shared caches.</li>
  <li><strong>Injection inside a trusted script.</strong> If untrusted data is pasted into a nonced <code>&lt;script&gt;</code> block with <code>text/template</code>, CSP allows it: the nonce is on the tag, not the content. Context escaping is still the fix.</li>
  <li><strong>Escaping on input instead of output.</strong> HTML-escaping before saving breaks the data for JSON APIs, emails and search, and still misses other contexts. Store raw text; escape for the context where it is rendered.</li>
</ul>
<div class="callout warn"><strong><code>HttpOnly</code> is not an XSS fix.</strong> It stops the session cookie from being read, but injected script still runs as the user in your origin and can call any API they can. Prevent the injection; treat <code>HttpOnly</code> and CSP as damage limits.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>XSS is untrusted data parsed as code by the browser: reflected (echoed), stored (saved and served), DOM-based (page JS into a sink).</li>
  <li>Escape for the context. <code>html/template</code> does it per context; <code>text/template</code> and <code>template.HTML(userInput)</code> turn it off.</li>
  <li>Accept user HTML only through an allowlist sanitizer like bluemonday.</li>
  <li>Add a per-response nonce CSP with <code>'strict-dynamic'</code> and <code>HttpOnly</code> cookies as safety nets, not as the fix.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#sql-injection">SQL Injection</a> · <a href="#csrf">CSRF</a> · <a href="#cors">CORS</a> · <a href="#waf">WAF</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;
CONTENT["ssrf"] = `
<p class="tldr"><strong>TL;DR</strong>: Server-side request forgery (SSRF) happens when your server fetches a URL that a user chose. The attacker can't reach your private network, but your server can, so they make it fetch for them: cloud metadata credentials, <code>localhost</code> admin pages, internal services. It is like a mailroom that delivers any envelope handed in at the front desk, including ones addressed to the vault. The fix is to check the <em>IP address the socket actually connects to</em>, on every connection, not the URL string.</p>

<h2>The problem it solves</h2>
<p>Many features fetch a URL for the user: link previews, "import from URL", avatars, webhooks, PDF renderers, RSS readers. The request leaves from <em>inside</em> your network, with your server's network position and often its credentials. Firewalls, security groups and "internal only" services all trust that position.</p>
<p>OWASP added SSRF to the Top 10 in 2021 as <strong>A10:2021</strong>, as the #1 pick of its community survey. In the 2025 list it is folded into <strong>A01:2025 Broken Access Control</strong>: the server is tricked into using access the user doesn't have. The best-known case is the <strong>Capital One breach (disclosed July 2019)</strong>: about 100 million people in the US and 6 million in Canada were affected. The federal complaint describes a misconfigured web application firewall on AWS; public analyses describe it as SSRF that obtained the firewall's IAM role credentials from the instance metadata service and used them to read S3 buckets.</p>

<h2>How it works</h2>
<p>The attacker sends a URL. The app checks it (or not), fetches it, and often returns the body or an error message that leaks what it saw. Even "blind" SSRF, with no body returned, can map internal ports by timing or trigger internal GETs that change state.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="An attacker on the internet sends a URL to your app; the app sits inside the private network and can reach a public site, the 169.254.169.254 metadata service, a localhost admin page and internal services.">
  <defs><marker id="arr-ssrf-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line dashed" d="M185 20 V310"/>
  <text x="95" y="36" text-anchor="middle" class="small">internet</text>
  <text x="270" y="36" text-anchor="middle" class="small">your private network</text>
  <rect class="box bad" x="20" y="110" width="140" height="70" rx="8"/>
  <text x="90" y="138" text-anchor="middle" class="title">attacker</text>
  <text x="90" y="158" text-anchor="middle" class="small">POST url=http://…</text>
  <path class="line" d="M160 132 H208" marker-end="url(#arr-ssrf-1)"/>
  <path class="line bad dashed" d="M210 172 H162" marker-end="url(#arr-ssrf-1)"/>
  <text x="90" y="210" text-anchor="middle" class="small">the response body</text>
  <text x="90" y="224" text-anchor="middle" class="small">comes back to them</text>
  <rect class="box accent" x="210" y="105" width="170" height="90" rx="8"/>
  <text x="295" y="132" text-anchor="middle" class="title">your app</text>
  <text x="295" y="152" text-anchor="middle" class="small">fetches the URL</text>
  <text x="295" y="168" text-anchor="middle" class="small">(preview, import,</text>
  <text x="295" y="182" text-anchor="middle" class="small">webhook, image)</text>
  <rect class="box ok" x="470" y="20" width="290" height="56" rx="8"/>
  <text x="615" y="44" text-anchor="middle" class="title">https://example.com/cat.png</text>
  <text x="615" y="63" text-anchor="middle" class="small">the intended target</text>
  <rect class="box bad" x="470" y="94" width="290" height="56" rx="8"/>
  <text x="615" y="118" text-anchor="middle" class="title">169.254.169.254 (metadata)</text>
  <text x="615" y="137" text-anchor="middle" class="small">instance identity, temporary IAM credentials</text>
  <rect class="box bad" x="470" y="168" width="290" height="56" rx="8"/>
  <text x="615" y="192" text-anchor="middle" class="title">127.0.0.1:8080/admin</text>
  <text x="615" y="211" text-anchor="middle" class="small">admin and debug endpoints with no auth</text>
  <rect class="box bad" x="470" y="242" width="290" height="56" rx="8"/>
  <text x="615" y="266" text-anchor="middle" class="title">10.0.x.x internal services</text>
  <text x="615" y="285" text-anchor="middle" class="small">Redis, Elasticsearch, Kubernetes API, DBs</text>
  <path class="line ok" d="M380 135 C420 135 430 48 468 48" marker-end="url(#arr-ssrf-1)"/>
  <path class="line bad" d="M380 145 C420 145 430 122 468 122" marker-end="url(#arr-ssrf-1)"/>
  <path class="line bad" d="M380 160 C420 160 430 196 468 196" marker-end="url(#arr-ssrf-1)"/>
  <path class="line bad" d="M380 175 C420 175 430 270 468 270" marker-end="url(#arr-ssrf-1)"/>
</svg>
<figcaption>Your server is a proxy into the private network. Every red target trusts it because of where it sits, not who is asking.</figcaption>
</figure>

<p><strong>Why the metadata service is the prize.</strong> AWS, GCP and Azure serve instance metadata on the link-local address <code>169.254.169.254</code> (AWS also on <code>[fd00:ec2::254]</code>). On AWS, a role attached to the instance hands out temporary credentials there. With <strong>IMDSv1</strong> one plain GET is enough, which is exactly what an SSRF can do. <strong>IMDSv2</strong> needs a session token first: a <code>PUT /latest/api/token</code> with an <code>X-aws-ec2-metadata-token-ttl-seconds</code> header (1 s to 6 h), then the token in an <code>X-aws-ec2-metadata-token</code> header on each GET. Most SSRF bugs can only send a GET with no custom headers, so they fail. AWS also rejects token <code>PUT</code>s carrying <code>X-Forwarded-For</code>, and the token response has an IP hop limit of 1 by default, so it can't travel past the instance (containers may need 2). IMDSv2 is defense in depth for one target; it doesn't protect your other internal services.</p>

<h3>The bypasses: what the check saw vs. where the socket went</h3>
<p>Almost every SSRF filter fails the same way: it checks one thing (a string, or a first DNS answer) and then connects to something else. These four are all reproduced in the example below.</p>
<figure class="diagram">
<svg viewBox="0 0 780 390" role="img" aria-label="Four bypasses. Decimal IP and IPv6-mapped addresses pass a string check but connect to 127.0.0.1. A redirect and DNS rebinding pass a resolve-and-check but the connection goes to 127.0.0.1.">
  <defs><marker id="arr-ssrf-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="130" y="28" text-anchor="middle" class="title">URL the attacker sends</text>
  <text x="390" y="28" text-anchor="middle" class="title">what the check sees</text>
  <text x="650" y="28" text-anchor="middle" class="title">where the socket connects</text>
  <rect class="box" x="20" y="44" width="220" height="54" rx="6"/>
  <text x="130" y="67" text-anchor="middle">http://2130706433/</text>
  <text x="130" y="85" text-anchor="middle" class="small">decimal form of 127.0.0.1</text>
  <rect class="box muted" x="280" y="44" width="220" height="54" rx="6"/>
  <text x="390" y="67" text-anchor="middle">no "127." prefix</text>
  <text x="390" y="85" text-anchor="middle" class="small">string check: pass</text>
  <rect class="box bad" x="540" y="44" width="220" height="54" rx="6"/>
  <text x="650" y="67" text-anchor="middle">127.0.0.1</text>
  <text x="650" y="85" text-anchor="middle" class="small">the OS resolver parses it as an IP</text>
  <rect class="box" x="20" y="114" width="220" height="54" rx="6"/>
  <text x="130" y="137" text-anchor="middle">http://[::ffff:127.0.0.1]/</text>
  <text x="130" y="155" text-anchor="middle" class="small">IPv4-mapped IPv6 address</text>
  <rect class="box muted" x="280" y="114" width="220" height="54" rx="6"/>
  <text x="390" y="137" text-anchor="middle">host "::ffff:127.0.0.1"</text>
  <text x="390" y="155" text-anchor="middle" class="small">string check: pass</text>
  <rect class="box bad" x="540" y="114" width="220" height="54" rx="6"/>
  <text x="650" y="137" text-anchor="middle">127.0.0.1</text>
  <text x="650" y="155" text-anchor="middle" class="small">dialed as plain IPv4</text>
  <rect class="box" x="20" y="184" width="220" height="54" rx="6"/>
  <text x="130" y="207" text-anchor="middle">http://attacker.example/go</text>
  <text x="130" y="225" text-anchor="middle" class="small">a real public server</text>
  <rect class="box muted" x="280" y="184" width="220" height="54" rx="6"/>
  <text x="390" y="207" text-anchor="middle">public IP</text>
  <text x="390" y="225" text-anchor="middle" class="small">resolve-and-check: pass</text>
  <rect class="box bad" x="540" y="184" width="220" height="54" rx="6"/>
  <text x="650" y="207" text-anchor="middle">302 → 127.0.0.1:8080</text>
  <text x="650" y="225" text-anchor="middle" class="small">the client follows; hop never checked</text>
  <rect class="box" x="20" y="254" width="220" height="54" rx="6"/>
  <text x="130" y="277" text-anchor="middle">http://rebind.example/</text>
  <text x="130" y="295" text-anchor="middle" class="small">attacker runs its DNS, TTL 0</text>
  <rect class="box muted" x="280" y="254" width="220" height="54" rx="6"/>
  <text x="390" y="277" text-anchor="middle">DNS #1: 203.0.113.10</text>
  <text x="390" y="295" text-anchor="middle" class="small">resolve-and-check: pass</text>
  <rect class="box bad" x="540" y="254" width="220" height="54" rx="6"/>
  <text x="650" y="277" text-anchor="middle">DNS #2: 127.0.0.1</text>
  <text x="650" y="295" text-anchor="middle" class="small">the dial resolves again</text>
  <path class="line" d="M240 71 H278" marker-end="url(#arr-ssrf-2)"/>
  <path class="line" d="M240 141 H278" marker-end="url(#arr-ssrf-2)"/>
  <path class="line" d="M240 211 H278" marker-end="url(#arr-ssrf-2)"/>
  <path class="line" d="M240 281 H278" marker-end="url(#arr-ssrf-2)"/>
  <path class="line bad" d="M500 71 H538" marker-end="url(#arr-ssrf-2)"/>
  <path class="line bad" d="M500 141 H538" marker-end="url(#arr-ssrf-2)"/>
  <path class="line bad" d="M500 211 H538" marker-end="url(#arr-ssrf-2)"/>
  <path class="line bad" d="M500 281 H538" marker-end="url(#arr-ssrf-2)"/>
  <rect class="box ok" x="20" y="326" width="740" height="50" rx="8"/>
  <text x="390" y="347" text-anchor="middle" class="title">Fix: check inside net.Dialer.Control, on the ip:port the socket is about to connect to</text>
  <text x="390" y="365" text-anchor="middle" class="small">it runs after DNS, for every connection: each redirect hop, each re-resolution, each address family</text>
</svg>
<figcaption>Time-of-check vs. time-of-use. The check and the connect must look at the same thing: the final IP.</figcaption>
</figure>

<h3>Where the safe check sits</h3>
<p>Go's <code>net.Dialer</code> has a <code>Control</code> hook that runs after the address is resolved and the socket is created, just before <code>connect</code>. Its <code>address</code> argument is a literal <code>ip:port</code>. Return an error and the dial fails. Because <code>http.Transport</code> dials once per new connection, every redirect hop and every fresh DNS answer passes through it.</p>
<figure class="diagram">
<svg viewBox="0 0 780 280" role="img" aria-label="Safe fetch pipeline: parse URL and allow only http or https, resolve DNS, then for each IP the Control hook runs DenyInternal; allowed IPs connect, blocked ones fail with ErrBlocked. A 3xx response goes through CheckRedirect and back to resolve.">
  <defs><marker id="arr-ssrf-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="50" width="130" height="64" rx="8"/>
  <text x="85" y="76" text-anchor="middle" class="title">parse URL</text>
  <text x="85" y="96" text-anchor="middle" class="small">http/https only</text>
  <rect class="box" x="190" y="50" width="130" height="64" rx="8"/>
  <text x="255" y="76" text-anchor="middle" class="title">resolve DNS</text>
  <text x="255" y="96" text-anchor="middle" class="small">may return many IPs</text>
  <rect class="box accent" x="360" y="40" width="190" height="84" rx="8"/>
  <text x="455" y="66" text-anchor="middle" class="title">Dialer.Control</text>
  <text x="455" y="86" text-anchor="middle" class="small">for each ip:port, just</text>
  <text x="455" y="101" text-anchor="middle" class="small">before connect(2):</text>
  <text x="455" y="116" text-anchor="middle" class="small">DenyInternal(ip:port)</text>
  <rect class="box ok" x="600" y="50" width="160" height="64" rx="8"/>
  <text x="680" y="76" text-anchor="middle" class="title">connect, fetch</text>
  <text x="680" y="96" text-anchor="middle" class="small">public unicast only</text>
  <rect class="box bad" x="360" y="166" width="190" height="50" rx="8"/>
  <text x="455" y="188" text-anchor="middle" class="title">refuse</text>
  <text x="455" y="205" text-anchor="middle" class="small">dial error wraps ErrBlocked</text>
  <path class="line" d="M150 82 H188" marker-end="url(#arr-ssrf-3)"/>
  <path class="line" d="M320 82 H358" marker-end="url(#arr-ssrf-3)"/>
  <path class="line ok" d="M550 82 H598" marker-end="url(#arr-ssrf-3)"/>
  <text x="574" y="74" text-anchor="middle" class="small">ok</text>
  <path class="line bad" d="M455 124 V164" marker-end="url(#arr-ssrf-3)"/>
  <text x="470" y="148" class="small">private, loopback, link-local…</text>
  <path class="line dashed" d="M680 114 V232 H255 V116" marker-end="url(#arr-ssrf-3)"/>
  <text x="680" y="252" text-anchor="end" class="small">3xx: CheckRedirect (max 3 hops, http/https),</text>
  <text x="680" y="268" text-anchor="end" class="small">then the new host goes through the same dial check</text>
</svg>
<figcaption>One choke point. No code path can open a connection without passing the IP check.</figcaption>
</figure>

<table>
  <tr><th>Bypass</th><th>Example</th><th>Why a naive check fails</th><th>Fix</th></tr>
  <tr><td><strong>Alternate IPv4 forms</strong></td><td><code>2130706433</code>, <code>127.1</code>, <code>0x7f000001</code></td><td>String prefixes don't match, but the resolver (getaddrinfo on macOS here) turns them into 127.0.0.1</td><td>Check the resolved IP, never the host string</td></tr>
  <tr><td><strong>IPv6 forms</strong></td><td><code>[::ffff:127.0.0.1]</code>, <code>[::1]</code>, <code>[fd00:ec2::254]</code></td><td>IPv4 denylists don't know IPv6; mapped addresses hide an IPv4 inside</td><td><code>netip.Addr.Unmap()</code>, then <code>IsLoopback</code>, <code>IsPrivate</code>, …</td></tr>
  <tr><td><strong>Redirects</strong></td><td>public URL → <code>302 Location: http://127.0.0.1/</code></td><td>Only the first URL was validated</td><td>Check at dial time (covers each hop); limit hops; or disable redirects</td></tr>
  <tr><td><strong>DNS rebinding</strong></td><td>TTL-0 name: public IP first, 127.0.0.1 next</td><td>Check and connect do separate lookups (TOCTOU)</td><td>Check inside <code>Dialer.Control</code>, or resolve once and dial that IP</td></tr>
  <tr><td><strong>Parser differentials</strong></td><td><code>http://good.example@evil.example/</code>, backslashes, odd encodings</td><td>Your validator and your HTTP client disagree on the host</td><td>Use one parser (<code>net/url</code>) and check the IP, not the parse</td></tr>
  <tr><td><strong>Other schemes</strong></td><td><code>file:///etc/passwd</code>, <code>gopher://</code></td><td>Some clients (curl, libraries) speak many protocols</td><td>Allow only <code>http</code>/<code>https</code>; Go's client speaks only these by default</td></tr>
</table>

<h2>Example</h2>
<p>The safe client. <code>DenyInternal</code> uses <code>net/netip</code> predicates plus a few ranges netip has no helper for; <code>NewSafeClient</code> wires it into <code>Dialer.Control</code> and turns off proxies from the environment.</p>
<pre><code>var ErrBlocked = errors.New("ssrf: blocked destination")

// Ranges netip has no predicate for.
var extraDeny = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),     // "this network"; 0.0.0.0 reaches localhost on many OSes
	netip.MustParsePrefix("100.64.0.0/10"), // shared address space (carrier-grade NAT)
	netip.MustParsePrefix("192.0.0.0/24"),  // IETF protocol assignments
	netip.MustParsePrefix("198.18.0.0/15"), // benchmarking
	netip.MustParsePrefix("240.0.0.0/4"),   // reserved, incl. 255.255.255.255
}

// DenyInternal allows only public unicast addresses.
func DenyInternal(ap netip.AddrPort) error {
	ip := ap.Addr().Unmap() // ::ffff:127.0.0.1 is 127.0.0.1
	if !ip.IsValid() || ip.IsUnspecified() || ip.IsLoopback() || ip.IsPrivate() ||
		ip.IsLinkLocalUnicast() || ip.IsMulticast() || ip.IsInterfaceLocalMulticast() {
		return fmt.Errorf("%w: %s", ErrBlocked, ip)
	}
	for _, p := range extraDeny {
		if p.Contains(ip) {
			return fmt.Errorf("%w: %s", ErrBlocked, ip)
		}
	}
	return nil
}

// NewSafeClient checks every address the client actually connects to.
// Control runs after DNS resolution, just before connect(2), for every
// attempt: first request, each redirect hop, each re-resolved name.
func NewSafeClient(policy func(netip.AddrPort) error) *http.Client {
	dialer := &amp;net.Dialer{
		Timeout: 5 * time.Second,
		Control: func(network, address string, _ syscall.RawConn) error {
			ap, err := netip.ParseAddrPort(address)
			if err != nil {
				return err
			}
			return policy(ap)
		},
	}
	return &amp;http.Client{
		Timeout: 10 * time.Second,
		Transport: &amp;http.Transport{
			Proxy:                 nil, // HTTP_PROXY would make the proxy dial, not us
			DialContext:           dialer.DialContext,
			TLSHandshakeTimeout:   5 * time.Second,
			ResponseHeaderTimeout: 5 * time.Second,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) &gt;= 3 {
				return errors.New("ssrf: too many redirects")
			}
			if req.URL.Scheme != "http" &amp;&amp; req.URL.Scheme != "https" {
				return fmt.Errorf("%w: scheme %q", ErrBlocked, req.URL.Scheme)
			}
			return nil // the new hop's IP is checked again at dial time
		},
	}
}</code></pre>
<p>The decision for metadata addresses is unit-tested, so no packet is ever sent to them. <code>ExampleDenyInternal</code> loops over addresses and prints the verdict; its pinned output (<code>go test</code> passes):</p>
<pre><code># DenyInternal(addr:80)
169.254.169.254          BLOCK
fd00:ec2::254            BLOCK
::ffff:169.254.169.254   BLOCK
127.0.0.1                BLOCK
::1                      BLOCK
0.0.0.0                  BLOCK
10.0.12.7                BLOCK
172.20.0.5               BLOCK
192.168.1.1              BLOCK
100.64.0.1               BLOCK
fe80::1                  BLOCK
93.184.215.14            allow
2606:4700::1111          allow</code></pre>
<p>The vulnerable side: a string denylist (shown) and a "resolve, check, then fetch with a normal client" variant (<code>CheckThenFetch</code>, not shown). Both look reasonable in code review.</p>
<pre><code>// NaiveHostCheck: a denylist on the hostname string. Common, and wrong.
func NaiveHostCheck(raw string) error {
	u, err := url.Parse(raw)
	if err != nil {
		return err
	}
	h := u.Hostname()
	for _, bad := range []string{"localhost", "127.", "10.", "192.168.", "169.254."} {
		if h == bad || strings.HasPrefix(h, bad) {
			return fmt.Errorf("%w: host %q", ErrBlocked, h)
		}
	}
	return nil
}</code></pre>
<p><strong>The attack run.</strong> <code>cmd/demo</code> starts two <code>httptest</code> servers on 127.0.0.1: an <em>internal admin</em> server that returns a fake secret, and an <em>attacker</em> server that serves a page and a <code>302</code> to the admin server. A small fake DNS plays the attacker's name server: <code>attacker.example</code> points at the attacker server, and <code>rebind.example</code> answers <code>203.0.113.10</code> (a documentation range, never dialed) once, then <code>127.0.0.1</code>. In the rebinding row, the first answer was used when the URL was saved and checked. One test-only rule treats the attacker server's port as "the internet", since everything really runs on loopback. Real output (macOS laptop run; port numbers left out):</p>
<pre><code>$ go run ./cmd/demo
public page
  string check:     200 hello from the internet
  check-then-fetch: 200 hello from the internet
  safe dialer:      200 hello from the internet
plain loopback
  string check:     rejected (ssrf: blocked destination: host "127.0.0.1")
  check-then-fetch: rejected (ssrf: blocked destination: 127.0.0.1)
  safe dialer:      blocked at dial: 127.0.0.1
decimal IP 2130706433
  string check:     LEAKED db_password=example-db-password
  check-then-fetch: rejected (ssrf: blocked destination: 127.0.0.1)
  safe dialer:      blocked at dial: 127.0.0.1
IPv6-mapped ::ffff:127.0.0.1
  string check:     LEAKED db_password=example-db-password
  check-then-fetch: rejected (ssrf: blocked destination: 127.0.0.1)
  safe dialer:      blocked at dial: 127.0.0.1
302 redirect to 127.0.0.1
  string check:     LEAKED db_password=example-db-password
  check-then-fetch: LEAKED db_password=example-db-password
  safe dialer:      blocked at dial: 127.0.0.1
DNS rebinding
  string check:     LEAKED db_password=example-db-password
  check-then-fetch: LEAKED db_password=example-db-password
  safe dialer:      blocked at dial: 127.0.0.1</code></pre>
<p>The string check leaks in four of six cases. Resolve-then-fetch fixes the encodings but leaks on the redirect and on rebinding: the client connects to something it never checked. The safe dialer blocks all five attacks and still fetches the public page. The decimal row is OS-dependent: macOS's resolver parses <code>2130706433</code> as an IP; Go's pure-Go resolver (usual on Linux) may treat it as a DNS name instead. Don't rely on that: the dial-time check handles both.</p>
<p><strong>Real-world scenario (hypothetical numbers).</strong> A SaaS app sends webhooks from an EC2 instance with an attached role and IMDSv1 enabled. A customer registers <code>http://169.254.169.254/latest/meta-data/iam/security-credentials/app-role</code> as a webhook URL; the delivery log shows the response body. The role's keys last hours and can read all customers' S3 exports. Fixes, by reach: the dial-time check (blocks this and the <code>10.0.0.0/8</code> Redis next door), never echoing response bodies in the delivery log, IMDSv2 required (hop limit 1), a narrowly scoped role (<a href="#iam">IAM</a>), and webhook delivery from a separate egress-only subnet.</p>

<h3>Defense layers</h3>
<table>
  <tr><th>Layer</th><th>Control</th><th>Stops</th><th>Doesn't stop</th></tr>
  <tr><td>Product</td><td>Host allowlist, when the feature only needs a few hosts (best option)</td><td>Almost everything</td><td>Open redirects on allowed hosts (keep the IP check too)</td></tr>
  <tr><td>Application</td><td>Dial-time IP check, scheme allowlist, hop limit, no raw responses</td><td>Encodings, redirects, rebinding</td><td>Bugs in other code paths that use a plain client</td></tr>
  <tr><td>Network</td><td>Egress proxy (e.g. Smokescreen-style) or a separate subnet with deny-by-default egress</td><td>Every client in the process, any language</td><td>Calls to things the proxy itself may reach</td></tr>
  <tr><td>Cloud</td><td>IMDSv2 required, hop limit 1, least-privilege roles</td><td>Credential theft through simple GET SSRF</td><td>Access to other internal services</td></tr>
</table>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Checking the hostname string.</strong> Decimal, hex, short and IPv6-mapped forms, plus any DNS name, walk past it. Real output above: 4 of 6 leaked. OWASP also warns against denylists and regexes for this.</li>
  <li><strong>Checking before the redirect.</strong> Go's <code>http.Client</code> follows up to 10 redirects by default. Validating only the first URL validates nothing. Check at dial time, cap hops in <code>CheckRedirect</code>, or return <code>http.ErrUseLastResponse</code> to not follow at all.</li>
  <li><strong>TOCTOU with DNS.</strong> "Resolve, check, then <code>http.Get(url)</code>" resolves twice. With a TTL-0 record the attacker picks a different answer for the second lookup. Check the address that is actually connected.</li>
  <li><strong>Trusting <code>url.Parse</code> normalisation.</strong> It doesn't turn <code>2130706433</code> into an IP, and other parsers (a proxy, curl, a library in another language) may read the same string differently. The only reliable fact is the socket's peer IP.</li>
  <li><strong>Forgetting the other clients.</strong> One safe client doesn't help if an image library, a PDF renderer or an SDK fetches URLs with its own client. Also unset <code>Proxy</code>: with <code>HTTP_PROXY</code> set, the proxy dials, and your Control hook only sees the proxy's IP.</li>
  <li><strong>Leaking through errors.</strong> "connection refused" vs. "timeout" maps open ports. Return one generic error; log the detail (<a href="#logging">logging</a>).</li>
  <li><strong>Blocking too little.</strong> Remember IPv6 (<code>::1</code>, <code>fc00::/7</code>, <code>fe80::/10</code>), <code>0.0.0.0</code> (reaches localhost on many systems) and the carrier-grade NAT range <code>100.64.0.0/10</code>. A WAF rule for <code>169.254</code> in the query string is no substitute (<a href="#waf">WAF</a>).</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Any feature that fetches a user-supplied URL turns your server into a proxy into your private network; cloud metadata credentials are the usual prize.</li>
  <li>Check the IP the socket connects to, inside <code>net.Dialer.Control</code>, with <code>netip</code> predicates after <code>Unmap()</code>: it covers encodings, redirects and DNS rebinding in one place.</li>
  <li>Layer it: host allowlists where possible, no raw responses, a deny-by-default egress proxy or subnet, IMDSv2 and least-privilege roles.</li>
  <li>String checks and "check then fetch" leak: 4 of 6 and 2 of 6 attacks got through in the run above.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#iam">IAM</a> · <a href="#dns">DNS</a> · <a href="#waf">WAF</a> · <a href="#webhooks">Webhooks</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#real-world-web-defense-stack">Real-World Web Defense Stack</a></p>
`;
CONTENT["real-world-web-defense-stack"] = `
<p class="tldr"><strong>TL;DR</strong>: No single control stops web attacks. A real stack puts one cheap, specific control at each point on the request path: the edge absorbs floods, a WAF drops known payloads, the Go server sets timeouts and limits, middleware handles rate limits, CORS, CSRF and security headers, and the code itself escapes HTML, binds SQL parameters and checks outbound IPs. Think of an airport: the perimeter fence, the ID check, the X-ray, the gate agent and the locked cockpit door each catch different things, and each assumes the one before it will sometimes fail.</p>

<h2>The problem it solves</h2>
<p>The seven pages before this one each cover one threat: <a href="#waf">WAF</a>, <a href="#ddos-protection">DDoS Protection</a>, <a href="#cors">CORS</a>, <a href="#csrf">CSRF</a>, <a href="#sql-injection">SQL Injection</a>, <a href="#xss">XSS</a> and <a href="#ssrf">SSRF</a>. In a real service they meet in one request path, and the failures are at the seams:</p>
<ul>
  <li>The team bought a WAF and stopped fixing code. The first payload the rules don't know walks straight through.</li>
  <li>Someone added CORS headers "to fix CSRF", or turned on SameSite cookies "so we don't need CORS". They solve different problems.</li>
  <li>The CSP header is set in the HTML handler but not on the error pages or the new admin route.</li>
  <li>The app has perfect input checks, but <code>http.Server</code> has no timeouts, so 200 slow connections take it down.</li>
  <li>The link-preview feature was written by a different team, with <code>http.Get(userURL)</code>.</li>
</ul>
<p>This page follows one request from the internet to the database and back out again, names which layer stops which attack, and then attacks one Go server built twice: once naked, once with every layer on.</p>

<h2>How it works: the request path</h2>
<figure class="diagram">
<svg viewBox="0 0 780 495" role="img" aria-label="Request path: client, anycast CDN with DDoS scrubbing, WAF, load balancer, then one Go process with server timeouts, a middleware chain (body limit, rate limit, security headers, CORS, CSRF, router), handlers, and three sinks: html/template, database/sql, safe http.Client.">
  <defs><marker id="arr-rwwd-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="26" width="100" height="70" rx="8"/>
  <text x="70" y="46" text-anchor="middle" class="title">Client</text>
  <text x="70" y="64" text-anchor="middle" class="small">browser, bot,</text>
  <text x="70" y="79" text-anchor="middle" class="small">attacker</text>
  <rect class="box accent" x="140" y="26" width="170" height="70" rx="8"/>
  <text x="225" y="46" text-anchor="middle" class="title">Anycast CDN</text>
  <text x="225" y="64" text-anchor="middle" class="small">+ DDoS scrubbing</text>
  <text x="225" y="79" text-anchor="middle" class="small">stops: floods, SYN</text>
  <rect class="box accent" x="330" y="26" width="150" height="70" rx="8"/>
  <text x="405" y="46" text-anchor="middle" class="title">WAF</text>
  <text x="405" y="64" text-anchor="middle" class="small">CRS, virtual patches</text>
  <text x="405" y="79" text-anchor="middle" class="small">stops: known payloads</text>
  <rect class="box accent" x="500" y="26" width="150" height="70" rx="8"/>
  <text x="575" y="46" text-anchor="middle" class="title">Load balancer</text>
  <text x="575" y="64" text-anchor="middle" class="small">TLS, conn limits</text>
  <text x="575" y="79" text-anchor="middle" class="small">stops: bad TLS, idle</text>
  <path class="line" d="M120 61 H138" marker-end="url(#arr-rwwd-1)"/>
  <path class="line" d="M310 61 H328" marker-end="url(#arr-rwwd-1)"/>
  <path class="line" d="M480 61 H498" marker-end="url(#arr-rwwd-1)"/>
  <text x="664" y="50" class="small">origin IP only</text>
  <text x="664" y="66" class="small">reachable from</text>
  <text x="664" y="82" class="small">the edge</text>
  <rect class="box muted" x="20" y="128" width="740" height="352" rx="12"/>
  <path class="line" d="M575 96 V114 H88 V188" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box" x="34" y="190" width="108" height="54" rx="8"/>
  <text x="88" y="210" text-anchor="middle" class="title">MaxBytes</text>
  <text x="88" y="228" text-anchor="middle" class="small">1 MiB body</text>
  <text x="88" y="262" text-anchor="middle" class="small">huge bodies</text>
  <path class="line" d="M142 217 H154" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box" x="156" y="190" width="108" height="54" rx="8"/>
  <text x="210" y="210" text-anchor="middle" class="title">Rate limit</text>
  <text x="210" y="228" text-anchor="middle" class="small">per IP → 429</text>
  <text x="210" y="262" text-anchor="middle" class="small">bursts, scrapers</text>
  <path class="line" d="M264 217 H276" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box" x="278" y="190" width="108" height="54" rx="8"/>
  <text x="332" y="210" text-anchor="middle" class="title">Sec headers</text>
  <text x="332" y="228" text-anchor="middle" class="small">CSP, HSTS</text>
  <text x="332" y="262" text-anchor="middle" class="small">XSS blast radius</text>
  <path class="line" d="M386 217 H398" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box" x="400" y="190" width="108" height="54" rx="8"/>
  <text x="454" y="210" text-anchor="middle" class="title">CORS</text>
  <text x="454" y="228" text-anchor="middle" class="small">origin allowlist</text>
  <text x="454" y="262" text-anchor="middle" class="small">cross-origin reads</text>
  <path class="line" d="M508 217 H520" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box" x="522" y="190" width="108" height="54" rx="8"/>
  <text x="576" y="210" text-anchor="middle" class="title">CSRF</text>
  <text x="576" y="228" text-anchor="middle" class="small">Sec-Fetch-Site</text>
  <text x="576" y="262" text-anchor="middle" class="small">forged POSTs</text>
  <path class="line" d="M630 217 H642" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box" x="644" y="190" width="108" height="54" rx="8"/>
  <text x="698" y="210" text-anchor="middle" class="title">Router</text>
  <text x="698" y="228" text-anchor="middle" class="small">ServeMux</text>
  <text x="104" y="150" class="small">http.Server: ReadHeaderTimeout, ReadTimeout, WriteTimeout, MaxHeaderBytes</text>
  <text x="104" y="166" class="small">stop slowloris and oversized headers before any handler runs</text>
  <path class="line" d="M698 244 V288" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box" x="34" y="290" width="718" height="48" rx="8"/>
  <text x="393" y="310" text-anchor="middle" class="title">Handlers (business logic)</text>
  <text x="393" y="328" text-anchor="middle" class="small">authz checks, validation, no side effects on GET</text>
  <rect class="box ok" x="34" y="380" width="226" height="70" rx="8"/>
  <text x="147" y="400" text-anchor="middle" class="title">html/template</text>
  <text x="147" y="418" text-anchor="middle" class="small">contextual escaping</text>
  <text x="147" y="433" text-anchor="middle" class="small">stops: XSS</text>
  <path class="line" d="M147 338 V378" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box ok" x="280" y="380" width="226" height="70" rx="8"/>
  <text x="393" y="400" text-anchor="middle" class="title">database/sql</text>
  <text x="393" y="418" text-anchor="middle" class="small">? placeholders, least priv.</text>
  <text x="393" y="433" text-anchor="middle" class="small">stops: SQL injection</text>
  <path class="line" d="M393 338 V378" marker-end="url(#arr-rwwd-1)"/>
  <rect class="box ok" x="526" y="380" width="226" height="70" rx="8"/>
  <text x="639" y="400" text-anchor="middle" class="title">Safe http.Client</text>
  <text x="639" y="418" text-anchor="middle" class="small">IP check at dial time</text>
  <text x="639" y="433" text-anchor="middle" class="small">stops: SSRF</text>
  <path class="line" d="M639 338 V378" marker-end="url(#arr-rwwd-1)"/>
  <text x="390" y="472" text-anchor="middle" class="title">One Go process: middleware runs outside-in, sinks are where data leaves</text>
</svg>
<figcaption>Every request crosses the same layers in the same order. Edge layers (accent) are usually managed services; the Go process owns everything inside the grey box. The green sinks are where untrusted data turns into HTML, SQL or an outbound connection, so that is where the real fix for injection bugs lives.</figcaption>
</figure>

<h3>The layers, outside in</h3>
<ol>
  <li><strong>Edge: anycast CDN and DDoS scrubbing.</strong> Absorbs volumetric and protocol floods far from your servers. Only works if attackers can't reach the origin IP directly, so lock the origin's firewall to the edge's ranges (<a href="#ddos-protection">DDoS Protection</a>, <a href="#cdn">CDN</a>).</li>
  <li><strong>WAF.</strong> Inspects L7 requests against rules such as the OWASP Core Rule Set. Good at noisy scanners and at buying time with a virtual patch while the real fix ships. Not a substitute for the fix (<a href="#waf">WAF</a>).</li>
  <li><strong>Load balancer / reverse proxy.</strong> Terminates TLS, caps connections, and is often where request-size and header limits are enforced first (<a href="#load-balancing">Load Balancing</a>, <a href="#reverse-proxies">Reverse Proxies</a>).</li>
  <li><strong>The Go server itself.</strong> <code>ReadHeaderTimeout</code>, <code>ReadTimeout</code>, <code>WriteTimeout</code>, <code>IdleTimeout</code> and <code>MaxHeaderBytes</code>. They are all zero (no timeout) or generous by default; see the defaults table below.</li>
  <li><strong>Middleware, outside in.</strong> Body limit and rate limit first, because they are the cheapest way to say no (<a href="#rate-limiting">Rate Limiting</a>). Security headers next, so every response gets them, including 403s and 404s. Then the CORS allowlist (answers preflights), then CSRF protection (rejects cross-site POSTs), then the router.</li>
  <li><strong>Sinks.</strong> <code>html/template</code> escapes by context (<a href="#xss">XSS</a>); <code>database/sql</code> with <code>?</code> placeholders keeps data out of the SQL grammar (<a href="#sql-injection">SQL Injection</a>); a dedicated outbound client refuses private and link-local IPs at dial time (<a href="#ssrf">SSRF</a>).</li>
</ol>
<p>The order matters. A rate limiter placed after an expensive auth middleware still lets a flood burn CPU on auth. Security headers set inside one handler miss every response that never reaches it.</p>

<h3>Threat → layer → control</h3>
<table>
  <tr><th>Threat</th><th>First layer that should stop it</th><th>Control</th><th>Backstop</th><th>Page</th></tr>
  <tr><td>Volumetric / SYN flood</td><td>Edge</td><td>Anycast + scrubbing, SYN cookies</td><td>Origin reachable only from the edge</td><td><a href="#ddos-protection">DDoS Protection</a></td></tr>
  <tr><td>L7 flood, scraping burst</td><td>Edge rate rules, then app</td><td>Per-IP / per-key token bucket, 429</td><td>Cheap endpoints, caches, cost alerts</td><td><a href="#rate-limiting">Rate Limiting</a></td></tr>
  <tr><td>Slowloris, huge headers</td><td>Proxy, then <code>http.Server</code></td><td><code>ReadHeaderTimeout</code>, <code>MaxHeaderBytes</code></td><td>Connection limits at the LB</td><td><a href="#ddos-protection">DDoS Protection</a></td></tr>
  <tr><td>Known exploit, scanner</td><td>WAF</td><td>CRS rules, virtual patch</td><td>Patched code and dependencies</td><td><a href="#waf">WAF</a></td></tr>
  <tr><td>SQL injection</td><td>Code (sink)</td><td>Placeholders, allowlisted identifiers</td><td>WAF rules; least-privilege DB user</td><td><a href="#sql-injection">SQL Injection</a></td></tr>
  <tr><td>XSS</td><td>Code (sink)</td><td><code>html/template</code>, sanitizer for rich text</td><td>CSP with nonces, <code>HttpOnly</code> cookies</td><td><a href="#xss">XSS</a></td></tr>
  <tr><td>CSRF</td><td>Middleware</td><td><code>http.CrossOriginProtection</code> (Fetch Metadata)</td><td><code>SameSite=Lax</code> cookies</td><td><a href="#csrf">CSRF</a></td></tr>
  <tr><td>Cross-origin data read</td><td>Middleware</td><td>Exact-match CORS allowlist, <code>Vary: Origin</code></td><td>Don't send credentials where not needed</td><td><a href="#cors">CORS</a></td></tr>
  <tr><td>SSRF</td><td>Code (outbound client)</td><td>IP check in <code>net.Dialer.Control</code></td><td>Egress proxy / firewall, IMDSv2</td><td><a href="#ssrf">SSRF</a></td></tr>
</table>
<p>The pattern: injection bugs (SQLi, XSS, SSRF) are fixed where the data is <em>used</em>, and edge layers only reduce noise. Abuse of volume (floods, bursts, slow clients) is stopped as far out as possible, because every layer it reaches costs more.</p>

<h3>Defaults to start with</h3>
<p>These are the values in the Example (the test only shortens the header timeout). They are reasonable starting points, not standards: measure your own traffic and tune.</p>
<table>
  <tr><th>Setting</th><th>Start with</th><th>Go default / why</th></tr>
  <tr><td><code>ReadHeaderTimeout</code></td><td>5 s</td><td>Zero, meaning no limit of its own (falls back to <code>ReadTimeout</code>, also zero). The slowloris fix.</td></tr>
  <tr><td><code>ReadTimeout</code> / <code>WriteTimeout</code></td><td>10 s / 10 s</td><td>Zero. Raise <code>WriteTimeout</code> or use <code>http.ResponseController</code> for streaming routes (<a href="#timeouts">Timeouts</a>).</td></tr>
  <tr><td><code>IdleTimeout</code></td><td>60 s</td><td>Falls back to <code>ReadTimeout</code>; idle keep-alives hold sockets.</td></tr>
  <tr><td><code>MaxHeaderBytes</code></td><td>16 KiB</td><td><code>DefaultMaxHeaderBytes</code> is 1 MB.</td></tr>
  <tr><td>Request body</td><td><code>http.MaxBytesHandler</code>, 1 MiB</td><td>No limit by default.</td></tr>
  <tr><td>Rate limit</td><td>10 req/s, burst 20, per client</td><td>None. Key on authenticated user or API key when you have one.</td></tr>
  <tr><td><code>Content-Security-Policy</code></td><td><code>script-src 'nonce-…' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'</code></td><td>Fresh nonce per response. Roll out with <code>Content-Security-Policy-Report-Only</code> first.</td></tr>
  <tr><td><code>Strict-Transport-Security</code></td><td><code>max-age=63072000; includeSubDomains</code></td><td>Ramp up from a short <code>max-age</code>; browser preload lists need at least one year plus <code>preload</code> (<a href="https://hstspreload.org/">hstspreload.org</a>).</td></tr>
  <tr><td>Other headers</td><td><code>X-Content-Type-Options: nosniff</code>, <code>Referrer-Policy: strict-origin-when-cross-origin</code></td><td>Cheap, and break almost nothing.</td></tr>
  <tr><td>Session cookie</td><td><code>Secure; HttpOnly; SameSite=Lax</code></td><td>Defense in depth for CSRF and cookie theft.</td></tr>
  <tr><td>CORS</td><td>Exact origin allowlist, <code>Vary: Origin</code>, <code>Max-Age: 600</code></td><td>No CORS headers at all unless a browser on another origin needs to read you.</td></tr>
  <tr><td>Outbound client</td><td>5 s timeout, ≤ 3 redirects, no env proxy, dial-time IP check</td><td><code>http.DefaultClient</code> has no timeout and dials anything.</td></tr>
  <tr><td>Database user</td><td>DML on its own tables only; no DDL, no file or admin rights</td><td>Limits the blast radius when an injection does land.</td></tr>
</table>

<h3>When one layer fails: an incident</h3>
<p>Layers matter most on the day one of them is wrong. A <strong>hypothetical</strong> incident, with invented times and numbers:</p>
<figure class="diagram">
<svg viewBox="0 0 780 255" role="img" aria-label="Hypothetical incident timeline: WAF blocks a scanner, a stored XSS gets through via template.HTML, CSP refuses the inline script, CSP reports trigger an alert, then the fix and follow-up.">
  <defs><marker id="arr-rwwd-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box ok" x="16" y="20" width="136" height="112" rx="8"/>
  <text x="84" y="40" text-anchor="middle" class="title">Scanner blocked</text>
  <text x="84" y="58" text-anchor="middle" class="small">SQLi probes on</text>
  <text x="84" y="73" text-anchor="middle" class="small">/api/users: WAF</text>
  <text x="84" y="88" text-anchor="middle" class="small">returns 403s,</text>
  <text x="84" y="103" text-anchor="middle" class="small">nothing to do</text>
  <path class="line" d="M84 132 V166"/>
  <text x="84" y="190" text-anchor="middle" class="small">Day 0 10:02</text>
  <path class="line" d="M152 76 H168" marker-end="url(#arr-rwwd-2)"/>
  <rect class="box bad" x="170" y="20" width="136" height="112" rx="8"/>
  <text x="238" y="40" text-anchor="middle" class="title">XSS is stored</text>
  <text x="238" y="58" text-anchor="middle" class="small">profile bio shown</text>
  <text x="238" y="73" text-anchor="middle" class="small">via template.HTML;</text>
  <text x="238" y="88" text-anchor="middle" class="small">payload split so</text>
  <text x="238" y="103" text-anchor="middle" class="small">no WAF rule fires</text>
  <path class="line" d="M238 132 V166"/>
  <text x="238" y="190" text-anchor="middle" class="small">Day 2 14:30</text>
  <path class="line" d="M306 76 H322" marker-end="url(#arr-rwwd-2)"/>
  <rect class="box ok" x="324" y="20" width="136" height="112" rx="8"/>
  <text x="392" y="40" text-anchor="middle" class="title">CSP blocks it</text>
  <text x="392" y="58" text-anchor="middle" class="small">inline script has</text>
  <text x="392" y="73" text-anchor="middle" class="small">no nonce: refused;</text>
  <text x="392" y="88" text-anchor="middle" class="small">browsers send</text>
  <text x="392" y="103" text-anchor="middle" class="small">violation reports</text>
  <path class="line" d="M392 132 V166"/>
  <text x="392" y="190" text-anchor="middle" class="small">Day 2 14:31</text>
  <path class="line" d="M460 76 H476" marker-end="url(#arr-rwwd-2)"/>
  <rect class="box accent" x="478" y="20" width="136" height="112" rx="8"/>
  <text x="546" y="40" text-anchor="middle" class="title">Alert fires</text>
  <text x="546" y="58" text-anchor="middle" class="small">CSP reports jump</text>
  <text x="546" y="73" text-anchor="middle" class="small">from ~0 to 400/h;</text>
  <text x="546" y="88" text-anchor="middle" class="small">on-call finds the</text>
  <text x="546" y="103" text-anchor="middle" class="small">one template</text>
  <path class="line" d="M546 132 V166"/>
  <text x="546" y="190" text-anchor="middle" class="small">Day 2 15:40</text>
  <path class="line" d="M614 76 H630" marker-end="url(#arr-rwwd-2)"/>
  <rect class="box ok" x="632" y="20" width="136" height="112" rx="8"/>
  <text x="700" y="40" text-anchor="middle" class="title">Fix + follow-up</text>
  <text x="700" y="58" text-anchor="middle" class="small">drop template.HTML,</text>
  <text x="700" y="73" text-anchor="middle" class="small">sanitize, purge rows,</text>
  <text x="700" y="88" text-anchor="middle" class="small">add a battery test,</text>
  <text x="700" y="103" text-anchor="middle" class="small">postmortem</text>
  <path class="line" d="M700 132 V166"/>
  <text x="700" y="190" text-anchor="middle" class="small">Day 3</text>
  <path class="line" d="M16 170 H764" marker-end="url(#arr-rwwd-2)"/>
  <text x="390" y="222" text-anchor="middle" class="small">Without CSP: the script runs as every viewer. HttpOnly hides the session cookie,</text>
  <text x="390" y="238" text-anchor="middle" class="small">but the script can still call the API with that cookie (post, change email, delete).</text>
</svg>
<figcaption>The WAF did its job on the noisy attack and missed the quiet one. The code had one bypass (<code>template.HTML</code> on a "trusted" field). CSP turned a breach into an alert. The follow-up fixes the sink, cleans the data and adds a regression test, instead of adding one more WAF rule.</figcaption>
</figure>
<p>Two lessons. First, every layer here caught or missed something, and the outcome depended on having more than one. Second, the CSP violation reports were the detection. Without reporting, the blocked attack would have been invisible, and the bug would have stayed until someone added <code>'unsafe-inline'</code> "to fix a broken widget". Send reports somewhere you <a href="#alerts">alert</a> on (<a href="#logging">Logging</a>).</p>

<h2>Example</h2>
<p>One Go app with five routes: user search (SQL), comments (stored HTML), <code>/api/me</code> (credentialed JSON), and a link preview that fetches a URL. <code>NewServer</code> builds it two ways. <code>Naked</code> is what a quick prototype looks like; <code>Hardened</code> adds every layer from the diagram that lives inside the process. The edge (CDN, scrubbing, WAF) is outside the process and covered on its own pages. Code is in <code>stack.go</code>; <code>go vet</code> is clean; deps are the standard library, <code>golang.org/x/time/rate</code> and the pure-Go <code>modernc.org/sqlite</code>.</p>

<h3>1. The wiring</h3>
<p>Read the middleware lines bottom to top: the last one wrapped is the first one to run. The naked build also reflects any <code>Origin</code> with credentials, the most common CORS mistake.</p>
<pre><code>// NewServer wires the request path from the edge inwards. The CDN, DDoS
// scrubbing and WAF sit in front of this process; everything below runs here.
func NewServer(db *sql.DB, o Options) *http.Server {
	a := &amp;app{db: db, o: o, fetch: http.DefaultClient}
	if o.Hardened {
		a.fetch = safeClient()
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/users", a.users)
	mux.HandleFunc("GET /api/me", a.me)
	mux.HandleFunc("POST /api/preview", a.preview)
	mux.HandleFunc("GET /comments", a.listComments)
	mux.HandleFunc("POST /comments", a.addComment)

	var h http.Handler = mux
	srv := &amp;http.Server{Handler: h}
	if !o.Hardened {
		h = naiveCORS(h)
		srv.Handler = h
		return srv // no timeouts, no limits: the defaults
	}
	h = http.NewCrossOriginProtection().Handler(h) // CSRF
	h = corsAllowlist(h)                           // CORS
	h = securityHeaders(h)                         // CSP nonce, HSTS, nosniff
	h = perIPLimit(h, 10, 20)                      // burst control
	h = http.MaxBytesHandler(h, 1&lt;&lt;20)             // 1 MiB bodies
	srv.Handler = h
	srv.ReadHeaderTimeout = o.HeaderTimeout // slowloris
	srv.ReadTimeout = 10 * time.Second
	srv.WriteTimeout = 10 * time.Second
	srv.IdleTimeout = 60 * time.Second
	srv.MaxHeaderBytes = 16 &lt;&lt; 10
	return srv
}</code></pre>
<p>The handlers branch on <code>Hardened</code> at each sink: <code>fmt.Sprintf</code> vs a <code>?</code> placeholder, <code>text/template</code> vs <code>html/template</code>, <code>http.DefaultClient</code> vs the safe client.</p>

<h3>2. Headers on every response</h3>
<p>Set in middleware, so 403s from the CSRF check and 404s from the router get them too. The nonce goes into the request context for the template:</p>
<pre><code>func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b := make([]byte, 16)
		rand.Read(b)
		nonce := base64.StdEncoding.EncodeToString(b)
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'self'; script-src 'nonce-"+nonce+
			"' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
		h.Set("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), nonceKey{}, nonce)))
	})
}</code></pre>

<h3>3. The outbound client</h3>
<p>The IP is checked in <code>Control</code>, after DNS resolution, on the address actually being dialed. That covers redirects and DNS rebinding, which a check on the URL string can't:</p>
<pre><code>// AllowedIP is the dial-time decision: public unicast only.
func AllowedIP(ip netip.Addr) bool {
	ip = ip.Unmap() // ::ffff:127.0.0.1 is 127.0.0.1
	return ip.IsGlobalUnicast() &amp;&amp; !ip.IsPrivate() &amp;&amp; !ip.IsLoopback() &amp;&amp;
		!ip.IsLinkLocalUnicast() // 169.254.0.0/16 holds cloud metadata
}
func safeClient() *http.Client {
	d := &amp;net.Dialer{
		Timeout: 3 * time.Second,
		// Control runs after DNS, on the exact IP being dialed, for every
		// connection, including ones made while following redirects.
		Control: func(_, address string, _ syscall.RawConn) error {
			ap, err := netip.ParseAddrPort(address)
			if err != nil || !AllowedIP(ap.Addr()) {
				return errBlocked
			}
			return nil
		},
	}
	return &amp;http.Client{
		Timeout: 5 * time.Second,
		Transport: &amp;http.Transport{
			Proxy:       nil, // no env proxy that would dial for us
			DialContext: d.DialContext,
		},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) &gt;= 3 {
				return errors.New("too many redirects")
			}
			return nil
		},
	}
}</code></pre>

<h3>4. The attack battery</h3>
<p>A test starts both builds on <code>127.0.0.1</code>, plus a fake internal admin server, and runs the same seven attacks against each. Part of it:</p>
<pre><code>func battery(t *testing.T, base, adminURL string) map[string]string {
	out := map[string]string{}

	// 1. SQL injection: a classic tautology in a query parameter.
	body, _ := get(t, base+"/api/users?"+url.Values{"name": {"' OR '1'='1"}}.Encode(), nil)
	out["sqli"] = fmt.Sprintf("%d rows returned", strings.Count(body, &#96;"email"&#96;))

	// 2. Stored XSS: post a script, then load the page that shows comments.
	post(t, base+"/comments", url.Values{"body": {"&lt;script&gt;alert(1)&lt;/script&gt;"}}, nil)
	page, h := get(t, base+"/comments", nil)
	if strings.Contains(page, "&lt;script&gt;alert(1)") {
		out["stored-xss"] = "raw &lt;script&gt; in page, no CSP"
	} else if strings.Contains(page, "&amp;lt;script&amp;gt;") &amp;&amp; h.Get("Content-Security-Policy") != "" {
		out["stored-xss"] = "escaped (&amp;lt;script&amp;gt;) + CSP nonce"
	}

	// 3. CSRF: a form on another site posting with the victim's cookies.
	code := post(t, base+"/comments", url.Values{"body": {"spam"}}, http.Header{
		"Sec-Fetch-Site": {"cross-site"}, "Origin": {"https://evil.example"}})
	out["csrf"] = fmt.Sprint(code, " ", http.StatusText(code))
	// … CORS, SSRF, slow headers and burst follow the same pattern</code></pre>
<p>Real output from one laptop run (the slow-header test uses a 1 s <code>ReadHeaderTimeout</code> to keep the test quick):</p>
<pre><code>$ go test -v -count=1 .
=== RUN   TestAttackBattery
ATTACK        NAKED                                    HARDENED
sqli          3 rows returned                          0 rows returned
stored-xss    raw &lt;script&gt; in page, no CSP             escaped (&amp;lt;script&amp;gt;) + CSP nonce
csrf          201 Created                              403 Forbidden
cors          ACAO: https://evil.example, creds: true  no ACAO header (browser hides body)
ssrf          200 "internal admin: dele…"              403 "blocked destination"
slow-headers  conn still held after 3s                 server closed it after 1.0s
burst         0/50 got 429                             30/50 got 429
dial decision for 169.254.169.254: allowed=false (decided, never requested)
--- PASS: TestAttackBattery (4.01s)
PASS
ok  	example.com/rwwd	4.209s</code></pre>
<p>How to read it, row by row:</p>
<ul>
  <li><strong>sqli</strong>: the tautology dumped all 3 users from the naked build; the placeholder made it a search for a user literally named <code>' OR '1'='1</code>.</li>
  <li><strong>stored-xss</strong>: <code>text/template</code> wrote the script tag verbatim; <code>html/template</code> escaped it, and the response also carries a nonce CSP as a second line.</li>
  <li><strong>csrf</strong>: a cross-site form post created a comment on the naked build; <code>CrossOriginProtection</code> refused it from <code>Sec-Fetch-Site: cross-site</code> alone. No tokens needed.</li>
  <li><strong>cors</strong>: the naked build told browsers that <code>evil.example</code> may read <code>/api/me</code> with cookies. The allowlist sends nothing, so the browser keeps the response from the page's script.</li>
  <li><strong>ssrf</strong>: the naked preview fetched the internal admin page and handed it to the attacker; the safe client refused to dial a loopback IP. The cloud metadata address is checked as a decision only; the test never sends a request to it.</li>
  <li><strong>slow-headers</strong>: with no <code>ReadHeaderTimeout</code>, a half-sent request holds a connection (and a goroutine) for as long as the client likes. With it, the server hangs up after 1 s.</li>
  <li><strong>burst</strong>: with burst 20 and a few tokens already spent by earlier attacks, 30 of 50 back-to-back requests got 429.</li>
</ul>

<h3>5. Replaying the incident in a real browser</h3>
<p>To check that CSP really stops the stored payload, a tiny server renders the attacker's comment through <code>template.HTML</code> (the bug from the timeline), once without CSP and once with the stack's policy. Headless Chrome loads each page and dumps the DOM after scripts run:</p>
<pre><code>// The attacker's stored comment, as it sits in the database.
const stored = &#96;&lt;script&gt;document.title = "pwned: " + document.cookie&lt;/script&gt;&#96;

var page = template.Must(template.New("p").Parse(
	&#96;&lt;html&gt;&lt;head&gt;&lt;title&gt;comments&lt;/title&gt;&lt;/head&gt;&lt;body&gt;
&lt;p&gt;{{.Comment}}&lt;/p&gt;
&lt;script nonce="{{.Nonce}}"&gt;console.log("app script ran")&lt;/script&gt;
&lt;/body&gt;&lt;/html&gt;&#96;))

func render(w http.ResponseWriter, nonce string) {
	page.Execute(w, map[string]any{
		"Comment": template.HTML(stored), // BUG: "it's already sanitized"
		"Nonce":   nonce,
	})
}</code></pre>
<p>Real output, with Chrome's log prefixes shortened to <code>CONSOLE</code> and the long violation message trimmed with <code>…</code>:</p>
<pre><code>$ chrome --headless --dump-dom http://127.0.0.1:18431/nocsp
CONSOLE "app script ran", source: http://127.0.0.1:18431/nocsp (3)
&lt;html&gt;&lt;head&gt;&lt;title&gt;pwned: &lt;/title&gt;&lt;/head&gt;&lt;body&gt;
&lt;p&gt;&lt;script&gt;document.title = "pwned: " + document.cookie&lt;/script&gt;&lt;/p&gt;
&lt;script nonce="n0nce"&gt;console.log("app script ran")&lt;/script&gt;
$ chrome --headless --dump-dom http://127.0.0.1:18431/csp
CONSOLE "Executing inline script violates the following Content Security Policy directive 'script-src 'nonce-n0nce' 'strict-dynamic''. … The action has been blocked.", source: http://127.0.0.1:18431/csp (2)
CONSOLE "app script ran", source: http://127.0.0.1:18431/csp (3)
&lt;html&gt;&lt;head&gt;&lt;title&gt;comments&lt;/title&gt;&lt;/head&gt;&lt;body&gt;
&lt;p&gt;&lt;script&gt;document.title = "pwned: " + document.cookie&lt;/script&gt;&lt;/p&gt;
&lt;script nonce=""&gt;console.log("app script ran")&lt;/script&gt;</code></pre>
<p>Without CSP the injected script ran and rewrote the title. With CSP, the injected tag is still in the DOM (the bug is still there) but Chrome refused to run it, while the app's own nonced script still ran. Chrome also hides the nonce value from the DOM (<code>nonce=""</code>) so injected markup can't read it and reuse it. That is the right mental model: CSP doesn't remove the bug, it takes away the payoff. The fix is still deleting <code>template.HTML</code>.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Relying on one layer.</strong> "We have a WAF" or "we use an ORM" each leave whole classes open. Map every threat to a first control and a backstop, like the table above, and look for empty cells.</li>
  <li><strong>WAF rules instead of fixes.</strong> A virtual patch buys days, not a pass. Payloads can be encoded, split across fields or sent in a part of the body the WAF doesn't inspect. Open a ticket to fix the sink the same day you add the rule.</li>
  <li><strong>Mixing up CORS and CSRF.</strong> CORS decides who may <em>read</em> a response in a browser; it does not stop the request from being sent. CSRF protection decides whether a cross-site <em>write</em> is accepted. A permissive CORS policy can even break your CSRF defense, by letting another origin read the token.</li>
  <li><strong>Security headers on some routes only.</strong> Headers set in one handler skip error pages, static files and the route someone adds next month. Set them in the outermost middleware (or at the proxy) and assert them in a test.</li>
  <li><strong>Middleware in the wrong order.</strong> CSRF checks after the handler ran, or rate limits after an expensive auth lookup, protect nothing. Cheap rejections go first.</li>
  <li><strong>Forgetting the server's own defaults.</strong> Zero timeouts and a 1 MB header limit are fine for a demo and bad on the internet. They are the cheapest fix on this page.</li>
  <li><strong>CSP that can't fail safely.</strong> <code>'unsafe-inline'</code> or wide host allowlists make the policy decorative. Use nonces or hashes, start in report-only mode, and actually read the reports.</li>
  <li><strong>Rate limits keyed on a spoofable header.</strong> Trusting <code>X-Forwarded-For</code> from anyone lets one client be a thousand IPs. Only trust it from your own proxies, and prefer user or API-key keys when available.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Defend in layers along the request path: edge for volume, WAF for known noise, server settings and middleware for protocol abuse, and the code at each sink for injection.</li>
  <li>Fix injection bugs where data is used (templates, SQL, outbound dials). Edge layers reduce noise; they are never the fix.</li>
  <li>Put cross-cutting controls (headers, rate limits, CSRF, CORS) in middleware, in a deliberate order, so no route can forget them.</li>
  <li>Keep an attack battery in your tests that runs against the real handler chain, so a regression in any layer fails CI.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#waf">WAF</a> · <a href="#ddos-protection">DDoS Protection</a> · <a href="#xss">XSS</a> · <a href="#sql-injection">SQL Injection</a> · <a href="#ssrf">SSRF</a> · <a href="#rate-limiting">Rate Limiting</a></p>
`;
