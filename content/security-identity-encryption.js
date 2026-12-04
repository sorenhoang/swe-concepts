CONTENT["secrets-management"] = `
<p class="tldr"><strong>TL;DR</strong>: A secret is any value that grants access: a database password, an API key, a signing key, a TLS private key. Secrets management means keeping them out of code, images and logs; storing them in one audited place; giving each workload only the secrets it needs; and replacing them often, ideally with <strong>short-lived dynamic credentials</strong> that expire on their own. Think of hotel key cards instead of one copied master key: each works for one room and stops at checkout.</p>

<h2>The problem it solves</h2>
<p>A secret is only as safe as its least protected copy. The first copy lands in a <code>.env</code> file, then in git, a Docker layer, a CI log, a chat message. None of them tell you when someone reads them. A year later nobody knows who has the production DB password, and rotating it is scary because nobody knows what will break.</p>
<p>Secrets management answers four questions: <strong>where does the secret live</strong> (one store, encrypted, audited), <strong>who can read it</strong> (per-workload, least privilege, see <a href="#iam">IAM</a>), <strong>how does it reach the app</strong> (at runtime, not at build time), and <strong>how is it replaced</strong> (rotation, revocation, expiry).</p>

<h2>How it works</h2>
<p><strong>One source of truth, delivered at runtime.</strong> The secret lives in a store: HashiCorp Vault (or its fork OpenBao), a cloud secret manager, or encrypted Kubernetes Secrets. The workload proves <em>who it is</em> with an identity it already has (a Kubernetes service account token, a cloud role), never with another secret baked into the image. The store checks a policy and returns only the secrets that identity may read. A delivery layer (Vault Agent, External Secrets Operator, the Secrets Store CSI driver, or an SDK) puts the value in a file or in memory. Every read is audited.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="A workload authenticates with its identity to a secret store, the store checks policy and returns a secret, a delivery agent writes it to a mounted file, and the app reads the file. Every read goes to an audit log.">
  <defs><marker id="arr-sec-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="20" y="20" width="330" height="260" rx="10"/>
  <text x="185" y="42" text-anchor="middle" class="title">pod / VM / function</text>
  <rect class="box" x="40" y="60" width="290" height="56" rx="8"/>
  <text x="185" y="83" text-anchor="middle">identity it already has</text>
  <text x="185" y="102" text-anchor="middle" class="small">service account token, cloud role, SPIFFE ID</text>
  <rect class="box accent" x="40" y="138" width="290" height="56" rx="8"/>
  <text x="185" y="161" text-anchor="middle">delivery agent</text>
  <text x="185" y="180" text-anchor="middle" class="small">Vault Agent, ESO, CSI driver, or SDK</text>
  <rect class="box ok" x="40" y="214" width="290" height="50" rx="8"/>
  <text x="185" y="235" text-anchor="middle">app reads /run/secrets/db-password</text>
  <text x="185" y="252" text-anchor="middle" class="small">reloads when the file changes</text>
  <path class="line" d="M185 194 V212" marker-end="url(#arr-sec-1)"/>
  <rect class="box accent" x="470" y="60" width="290" height="134" rx="10"/>
  <text x="615" y="84" text-anchor="middle" class="title">secret store</text>
  <text x="615" y="106" text-anchor="middle" class="small">1. verify identity (auth method)</text>
  <text x="615" y="126" text-anchor="middle" class="small">2. policy: may orders-api read this path?</text>
  <text x="615" y="146" text-anchor="middle" class="small">3. return static value, or mint a</text>
  <text x="615" y="162" text-anchor="middle" class="small">dynamic credential with a lease</text>
  <text x="615" y="182" text-anchor="middle" class="small">encrypted at rest, versioned</text>
  <rect class="box" x="470" y="220" width="290" height="44" rx="8"/>
  <text x="615" y="240" text-anchor="middle">audit log</text>
  <text x="615" y="256" text-anchor="middle" class="small">who read what, when</text>
  <path class="line" d="M330 100 H468" marker-end="url(#arr-sec-1)"/>
  <text x="400" y="92" text-anchor="middle" class="small">login with identity</text>
  <path class="line" d="M468 166 H332" marker-end="url(#arr-sec-1)"/>
  <text x="400" y="158" text-anchor="middle" class="small">secret + TTL</text>
  <path class="line dashed" d="M615 194 V218" marker-end="url(#arr-sec-1)"/>
</svg>
<figcaption>Secret zero is solved with an identity the platform already gives the workload, not with another secret in the image.</figcaption>
</figure>

<p><strong>Static vs dynamic secrets.</strong> A <em>static</em> secret is a value someone stored: a third-party API key, a password you created. Vault's KV v2 engine keeps versions of it, so you can read or roll back to an older one. A <em>dynamic</em> secret does not exist until a client asks. Vault's database engine creates a brand-new Postgres user for each request and returns it with a <strong>lease</strong>: a TTL, a lease id and a renewable flag. The client renews the lease while it needs access; when the lease expires or is revoked, Vault deletes the user. A leaked dynamic credential is useful only until its TTL runs out, and every credential maps to one client in the audit log.</p>
<figure class="diagram">
<svg viewBox="0 0 780 260" role="img" aria-label="Timeline: a static password is valid from creation until someone remembers to rotate it, months later. Dynamic credentials are minted per instance with a 1 hour lease, renewed, and revoked automatically when the instance stops or the lease expires.">
  <defs><marker id="arr-sec-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="48" class="title">static</text>
  <text x="20" y="66" class="small">one shared password</text>
  <rect class="box bad" x="150" y="36" width="600" height="34" rx="6"/>
  <text x="450" y="58" text-anchor="middle" class="small">valid for months: every pod, laptop, CI job and leaked copy can use it</text>
  <text x="20" y="128" class="title">dynamic</text>
  <text x="20" y="146" class="small">one user per instance</text>
  <rect class="box ok" x="150" y="100" width="170" height="26" rx="5"/>
  <text x="235" y="117" text-anchor="middle" class="small">pod A: lease 1 h</text>
  <rect class="box ok" x="320" y="100" width="130" height="26" rx="5"/>
  <text x="385" y="117" text-anchor="middle" class="small">renewed</text>
  <text x="458" y="117" class="small">pod stops → revoked</text>
  <rect class="box ok" x="260" y="136" width="170" height="26" rx="5"/>
  <text x="345" y="153" text-anchor="middle" class="small">pod B: lease 1 h</text>
  <text x="438" y="153" class="small">not renewed → expires, user dropped</text>
  <rect class="box bad" x="520" y="172" width="90" height="26" rx="5"/>
  <text x="565" y="189" text-anchor="middle" class="small">leaked copy</text>
  <path class="line bad" d="M610 185 H668"/>
  <text x="674" y="189" class="small">dies at TTL</text>
  <path class="line" d="M150 222 H750" marker-end="url(#arr-sec-2)"/>
  <text x="450" y="244" text-anchor="middle" class="small">time</text>
</svg>
<figcaption>Dynamic secrets turn "rotate the password" into "let it expire". The real run below shows a 1-minute lease ending with the Postgres role dropped.</figcaption>
</figure>

<p><strong>Rotation without downtime.</strong> Changing a password in one step breaks every client that still holds the old one. Overlap the two: keep two valid credentials during the switch. AWS Secrets Manager calls this the <em>alternating users</em> strategy (two DB users, the rotation flips between them, staging labels <code>AWSPENDING</code>, <code>AWSCURRENT</code> and <code>AWSPREVIOUS</code> track the versions). The same pattern works for API keys and webhook signing secrets: accept both, switch the sender, then retire the old one.</p>
<figure class="diagram">
<svg viewBox="0 0 780 230" role="img" aria-label="Dual credential rotation: create B while A is still valid, publish B to the store, clients reload and move to B, wait for the longest cache, then revoke A.">
  <defs><marker id="arr-sec-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="60" class="title">credential A</text>
  <rect class="box ok" x="140" y="42" width="460" height="28" rx="5"/>
  <text x="370" y="61" text-anchor="middle" class="small">valid (current, then previous)</text>
  <rect class="box muted" x="600" y="42" width="160" height="28" rx="5"/>
  <text x="680" y="61" text-anchor="middle" class="small">revoked</text>
  <text x="20" y="110" class="title">credential B</text>
  <rect class="box ok" x="220" y="92" width="540" height="28" rx="5"/>
  <text x="490" y="111" text-anchor="middle" class="small">created, then becomes current</text>
  <path class="line" d="M140 160 H760" marker-end="url(#arr-sec-3)"/>
  <path class="line" d="M220 154 V166 M370 154 V166 M600 154 V166"/>
  <text x="220" y="184" text-anchor="middle" class="small">1. create B</text>
  <text x="220" y="198" text-anchor="middle" class="small">(both work)</text>
  <text x="360" y="184" text-anchor="middle" class="small">2. store: B current</text>
  <text x="360" y="198" text-anchor="middle" class="small">clients reload</text>
  <text x="485" y="184" text-anchor="middle" class="small">3. wait &gt; longest</text>
  <text x="485" y="198" text-anchor="middle" class="small">cache/pool lifetime</text>
  <text x="620" y="184" text-anchor="middle" class="small">4. revoke A</text>
  <text x="620" y="198" text-anchor="middle" class="small">(watch auth errors)</text>
</svg>
<figcaption>The overlap window must be longer than the slowest client's reload. Revoking A early is the classic self-inflicted outage.</figcaption>
</figure>

<h3>Where secrets leak</h3>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Mindmap of where secrets leak: git history, container images, environment variables, logs and errors, CI output, crash dumps and support bundles.">
  <path class="line" d="M390 150 L150 50 M390 150 L150 150 M390 150 L150 250 M390 150 L630 50 M390 150 L630 150 M390 150 L630 250"/>
  <ellipse class="box bad" cx="390" cy="150" rx="78" ry="34"/><text x="390" y="146" text-anchor="middle" class="title">a secret</text><text x="390" y="163" text-anchor="middle" class="small">leaks through…</text>
  <rect class="box" x="30" y="22" width="240" height="56" rx="10"/><text x="150" y="44" text-anchor="middle" class="title">git history</text><text x="150" y="63" text-anchor="middle" class="small">"deleted" in a later commit, still there</text>
  <rect class="box" x="30" y="122" width="240" height="56" rx="10"/><text x="150" y="144" text-anchor="middle" class="title">container images</text><text x="150" y="163" text-anchor="middle" class="small">COPY .env, ARG/ENV in docker history</text>
  <rect class="box" x="30" y="222" width="240" height="56" rx="10"/><text x="150" y="244" text-anchor="middle" class="title">environment variables</text><text x="150" y="263" text-anchor="middle" class="small">/proc/PID/environ, child processes</text>
  <rect class="box" x="510" y="22" width="240" height="56" rx="10"/><text x="630" y="44" text-anchor="middle" class="title">logs and errors</text><text x="630" y="63" text-anchor="middle" class="small">printed config, DSN in an error string</text>
  <rect class="box" x="510" y="122" width="240" height="56" rx="10"/><text x="630" y="144" text-anchor="middle" class="title">CI output</text><text x="630" y="163" text-anchor="middle" class="small">set -x, debug steps, artifacts</text>
  <rect class="box" x="510" y="222" width="240" height="56" rx="10"/><text x="630" y="244" text-anchor="middle" class="title">dumps and debug pages</text><text x="630" y="263" text-anchor="middle" class="small">core dumps, /debug/vars, support zips</text>
</svg>
<figcaption>Every path is a copy you can't revoke. Scanning catches some; short lifetimes limit the damage from the rest.</figcaption>
</figure>
<p>Environment variables are better than hard-coded values, but they are copied into every child process, readable in <code>/proc/&lt;pid&gt;/environ</code> by the same user (and root), included in many crash reports, and often dumped by debug endpoints and "print the config at startup" code. A file mounted from a tmpfs volume with mode <code>0400</code> is read on purpose, can be reloaded when it changes, and doesn't spread to children.</p>

<h3>Secret stores compared</h3>
<table>
  <tr><th>Option</th><th>What it is</th><th>Dynamic secrets / rotation</th><th>Good fit</th></tr>
  <tr><td><strong>HashiCorp Vault / OpenBao</strong></td><td>Self-hosted or managed secrets server: KV v2 (versioned), database, PKI and cloud engines, many auth methods</td><td>Yes: leases, renew, revoke; per-request DB users</td><td>Multi-cloud, on-prem, many kinds of secrets; you run (or pay for) a critical service</td></tr>
  <tr><td><strong>AWS Secrets Manager</strong></td><td>Managed store, IAM-controlled, versions with staging labels</td><td>Scheduled rotation via Lambda or managed rotation; single-user or alternating-users</td><td>Workloads on AWS, RDS passwords</td></tr>
  <tr><td><strong>GCP Secret Manager</strong></td><td>Managed store with numbered versions, IAM per secret</td><td>Rotation schedules send notifications; your code does the rotating</td><td>Workloads on GCP</td></tr>
  <tr><td><strong>Azure Key Vault</strong></td><td>Managed store for secrets, keys and certificates</td><td>Rotation for keys and certificates; secrets via events and your code</td><td>Workloads on Azure</td></tr>
  <tr><td><strong>Kubernetes Secrets</strong></td><td>API objects, values only base64-encoded; stored in etcd</td><td>No; whatever writes them must rotate</td><td>The last mile into pods. Turn on encryption at rest (<code>EncryptionConfiguration</code>, KMS v2) and tight RBAC</td></tr>
  <tr><td><strong>External Secrets Operator</strong></td><td>Controller that syncs values from Vault or a cloud store into Kubernetes Secrets</td><td>Inherits the store's rotation; refresh interval</td><td>Keep the source of truth outside the cluster, still mount normal Secrets</td></tr>
  <tr><td><strong>Sealed Secrets</strong></td><td><code>kubeseal</code> encrypts a Secret with the in-cluster controller's public key; only the controller can decrypt</td><td>No</td><td>GitOps: the encrypted <code>SealedSecret</code> is safe to commit</td></tr>
  <tr><td><strong>SOPS</strong></td><td>Encrypts the values (not keys) in YAML/JSON/env files with KMS, age or PGP</td><td>No</td><td>Config repos and Terraform/Helm values where diffs must stay readable</td></tr>
</table>

<h2>Example</h2>
<p><strong>1. Read the secret from a mounted file and reload it.</strong> Kubernetes Secret volumes, Vault Agent and the CSI driver all write files and update them in place when the value changes. The service reads the file at startup (and fails fast if it is missing), polls it, and hands the newest value to the DB pool for <em>new</em> connections. The <code>Value</code> type prints as <code>[redacted]</code>, so a stray <code>log.Printf("%+v", cfg)</code> doesn't leak it; logs show a short hash instead, which is enough to tell versions apart.</p>
<pre><code>// Value is a secret that never prints itself: fmt, %v, %+v and JSON-ish
// debug dumps all show "[redacted]".
type Value struct{ b []byte }

func (Value) String() string           { return "[redacted]" }
func (v Value) Reveal() string         { return string(v.b) } // only at the point of use
func (v Value) Fingerprint() string    { s := sha256.Sum256(v.b); return fmt.Sprintf("sha256:%x", s[:4]) }
func (v Value) Equal(other Value) bool { return bytes.Equal(v.b, other.b) }

// File holds the current value; Open reads it once at startup and fails fast,
// Current() returns it under an RWMutex (not shown).

// Watch polls the file and calls onChange after the value changes.
// Polling compares content, so it also works with Kubernetes' atomic
// symlink swap, where the file's own mtime never changes.
// Polling is simple and portable; use fsnotify for sub-second reloads.
func (f *File) Watch(ctx context.Context, every time.Duration, onChange func(old, new Value)) {
	t := time.NewTicker(every)
	defer t.Stop()
	for {
		select {
		case &lt;-ctx.Done():
			return
		case &lt;-t.C:
		}
		v, err := f.read()
		if err != nil {
			continue // mid-swap or briefly missing: keep the last good value
		}
		f.mu.Lock()
		old := f.cur
		changed := !old.Equal(v)
		f.cur = v
		f.mu.Unlock()
		if changed {
			onChange(old, v)
		}
	}
}</code></pre>
<pre><code>func Example() {
	dir, _ := os.MkdirTemp("", "secret")
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "db-password") // e.g. /var/run/secrets/db/password
	os.WriteFile(path, []byte("example-pass-v1&#92;n"), 0o400)

	f, err := secretfile.Open(path)
	if err != nil {
		panic(err)
	}
	pw := f.Current()
	fmt.Println("loaded:", pw.Fingerprint())
	fmt.Printf("debug dump: %v / %+v&#92;n", pw, struct{ DBPassword secretfile.Value }{pw})

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	changed := make(chan struct{})
	go f.Watch(ctx, 10*time.Millisecond, func(old, new secretfile.Value) {
		fmt.Println("rotated:", old.Fingerprint(), "-&gt;", new.Fingerprint())
		close(changed)
	})

	// The secret store rotates the password and rewrites the mounted file.
	os.Chmod(path, 0o600)
	os.WriteFile(path, []byte("example-pass-v2&#92;n"), 0o400)
	&lt;-changed
	fmt.Println("new connections use:", f.Current().Fingerprint())
}</code></pre>
<pre><code>$ go test -run Example -v
loaded: sha256:22cb1311
debug dump: [redacted] / {DBPassword:[redacted]}
rotated: sha256:22cb1311 -&gt; sha256:2e0f7fed
new connections use: sha256:2e0f7fed
PASS</code></pre>

<p><strong>2. Vault KV v2: versioned static secrets</strong> (a real <code>hashicorp/vault</code> dev-mode container, Vault v2.2.2, local only; dev mode keeps everything in memory and must never be used for real secrets):</p>
<pre><code>$ vault kv put secret/orders-api db_password=example-pass-v1
… version            1
$ vault kv put secret/orders-api db_password=example-pass-v2
… version            2
$ vault kv get secret/orders-api
… version            2
======= Data =======
Key            Value
---            -----
db_password    example-pass-v2
$ vault kv get -version=1 -field=db_password secret/orders-api
example-pass-v1</code></pre>

<p><strong>3. Vault dynamic database credentials.</strong> Same Vault, plus a throwaway Postgres container. The role has a 1-minute TTL so we can watch it expire. Vault creates a real Postgres role per read and drops it when the lease ends:</p>
<pre><code>$ vault secrets enable database
Success! Enabled the database secrets engine at: database/
$ vault write database/config/app plugin_name=postgresql-database-plugin &#92;
    allowed_roles=orders-api &#92;
    connection_url='postgresql://{{username}}:{{password}}@swe-secid-a-pg:5432/app?sslmode=disable' &#92;
    username=postgres password=example-root-password
Success! Data written to: database/config/app
$ vault write database/roles/orders-api db_name=app default_ttl=1m max_ttl=5m &#92;
    creation_statements="CREATE ROLE &#92;"{{name}}&#92;" WITH LOGIN PASSWORD '{{password}}'
      VALID UNTIL '{{expiration}}'; GRANT SELECT ON ALL TABLES IN SCHEMA public TO &#92;"{{name}}&#92;";"
Success! Data written to: database/roles/orders-api
$ vault read database/creds/orders-api
Key                Value
---                -----
lease_id           database/creds/orders-api/yU9ES9bHjOObYX98qWSL1qYG
lease_duration     1m
lease_renewable    true
password           &lt;redacted&gt;
username           v-token-orders-a-cPTeYske4KhD1cL6hDBj-1796380756

# in Postgres, right after the read (10:39:20 UTC)
$ psql -c "SELECT rolname, rolvaliduntil FROM pg_roles WHERE rolname LIKE 'v-%'"
                     rolname                      |     rolvaliduntil
--------------------------------------------------+------------------------
 v-token-orders-a-cPTeYske4KhD1cL6hDBj-1796380756 | 2026-12-04 10:40:21+00
(1 row)

# 75 s later (10:40:36 UTC): the lease expired and Vault dropped the role
$ psql -c "SELECT rolname, rolvaliduntil FROM pg_roles WHERE rolname LIKE 'v-%'"
 rolname | rolvaliduntil
---------+---------------
(0 rows)</code></pre>
<p>In production: a TTL like 1 hour, renewed by the app or Vault Agent.</p>

<p><strong>4. A Kubernetes Secret is not encrypted.</strong> On a local kind cluster with the default config, the value is plain base64, and etcd holds it in plain text:</p>
<pre><code>$ kubectl -n orders create secret generic orders-db --from-literal=password=example-db-password
secret/orders-db created
$ kubectl -n orders get secret orders-db -o jsonpath={.data.password}
ZXhhbXBsZS1kYi1wYXNzd29yZA==
$ kubectl -n orders get secret orders-db -o jsonpath={.data.password} | base64 -d
example-db-password

# on the control-plane node, reading etcd directly (no EncryptionConfiguration)
$ etcdctl get /registry/secrets/orders/orders-db --print-value-only | strings
Secret
orders-db
…
password
example-db-password
Opaque</code></pre>
<p>Anyone with etcd access or an etcd backup reads it, and anyone who can create a pod in the namespace can mount it. Enable encryption at rest with a KMS v2 provider (stable since Kubernetes v1.29; it does envelope encryption with a key in your cloud KMS, see <a href="#encryption-at-rest">encryption at rest</a>) and restrict <code>get</code>/<code>list</code> on Secrets with RBAC.</p>

<p><strong>5. Deleting a secret does not remove it from git.</strong> A throwaway repo: commit a password, then replace it with a placeholder in the next commit. Scanning only the files finds nothing; scanning the history finds it (real run, gitleaks v8.30.1 via Docker; the fake value is redacted):</p>
<pre><code>$ git log --oneline
92d46ed remove password from config
a13bc54 add config
4562e2d init
$ cat config.yaml                     # the working tree looks clean
db:
  host: db.internal
  password: &#36;{DB_PASSWORD}

$ docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.30.1 dir /repo --no-banner
INF scanned ~80 bytes (80 bytes) in 2.1ms
INF no leaks found                    # exit 0

$ docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.30.1 git /repo -v --redact --no-banner
Finding:     password: "REDACTED"
Secret:      REDACTED
RuleID:      generic-api-key
Entropy:     4.584962
File:        config.yaml
Line:        3
Commit:      a13bc54b9045465079b2d638d466e79ec727d50d
Fingerprint: a13bc54b9045465079b2d638d466e79ec727d50d:config.yaml:generic-api-key:3

INF 3 commits scanned.
WRN leaks found: 1                    # exit 1: fails the CI job</code></pre>
<p>Run the same scan as a pre-commit hook (gitleaks and trufflehog both ship one) and in CI on every push. GitHub push protection blocks pushes that contain secrets in its supported formats; it is on by default for users pushing to public repositories, and repository-level push protection must be enabled.</p>

<p><strong>When a key leaks: rotate first, then clean up.</strong> Order matters, because the secret is already copied the moment it was pushed (forks, clones, CI caches, scrapers).</p>
<ol>
  <li><strong>Revoke or rotate</strong> the credential at its source (cloud console, DB, provider dashboard) using the dual-credential steps above.</li>
  <li><strong>Check the audit log</strong> for use of the old credential since the leak: which IPs, which actions.</li>
  <li><strong>Remove it from history</strong> (<code>git filter-repo</code>, then force-push and ask for cached views to be purged), knowing this is cleanup, not containment.</li>
  <li><strong>Fix the cause</strong>: move the value to the store, add the scanner hook.</li>
</ol>
<p><strong>Real-world scenario (hypothetical).</strong> Forty services share one Postgres password set three years ago. It shows up in a public gist. Rotating it means editing 40 deployments and restarting them in the right order: about half a day of risky work, during which the attacker keeps access. With per-service dynamic credentials (TTL 1 h), the leaked value would have been one service's credential, already expired; the response is "revoke that lease prefix, read the audit log", about 10 minutes.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Base64 is not encryption.</strong> Kubernetes Secrets, basic auth headers and JWT payloads are only encoded. Anyone who can read the bytes can read the value, as the etcd output above shows.</li>
  <li><strong>Secrets in env vars printed by debug endpoints.</strong> <code>/debug/vars</code>, <code>/env</code> actuator-style pages, panic handlers and "log the config at startup" all dump them. Prefer files, use a redacting type, and never expose debug endpoints publicly.</li>
  <li><strong>One shared secret for everything.</strong> If every service, environment and developer uses one DB password, you can't revoke one consumer, can't tell who did what in the audit log, and staging leaks become production leaks. One credential per workload per environment.</li>
  <li><strong>Never rotating.</strong> A secret that has never been rotated has an unknown number of copies, and the rotation procedure has never been tested. Rotate on a schedule (or use dynamic secrets) so the procedure is boring when you need it in an incident.</li>
  <li><strong>"Deleted" from git.</strong> A later commit doesn't remove anything; history, forks and caches keep it. Treat every pushed secret as leaked.</li>
  <li><strong>The store becomes the single point of failure.</strong> If Vault is down, new pods can't start. Run it highly available, cache values in the agent, and let apps keep working with the last good value until the lease ends.</li>
  <li><strong>Secret zero.</strong> Putting a Vault token in an env var to fetch the other secrets just moves the problem. Authenticate with platform identity (Kubernetes service account, cloud role) instead; see <a href="#iam">IAM</a>.</li>
</ul>
<div class="callout warn"><strong>Revoke before you rewrite history.</strong> Force-pushing a cleaned repo feels like fixing the leak, but the secret was cloned the moment it was pushed. The credential is only safe once it no longer works.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>One audited store, delivered at runtime, read by workload identity, never baked into code or images.</li>
  <li>Prefer dynamic, short-lived credentials with leases: a leak expires on its own and each credential maps to one client.</li>
  <li>Rotate with two overlapping credentials, and wait longer than the slowest client before revoking the old one.</li>
  <li>Scan history in pre-commit and CI; on a leak, rotate first, then clean up git.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#iam">IAM</a> · <a href="#encryption-at-rest">Encryption at Rest</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#ci-cd">CI/CD</a> · <a href="#logging">Logging</a> · <a href="#real-world-auth-encryption-stack">Real-World Auth &amp; Encryption Stack</a></p>
`;

CONTENT["iam"] = `
<p class="tldr"><strong>TL;DR</strong>: Identity and Access Management answers two questions on every request: <strong>who are you</strong> (authentication) and <strong>may you do this action on this resource</strong> (authorization). Principals (users, groups, roles, service accounts) get permissions through policies; the default answer is <em>no</em>, an explicit <em>deny</em> always wins, and good systems hand out short-lived credentials by role instead of permanent keys. Think of an office badge: it says who you are, and the door reader decides which rooms it opens, today.</p>

<h2>The problem it solves</h2>
<p>A cloud account or cluster holds everything: databases, buckets, keys, the ability to delete it all. Without IAM, any credential is a master key. With sloppy IAM it still is: an <code>AdministratorAccess</code> key in a CI variable, a service account bound to <code>cluster-admin</code>, a shared <code>ops</code> login. One leaked credential or one buggy service then becomes a full compromise. IAM lets you say exactly which workload may do which action on which resource, and prove it later from the logs.</p>

<h2>How it works</h2>
<p><strong>Authentication vs authorization.</strong> Authentication proves identity: a password plus MFA, a signed token, a client certificate, a cloud instance identity. Authorization decides what that identity may do. They fail differently: HTTP <code>401</code> means "I don't know who you are", <code>403</code> means "I know, and the answer is no".</p>
<p><strong>Principals</strong> are the "who". <em>Users</em> are humans (best federated from your company identity provider with SSO, not created one by one). <em>Groups</em> collect users so you grant once. <em>Roles</em> are identities with no permanent password or key: someone or something <em>assumes</em> the role and gets temporary credentials. <em>Service accounts / workload identities</em> are for programs: a Kubernetes ServiceAccount, a GCP service account, a SPIFFE ID.</p>
<p><strong>Policies</strong> are the "may". An <em>identity-based</em> policy is attached to a principal ("this role may read bucket X"). A <em>resource-based</em> policy is attached to the resource ("this bucket may be read by role Y"); S3 bucket policies, KMS key policies and a role's own trust policy are examples. On AWS each statement has an <code>Effect</code>, <code>Action</code>, <code>Resource</code> and optional <code>Condition</code> element; actions and resources accept wildcards.</p>
<p><strong>Evaluation.</strong> AWS documents the order: every request starts as an <em>implicit deny</em>. The engine first looks for an explicit <code>Deny</code> in every policy that applies; one match ends it. Then organization guardrails (resource control policies, service control policies) must allow, then an identity-based or resource-based policy must allow, and then any permissions boundary and session policy must also allow. Guardrails and boundaries never grant anything; they only cap what other policies grant.</p>
<figure class="diagram">
<svg viewBox="0 0 780 414" role="img" aria-label="AWS policy evaluation flow: explicit deny anywhere gives deny; then SCPs and RCPs must allow; then identity or resource policy must allow; then permissions boundary and session policy must allow; otherwise implicit deny. Only a request passing every step is allowed.">
  <defs><marker id="arr-iam-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="170" y="14" width="300" height="36" rx="8"/>
  <text x="320" y="37" text-anchor="middle">request: principal, action, resource, context</text>
  <path class="line" d="M320 50 V66" marker-end="url(#arr-iam-1)"/>
  <rect class="box accent" x="170" y="68" width="300" height="44" rx="8"/>
  <text x="320" y="88" text-anchor="middle">explicit Deny in ANY applicable policy?</text>
  <text x="320" y="104" text-anchor="middle" class="small">SCP, RCP, resource, identity, boundary, session</text>
  <rect class="box accent" x="170" y="132" width="300" height="44" rx="8"/>
  <text x="320" y="152" text-anchor="middle">org SCPs and RCPs allow it?</text>
  <text x="320" y="168" text-anchor="middle" class="small">guardrails for the whole account</text>
  <rect class="box accent" x="170" y="196" width="300" height="44" rx="8"/>
  <text x="320" y="216" text-anchor="middle">identity OR resource policy allows it?</text>
  <text x="320" y="232" text-anchor="middle" class="small">same account: either one can grant</text>
  <rect class="box accent" x="170" y="260" width="300" height="44" rx="8"/>
  <text x="320" y="280" text-anchor="middle">permissions boundary allows it?</text>
  <text x="320" y="296" text-anchor="middle" class="small">if the role has one</text>
  <rect class="box accent" x="170" y="324" width="300" height="44" rx="8"/>
  <text x="320" y="344" text-anchor="middle">session policy allows it?</text>
  <text x="320" y="360" text-anchor="middle" class="small">if one was passed at AssumeRole</text>
  <path class="line" d="M320 112 V130 M320 176 V194 M320 240 V258 M320 304 V322" marker-end="url(#arr-iam-1)"/>
  <text x="332" y="125" class="small">no</text><text x="332" y="189" class="small">yes</text><text x="332" y="253" class="small">yes</text><text x="332" y="317" class="small">yes</text>
  <path class="line" d="M320 368 V397 H588" marker-end="url(#arr-iam-1)"/>
  <text x="332" y="386" class="small">yes</text>
  <rect class="box ok" x="590" y="380" width="170" height="30" rx="8"/>
  <text x="675" y="400" text-anchor="middle" class="title">ALLOW</text>
  <rect class="box bad" x="590" y="68" width="170" height="44" rx="8"/>
  <text x="675" y="88" text-anchor="middle" class="title">DENY</text>
  <text x="675" y="104" text-anchor="middle" class="small">explicit: nothing overrides</text>
  <rect class="box bad" x="590" y="164" width="170" height="172" rx="8"/>
  <text x="675" y="240" text-anchor="middle" class="title">DENY</text>
  <text x="675" y="258" text-anchor="middle" class="small">implicit: nothing</text>
  <text x="675" y="272" text-anchor="middle" class="small">said yes at this step</text>
  <path class="line bad" d="M470 90 H588" marker-end="url(#arr-iam-1)"/><text x="530" y="82" text-anchor="middle" class="small">yes</text>
  <path class="line bad" d="M470 154 H530 V180 H588" marker-end="url(#arr-iam-1)"/>
  <path class="line bad" d="M470 218 H588" marker-end="url(#arr-iam-1)"/>
  <path class="line bad" d="M470 282 H588" marker-end="url(#arr-iam-1)"/>
  <path class="line bad" d="M470 346 H530 V320 H588" marker-end="url(#arr-iam-1)"/>
  <text x="500" y="146" text-anchor="middle" class="small">no</text>
  <text x="530" y="210" text-anchor="middle" class="small">no</text>
  <text x="530" y="274" text-anchor="middle" class="small">no</text>
  <text x="500" y="362" text-anchor="middle" class="small">no</text>
</svg>
<figcaption>Simplified from AWS's single-account evaluation logic. One documented exception: in the same account, a resource policy that names an IAM user or a role session directly is not limited by a boundary or session policy.</figcaption>
</figure>

<p><strong>Short-lived credentials by role.</strong> A long-lived access key works until someone deletes it, from anywhere. A role hands out credentials that expire (on AWS, STS <code>AssumeRole</code> sessions last from 15 minutes up to the role's maximum). <strong>Workload identity federation</strong> removes the last static secret: the platform signs an OIDC token describing the workload ("repo X, branch main" or "pod in namespace Y with service account Z"), and the cloud trades it for role credentials if the role's trust policy accepts that exact token. GitHub Actions OIDC, EKS IRSA and EKS Pod Identity, and GKE Workload Identity Federation all work this way.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Sequence: a GitHub Actions job requests an OIDC token from GitHub, sends it to AWS STS AssumeRoleWithWebIdentity, STS checks the signature and the trust policy conditions on aud and sub, returns credentials valid for about an hour, and the job calls AWS APIs with them.">
  <defs><marker id="arr-iam-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="14" width="170" height="44" rx="8"/><text x="105" y="34" text-anchor="middle" class="title">CI job</text><text x="105" y="50" text-anchor="middle" class="small">id-token: write</text>
  <rect class="box" x="220" y="14" width="170" height="44" rx="8"/><text x="305" y="34" text-anchor="middle" class="title">GitHub OIDC</text><text x="305" y="50" text-anchor="middle" class="small">token.actions…</text>
  <rect class="box accent" x="420" y="14" width="170" height="44" rx="8"/><text x="505" y="34" text-anchor="middle" class="title">AWS STS</text><text x="505" y="50" text-anchor="middle" class="small">+ role trust policy</text>
  <rect class="box" x="620" y="14" width="140" height="44" rx="8"/><text x="690" y="34" text-anchor="middle" class="title">AWS API</text><text x="690" y="50" text-anchor="middle" class="small">S3, ECS, …</text>
  <path d="M105 58 V290 M305 58 V290 M505 58 V290 M690 58 V290" style="stroke: var(--line)" class="line dashed"/>
  <path class="line" d="M105 86 H303" marker-end="url(#arr-iam-2)"/><text x="205" y="80" text-anchor="middle" class="small">1. request token (aud=sts…)</text>
  <path class="line" d="M305 116 H107" marker-end="url(#arr-iam-2)"/><text x="205" y="110" text-anchor="middle" class="small">2. signed JWT, sub=repo:…:main</text>
  <path class="line" d="M105 150 H503" marker-end="url(#arr-iam-2)"/><text x="305" y="144" text-anchor="middle" class="small">3. AssumeRoleWithWebIdentity(role ARN, JWT)</text>
  <rect class="box ok" x="430" y="164" width="150" height="54" rx="6"/>
  <text x="505" y="182" text-anchor="middle" class="small">4. verify signature,</text>
  <text x="505" y="196" text-anchor="middle" class="small">check aud and sub</text>
  <text x="505" y="210" text-anchor="middle" class="small">against the trust policy</text>
  <path class="line" d="M505 236 H107" marker-end="url(#arr-iam-2)"/><text x="305" y="230" text-anchor="middle" class="small">5. temporary key + session token, expires in ~1 h</text>
  <path class="line ok" d="M105 270 H688" marker-end="url(#arr-iam-2)"/><text x="400" y="264" text-anchor="middle" class="small">6. call APIs with only the role's permissions</text>
</svg>
<figcaption>No AWS key is stored in GitHub. A fork, another repo or another branch gets a different <code>sub</code> and is refused at step 4.</figcaption>
</figure>

<p><strong>Kubernetes RBAC</strong> uses the same ideas with its own nouns. A <code>Role</code> (one namespace) or <code>ClusterRole</code> (cluster-wide) lists rules: API groups, resources, optional resource names, verbs. A <code>RoleBinding</code> or <code>ClusterRoleBinding</code> grants that role to subjects: users, groups or ServiceAccounts. RBAC is allow-only and additive: there are no deny rules, so the only way to remove access is to remove a binding. Built-in protection against escalation: you can't create or edit a role that grants more than you have, unless you hold the <code>escalate</code> or <code>bind</code> verbs.</p>
<figure class="diagram">
<svg viewBox="0 0 780 170" role="img" aria-label="Kubernetes RBAC: the ServiceAccount orders-api is the subject of RoleBinding orders-api-config-reader, which refers to Role config-reader, whose rules allow get, list, watch on configmaps and get on the secret orders-db in namespace orders.">
  <defs><marker id="arr-iam-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="10" y="10" width="760" height="150" rx="10"/>
  <text x="24" y="30" class="small">namespace: orders</text>
  <rect class="box" x="30" y="50" width="180" height="70" rx="8"/>
  <text x="120" y="76" text-anchor="middle" class="title">ServiceAccount</text>
  <text x="120" y="96" text-anchor="middle" class="small">orders-api (the subject)</text>
  <rect class="box accent" x="270" y="50" width="200" height="70" rx="8"/>
  <text x="370" y="76" text-anchor="middle" class="title">RoleBinding</text>
  <text x="370" y="96" text-anchor="middle" class="small">orders-api-config-reader</text>
  <rect class="box ok" x="530" y="40" width="220" height="100" rx="8"/>
  <text x="640" y="64" text-anchor="middle" class="title">Role config-reader</text>
  <text x="640" y="86" text-anchor="middle" class="small">configmaps: get, list, watch</text>
  <text x="640" y="104" text-anchor="middle" class="small">secrets [orders-db]: get</text>
  <text x="640" y="124" text-anchor="middle" class="small">everything else: no</text>
  <path class="line" d="M268 85 H212" marker-end="url(#arr-iam-3)"/><text x="240" y="77" text-anchor="middle" class="small">subjects</text>
  <path class="line" d="M470 85 H528" marker-end="url(#arr-iam-3)"/><text x="499" y="77" text-anchor="middle" class="small">roleRef</text>
</svg>
<figcaption>The binding joins who (subject) to what (role). The same Role can be bound to many subjects.</figcaption>
</figure>

<h3>RBAC vs ABAC vs ReBAC</h3>
<table>
  <tr><th>Model</th><th>Decision based on</th><th>Example rule</th><th>Strengths</th><th>Weak spots</th><th>Where you see it</th></tr>
  <tr><td><strong>RBAC</strong> (role-based)</td><td>Roles assigned to the principal</td><td>"<code>billing-admin</code> may <code>refund</code>"</td><td>Easy to read and audit</td><td>Role explosion when rules depend on data (per-tenant, per-region roles)</td><td>Kubernetes RBAC, most admin panels</td></tr>
  <tr><td><strong>ABAC</strong> (attribute-based)</td><td>Attributes of principal, resource and request (tags, department, time, IP)</td><td>"may read if <code>principal.team == resource.tag.team</code>"</td><td>Few policies cover many resources; new resources are covered by tagging</td><td>Hard to answer "who can access X?"; tag hygiene becomes security</td><td>AWS tag conditions, OPA / Rego, Cedar</td></tr>
  <tr><td><strong>ReBAC</strong> (relationship-based)</td><td>A graph of relations between objects</td><td>"may edit doc if editor of doc, or member of a group that owns its folder"</td><td>Models sharing and hierarchies (docs, folders, orgs) naturally</td><td>Needs a dedicated, consistent authorization service</td><td>Google Zanzibar (USENIX ATC 2019), OpenFGA, SpiceDB</td></tr>
</table>
<p>Most systems mix them: RBAC for staff and operators, ABAC conditions to scope by tenant or tag, ReBAC for end-user sharing inside the product.</p>

<h2>Example</h2>
<p><strong>1. A toy deny-overrides evaluator.</strong> It shows the three rules that matter: default deny, explicit deny wins, every layer must allow. Each <em>layer</em> is a set of policies that must allow on its own, so passing a permissions boundary as a second layer narrows what the identity policy grants. It is a teaching toy: no conditions, no resource policies, no principals.</p>
<pre><code>// Package policy is a toy, AWS-flavoured policy evaluator: deny overrides,
// default deny, wildcards in actions and resources. Not a security product.
package policy

import (
	"regexp"
	"strings"
)

type Statement struct {
	Sid       string
	Effect    string   // "Allow" or "Deny"
	Actions   []string // "s3:GetObject", "s3:Get*", "*"
	Resources []string // "arn:aws:s3:::reports/*"
}

type Policy []Statement

type Decision struct {
	Allowed bool
	Reason  string
}

func (d Decision) String() string {
	if d.Allowed {
		return "ALLOW  " + d.Reason
	}
	return "DENY   " + d.Reason
}

// Evaluate checks one request against layers of policies. Each layer is a
// set of policies that must allow the request on its own (identity policies,
// a permissions boundary, an org SCP...). A Deny in any layer wins; a layer
// with no matching Allow is an implicit deny.
func Evaluate(action, resource string, layers ...[]Policy) Decision {
	// 1. Explicit deny anywhere wins, so check every layer for it first.
	for _, layer := range layers {
		if s, ok := find(layer, "Deny", action, resource); ok {
			return Decision{false, "explicit deny by " + s.Sid}
		}
	}
	// 2. Every layer must contain an Allow.
	var by []string
	for i, layer := range layers {
		s, ok := find(layer, "Allow", action, resource)
		if !ok {
			return Decision{false, "implicit deny: no allow in layer " + string(rune('1'+i))}
		}
		by = append(by, s.Sid)
	}
	return Decision{true, "allowed by " + strings.Join(by, " + ")}
}

func find(layer []Policy, effect, action, resource string) (Statement, bool) {
	for _, p := range layer {
		for _, s := range p {
			if s.Effect == effect &amp;&amp; anyMatch(s.Actions, action, true) &amp;&amp; anyMatch(s.Resources, resource, false) {
				return s, true
			}
		}
	}
	return Statement{}, false
}

// anyMatch: "*" matches any run of characters, "?" exactly one.
// Action names are case-insensitive in AWS; resource ARNs are not.
func anyMatch(patterns []string, s string, foldCase bool) bool {
	for _, p := range patterns {
		re := "^" + strings.NewReplacer(&#96;&#92;*&#96;, ".*", &#96;&#92;?&#96;, ".").Replace(regexp.QuoteMeta(p)) + "$"
		if foldCase {
			re = "(?i)" + re
		}
		if regexp.MustCompile(re).MatchString(s) {
			return true
		}
	}
	return false
}</code></pre>
<pre><code>var reportsReader = policy.Policy{
	{Sid: "ReadReports", Effect: "Allow",
		Actions:   []string{"s3:Get*", "s3:ListBucket"},
		Resources: []string{"arn:aws:s3:::reports", "arn:aws:s3:::reports/*"}},
	{Sid: "NoPayroll", Effect: "Deny",
		Actions:   []string{"s3:*"},
		Resources: []string{"arn:aws:s3:::reports/payroll/*"}},
}

func Example() {
	identity := []policy.Policy{reportsReader}
	for _, r := range []struct{ action, resource string }{
		{"s3:GetObject", "arn:aws:s3:::reports/2026/q3.csv"},     // wildcard allow
		{"s3:PutObject", "arn:aws:s3:::reports/2026/q3.csv"},     // nothing allows Put
		{"s3:GetObject", "arn:aws:s3:::reports/payroll/dec.csv"}, // allow AND deny match
		{"s3:getobject", "arn:aws:s3:::reports/2026/q3.csv"},     // actions ignore case...
		{"s3:GetObject", "arn:aws:s3:::REPORTS/2026/q3.csv"},     // ...ARNs do not
	} {
		fmt.Printf("%-13s %-24s %v&#92;n", r.action, r.resource[13:], policy.Evaluate(r.action, r.resource, identity))
	}

	// A second layer: a permissions boundary that only allows s3:List*.
	boundary := []policy.Policy{{{Sid: "BoundaryListOnly", Effect: "Allow",
		Actions: []string{"s3:List*"}, Resources: []string{"*"}}}}
	fmt.Println("with boundary:")
	fmt.Println(policy.Evaluate("s3:GetObject", "arn:aws:s3:::reports/2026/q3.csv", identity, boundary))
	fmt.Println(policy.Evaluate("s3:ListBucket", "arn:aws:s3:::reports", identity, boundary))
}</code></pre>
<pre><code>$ go test -run Example -v
s3:GetObject  reports/2026/q3.csv      ALLOW  allowed by ReadReports
s3:PutObject  reports/2026/q3.csv      DENY   implicit deny: no allow in layer 1
s3:GetObject  reports/payroll/dec.csv  DENY   explicit deny by NoPayroll
s3:getobject  reports/2026/q3.csv      ALLOW  allowed by ReadReports
s3:GetObject  REPORTS/2026/q3.csv      DENY   implicit deny: no allow in layer 1
with boundary:
DENY   implicit deny: no allow in layer 2
ALLOW  allowed by ReadReports + BoundaryListOnly
PASS</code></pre>
<p>Row 3 is the important one: <code>ReadReports</code> allows <code>s3:Get*</code> on <code>reports/*</code>, but <code>NoPayroll</code> denies it, and deny wins. With the boundary, <code>GetObject</code> fails even though the identity policy allows it.</p>

<p><strong>2. Kubernetes RBAC on a real cluster.</strong> A local kind cluster (Kubernetes v1.37.0). The service account may read config maps and exactly one secret in its namespace:</p>
<pre><code>apiVersion: v1
kind: Namespace
metadata: {name: orders}
---
apiVersion: v1
kind: ServiceAccount
metadata: {name: orders-api, namespace: orders}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {name: config-reader, namespace: orders}
rules:
- apiGroups: [""]
  resources: ["configmaps"]
  verbs: ["get", "list", "watch"]
- apiGroups: [""]
  resources: ["secrets"]
  resourceNames: ["orders-db"]
  verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: {name: orders-api-config-reader, namespace: orders}
subjects:
- kind: ServiceAccount
  name: orders-api
  namespace: orders
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: config-reader</code></pre>
<pre><code># SA=system:serviceaccount:orders:orders-api   (real run against kind)
$ kubectl auth can-i get configmaps -n orders --as=$SA
yes
$ kubectl auth can-i get secrets/orders-db -n orders --as=$SA
yes
$ kubectl auth can-i get secrets/payments-db -n orders --as=$SA
no
$ kubectl auth can-i list secrets -n orders --as=$SA
no
$ kubectl auth can-i delete configmaps -n orders --as=$SA
no
$ kubectl auth can-i get configmaps -n default --as=$SA
no
$ kubectl auth can-i create pods -n orders --as=$SA
no</code></pre>
<p><code>resourceNames</code> restricts <code>get</code> to one secret; <code>list</code> on secrets stays denied because listing would return all of them. Note what is <em>not</em> granted: <code>create pods</code>. Kubernetes warns that anyone who can create a pod in a namespace can mount and read every secret in it.</p>

<p><strong>3. GitHub Actions to AWS without a stored key</strong> (illustration only, not applied anywhere; the account id is the AWS documentation placeholder). The role's trust policy accepts only tokens for one repo and branch:</p>
<pre><code>{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {
      "Federated": "arn:aws:iam::111122223333:oidc-provider/token.actions.githubusercontent.com"
    },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": {
        "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
        "token.actions.githubusercontent.com:sub": "repo:example-org/orders-api:ref:refs/heads/main"
      }
    }
  }]
}</code></pre>
<pre><code>permissions:
  id-token: write   # lets the job request an OIDC token from GitHub
  contents: read
steps:
  - uses: aws-actions/configure-aws-credentials@v4
    with:
      role-to-assume: arn:aws:iam::111122223333:role/orders-api-deploy
      aws-region: eu-west-1</code></pre>

<p><strong>Getting to least privilege.</strong> Nobody writes the perfect policy up front. A loop that works:</p>
<ol>
  <li><strong>Start narrow</strong>: one role per workload, the actions you know it needs, specific resource ARNs, no <code>*</code> in production.</li>
  <li><strong>Watch denials</strong> in staging (CloudTrail <code>AccessDenied</code>, Kubernetes audit logs) and add only what is missing.</li>
  <li><strong>Generate and prune</strong>: IAM Access Analyzer can draft a policy from CloudTrail activity and report unused roles, keys and permissions; GCP's IAM recommender does similar. Remove what was not used in 90 days.</li>
  <li><strong>Add guardrails</strong>: SCPs for things nobody should do (disable CloudTrail, leave the region list), permissions boundaries for roles that developers may create themselves.</li>
</ol>
<p><strong>Real-world scenario (hypothetical).</strong> A deploy pipeline uses an IAM user key with <code>AdministratorAccess</code>, stored in CI for 2 years. A compromised build dependency prints environment variables to its logs. The attacker has full control of the account until someone notices. With OIDC federation, the same compromise yields credentials that expire in about an hour, can only be issued to the <code>main</code> branch of one repo, and only allow <code>ecs:UpdateService</code> on two services plus <code>iam:PassRole</code> on their two task roles.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong><code>"Action": "*", "Resource": "*"</code>.</strong> Convenient on day one and never removed. Every bug or leaked credential in that workload becomes an account takeover. Use specific actions and ARNs; reserve admin for break-glass roles with MFA and alerts.</li>
  <li><strong>Long-lived access keys.</strong> Keys in CI variables, laptops and config files work from anywhere until deleted. Use roles, SSO for humans and OIDC federation for CI and workloads; alert on keys older than a set age.</li>
  <li><strong>Shared accounts.</strong> One <code>ops</code> login or one service account for ten services means logs can't tell who did what, and you can't revoke one person or service. One identity per human and per workload.</li>
  <li><strong>Escalation through "harmless" permissions.</strong> <code>iam:PassRole</code> on <code>*</code> lets a user launch an EC2 instance or Lambda with a more powerful role and act through it. <code>iam:CreatePolicyVersion</code>, <code>iam:AttachRolePolicy</code> and, in Kubernetes, <code>create pods</code>, <code>bind</code> or <code>escalate</code> are similar. Scope <code>PassRole</code> to specific role ARNs (and <code>iam:PassedToService</code>).</li>
  <li><strong>Forgotten permissions.</strong> Access granted for a migration or an incident is never removed, and people who changed teams keep old groups. Review with unused-access reports and expire temporary grants automatically.</li>
  <li><strong>Trust policies that are too open.</strong> An OIDC trust policy that checks only <code>aud</code>, or uses <code>repo:example-org/*</code>, lets any repo or fork-triggered workflow assume the role. Pin <code>sub</code> to repo and branch or environment.</li>
</ul>
<div class="callout warn"><strong>PassRole is a permission, not an API call.</strong> AWS notes that no CloudTrail event is logged for it; you only see the role in the event that created the resource (<code>RunInstances</code>, <code>CreateFunction</code>). Review who can pass which roles in the policies themselves.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Authentication says who; authorization says what. Default deny, explicit deny wins, guardrails only cap.</li>
  <li>One identity per human and per workload; humans via SSO, machines via roles and workload identity federation, no long-lived keys.</li>
  <li>Least privilege is a loop: start narrow, watch denials, generate from logs, prune unused access.</li>
  <li>Watch the escalation paths: <code>iam:PassRole</code>, policy-editing permissions, and Kubernetes <code>create pods</code> / <code>bind</code>.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#secrets-management">Secrets Management</a> · <a href="#oauth">OAuth</a> · <a href="#jwt-rotation">JWT Rotation</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#terraform">Terraform</a> · <a href="#real-world-auth-encryption-stack">Real-World Auth &amp; Encryption Stack</a></p>
`;

CONTENT["oauth"] = `
<p class="tldr"><strong>TL;DR</strong>: OAuth 2.0 is <strong>delegated authorization</strong>: a user lets an app call an API on their behalf without giving the app their password. Think of a hotel key card: the front desk (authorization server) checks who you are and hands out a card that opens certain doors (scopes) until it expires; the doors (APIs) only check the card. <strong>OpenID Connect (OIDC)</strong> adds the missing "who is this user?" part with an ID token. Today almost every user-facing app should use the <strong>authorization code flow with PKCE</strong>.</p>

<h2>The problem it solves</h2>
<p>Before OAuth, a photo-printing site that wanted your pictures asked for your email password. It then had full access to everything, forever, and the only way to revoke it was to change your password everywhere. OAuth replaces the password with a <strong>token</strong> that is limited in scope (<code>photos:read</code>), audience (one API), and time, issued by the only party that ever sees the password. Inside a company, the same machinery lets you put login in one place (an identity provider such as Keycloak, Okta, Auth0, Entra ID or Google) and lets each API check tokens instead of passwords.</p>
<p>Two things OAuth is <em>not</em>. It is not login by itself: an access token says "the bearer may read orders", not "this is Alice". OIDC adds that. And it is not a token format: access tokens can be opaque strings or JWTs (see <a href="#jwt-rotation">JWT &amp; key rotation</a>).</p>

<h2>How it works</h2>
<p><strong>Four roles</strong> (RFC 6749): the <strong>resource owner</strong> (the user), the <strong>client</strong> (the app that wants access), the <strong>authorization server</strong> (logs the user in and issues tokens) and the <strong>resource server</strong> (the API that accepts tokens). A client is <strong>confidential</strong> if it can keep a secret (code running on your server) and <strong>public</strong> if it cannot (a mobile app or browser JavaScript: anyone can unpack it).</p>
<p><strong>Authorization code + PKCE.</strong> The browser only ever carries a short-lived, single-use <em>code</em> through redirects (the <strong>front channel</strong>). The client trades that code for tokens in a direct HTTPS call to the token endpoint (the <strong>back channel</strong>). PKCE (RFC 7636, "pixy") binds the two halves: the client makes a random <code>code_verifier</code>, sends only its hash <code>code_challenge = BASE64URL(SHA256(verifier))</code> at the start, and must show the verifier at the end. A stolen code is useless without it.</p>
<figure class="diagram">
<svg viewBox="0 0 780 560" role="img" aria-label="Authorization code flow with PKCE: the client makes a verifier and challenge, the browser carries the challenge to the authorization server and the code back, the client exchanges code plus verifier for tokens on the back channel, then calls the API with the access token.">
<defs><marker id="arr-oa-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
<rect class="box" x="15" y="10" width="150" height="46" rx="8"/>
<text x="90" y="30" text-anchor="middle" class="title">client app</text>
<text x="90" y="47" text-anchor="middle" class="small">(your backend)</text>
<path d="M90 56 V555" style="stroke: var(--line)" class="line dashed"/>
<rect class="box" x="215" y="10" width="150" height="46" rx="8"/>
<text x="290" y="30" text-anchor="middle" class="title">user + browser</text>
<text x="290" y="47" text-anchor="middle" class="small">(user agent)</text>
<path d="M290 56 V555" style="stroke: var(--line)" class="line dashed"/>
<rect class="box accent" x="415" y="10" width="150" height="46" rx="8"/>
<text x="490" y="30" text-anchor="middle" class="title">authorization</text>
<text x="490" y="47" text-anchor="middle" class="small">server (IdP)</text>
<path d="M490 56 V555" style="stroke: var(--line)" class="line dashed"/>
<rect class="box" x="615" y="10" width="150" height="46" rx="8"/>
<text x="690" y="30" text-anchor="middle" class="title">resource server</text>
<text x="690" y="47" text-anchor="middle" class="small">(your API)</text>
<path d="M690 56 V555" style="stroke: var(--line)" class="line dashed"/>
<rect class="box muted" x="15" y="64" width="160" height="42" rx="6"/>
<text x="95" y="83" text-anchor="middle" class="small">1. new state + code_verifier</text>
<text x="95" y="98" text-anchor="middle" class="small">challenge = S256(verifier)</text>
<path class="line" d="M93 128 H287" marker-end="url(#arr-oa-1)"/>
<text x="190" y="121" text-anchor="middle" class="small">2. 302 to /authorize</text>
<path class="line" d="M293 174 H487" marker-end="url(#arr-oa-1)"/>
<text x="390" y="167" text-anchor="middle" class="small">code_challenge, S256</text>
<text x="390" y="153" text-anchor="middle" class="small">3. GET /authorize + state,</text>
<rect class="box muted" x="420" y="182" width="160" height="27" rx="6"/>
<text x="500" y="201" text-anchor="middle" class="small">4. user logs in, consents</text>
<path class="line" d="M487 244 H293" marker-end="url(#arr-oa-1)"/>
<text x="390" y="237" text-anchor="middle" class="small">?code=…&amp;state=…</text>
<text x="390" y="223" text-anchor="middle" class="small">5. 302 redirect_uri</text>
<path class="line" d="M287 278 H93" marker-end="url(#arr-oa-1)"/>
<text x="190" y="271" text-anchor="middle" class="small">6. GET /callback?code&amp;state</text>
<rect class="box muted" x="15" y="286" width="160" height="27" rx="6"/>
<text x="95" y="305" text-anchor="middle" class="small">7. state matches session?</text>
<path class="line accent" d="M93 350 H487" marker-end="url(#arr-oa-1)"/>
<text x="190" y="343" text-anchor="middle" class="small">code_verifier, redirect_uri</text>
<text x="190" y="329" text-anchor="middle" class="small">8. POST /token: code,</text>
<rect class="box muted" x="425" y="358" width="150" height="42" rx="6"/>
<text x="500" y="377" text-anchor="middle" class="small">9. S256(verifier) ==</text>
<text x="500" y="392" text-anchor="middle" class="small">stored challenge?</text>
<path class="line accent" d="M487 440 H93" marker-end="url(#arr-oa-1)"/>
<text x="390" y="433" text-anchor="middle" class="small">refresh_token, id_token</text>
<text x="390" y="419" text-anchor="middle" class="small">10. access_token,</text>
<path class="line accent" d="M93 476 H687" marker-end="url(#arr-oa-1)"/>
<text x="190" y="469" text-anchor="middle" class="small">11. Authorization: Bearer</text>
<rect class="box muted" x="610" y="484" width="150" height="42" rx="6"/>
<text x="685" y="503" text-anchor="middle" class="small">12. check sig, exp,</text>
<text x="685" y="518" text-anchor="middle" class="small">iss, aud, scope</text>
<path class="line accent" d="M687 548 H93" marker-end="url(#arr-oa-1)"/>
<text x="590" y="541" text-anchor="middle" class="small">200 OK: data</text>
</svg>
<figcaption>Black arrows travel through the browser (visible to extensions, history and logs); colored arrows are direct server-to-server calls. The code is one-time and short-lived; the verifier never crosses the front channel.</figcaption>
</figure>
<p>What each check stops:</p>
<ul>
  <li><strong><code>state</code></strong> (step 7): a random value tied to the user's session. Without it, an attacker can complete <em>their</em> login in <em>your</em> browser (login CSRF, see <a href="#csrf">CSRF</a>), so you upload files into their account.</li>
  <li><strong>Exact <code>redirect_uri</code> match</strong> (step 3 and 8): the server only sends codes to a URI registered byte for byte. Prefix or wildcard matching has leaked codes to attacker pages via open redirects and lookalike paths.</li>
  <li><strong>PKCE</strong> (step 9): a malicious app or a log that captures the code cannot redeem it. RFC 9700 (the OAuth 2.0 Security Best Current Practice, January 2025) says public clients MUST use PKCE and recommends it for confidential clients too, with the <code>S256</code> method. Servers must also refuse a <code>code_verifier</code> when no challenge was sent, so attackers cannot downgrade the flow.</li>
  <li><strong><code>nonce</code></strong> (OIDC): the client puts a random value in the request; the server copies it into the ID token. The client checks it, so a captured ID token cannot be replayed into another login.</li>
</ul>

<h3>Picking a grant</h3>
<figure class="diagram">
<svg viewBox="0 0 780 360" role="img" aria-label="Choosing a grant: no user means client credentials; with a user, server web apps, SPAs via a BFF and native apps use authorization code with PKCE, input-limited devices use the device grant; implicit and password grants are deprecated.">
  <defs><marker id="arr-oa-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="280" y="12" width="220" height="40" rx="8"/>
  <text x="390" y="37" text-anchor="middle" class="title">Is a user involved?</text>
  <path class="line" d="M280 32 H120 V88" marker-end="url(#arr-oa-2)"/>
  <text x="200" y="24" text-anchor="middle" class="small">no</text>
  <path class="line" d="M500 32 H520 V88" marker-end="url(#arr-oa-2)"/>
  <text x="540" y="24" text-anchor="middle" class="small">yes</text>
  <rect class="box ok" x="20" y="90" width="200" height="50" rx="8"/>
  <text x="120" y="111" text-anchor="middle" class="title">client credentials</text>
  <text x="120" y="129" text-anchor="middle" class="small">service-to-service, cron jobs</text>
  <rect class="box accent" x="400" y="90" width="240" height="50" rx="8"/>
  <text x="520" y="120" text-anchor="middle" class="title">Where does the app run?</text>
  <path class="line" d="M520 140 V165 M105 165 H675"/>
  <path class="line" d="M105 165 V188" marker-end="url(#arr-oa-2)"/>
  <path class="line" d="M295 165 V188" marker-end="url(#arr-oa-2)"/>
  <path class="line" d="M485 165 V188" marker-end="url(#arr-oa-2)"/>
  <path class="line" d="M675 165 V188" marker-end="url(#arr-oa-2)"/>
  <rect class="box ok" x="20" y="190" width="170" height="66" rx="8"/>
  <text x="105" y="211" text-anchor="middle" class="title">web app + server</text>
  <text x="105" y="229" text-anchor="middle" class="small">code + PKCE</text>
  <text x="105" y="244" text-anchor="middle" class="small">confidential client</text>
  <rect class="box ok" x="210" y="190" width="170" height="66" rx="8"/>
  <text x="295" y="211" text-anchor="middle" class="title">SPA (browser JS)</text>
  <text x="295" y="229" text-anchor="middle" class="small">a BFF does code + PKCE</text>
  <text x="295" y="244" text-anchor="middle" class="small">tokens stay server-side</text>
  <rect class="box ok" x="400" y="190" width="170" height="66" rx="8"/>
  <text x="485" y="211" text-anchor="middle" class="title">mobile / desktop</text>
  <text x="485" y="229" text-anchor="middle" class="small">code + PKCE, public client</text>
  <text x="485" y="244" text-anchor="middle" class="small">in the system browser</text>
  <rect class="box ok" x="590" y="190" width="170" height="66" rx="8"/>
  <text x="675" y="211" text-anchor="middle" class="title">TV / CLI</text>
  <text x="675" y="229" text-anchor="middle" class="small">device grant (RFC 8628)</text>
  <text x="675" y="244" text-anchor="middle" class="small">user approves on a phone</text>
  <text x="390" y="282" text-anchor="middle" class="small">any of the user flows may get a refresh token; the refresh_token grant renews the access token</text>
  <rect class="box bad" x="20" y="296" width="360" height="52" rx="8"/>
  <text x="200" y="317" text-anchor="middle" class="title">implicit grant: avoid</text>
  <text x="200" y="335" text-anchor="middle" class="small">access token in the URL fragment, no PKCE, no sender binding</text>
  <rect class="box bad" x="400" y="296" width="360" height="52" rx="8"/>
  <text x="580" y="317" text-anchor="middle" class="title">password grant: MUST NOT</text>
  <text x="580" y="335" text-anchor="middle" class="small">the app sees the password; breaks MFA and passkeys</text>
</svg>
<figcaption>Most decisions end at "authorization code + PKCE". The two red boxes are from RFC 6749 but RFC 9700 retires them.</figcaption>
</figure>
<table>
  <tr><th>Grant</th><th>Who is involved</th><th>Use it for</th><th>Watch out for</th></tr>
  <tr><td><strong>Authorization code + PKCE</strong></td><td>user, browser, client, auth server</td><td>every app where a user signs in: web, SPA via BFF, mobile, desktop</td><td>exact redirect URIs, <code>state</code>/<code>nonce</code>, one fresh verifier per login</td></tr>
  <tr><td><strong>Client credentials</strong></td><td>client and auth server only</td><td>service-to-service calls, batch jobs: the client acts as itself</td><td>it is a password for a service: store the secret like one (<a href="#secrets-management">secrets management</a>) or use private-key JWT / mTLS client auth; narrow scopes</td></tr>
  <tr><td><strong>Device authorization</strong> (RFC 8628)</td><td>device with no browser or keyboard, user on a phone</td><td>smart TVs, CLIs (<code>gh auth login</code>-style), IoT</td><td>polling interval; phishing by sending users a code you started</td></tr>
  <tr><td><strong>Refresh token</strong></td><td>client and auth server</td><td>getting a new short-lived access token without the user</td><td>public clients must use rotation or sender-constrained tokens (RFC 9700)</td></tr>
  <tr><td><strong>Implicit</strong> (deprecated)</td><td>browser only</td><td>nothing new: SPAs once used it to avoid CORS on the token endpoint</td><td>token in the URL fragment leaks via history, referrers and scripts; no PKCE possible</td></tr>
  <tr><td><strong>Password / ROPC</strong> (deprecated)</td><td>app collects the user's password</td><td>nothing: migration only</td><td>RFC 9700: "MUST NOT be used"; trains users to type passwords into apps; no MFA</td></tr>
</table>
<p><strong>OAuth 2.1</strong> folds these rules (PKCE for all code flows, no implicit, no password grant, exact redirect matching) into one document. As of late 2026 it is still an IETF Internet-Draft, not an RFC; RFC 9700 is the published rulebook.</p>

<h3>Three tokens, three audiences</h3>
<table>
  <tr><th>Token</th><th>Who reads it</th><th>Says</th><th>Typical lifetime</th><th>Format</th></tr>
  <tr><td><strong>Access token</strong></td><td>the API (resource server)</td><td>"the bearer may do <em>scope</em> on <em>audience</em>"</td><td>minutes (5–60)</td><td>opaque (API asks the server, RFC 7662 introspection) or a JWT the API verifies itself</td></tr>
  <tr><td><strong>Refresh token</strong></td><td>only the authorization server</td><td>"this client may get new access tokens for this grant"</td><td>hours to weeks, idle and absolute limits</td><td>usually opaque; never sent to APIs</td></tr>
  <tr><td><strong>ID token</strong> (OIDC)</td><td>only the client</td><td>"Alice (<code>sub</code>) signed in at <code>auth_time</code>, for client <code>aud</code>"</td><td>minutes; checked once at login</td><td>always a signed JWT</td></tr>
</table>
<p><strong>Scopes</strong> are what the user consented to (<code>orders:read</code>); <strong>audience</strong> is which API the token is for. An API must check both, and must reject a token minted for another API even if the signature is valid. An ID token's <code>aud</code> is the client's id, so an API that accepts ID tokens accepts tokens that were never meant for it.</p>
<p><strong>SPAs and token storage.</strong> Anything in <code>localStorage</code> or JavaScript memory can be read by one <a href="#xss">XSS</a> bug or a compromised npm package. RFC 10017 (OAuth 2.0 for Browser-Based Applications, August 2026) puts the <strong>Backend-for-Frontend (BFF)</strong> pattern first: a small server-side component is a confidential client, does the code + PKCE flow, keeps the tokens, and gives the browser only a <code>Secure; HttpOnly; SameSite</code> session cookie. API calls go through the BFF, which attaches the access token. You then need <a href="#csrf">CSRF</a> protection on the cookie, which is a much smaller problem than token theft. Native apps keep refresh tokens in the OS keychain/keystore and run the login in the system browser, not an embedded web view.</p>

<h2>Example</h2>
<p>First, PKCE itself. This reproduces the test vector in RFC 7636 Appendix B and checks it against <code>golang.org/x/oauth2</code> (v0.38.0):</p>
<pre><code>// S256 derives the PKCE code_challenge from a code_verifier (RFC 7636 section 4.2):
// BASE64URL-ENCODE(SHA256(ASCII(code_verifier))), no padding.
func S256(verifier string) string {
	sum := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func ExampleS256() {
	// Test vector from RFC 7636 Appendix B.
	verifier := "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
	fmt.Println("challenge:", S256(verifier))
	fmt.Println("matches x/oauth2:", S256(verifier) == oauth2.S256ChallengeFromVerifier(verifier))

	// A real client generates a fresh verifier per login: 32 random bytes, 43 chars.
	fmt.Println("generated verifier length:", len(oauth2.GenerateVerifier()))
}</code></pre>
<pre><code>challenge: E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
matches x/oauth2: true
generated verifier length: 43</code></pre>
<p>Next, a toy authorization server in about 80 lines, run inside <code>httptest</code>. It auto-approves user <code>alice</code> (a real one shows a login and consent page) and enforces exact redirect URIs, S256 PKCE and single-use codes. These are the two endpoints:</p>
<pre><code>func (s *AuthServer) authorize(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	c, ok := s.Clients[q.Get("client_id")]
	// Exact string match. Never redirect to an unverified URI: show an error instead.
	if !ok || q.Get("redirect_uri") != c.RedirectURI {
		http.Error(w, "unknown client or redirect_uri mismatch", http.StatusBadRequest)
		return
	}
	back, _ := url.Parse(c.RedirectURI)
	v := url.Values{"state": {q.Get("state")}}
	pkceOK := q.Get("code_challenge_method") == "S256" &amp;&amp; q.Get("code_challenge") != ""
	if q.Get("response_type") != "code" || !pkceOK {
		v.Set("error", "invalid_request") // PKCE with S256 is required
	} else {
		code := rand.Text()
		s.mu.Lock()
		s.codes[code] = grant{c.ID, c.RedirectURI, q.Get("code_challenge"), "alice",
			q.Get("scope"), time.Now().Add(time.Minute)}
		s.mu.Unlock()
		v.Set("code", code)
	}
	back.RawQuery = v.Encode()
	http.Redirect(w, r, back.String(), http.StatusFound)
}

func (s *AuthServer) token(w http.ResponseWriter, r *http.Request) {
	code := r.PostFormValue("code")
	s.mu.Lock()
	g, ok := s.codes[code]
	delete(s.codes, code) // a code works once, even if this exchange fails
	s.mu.Unlock()

	switch {
	case r.PostFormValue("grant_type") != "authorization_code":
		oauthError(w, "unsupported_grant_type", "")
	case !ok || time.Now().After(g.expires):
		oauthError(w, "invalid_grant", "unknown, used or expired code")
	case r.PostFormValue("client_id") != g.clientID || r.PostFormValue("redirect_uri") != g.redirectURI:
		oauthError(w, "invalid_grant", "client or redirect_uri does not match the code")
	case S256(r.PostFormValue("code_verifier")) != g.challenge:
		oauthError(w, "invalid_grant", "PKCE verification failed")
	default:
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(map[string]any{
			"access_token": rand.Text(), "token_type": "Bearer",
			"expires_in": 600, "scope": g.scope,
		})
	}
}</code></pre>
<p>The client side uses the real <code>x/oauth2</code> package. <code>login</code> plays the browser: it fetches the authorization URL and stops at the 302 so we can read the code and <code>state</code>. Then it tries the attacks from the list above:</p>
<pre><code>func Example_authorizationCodeWithPKCE() {
	const redirect = "https://app.example/callback"
	as := httptest.NewServer(NewAuthServer(Client{ID: "web-app", RedirectURI: redirect}).Handler())
	defer as.Close()

	conf := &amp;oauth2.Config{
		ClientID:    "web-app", // public client: no secret, so PKCE does the work
		RedirectURL: redirect,
		Scopes:      []string{"orders:read"},
		Endpoint: oauth2.Endpoint{AuthURL: as.URL + "/authorize", TokenURL: as.URL + "/token",
			AuthStyle: oauth2.AuthStyleInParams},
	}
	ctx := context.Background()

	// 1. Client: fresh state (CSRF) and verifier per login, kept in the user's session.
	state, verifier := oauth2.GenerateVerifier(), oauth2.GenerateVerifier()
	cb := login(conf.AuthCodeURL(state, oauth2.S256ChallengeOption(verifier)))
	fmt.Println("callback state matches:", cb.Get("state") == state)

	// 2. Back channel: code + verifier for a token.
	tok, err := conf.Exchange(ctx, cb.Get("code"), oauth2.VerifierOption(verifier))
	fmt.Println("exchange error:", err)
	fmt.Println("token:", tok.TokenType, "scope:", tok.Extra("scope"), "expires_in:", tok.ExpiresIn)

	// 3. Replaying the same code fails: codes are single use.
	_, err = conf.Exchange(ctx, cb.Get("code"), oauth2.VerifierOption(verifier))
	fmt.Println("replay:", describe(err))

	// 4. An attacker who stole a code but not the verifier.
	cb = login(conf.AuthCodeURL(oauth2.GenerateVerifier(), oauth2.S256ChallengeOption(verifier)))
	_, err = conf.Exchange(ctx, cb.Get("code"), oauth2.VerifierOption(oauth2.GenerateVerifier()))
	fmt.Println("wrong verifier:", describe(err))

	// 5. No PKCE at all: refused at the authorize step.
	cb = login(conf.AuthCodeURL("s1"))
	fmt.Println("no PKCE:", cb.Get("error"))

	// 6. A redirect_uri that is not an exact match: no redirect at all.
	evil := *conf
	evil.RedirectURL = "https://app.example/callback/../evil"
	cb = login(evil.AuthCodeURL("s2", oauth2.S256ChallengeOption(verifier)))
	fmt.Println("other redirect_uri:", cb.Get("http_status"))
}</code></pre>
<pre><code># go test: the pinned // Output: block of this Example (passes)
callback state matches: true
exchange error: &lt;nil&gt;
token: Bearer scope: orders:read expires_in: 600
replay: invalid_grant (unknown, used or expired code)
wrong verifier: invalid_grant (PKCE verification failed)
no PKCE: invalid_request
other redirect_uri: 400 Bad Request</code></pre>
<p>Notice the replay line: the server deletes the code <em>before</em> checking it, so even a failed exchange burns it. RFC 6749 also says that if a code is used twice, the server should revoke the tokens already issued for it, since one of the two callers is an attacker.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A React SPA used the implicit flow and stored a 30-day refresh token in <code>localStorage</code>. One XSS in a markdown preview read the storage of 4,000 sessions before it was fixed; each stolen refresh token kept working for weeks and had to be revoked user by user. After moving to a BFF, the browser holds only an HttpOnly cookie, access tokens live 10 minutes on the server, and refresh tokens rotate on every use. A new XSS could still make requests while the victim's tab is open, but it can no longer carry tokens away, and logging the user out on the server ends the session.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>"Sign in with OAuth" without OIDC.</strong> Treating "I got an access token and <code>/me</code> worked" as login lets any app that got a token for <em>its own</em> users log in as them on your site (the token was issued to a different client). Use OIDC: validate the ID token's signature, <code>iss</code>, <code>aud</code> = your client id, <code>exp</code> and <code>nonce</code>, then use <code>iss</code> + <code>sub</code> as the user key (not the email).</li>
  <li><strong>Using the ID token as an API token.</strong> Its audience is the client, not your API, and it carries no scopes. Send access tokens to APIs.</li>
  <li><strong>Wildcard or prefix redirect URIs.</strong> <code>https://*.example.com</code> or "starts with <code>/callback</code>" plus any open redirect or user-controlled subdomain sends codes to an attacker. Register full URIs and match exactly (only loopback ports for native apps may vary).</li>
  <li><strong>Missing PKCE or a reused verifier.</strong> A constant verifier is no verifier. Generate one per login with 32 random bytes and keep it in the server-side session.</li>
  <li><strong>Long-lived refresh tokens with no rotation.</strong> With rotation, every refresh returns a new refresh token and invalidates the old; if an old one is ever presented again, the server kills the whole token family. Add idle and absolute lifetimes, and revoke on logout and password change.</li>
  <li><strong>Over-broad scopes and audiences.</strong> One token valid for every API turns one leaky service into a breach of all of them. Request the smallest scope for the one API you are calling.</li>
  <li><strong>Logging tokens and codes.</strong> Access logs record full URLs (codes, implicit tokens) and debug logs record <code>Authorization</code> headers. Redact them (<a href="#logging">logging</a>).</li>
</ul>
<div class="callout warn"><strong>A bearer token is cash.</strong> Whoever holds it can spend it until it expires: TLS everywhere, short lifetimes, no tokens in URLs or logs. Sender-constrained tokens (DPoP, RFC 9449, or mTLS-bound tokens, RFC 8705) tie a token to a key the client holds, so a stolen copy alone is not enough.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>OAuth = delegated authorization with scoped, expiring tokens; OIDC adds authentication (the ID token). Don't build login on bare OAuth.</li>
  <li>Use authorization code + PKCE (S256) for every user-facing app, client credentials for services, the device grant for TVs and CLIs. Implicit and password grants are retired.</li>
  <li>The server must match redirect URIs exactly, make codes single-use and verify PKCE; the client must check <code>state</code> and <code>nonce</code>.</li>
  <li>Access tokens go to APIs (check audience and scope), ID tokens stay with the client, refresh tokens only go to the auth server and rotate. For SPAs, keep tokens in a BFF.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#jwt-rotation">JWT &amp; Key Rotation</a> · <a href="#iam">IAM</a> · <a href="#csrf">CSRF</a> · <a href="#xss">XSS</a> · <a href="#api-gateways">API Gateways</a> · <a href="#real-world-auth-encryption-stack">Real-World Auth &amp; Encryption Stack</a></p>
`;
CONTENT["jwt-rotation"] = `
<p class="tldr"><strong>TL;DR</strong>: A JWT is a small signed JSON document: <code>header.payload.signature</code>. Any service with the issuer's <em>public</em> key can check it without calling anyone, which is why APIs love it. Think of a banknote: anyone can check the watermark, nobody can print one without the plate. Rotating the plate (the signing key) safely means <strong>publish the new key first, switch signing later, retire the old key last</strong>, and every verifier must pin the algorithm and check <code>exp</code>, <code>iss</code> and <code>aud</code>.</p>

<h2>The problem it solves</h2>
<p>With opaque tokens, every API call costs a lookup: "is token <code>8f3a…</code> valid, and whose is it?" against the auth server or a shared session store. A JWT carries the answer inside it, signed. The API verifies the signature with a public key it cached once and reads the claims: no network call, no shared database. The cost moves elsewhere: you cannot easily "un-issue" a JWT, every verifier has to validate it correctly, and the signing keys must be rotated without logging everybody out. This page is about doing those three things right. Where tokens come from (login, scopes, refresh) is <a href="#oauth">OAuth &amp; OIDC</a>.</p>

<h2>How it works</h2>
<p><strong>Anatomy.</strong> RFC 7519 defines the JWT claims; RFC 7515 (JWS) defines the signed form. Each of the three parts is base64url without padding. Below is the token our Go example mints, decoded:</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="A JWT is three base64url parts separated by dots: header with alg, kid and typ; payload with iss, sub, aud, exp, nbf, iat; and a signature over the first two parts made with the issuer's private key.">
  <defs><marker id="arr-jwt-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="390" y="22" text-anchor="middle" class="title">header . payload . signature</text>
  <rect class="box accent" x="20" y="36" width="200" height="34" rx="6"/>
  <text x="120" y="57" text-anchor="middle" class="small">eyJhbGciOiJSUzI1NiIs…</text>
  <text x="232" y="60" text-anchor="middle" class="title">.</text>
  <rect class="box ok" x="245" y="36" width="290" height="34" rx="6"/>
  <text x="390" y="57" text-anchor="middle" class="small">eyJpc3MiOiJodHRwczovL2F1dGgu…</text>
  <text x="547" y="60" text-anchor="middle" class="title">.</text>
  <rect class="box bad" x="560" y="36" width="200" height="34" rx="6"/>
  <text x="660" y="57" text-anchor="middle" class="small">256 bytes, base64url</text>
  <path class="line" d="M120 70 V96" marker-end="url(#arr-jwt-1)"/>
  <path class="line" d="M390 70 V96" marker-end="url(#arr-jwt-1)"/>
  <path class="line" d="M660 70 V96" marker-end="url(#arr-jwt-1)"/>
  <rect class="box accent" x="20" y="98" width="200" height="128" rx="8"/>
  <text x="120" y="120" text-anchor="middle" class="title">header (JOSE)</text>
  <text x="36" y="146" class="small">"alg": "RS256"</text>
  <text x="36" y="166" class="small">"kid": "2026-01"  ← which key</text>
  <text x="36" y="186" class="small">"typ": "JWT"</text>
  <text x="120" y="212" text-anchor="middle" class="small">how to verify me</text>
  <rect class="box ok" x="245" y="98" width="290" height="128" rx="8"/>
  <text x="390" y="120" text-anchor="middle" class="title">payload (claims)</text>
  <text x="261" y="142" class="small">"iss": "https://auth.example"</text><text x="519" y="142" text-anchor="end" class="small">issuer</text>
  <text x="261" y="159" class="small">"sub": "alice"</text><text x="519" y="159" text-anchor="end" class="small">subject</text>
  <text x="261" y="176" class="small">"aud": ["orders-api"]</text><text x="519" y="176" text-anchor="end" class="small">audience</text>
  <text x="261" y="193" class="small">"exp": 1767258900</text><text x="519" y="193" text-anchor="end" class="small">09:15Z expiry</text>
  <text x="261" y="210" class="small">"nbf", "iat": 1767258000</text><text x="519" y="210" text-anchor="end" class="small">09:00Z</text>
  <rect class="box bad" x="560" y="98" width="200" height="128" rx="8"/>
  <text x="660" y="120" text-anchor="middle" class="title">signature</text>
  <text x="660" y="146" text-anchor="middle" class="small">RS256 = RSA PKCS#1 v1.5</text>
  <text x="660" y="164" text-anchor="middle" class="small">over SHA-256 of the bytes</text>
  <text x="660" y="182" text-anchor="middle" class="small">"header.payload"</text>
  <text x="660" y="200" text-anchor="middle" class="small">made with the issuer's</text>
  <text x="660" y="216" text-anchor="middle" class="small">private key</text>
  <rect class="box muted" x="20" y="244" width="740" height="44" rx="8"/>
  <text x="390" y="263" text-anchor="middle" class="small">base64url is an encoding, not encryption: anyone holding the token can read the header and payload.</text>
  <text x="390" y="279" text-anchor="middle" class="small">The signature only proves who made it and that nobody changed a byte. Never put secrets or needless PII in claims.</text>
</svg>
<figcaption>Real header and payload from the example run. The registered claims are short on purpose: <code>iss</code>, <code>sub</code>, <code>aud</code>, <code>exp</code>, <code>nbf</code>, <code>iat</code>, <code>jti</code> (a unique token id).</figcaption>
</figure>
<p><strong>Shared vs asymmetric keys.</strong> HS256 is an HMAC: the same secret signs and verifies, so every API that can verify a token can also forge one. Use it only when issuer and verifier are the same service. RS256, PS256, ES256 and EdDSA use a key pair: the issuer keeps the private key, and every API gets the public key. That is what makes "many APIs, one issuer" safe.</p>
<table>
  <tr><th><code>alg</code></th><th>What it is</th><th>Keys</th><th>Signature size</th><th>Notes</th></tr>
  <tr><td><strong>HS256</strong></td><td>HMAC-SHA-256</td><td>one shared secret, at least 256 bits (RFC 7518)</td><td>32 bytes</td><td>verifier can forge; a weak secret can be brute-forced offline from any token</td></tr>
  <tr><td><strong>RS256</strong></td><td>RSA PKCS#1 v1.5 + SHA-256</td><td>RSA key pair, 2048 bits or more</td><td>256 bytes (2048-bit key)</td><td>supported everywhere; the most common choice for OIDC providers</td></tr>
  <tr><td><strong>PS256</strong></td><td>RSA-PSS + SHA-256</td><td>RSA key pair</td><td>256 bytes</td><td>a more modern RSA padding; a bit less widely supported</td></tr>
  <tr><td><strong>ES256</strong></td><td>ECDSA on P-256 + SHA-256</td><td>EC key pair (small)</td><td>64 bytes</td><td>short tokens; needs a good random number per signature (or deterministic RFC 6979)</td></tr>
  <tr><td><strong>EdDSA / Ed25519</strong></td><td>Ed25519 (RFC 8037)</td><td>EC key pair (small)</td><td>64 bytes</td><td>fast, deterministic; RFC 9864 (Oct 2025) deprecates the generic <code>EdDSA</code> name in favor of <code>Ed25519</code>, so check what your libraries accept</td></tr>
  <tr><td><strong>none</strong></td><td>no signature</td><td>none</td><td>0</td><td>never accept it; good libraries refuse it unless you opt in</td></tr>
</table>

<p><strong><code>kid</code> and JWKS.</strong> The issuer publishes its public keys as a JWK Set (RFC 7517) at a URL, usually found through OIDC discovery (<code>jwks_uri</code>). Each key has a <code>kid</code>; each token's header names the <code>kid</code> that signed it. The verifier caches the set and picks the key by <code>kid</code>. If a token arrives with an unknown <code>kid</code>, the issuer has probably just rotated, so the verifier refetches once, but with a rate limit: otherwise an attacker sends random <code>kid</code>s and turns your API into a JWKS flood.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="The issuer publishes public keys at its JWKS URL. The API reads the token's kid; if the key is cached it verifies; if not, it refetches the JWKS at most once per minute; if still unknown it rejects with 401.">
  <defs><marker id="arr-jwt-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="20" width="200" height="70" rx="8"/>
  <text x="120" y="44" text-anchor="middle" class="title">issuer (IdP)</text>
  <text x="120" y="63" text-anchor="middle" class="small">private keys: 2026-01, 2026-02</text>
  <text x="120" y="79" text-anchor="middle" class="small">signs with exactly one</text>
  <path class="line" d="M120 90 V128" marker-end="url(#arr-jwt-2)"/>
  <text x="128" y="114" class="small">publishes public halves</text>
  <rect class="box" x="20" y="130" width="200" height="70" rx="8"/>
  <text x="120" y="154" text-anchor="middle" class="title">JWKS (RFC 7517)</text>
  <text x="120" y="172" text-anchor="middle" class="small">/.well-known/jwks.json</text>
  <text x="120" y="188" text-anchor="middle" class="small">{"keys":[{kid, n, e, alg}…]}</text>
  <rect class="box" x="300" y="14" width="160" height="42" rx="8"/>
  <text x="380" y="40" text-anchor="middle">request + JWT</text>
  <path class="line" d="M380 56 V94" marker-end="url(#arr-jwt-2)"/>
  <rect class="box" x="290" y="96" width="180" height="44" rx="8"/>
  <text x="380" y="116" text-anchor="middle">alg in allowlist?</text>
  <text x="380" y="132" text-anchor="middle" class="small">read kid from header</text>
  <path class="line" d="M470 118 H538" marker-end="url(#arr-jwt-2)"/>
  <text x="504" y="110" text-anchor="middle" class="small">lookup</text>
  <rect class="box" x="540" y="96" width="220" height="44" rx="8"/>
  <text x="650" y="116" text-anchor="middle">kid in cached keys?</text>
  <text x="650" y="132" text-anchor="middle" class="small">cache max-age 10 min</text>
  <path class="line ok" d="M700 140 V228" marker-end="url(#arr-jwt-2)"/>
  <text x="708" y="186" class="small">yes</text>
  <path class="line" d="M600 140 V186 H472" marker-end="url(#arr-jwt-2)"/>
  <text x="608" y="166" class="small">no</text>
  <rect class="box" x="280" y="162" width="190" height="52" rx="8"/>
  <text x="375" y="184" text-anchor="middle">refetch JWKS once</text>
  <text x="375" y="202" text-anchor="middle" class="small">at most 1 per minute</text>
  <path class="line dashed" d="M280 188 H222" marker-end="url(#arr-jwt-2)"/>
  <path class="line ok" d="M470 204 H610 V228" marker-end="url(#arr-jwt-2)"/>
  <text x="535" y="220" text-anchor="middle" class="small">found now</text>
  <path class="line bad" d="M375 214 V260" marker-end="url(#arr-jwt-2)"/>
  <text x="383" y="242" class="small">still unknown</text>
  <rect class="box ok" x="560" y="230" width="200" height="88" rx="8"/>
  <text x="660" y="250" text-anchor="middle" class="title">verify signature</text>
  <text x="660" y="268" text-anchor="middle" class="small">then exp, nbf (with leeway),</text>
  <text x="660" y="284" text-anchor="middle" class="small">iss, aud; then scopes</text>
  <text x="660" y="304" text-anchor="middle" class="small">→ 200 or 401/403</text>
  <rect class="box bad" x="280" y="262" width="190" height="54" rx="8"/>
  <text x="375" y="285" text-anchor="middle" class="title">401</text>
  <text x="375" y="303" text-anchor="middle" class="small">unknown kid</text>
</svg>
<figcaption>The verifier never trusts the token to tell it which algorithm to run: it checks <code>alg</code> against its own allowlist first and uses only keys from the issuer's JWKS.</figcaption>
</figure>
<p><strong>The validation checklist</strong> (RFC 8725, the JWT Best Current Practices):</p>
<ul>
  <li><strong>Algorithm allowlist</strong>, fixed in your config: e.g. only <code>RS256</code>. A key is used with one algorithm only.</li>
  <li><strong>Signature</strong> with a key from the expected issuer's JWKS, chosen by <code>kid</code>.</li>
  <li><strong><code>exp</code></strong> required and in the future; <strong><code>nbf</code></strong> in the past; allow a small leeway (30–60 s) for <a href="#clock-skew">clock skew</a>.</li>
  <li><strong><code>iss</code></strong> equals the issuer you trust; <strong><code>aud</code></strong> contains <em>this</em> API. Without the audience check, a token for another service works on yours.</li>
  <li>Then authorization: scopes, roles and tenant from the claims (<a href="#iam">IAM</a>).</li>
</ul>

<h3>Rotating signing keys</h3>
<p>Rotate on a schedule (for example every 30–90 days) so the procedure is routine when you need it in a hurry after a leak. The safe order has three steps, each waiting for a cache or a token lifetime to run out:</p>
<figure class="diagram">
<svg viewBox="0 0 780 340" role="img" aria-label="Rotation timeline: publish key 2 while key 1 still signs; after the JWKS cache max-age, sign with key 2; after the longest key-1 token has expired, retire key 1. Retiring key 1 before that rejects valid tokens.">
  <defs><marker id="arr-jwt-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line dashed" d="M220 28 V232"/>
  <path class="line dashed" d="M380 28 V232"/>
  <path class="line dashed" d="M580 28 V232"/>
  <text x="20" y="60" class="title">key 2026-01</text>
  <rect class="box ok" x="140" y="40" width="440" height="22" rx="4"/>
  <text x="480" y="55" text-anchor="middle" class="small">published in JWKS</text>
  <rect class="box accent" x="140" y="66" width="240" height="22" rx="4"/>
  <text x="300" y="81" text-anchor="middle" class="small">signs new tokens</text>
  <text x="20" y="130" class="title">key 2026-02</text>
  <rect class="box ok" x="220" y="110" width="520" height="22" rx="4"/>
  <text x="660" y="125" text-anchor="middle" class="small">published in JWKS</text>
  <rect class="box accent" x="380" y="136" width="360" height="22" rx="4"/>
  <text x="660" y="151" text-anchor="middle" class="small">signs new tokens</text>
  <text x="20" y="196" class="title">token A</text>
  <rect class="box muted" x="360" y="182" width="200" height="22" rx="4"/>
  <text x="460" y="197" text-anchor="middle" class="small">kid 2026-01, valid 15 min</text>
  <path class="line" d="M140 232 H750" marker-end="url(#arr-jwt-3)"/>
  <text x="740" y="250" text-anchor="end" class="small">time</text>
  <text x="220" y="252" text-anchor="middle">1. publish</text>
  <text x="220" y="268" text-anchor="middle" class="small">add key 2 to JWKS</text>
  <text x="380" y="252" text-anchor="middle">2. switch</text>
  <text x="380" y="268" text-anchor="middle" class="small">sign with key 2</text>
  <text x="580" y="252" text-anchor="middle">3. retire</text>
  <text x="580" y="268" text-anchor="middle" class="small">remove key 1</text>
  <text x="300" y="292" text-anchor="middle" class="small">wait ≥ JWKS cache max-age</text>
  <text x="480" y="292" text-anchor="middle" class="small">wait ≥ token TTL + leeway</text>
  <rect class="box bad" x="385" y="304" width="190" height="28" rx="6"/>
  <text x="480" y="322" text-anchor="middle" class="small">retire here = mass logout</text>
</svg>
<figcaption>Step 1 before step 2 so no verifier sees a token signed with a key it has never fetched. Step 3 only after the last key-1 token has expired.</figcaption>
</figure>
<p>For an <em>emergency</em> rotation (the private key leaked), you skip the waits: switch and retire at once, accept that every user signs in again, and treat it as an incident. That forced logout is the price of a leak, not of routine rotation.</p>

<h3>Revocation</h3>
<p>A signed JWT stays valid until <code>exp</code>, even after logout. Your options:</p>
<table>
  <tr><th>Option</th><th>How</th><th>Cost</th></tr>
  <tr><td><strong>Short TTL + refresh</strong></td><td>access tokens live 5–15 min; revoke the refresh token at the auth server</td><td>worst case, a revoked user keeps access for one TTL</td></tr>
  <tr><td><strong>Denylist by <code>jti</code></strong></td><td>store revoked token ids until their <code>exp</code>; check on each request</td><td>a lookup per request again, but a tiny set (only revoked tokens)</td></tr>
  <tr><td><strong>Introspection</strong> (RFC 7662)</td><td>ask the auth server for each token, or use opaque tokens</td><td>a network call per request; cache briefly</td></tr>
  <tr><td><strong>Retire the key</strong></td><td>remove the <code>kid</code> from the JWKS</td><td>kills every token signed with it: emergency only</td></tr>
</table>

<h2>Example</h2>
<p>A full rotation with <code>github.com/golang-jwt/jwt/v5</code> (v5.4.0), an <code>httptest</code> JWKS endpoint, 2048-bit RSA keys made at runtime, and a fake clock so the output is stable. The issuer mints 15-minute tokens with the current <code>kid</code>:</p>
<pre><code>// Mint issues a 15-minute access token for sub, audience "orders-api".
func (is *Issuer) Mint(sub string) string {
	is.mu.Lock()
	defer is.mu.Unlock()
	now := is.Now()
	t := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.RegisteredClaims{
		Issuer: is.URL, Subject: sub, Audience: jwt.ClaimStrings{"orders-api"},
		IssuedAt: jwt.NewNumericDate(now), NotBefore: jwt.NewNumericDate(now),
		ExpiresAt: jwt.NewNumericDate(now.Add(15 * time.Minute)),
	})
	t.Header["kid"] = is.signKID
	s, err := t.SignedString(is.keys[is.signKID])
	if err != nil {
		panic(err)
	}
	return s
}</code></pre>
<p>The API side: a cached key set with refetch-on-unknown-<code>kid</code> and a rate limit, and one parser call with the whole checklist. (<code>fetch</code>, not shown, downloads the JWKS and keeps only <code>RSA</code>/<code>RS256</code>/<code>sig</code> keys.)</p>
<pre><code>// KeySet is the API's cached copy of the issuer's JWKS.
type KeySet struct {
	JWKSURL    string
	Now        func() time.Time
	MaxAge     time.Duration // refresh the cache at least this often
	MinRefetch time.Duration // but never refetch more often than this
	mu         sync.Mutex
	keys       map[string]*rsa.PublicKey
	fetchedAt  time.Time
	Fetches    int
}

// Key is a jwt.Keyfunc: look up the token's kid, refetching the JWKS once
// if the kid is unknown (the issuer may have just rotated).
func (ks *KeySet) Key(t *jwt.Token) (any, error) {
	kid, _ := t.Header["kid"].(string)
	ks.mu.Lock()
	defer ks.mu.Unlock()
	age := ks.Now().Sub(ks.fetchedAt)
	if _, ok := ks.keys[kid]; (!ok &amp;&amp; age &gt;= ks.MinRefetch) || age &gt;= ks.MaxAge {
		if err := ks.fetch(); err != nil {
			return nil, err
		}
	}
	if k, ok := ks.keys[kid]; ok {
		return k, nil
	}
	return nil, fmt.Errorf("unknown kid %q", kid)
}

// Verify is the API's whole validation checklist in one parser.
func Verify(ks *KeySet, issuer, token string) (*jwt.RegisteredClaims, error) {
	claims := &amp;jwt.RegisteredClaims{}
	_, err := jwt.ParseWithClaims(token, claims, ks.Key,
		jwt.WithValidMethods([]string{"RS256"}), // alg allowlist: no none, no HS256
		jwt.WithIssuer(issuer),
		jwt.WithAudience("orders-api"),
		jwt.WithExpirationRequired(),
		jwt.WithLeeway(30*time.Second), // small clock skew allowance
		jwt.WithTimeFunc(ks.Now),
	)
	return claims, err
}</code></pre>
<p>The run: normal rotation, junk <code>kid</code>s, both algorithm attacks, expiry, and a key that was stolen and used after retirement:</p>
<pre><code>func Example_keyRotation() {
	clock := time.Date(2026, 1, 1, 9, 0, 0, 0, time.UTC)
	now := func() time.Time { return clock }

	is := &amp;Issuer{Now: now}
	srv := httptest.NewServer(is)
	defer srv.Close()
	is.URL = srv.URL
	ks := &amp;KeySet{JWKSURL: srv.URL, Now: now, MaxAge: 10 * time.Minute, MinRefetch: time.Minute}
	check := func(label, tok string) {
		c, err := Verify(ks, is.URL, tok)
		if err != nil {
			fmt.Printf("%-31s fetches=%d&#92;n    REJECTED: %v&#92;n", label, ks.Fetches, err)
			return
		}
		fmt.Printf("%-31s fetches=%d&#92;n    ok, sub=%s&#92;n", label, ks.Fetches, c.Subject)
	}

	key1, key2 := newKey(), newKey()
	is.Publish("2026-01", key1)
	is.SignWith("2026-01")
	tokA := is.Mint("alice")
	check("09:00 token A (kid 2026-01)", tokA)

	// Rotation step 1: publish key 2, keep signing with key 1.
	is.Publish("2026-02", key2)
	// Step 2 (5 minutes later): start signing with key 2.
	clock = clock.Add(5 * time.Minute)
	is.SignWith("2026-02")
	tokB := is.Mint("bob")
	check("09:05 token B (kid 2026-02)", tokB) // unknown kid -&gt; one refetch
	check("09:05 token A, overlap", tokA)      // old key still published

	// Garbage kids must not turn into a JWKS flood.
	forged := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{"sub": "mallory"})
	forged.Header["kid"] = "no-such-kid"
	junk, _ := forged.SignedString(newKey())
	check("09:05 junk kid", junk)
	check("09:05 junk kid again", junk) // last fetch &lt; MinRefetch ago: no new fetch

	// Algorithm confusion: HS256, HMAC secret = the public RSA key (it is public!).
	pub, _ := x509.MarshalPKIXPublicKey(&amp;key2.PublicKey)
	hs := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"sub": "mallory",
		"iss": is.URL, "aud": "orders-api", "exp": clock.Add(time.Hour).Unix()})
	hs.Header["kid"] = "2026-02"
	hsTok, _ := hs.SignedString(pem.EncodeToMemory(&amp;pem.Block{Type: "PUBLIC KEY", Bytes: pub}))
	check("09:05 alg confusion (HS256)", hsTok)
	none := jwt.NewWithClaims(jwt.SigningMethodNone, jwt.MapClaims{"sub": "mallory"})
	noneTok, _ := none.SignedString(jwt.UnsafeAllowNoneSignatureType)
	check("09:05 alg none", noneTok)

	// Token A expires at 09:15 (+30 s leeway).
	clock = clock.Add(11 * time.Minute)
	check("09:16 token A", tokA)

	// Step 3: every key-1 token has expired, so retire key 1.
	is.Retire("2026-01")
	// Someone still holding key 1 mints a fresh token after retirement.
	is.Publish("2026-01", key1)
	is.SignWith("2026-01")
	stale := is.Mint("alice")
	is.Retire("2026-01")
	is.SignWith("2026-02")
	clock = clock.Add(10 * time.Minute) // cache MaxAge passes: JWKS refreshed
	check("09:26 fresh token, retired key", stale)
	check("09:26 new token B2", is.Mint("bob"))
}</code></pre>
<pre><code># go test: the pinned // Output: block (passes)
09:00 token A (kid 2026-01)     fetches=1
    ok, sub=alice
09:05 token B (kid 2026-02)     fetches=2
    ok, sub=bob
09:05 token A, overlap          fetches=2
    ok, sub=alice
09:05 junk kid                  fetches=2
    REJECTED: token is unverifiable: error while executing keyfunc: unknown kid "no-such-kid"
09:05 junk kid again            fetches=2
    REJECTED: token is unverifiable: error while executing keyfunc: unknown kid "no-such-kid"
09:05 alg confusion (HS256)     fetches=2
    REJECTED: token signature is invalid: signing method HS256 is invalid
09:05 alg none                  fetches=2
    REJECTED: token signature is invalid: signing method none is invalid
09:16 token A                   fetches=3
    REJECTED: token has invalid claims: token is expired by 1m0s
09:26 fresh token, retired key  fetches=4
    REJECTED: token is unverifiable: error while executing keyfunc: unknown kid "2026-01"
09:26 new token B2              fetches=4
    ok, sub=bob</code></pre>
<p>What to read in it:</p>
<ul>
  <li><strong>Overlap works.</strong> At 09:05 both token A (old key) and token B (new key) verify. Token B's unknown <code>kid</code> caused exactly one JWKS refetch (fetches 1 → 2).</li>
  <li><strong>Junk <code>kid</code>s cost nothing.</strong> The last fetch was under a minute ago, so the counter stays at 2.</li>
  <li><strong>Algorithm confusion fails.</strong> The attacker signed an HS256 token using the RSA <em>public</em> key (which is public) as the HMAC secret. A library that picks the algorithm from the header and passes "the key" to it would accept that. <code>WithValidMethods</code> rejects it before any crypto runs; same for <code>alg: none</code>.</li>
  <li><strong>Retirement matters.</strong> At 09:26 a token signed with the retired key is rejected once the cache refreshes (fetches = 4). If key 1 had leaked, this is what stops the attacker.</li>
</ul>
<p><strong>Retiring too early.</strong> The same setup, but key 1 is removed in the same step as the switch. A pod that starts at 09:05 with an empty cache rejects a token that is valid for 10 more minutes:</p>
<pre><code>alice, 10 min before expiry: token is unverifiable: error while executing keyfunc: unknown kid "2026-01"</code></pre>
<p>In production that is every user whose request lands on a pod that refreshed its cache: a random-looking wave of 401s right after a deploy.</p>
<p>And the anatomy figure above is this real output (header, payload, then signature length):</p>
<pre><code>{"alg":"RS256","kid":"2026-01","typ":"JWT"}
{"iss":"https://auth.example","sub":"alice","aud":["orders-api"],"exp":1767258900,"nbf":1767258000,"iat":1767258000}
signature bytes: 256</code></pre>
<p><strong>Real-world scenario (hypothetical).</strong> An identity team rotates keys every 60 days. Access tokens live 10 minutes and APIs cache the JWKS for at most 15 minutes, so the minimum waits are 15 minutes (publish → switch) and about 11 minutes (switch → retire). They pad both to a day: publish on Monday, switch on Tuesday, retire on Wednesday, all from a scheduled job, with an alert on any rise in 401 <code>unknown kid</code>. When a key leaked, the same job ran with zero waits: a few minutes of work and one forced re-login for every user.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Trusting the header's <code>alg</code>.</strong> <code>alg: none</code> and RS256→HS256 confusion both work against verifiers that let the token choose. Always pass an allowlist (<code>jwt.WithValidMethods</code>) and bind each key to one algorithm.</li>
  <li><strong>Skipping <code>aud</code> and <code>iss</code>.</strong> One identity provider signs tokens for many apps. Without the audience check, a token for the low-value app works on your payments API.</li>
  <li><strong>Removing the old key too early.</strong> Mass logout, as shown. Follow the three-step order and wait for caches and TTLs.</li>
  <li><strong>Unbounded JWKS refetch.</strong> Refetching on every unknown <code>kid</code> lets anyone hammer your identity provider through your API. Rate-limit refetches and cache with a max-age.</li>
  <li><strong>Long-lived access tokens.</strong> A 30-day JWT cannot be revoked in practice. Keep access tokens to minutes and put the long life in a refresh token the auth server can kill.</li>
  <li><strong>Keys in code or config files.</strong> Signing keys belong in a KMS/HSM or a secret store (<a href="#secrets-management">secrets management</a>); a key in the repo is a key everyone with read access can sign with.</li>
  <li><strong>PII or secrets in the payload.</strong> base64url is not encryption, and tokens end up in logs and browser storage. Put an id in the token, not the user's address. If you truly need confidentiality, that is JWE, a different spec.</li>
  <li><strong>Using JWTs as sessions for everything.</strong> If you need instant logout and every request already hits a database, a plain server-side session may be simpler.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>A JWT is signed, not encrypted: anyone can read it, only the key holder can make it. Prefer asymmetric algorithms (RS256, ES256, Ed25519) when more than one service verifies.</li>
  <li>Verify with a fixed algorithm allowlist, a key chosen by <code>kid</code> from the issuer's JWKS, and required <code>exp</code>, <code>iss</code> and <code>aud</code>.</li>
  <li>Rotate in three steps (publish, switch, retire), waiting at least the JWKS cache age and then the token lifetime. Rehearse it so the emergency version is boring.</li>
  <li>Revocation is hard by design: keep access tokens short, and use a <code>jti</code> denylist or introspection where you need instant cut-off.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#oauth">OAuth &amp; OIDC</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#iam">IAM</a> · <a href="#clock-skew">Clock Skew</a> · <a href="#api-gateways">API Gateways</a> · <a href="#real-world-auth-encryption-stack">Real-World Auth &amp; Encryption Stack</a></p>
`;
CONTENT["tls"] = `
<p class="tldr"><strong>TL;DR</strong>: TLS wraps a TCP connection so nobody on the path can read it (confidentiality), change it unnoticed (integrity), or pretend to be the server (authentication). The server proves who it is with a <strong>certificate</strong>: a public key plus a name, signed by a CA your machine already trusts. Think of a sealed envelope that only opens for the right recipient, delivered by a courier carrying an ID card stamped by a government you recognise. Use TLS 1.3, let a robot (ACME) renew certificates, and never turn verification off.</p>

<h2>The problem it solves</h2>
<p>A request crosses Wi-Fi, a home router, an ISP, transit networks and a cloud network before it reaches your server. Any of them can read plaintext HTTP (passwords, cookies, tokens) and rewrite it (inject a script, change an account number). Encryption alone is not enough: if you encrypt to whoever answers, an attacker in the middle simply answers, decrypts, and re-encrypts to the real server. TLS solves both: an ephemeral key exchange gives a fresh shared secret per connection, and the certificate check proves the other end owns the name you dialled.</p>
<p>TLS gives three things, and only three:</p>
<ul>
  <li><strong>Confidentiality</strong>: AEAD ciphers (AES-GCM, ChaCha20-Poly1305) encrypt every record.</li>
  <li><strong>Integrity</strong>: the same AEAD tag detects any flipped bit; the connection fails rather than delivering altered data.</li>
  <li><strong>Server authentication</strong>: a certificate chain to a trusted root, for the exact hostname. The client is anonymous unless you add client certificates (mTLS, see <a href="#encryption-in-transit">encryption in transit</a>).</li>
</ul>
<p>It does not hide <em>who</em> you talk to (IP addresses, and usually the server name), does not protect data after it is decrypted on the server, and says nothing about whether the server is honest.</p>

<h2>How it works</h2>
<p><strong>The TLS 1.3 handshake</strong> (RFC 8446) takes one round trip. The client guesses the key-exchange group and sends its public share in the first message. The server answers with its own share; both sides now compute the same secret, and <em>everything after ServerHello is encrypted</em>, including the server's certificate. The server then signs the whole handshake transcript with its certificate key (<code>CertificateVerify</code>): that proves it holds the private key, not just a copy of the public certificate. Both sides finish with a MAC over the transcript, so a tampered handshake fails.</p>
<figure class="diagram">
<svg viewBox="0 0 780 450" role="img" aria-label="TLS 1.3 handshake: ClientHello with key share; ServerHello with key share; encrypted EncryptedExtensions, Certificate, CertificateVerify, Finished; client Finished plus HTTP request; response. One round trip before the request.">
  <defs><marker id="arr-tls-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="90" y="16" width="140" height="36" rx="8"/>
  <text x="160" y="39" text-anchor="middle" class="title">client</text>
  <rect class="box" x="560" y="16" width="140" height="36" rx="8"/>
  <text x="630" y="39" text-anchor="middle" class="title">server</text>
  <path d="M160 52 V440" style="stroke: var(--line)"/>
  <path d="M630 52 V440" style="stroke: var(--line)"/>
  <text x="395" y="80" text-anchor="middle">ClientHello</text>
  <path class="line" d="M162 90 H626" marker-end="url(#arr-tls-1)"/>
  <text x="395" y="106" text-anchor="middle" class="small">supported_versions, key_share (X25519MLKEM768), SNI, ALPN</text>
  <text x="395" y="140" text-anchor="middle">ServerHello</text>
  <path class="line" d="M628 150 H164" marker-end="url(#arr-tls-1)"/>
  <text x="395" y="166" text-anchor="middle" class="small">server key_share: both sides derive the handshake keys</text>
  <rect class="box accent" x="175" y="182" width="440" height="128" rx="8"/>
  <text x="395" y="202" text-anchor="middle" class="small">encrypted from here on</text>
  <text x="395" y="224" text-anchor="middle">{EncryptedExtensions} {Certificate}</text>
  <text x="395" y="244" text-anchor="middle">{CertificateVerify} {Finished}</text>
  <path class="line" d="M628 256 H164" marker-end="url(#arr-tls-1)"/>
  <text x="395" y="276" text-anchor="middle" class="small">chain for the name; signature over the transcript</text>
  <text x="395" y="294" text-anchor="middle" class="small">proves the server holds the private key</text>
  <text x="395" y="338" text-anchor="middle">{Finished} + HTTP request</text>
  <path class="line ok" d="M162 348 H626" marker-end="url(#arr-tls-1)"/>
  <text x="395" y="364" text-anchor="middle" class="small">client verified chain + hostname first; app data flows now</text>
  <text x="395" y="396" text-anchor="middle">HTTP response</text>
  <path class="line ok" d="M628 406 H164" marker-end="url(#arr-tls-1)"/>
  <path class="line accent" d="M125 90 H115 V348 H125"/>
  <text x="95" y="214" text-anchor="middle" class="title">1</text>
  <text x="95" y="232" text-anchor="middle" class="small">RTT</text>
  <text x="712" y="245" text-anchor="middle" class="small">{ } =</text>
  <text x="712" y="259" text-anchor="middle" class="small">encrypted</text>
</svg>
<figcaption>TLS 1.3 full handshake. TLS 1.2 needed two round trips and sent the certificate in clear text.</figcaption>
</figure>

<p><strong>Certificates and the chain of trust.</strong> A certificate binds a public key to names, for a time window, signed by an issuer. Your OS or language runtime ships a <em>trust store</em> of root CAs. Roots are kept offline, so a server's certificate is signed by an <em>intermediate</em>, which the root signed. The server must send its leaf <strong>and the intermediates</strong>; the client supplies the root from its store. The hostname is matched against the <strong>Subject Alternative Name</strong> (SAN) list. The Common Name is legacy: Go has ignored it for hostname checks since Go 1.15, and browsers did so earlier.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Chain of trust: leaf certificate signed by an intermediate, signed by a root that sits in the client's trust store. The server sends leaf and intermediate; the client checks signatures, dates, SAN, key usage and revocation.">
  <defs><marker id="arr-tls-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box ok" x="30" y="30" width="210" height="130" rx="8"/>
  <text x="135" y="54" text-anchor="middle" class="title">leaf</text>
  <text x="135" y="76" text-anchor="middle" class="small">SAN: api.example.test</text>
  <text x="135" y="94" text-anchor="middle" class="small">EKU: serverAuth</text>
  <text x="135" y="112" text-anchor="middle" class="small">valid: days to weeks</text>
  <text x="135" y="130" text-anchor="middle" class="small">key on the server</text>
  <rect class="box" x="285" y="30" width="210" height="130" rx="8"/>
  <text x="390" y="54" text-anchor="middle" class="title">intermediate CA</text>
  <text x="390" y="76" text-anchor="middle" class="small">CA:true, keyCertSign</text>
  <text x="390" y="94" text-anchor="middle" class="small">valid: years</text>
  <text x="390" y="112" text-anchor="middle" class="small">key in the CA's HSM</text>
  <text x="390" y="130" text-anchor="middle" class="small">signs leaf certificates</text>
  <rect class="box accent" x="540" y="30" width="210" height="130" rx="8"/>
  <text x="645" y="54" text-anchor="middle" class="title">root CA</text>
  <text x="645" y="76" text-anchor="middle" class="small">self-signed</text>
  <text x="645" y="94" text-anchor="middle" class="small">valid: decades</text>
  <text x="645" y="112" text-anchor="middle" class="small">key offline</text>
  <text x="645" y="130" text-anchor="middle" class="small">signs intermediates</text>
  <path class="line" d="M240 95 H283" marker-end="url(#arr-tls-2)"/>
  <path class="line" d="M495 95 H538" marker-end="url(#arr-tls-2)"/>
  <text x="262" y="84" text-anchor="middle" class="small">signed</text>
  <text x="517" y="84" text-anchor="middle" class="small">signed</text>
  <text x="262" y="113" text-anchor="middle" class="small">by</text>
  <text x="517" y="113" text-anchor="middle" class="small">by</text>
  <path class="line accent dashed" d="M30 178 H495"/>
  <text x="262" y="196" text-anchor="middle" class="small">sent by the server in the Certificate message</text>
  <path class="line accent dashed" d="M540 178 H750"/>
  <text x="645" y="196" text-anchor="middle" class="small">already in the client's trust store</text>
  <rect class="box muted" x="30" y="214" width="720" height="104" rx="8"/>
  <text x="390" y="236" text-anchor="middle" class="title">what the client checks</text>
  <text x="50" y="260" class="small">1. every signature verifies, ending at a trusted root</text>
  <text x="50" y="278" class="small">2. now is within NotBefore..NotAfter for each cert</text>
  <text x="50" y="296" text-anchor="start" class="small">3. the hostname matches a SAN entry</text>
  <text x="420" y="260" class="small">4. key usage: leaf is serverAuth, issuers are CA:true</text>
  <text x="420" y="278" class="small">5. not revoked (CRL, or OCSP where still used)</text>
  <text x="420" y="296" class="small">6. the server signed the transcript (CertificateVerify)</text>
</svg>
<figcaption>Any failed check aborts the handshake. A missing intermediate is the most common self-inflicted one: browsers may paper over it, Go and curl will not.</figcaption>
</figure>

<p><strong>Getting and renewing certificates: ACME.</strong> ACME (RFC 8555) is the protocol Let's Encrypt created and most CAs now speak. Your client (certbot, Caddy, cert-manager, Go's <code>golang.org/x/crypto/acme/autocert</code>) creates an account key, proves control of the domain with a challenge (<code>http-01</code>: serve a token on port 80; <code>dns-01</code>: publish a TXT record, needed for wildcards; <code>tls-alpn-01</code>), sends a CSR, and gets the certificate back. Renewal is the same call, so it runs on a timer and nobody touches it.</p>
<p><strong>Lifetimes are shrinking.</strong> CA/Browser Forum ballot SC-081 (passed April 2025) cuts the maximum lifetime of publicly trusted TLS certificates in steps. Let's Encrypt, at 90 days today, plans to move to 45 days by 2028 and recommends renewing via ACME Renewal Information (ARI) or about two-thirds into the lifetime rather than on a fixed 60-day timer.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Bar chart of maximum public TLS certificate lifetime: 398 days before March 15 2026, 200 days from March 15 2026, 100 days from March 15 2027, 47 days from March 15 2029, with minimum renewals per year.">
  <text x="390" y="22" text-anchor="middle" class="title">maximum lifetime of a public TLS certificate (SC-081)</text>
  <path class="line" d="M190 40 V214"/>
  <text x="180" y="66" text-anchor="end">until Mar 14, 2026</text>
  <rect class="box muted" x="190" y="48" width="458" height="28" rx="4"/>
  <text x="640" y="67" text-anchor="end" class="small">398 days</text>
  <text x="180" y="106" text-anchor="end">from Mar 15, 2026</text>
  <rect class="box accent" x="190" y="88" width="230" height="28" rx="4"/>
  <text x="412" y="107" text-anchor="end" class="small">200 days</text>
  <text x="430" y="107" class="small">now in force · 2+ renewals a year</text>
  <text x="180" y="146" text-anchor="end">from Mar 15, 2027</text>
  <rect class="box" x="190" y="128" width="115" height="28" rx="4"/>
  <text x="297" y="147" text-anchor="end" class="small">100 days</text>
  <text x="315" y="147" class="small">4+ renewals a year</text>
  <text x="180" y="186" text-anchor="end">from Mar 15, 2029</text>
  <rect class="box bad" x="190" y="168" width="54" height="28" rx="4"/>
  <text x="254" y="187" class="small">47 days · 8+ renewals a year: manual renewal stops being an option</text>
  <text x="390" y="238" text-anchor="middle" class="small">bar length to scale; domain-validation reuse periods shrink on the same dates</text>
</svg>
<figcaption>The point is crypto agility and smaller blast radius: a leaked key or mis-issued certificate is useful for weeks, not a year.</figcaption>
</figure>

<p><strong>Revocation.</strong> A CA can revoke a certificate before it expires (key leaked, mis-issued). Clients learn about it through <strong>CRLs</strong> (signed lists of revoked serials) or <strong>OCSP</strong> (ask the CA about one certificate; a server can "staple" a fresh signed answer into its handshake). OCSP leaks which sites you visit to the CA, and browsers treat failed checks as "probably fine", so it never worked well. Let's Encrypt stopped putting OCSP URLs in certificates in May 2025 and turned its OCSP responders off on August 6, 2025; it publishes CRLs instead. Browsers mostly use revocation lists the vendor pushes to them. Short lifetimes are the real answer: a certificate that expires in weeks needs revocation less.</p>
<p><strong>SNI, ALPN and ECH.</strong> One IP often serves many names, so the client puts the name it wants in the ClientHello (SNI) and the server picks the matching certificate. ALPN negotiates <code>h2</code> vs <code>http/1.1</code> in the same message (<a href="#http-2-http-3">HTTP/2 and HTTP/3</a>). Both travel in clear text. Encrypted Client Hello (ECH, RFC 9849) encrypts the inner ClientHello, including SNI, with a key published in DNS; Go's <code>crypto/tls</code> supports it (<code>Config.EncryptedClientHelloKeys</code> on servers since Go 1.24), and deployment is still partial.</p>
<p><strong>Resumption and 0-RTT.</strong> After a handshake the server can hand out a session ticket (a pre-shared key). Next time the client resumes with it and skips certificate work. TLS 1.3 also lets the client send <em>early data</em> in its first flight (0-RTT). RFC 8446 warns that early data can be <strong>replayed</strong> by an attacker and lacks forward secrecy, so only idempotent requests (a <code>GET</code> with no side effects) may use it. CDNs offer it as an opt-in; Go's <code>crypto/tls</code> does not implement 0-RTT at all.</p>

<h3>Versions and cipher suites</h3>
<table>
  <tr><th>Version</th><th>Status</th><th>Handshake</th><th>Key exchange</th><th>Ciphers</th><th>Go default</th></tr>
  <tr><td><strong>SSL 3.0, TLS 1.0, 1.1</strong></td><td>Dead. TLS 1.0/1.1 formally deprecated by RFC 8996 (2021)</td><td>2 RTT</td><td>RSA or (EC)DHE</td><td>CBC with SHA-1 MACs, RC4: attacks such as BEAST, POODLE</td><td>refused by clients and servers</td></tr>
  <tr><td><strong>TLS 1.2</strong></td><td>Acceptable with care</td><td>2 RTT, certificate in clear text</td><td>must be ECDHE for forward secrecy</td><td>allow only AEAD: <code>ECDHE-*-AES-GCM</code>, <code>ECDHE-*-CHACHA20-POLY1305</code></td><td>minimum version; RSA key exchange off since Go 1.22</td></tr>
  <tr><td><strong>TLS 1.3</strong></td><td>Preferred</td><td>1 RTT (0-RTT optional)</td><td>always ephemeral (EC)DHE; hybrid post-quantum X25519MLKEM768 by default in Go 1.24+</td><td>only 5 suites, all AEAD; Go uses <code>AES_128_GCM</code>, <code>AES_256_GCM</code>, <code>CHACHA20_POLY1305</code></td><td>negotiated when both sides support it; suites not configurable</td></tr>
</table>
<p>In Go, leave <code>CipherSuites</code> and <code>CurvePreferences</code> unset: the defaults follow current advice and improve as you upgrade Go. Go has offered TLS 1.2 as the minimum for clients since Go 1.18 and for servers since Go 1.22.</p>

<h2>Example</h2>
<p>Everything below runs in one Go test file with the standard library only: generate a root, an intermediate and a leaf with <code>crypto/x509</code>, serve with <code>crypto/tls</code>, and dial with a client that trusts only the root. The leaf puts its name in the SAN list:</p>
<pre><code>// newLeaf creates a server certificate. Clients match the hostname
// against the SAN list (DNSNames), not the Common Name.
func newLeaf(parent *issued, notAfter time.Time, dnsNames ...string) *issued {
	return issue(&amp;x509.Certificate{
		Subject:     pkix.Name{CommonName: dnsNames[0]},
		DNSNames:    dnsNames,
		NotBefore:   notAfter.Add(-90 * 24 * time.Hour),
		NotAfter:    notAfter,
		KeyUsage:    x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}, parent)
}</code></pre>
<p>A good handshake. The server sends leaf + intermediate; the client builds a 3-certificate path to its root:</p>
<pre><code>func Example_ok() {
	st, err := handshake(tlsCert(leaf, inter), &amp;tls.Config{
		RootCAs:    trust(root), // only the root is trusted
		ServerName: "api.example.test",
	})
	if err != nil {
		fmt.Println(err)
		return
	}
	fmt.Println("version:", tls.VersionName(st.Version))
	fmt.Println("cipher: ", tls.CipherSuiteName(st.CipherSuite))
	fmt.Println("key exchange:", st.CurveID)
	for i, chain := range st.VerifiedChains[0] {
		fmt.Printf("chain[%d]: %s&#92;n", i, chain.Subject.CommonName)
	}
	// Output:
	// version: TLS 1.3
	// cipher:  TLS_AES_128_GCM_SHA256
	// key exchange: X25519MLKEM768
	// chain[0]: api.example.test
	// chain[1]: Demo Issuing CA 1
	// chain[2]: Demo Root CA
}</code></pre>
<p>Now the failures you will meet in production, each with Go's exact error. The expired case pins the client clock with <code>Config.Time</code> so the output is reproducible:</p>
<pre><code>func Example_wrongHost() {
	_, err := handshake(tlsCert(leaf, inter), &amp;tls.Config{
		RootCAs:    trust(root),
		ServerName: "evil.example.test",
	})
	fmt.Println(err)
	// Output:
	// tls: failed to verify certificate: x509: certificate is valid for api.example.test, not evil.example.test
}

func Example_missingIntermediate() {
	// The server forgot to send the intermediate: the client cannot
	// build a path from the leaf to the trusted root.
	_, err := handshake(tlsCert(leaf), &amp;tls.Config{
		RootCAs:    trust(root),
		ServerName: "api.example.test",
	})
	fmt.Println(err)
	// Output:
	// tls: failed to verify certificate: x509: certificate signed by unknown authority
}

func Example_expired() {
	expiry := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
	old := newLeaf(inter, expiry, "api.example.test")
	_, err := handshake(tlsCert(old, inter), &amp;tls.Config{
		RootCAs:    trust(root),
		ServerName: "api.example.test",
		// Pin the client's clock so the output is reproducible.
		Time: func() time.Time { return time.Date(2026, 3, 2, 9, 0, 0, 0, time.UTC) },
	})
	fmt.Println(err)
	// Output:
	// tls: failed to verify certificate: x509: certificate has expired or is not yet valid: current time 2026-03-02T09:00:00Z is after 2026-03-01T00:00:00Z
}

func Example_oldVersion() {
	// A client stuck on TLS 1.1 meets a server with Go's defaults.
	_, err := handshake(tlsCert(leaf, inter), &amp;tls.Config{
		RootCAs:    trust(root),
		ServerName: "api.example.test",
		MinVersion: tls.VersionTLS10, // Go clients also refuse &lt; 1.2 by default
		MaxVersion: tls.VersionTLS11,
	})
	fmt.Println(err)
	// Output:
	// remote error: tls: protocol version not supported
}</code></pre>
<p>All six <code>Example</code> tests pass with <code>go test</code> (Go 1.27.1); the outputs above are pinned, not hand-written. The same chain served by <code>go run .</code> and inspected with <code>openssl s_client</code> (OpenSSL 3.6):</p>
<pre><code># go run . serves root -&gt; intermediate -&gt; leaf on 127.0.0.1:8443 (laptop run, trimmed)
$ openssl s_client -connect 127.0.0.1:8443 -servername api.example.test &#92;
    -verify_hostname api.example.test -CAfile root.pem -brief
CONNECTION ESTABLISHED
Protocol version: TLSv1.3
Ciphersuite: TLS_AES_128_GCM_SHA256
Peer certificate: CN=api.example.test
Signature type: ecdsa_secp256r1_sha256
Verification: OK
Verified peername: api.example.test
Negotiated TLS1.3 group: X25519MLKEM768

$ openssl s_client -connect 127.0.0.1:8443 -servername api.example.test -CAfile root.pem
depth=2 CN=Demo Root CA
depth=1 CN=Demo Issuing CA 1
depth=0 CN=api.example.test
Certificate chain
 0 s:CN=api.example.test
   i:CN=Demo Issuing CA 1
   v:NotBefore: Oct 22 10:40:03 2026 GMT; NotAfter: Jan 20 10:40:03 2027 GMT
 1 s:CN=Demo Issuing CA 1
   i:CN=Demo Root CA

# wrong name, and no trusted root: note "CONNECTION ESTABLISHED" anyway
$ openssl s_client ... -verify_hostname evil.example.test -CAfile root.pem -brief
verify error:num=62:hostname mismatch
CONNECTION ESTABLISHED
Verification error: hostname mismatch
$ openssl s_client -connect 127.0.0.1:8443 -servername api.example.test -brief
verify error:num=20:unable to get local issuer certificate
CONNECTION ESTABLISHED
Verification error: unable to get local issuer certificate</code></pre>
<p>Note the last two runs: <code>s_client</code> reports the verification error and then <em>keeps the connection</em>, because it is a debugging tool. Add <code>-verify_return_error</code> if you script it. Your application must be the opposite: fail closed.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A team runs 12 services, each with a certificate renewed by hand from a calendar reminder. One reminder is missed: a certificate expires on a Saturday and every caller fails with <code>certificate has expired</code>, 100% errors for 3 hours until someone with CA access wakes up. With public certificates at 47 days, the same process would mean about 12 × 8 ≈ 100 manual renewals a year. The fix is the same at any lifetime: ACME or cert-manager renewing at two-thirds of lifetime, plus an alert when any served certificate has less than 14 days left (probe the live endpoint, not the file on disk).</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong><code>InsecureSkipVerify: true</code>.</strong> It skips the chain <em>and</em> hostname checks, so you get encryption to whoever answers, which is exactly the man-in-the-middle TLS exists to stop. It is usually added "temporarily" to get past a self-signed cert and ships. Instead, add the private CA to <code>RootCAs</code>. <code>curl -k</code> is the same mistake.</li>
  <li><strong>Expired certificates.</strong> Still a leading cause of outages, and shorter lifetimes make manual renewal untenable. Automate renewal, alert on days-left measured from the live endpoint, and reload certificates without a restart (<code>GetCertificate</code> in Go).</li>
  <li><strong>Missing intermediates.</strong> Works in a desktop browser (which may cache or fetch the intermediate), fails in Go, curl, Java and mobile apps with "unknown authority". Always serve the full chain (<code>fullchain.pem</code>, not <code>cert.pem</code>).</li>
  <li><strong>Name only in the CN.</strong> Modern clients match the SAN list only. Certificates for IPs need an IP SAN, and a wildcard covers one label (<code>*.example.com</code> does not cover <code>a.b.example.com</code> or <code>example.com</code>).</li>
  <li><strong>Pinning gone wrong.</strong> Pinning a leaf certificate or key in an app breaks it at the next rotation, and with 47-day certificates that is often. Browsers dropped HTTP public key pinning (HPKP) for this reason. If you must pin, pin a CA or keep backup pins, and ship an update path first.</li>
  <li><strong>Old versions kept "for compatibility".</strong> Enabling TLS 1.0/1.1 or RSA key exchange for one legacy client weakens every connection that can be downgraded. Put legacy clients on a separate endpoint and measure who still needs it.</li>
  <li><strong>0-RTT on non-idempotent endpoints.</strong> A replayed early-data <code>POST /transfer</code> runs twice. Keep 0-RTT off, or limit it to safe methods and make handlers <a href="#idempotency">idempotent</a>.</li>
</ul>
<div class="callout warn"><strong>Encrypted is not authenticated.</strong> A connection with verification off still shows TLS 1.3 and a strong cipher in every tool. The only thing that makes it safe is the chain + hostname check. Grep your code for <code>InsecureSkipVerify</code>.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>TLS gives confidentiality, integrity and server authentication; the last one comes only from verifying the chain to a trusted root and the hostname against the SAN.</li>
  <li>TLS 1.3 is one round trip, encrypts the certificate and allows only AEAD ciphers with ephemeral keys; in Go, the defaults are the right configuration.</li>
  <li>Serve the full chain, and treat certificates as short-lived: ACME automation plus days-left alerts on the live endpoint, because lifetimes drop to 47 days by 2029.</li>
  <li>Revocation is weak in practice; short lifetimes and fast rotation are what limit the damage of a leaked key.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#encryption-in-transit">Encryption in Transit</a> · <a href="#what-happens-when-you-type-google-com">What Happens When You Type google.com</a> · <a href="#http-2-http-3">HTTP/2 &amp; HTTP/3</a> · <a href="#reverse-proxies">Reverse Proxies</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#jwt-rotation">JWT Rotation</a></p>
`;

CONTENT["encryption-at-rest"] = `
<p class="tldr"><strong>TL;DR</strong>: Encryption at rest keeps stored data (disks, database files, backups, object storage) unreadable to anyone who gets the bytes but not the key. Which layer encrypts decides which attacker you stop: disk encryption stops a stolen drive, not a SQL injection. Real systems use <strong>envelope encryption</strong>: a per-record or per-tenant <em>data key</em> (DEK) encrypts the data, and a <em>key-encryption key</em> (KEK) that never leaves a KMS encrypts the DEK. Think of a hotel: each room has its own key (DEK), and the master key (KEK) sits in the front-desk safe (KMS).</p>

<h2>The problem it solves</h2>
<p>Data spends almost all its life sitting still: in database files, volume snapshots, nightly backups, analytics exports, log archives and old laptops. Each copy is a chance to leak. Drives get thrown out, a snapshot gets shared with the wrong account, a backup bucket is made public, a contractor gets read access to the database. Encryption at rest turns each of those copies into noise, <em>as long as the key is somewhere else</em> and access to the key is controlled and logged.</p>
<p>It also gives you <strong>provable deletion</strong> (destroy a key and every copy it protected is gone) and <strong>one audited choke point</strong>: every decrypt goes through the KMS. It does <em>not</em> protect data from your own running application: whatever the app can read, an attacker who controls the app can read too.</p>

<h2>How it works</h2>
<p><strong>Three layers.</strong> You can encrypt at the storage layer (the disk or volume), inside the database engine (TDE, transparent data encryption) or in the application before the data ever reaches the database (field-level or client-side encryption). The lower the layer, the easier it is to turn on and the fewer attackers it stops, because every layer above it sees plaintext.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Three encryption layers against a stack of app, DB engine, DB files and backups, and physical disk. Disk encryption covers only the disk; TDE covers files and backups; field-level encryption covers everything below the app.">
  <defs><marker id="arr-ear-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line dashed" d="M190 104 H770" style="stroke: var(--line)"/>
  <path class="line dashed" d="M190 170 H770" style="stroke: var(--line)"/>
  <path class="line dashed" d="M190 236 H770" style="stroke: var(--line)"/>
  <text x="105" y="26" text-anchor="middle" class="title">where data lives</text>
  <rect class="box" x="20" y="44" width="170" height="54" rx="8"/>
  <text x="105" y="67" text-anchor="middle">app process</text>
  <text x="105" y="85" text-anchor="middle" class="small">memory, logs, API output</text>
  <rect class="box" x="20" y="110" width="170" height="54" rx="8"/>
  <text x="105" y="133" text-anchor="middle">DB engine</text>
  <text x="105" y="151" text-anchor="middle" class="small">buffer pool, query results</text>
  <rect class="box" x="20" y="176" width="170" height="54" rx="8"/>
  <text x="105" y="199" text-anchor="middle">DB files, backups</text>
  <text x="105" y="217" text-anchor="middle" class="small">dumps, snapshots, WAL</text>
  <rect class="box" x="20" y="242" width="170" height="54" rx="8"/>
  <text x="105" y="265" text-anchor="middle">physical disk</text>
  <text x="105" y="283" text-anchor="middle" class="small">drives, volumes</text>

  <text x="310" y="26" text-anchor="middle" class="title">disk / volume</text>
  <text x="510" y="26" text-anchor="middle" class="title">TDE</text>
  <text x="690" y="26" text-anchor="middle" class="title">field-level (app)</text>

  <rect class="box bad" x="240" y="44" width="140" height="186" rx="8"/>
  <text x="310" y="130" text-anchor="middle">plaintext</text>
  <text x="310" y="148" text-anchor="middle" class="small">OS decrypts on read</text>
  <rect class="box ok" x="240" y="242" width="140" height="54" rx="8"/>
  <text x="310" y="273" text-anchor="middle">ciphertext</text>

  <rect class="box bad" x="440" y="44" width="140" height="120" rx="8"/>
  <text x="510" y="98" text-anchor="middle">plaintext</text>
  <text x="510" y="116" text-anchor="middle" class="small">engine decrypts pages</text>
  <rect class="box ok" x="440" y="176" width="140" height="120" rx="8"/>
  <text x="510" y="232" text-anchor="middle">ciphertext</text>
  <text x="510" y="250" text-anchor="middle" class="small">if backups are file-level</text>

  <rect class="box bad" x="620" y="44" width="140" height="54" rx="8"/>
  <text x="690" y="67" text-anchor="middle">plaintext</text>
  <text x="690" y="85" text-anchor="middle" class="small">only here, briefly</text>
  <rect class="box ok" x="620" y="110" width="140" height="186" rx="8"/>
  <text x="690" y="196" text-anchor="middle">ciphertext</text>
  <text x="690" y="214" text-anchor="middle" class="small">DB never sees the key</text>
  <text x="390" y="320" text-anchor="middle" class="small">red = an attacker at that level reads plaintext; green = they get ciphertext only</text>
</svg>
<figcaption>Each layer only protects the levels below the point where it decrypts. A dump taken through the DB engine (<code>pg_dump</code>) is plaintext even with TDE.</figcaption>
</figure>

<p><strong>Envelope encryption.</strong> You don't send gigabytes to a KMS, and you don't want one key for all your data. Instead: ask the KMS for a fresh <strong>data key</strong>. AWS KMS <code>GenerateDataKey</code> returns two copies of it: <code>Plaintext</code> (use it now, then erase it from memory) and <code>CiphertextBlob</code> (the same DEK encrypted under your KMS key; store it next to the data). To read, send the wrapped DEK to <code>Decrypt</code>, get the DEK back, decrypt locally. The KEK itself never leaves the KMS, which is often backed by an HSM.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Envelope encryption: the app asks the KMS for a data key, gets a plaintext DEK and a wrapped DEK, encrypts the record with AES-GCM using the record id as associated data, and stores ciphertext plus wrapped DEK. The KEK stays inside the KMS.">
  <defs><marker id="arr-ear-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="40" width="200" height="120" rx="8"/>
  <text x="120" y="64" text-anchor="middle" class="title">KMS (or HSM)</text>
  <rect class="box" x="45" y="80" width="150" height="34" rx="6"/>
  <text x="120" y="102" text-anchor="middle">KEK v2 (current)</text>
  <text x="120" y="140" text-anchor="middle" class="small">never leaves; every use logged</text>
  <path class="line" d="M220 80 H320" marker-end="url(#arr-ear-2)"/>
  <text x="270" y="70" text-anchor="middle" class="small">GenerateDataKey</text>
  <path class="line accent dashed" d="M320 130 H222" marker-end="url(#arr-ear-2)"/>
  <text x="270" y="148" text-anchor="middle" class="small">Decrypt</text>
  <rect class="box" x="322" y="40" width="200" height="120" rx="8"/>
  <text x="422" y="64" text-anchor="middle" class="title">app</text>
  <rect class="box bad" x="342" y="76" width="160" height="30" rx="6"/>
  <text x="422" y="96" text-anchor="middle" class="small">DEK (plaintext, in RAM)</text>
  <rect class="box ok" x="342" y="114" width="160" height="30" rx="6"/>
  <text x="422" y="134" text-anchor="middle" class="small">wrapped DEK = KEK(DEK)</text>
  <path class="line" d="M522 90 H600" marker-end="url(#arr-ear-2)"/>
  <text x="561" y="80" text-anchor="middle" class="small">encrypt</text>
  <rect class="box" x="602" y="40" width="160" height="120" rx="8"/>
  <text x="682" y="64" text-anchor="middle" class="title">AES-256-GCM</text>
  <text x="682" y="88" text-anchor="middle" class="small">key = DEK</text>
  <text x="682" y="106" text-anchor="middle" class="small">plaintext = email</text>
  <text x="682" y="124" text-anchor="middle" class="small">AAD = record id</text>
  <text x="682" y="142" text-anchor="middle" class="small">nonce = 12 random bytes</text>
  <path class="line" d="M682 160 V210" marker-end="url(#arr-ear-2)"/>
  <path class="line" d="M422 160 V210" marker-end="url(#arr-ear-2)"/>
  <rect class="box ok" x="300" y="212" width="462" height="70" rx="8"/>
  <text x="531" y="234" text-anchor="middle" class="title">database row (all safe to leak without the KMS)</text>
  <text x="531" y="256" text-anchor="middle" class="small">user_keys: user_id, kek_version, wrapped_dek</text>
  <text x="531" y="272" text-anchor="middle" class="small">users: id, email_ct = nonce | ciphertext | tag, email_idx</text>
  <text x="120" y="210" text-anchor="middle" class="small">after encrypting, the app</text>
  <text x="120" y="226" text-anchor="middle" class="small">drops the plaintext DEK</text>
  <text x="120" y="242" text-anchor="middle" class="small">(or caches it briefly)</text>
</svg>
<figcaption>The KMS only ever handles 32-byte keys, so it is cheap and fast; bulk data is encrypted locally with the DEK.</figcaption>
</figure>
<p>Why two keys? Big data stays out of the KMS, every tenant or user can have their own DEK, and KEK rotation re-wraps 32-byte keys instead of re-encrypting terabytes. Managed encrypted volumes, object stores and databases use the same pattern internally.</p>

<p><strong>AEAD: what AES-GCM actually gives you.</strong> AES-GCM is an <em>authenticated encryption with associated data</em> (AEAD) mode. It encrypts and also adds a 16-byte tag. On decrypt, any change to the ciphertext, the nonce, the tag or the <strong>associated data</strong> (AAD) makes <code>Open</code> fail; you never get half-decrypted garbage. AAD is not encrypted; it is <em>bound</em> to the ciphertext. Put the record id (and table and column name) in it, and a ciphertext copied into another row will not decrypt there. KMS "encryption context" is the same idea for wrapped keys.</p>
<p>The one rule GCM never forgives: <strong>never reuse a nonce with the same key</strong>. The nonce is 96 bits. Reuse it once and an attacker can XOR two ciphertexts to get the XOR of the two plaintexts, and can forge tags. With random nonces, NIST SP 800-38D limits one key to 2<sup>32</sup> messages; Go's <code>cipher.NewGCMWithRandomNonce</code> documents the same limit. Per-record or per-user DEKs keep you far below it. If one key must encrypt more, use a counter nonce or XChaCha20-Poly1305 (<code>golang.org/x/crypto</code>, 192-bit nonces).</p>

<h3>Key hierarchy, rotation and crypto-shredding</h3>
<p>Keys form a tree. Rotation and deletion are cheap at the top and expensive at the bottom, so you design for the top.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Key hierarchy: KMS holds KEK v1 and v2. Rotation re-wraps DEKs for users 1 and 2 from v1 to v2 without touching their records. Shredding user 3's DEK makes all of user 3's records, including backups, unreadable.">
  <defs><marker id="arr-ear-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="230" y="20" width="320" height="56" rx="8"/>
  <text x="390" y="43" text-anchor="middle" class="title">KMS root of trust</text>
  <text x="390" y="62" text-anchor="middle" class="small">KEK versions; keys never exported</text>
  <rect class="box muted" x="150" y="100" width="170" height="44" rx="8"/>
  <text x="235" y="120" text-anchor="middle">KEK v1</text>
  <text x="235" y="136" text-anchor="middle" class="small">retire after re-wrap</text>
  <rect class="box accent" x="460" y="100" width="170" height="44" rx="8"/>
  <text x="545" y="120" text-anchor="middle">KEK v2 (current)</text>
  <text x="545" y="136" text-anchor="middle" class="small">wraps all new DEKs</text>
  <path class="line" d="M320 122 H458" marker-end="url(#arr-ear-3)"/>
  <text x="389" y="113" text-anchor="middle" class="small">rotate</text>

  <rect class="box ok" x="40" y="186" width="200" height="44" rx="8"/>
  <text x="140" y="206" text-anchor="middle">DEK user 1</text>
  <text x="140" y="222" text-anchor="middle" class="small">wrapped by v1 → v2</text>
  <rect class="box ok" x="290" y="186" width="200" height="44" rx="8"/>
  <text x="390" y="206" text-anchor="middle">DEK user 2</text>
  <text x="390" y="222" text-anchor="middle" class="small">wrapped by v1 → v2</text>
  <rect class="box bad" x="540" y="186" width="200" height="44" rx="8"/>
  <text x="640" y="206" text-anchor="middle">DEK user 3: deleted</text>
  <text x="640" y="222" text-anchor="middle" class="small">crypto-shredded</text>
  <path class="line accent dashed" d="M235 144 L150 184" marker-end="url(#arr-ear-3)"/>
  <path class="line accent dashed" d="M260 144 L370 184" marker-end="url(#arr-ear-3)"/>
  <path class="line" d="M545 144 L640 184" marker-end="url(#arr-ear-3)"/>
  <text x="250" y="174" text-anchor="middle" class="small">re-wrap</text>

  <rect class="box" x="40" y="262" width="95" height="34" rx="6"/><text x="87" y="284" text-anchor="middle" class="small">record a</text>
  <rect class="box" x="145" y="262" width="95" height="34" rx="6"/><text x="192" y="284" text-anchor="middle" class="small">record b</text>
  <rect class="box" x="290" y="262" width="200" height="34" rx="6"/><text x="390" y="284" text-anchor="middle" class="small">records c, d, e</text>
  <rect class="box bad" x="540" y="262" width="95" height="34" rx="6"/><text x="587" y="284" text-anchor="middle" class="small">record f</text>
  <rect class="box bad" x="645" y="262" width="95" height="34" rx="6"/><text x="692" y="284" text-anchor="middle" class="small">backup of f</text>
  <path class="line" d="M140 230 V260"/>
  <path class="line" d="M390 230 V260"/>
  <path class="line bad" d="M640 230 V260"/>
  <text x="265" y="318" text-anchor="middle" class="small">rotation: records not read or rewritten</text>
  <text x="640" y="318" text-anchor="middle" class="small">shred: every copy is now noise</text>
</svg>
<figcaption>Rotating the KEK costs one KMS call per DEK. Deleting one DEK erases one user everywhere, including backups you can't edit.</figcaption>
</figure>
<ul>
  <li><strong>KEK rotation</strong> limits how much data one key version protects and gives you a path off a key you no longer trust. AWS KMS automatic rotation (default every 365 days) adds new key material, keeps the old, and picks the right one on decrypt; it does <em>not</em> re-wrap your DEKs or re-encrypt data. If a KEK might be compromised, re-wrap every DEK under a new KEK, then destroy the old one.</li>
  <li><strong>DEK rotation</strong> means re-encrypting the data. Do it when a DEK itself may have leaked, or when a key is close to its message limit. That is a background job over every row, so keep DEK scope small (per tenant, per user, per file).</li>
  <li><strong>Crypto-shredding</strong>: to delete a user's data from every replica, backup and export, delete their DEK. Backups are often immutable for months; the key table is small and mutable. This only works if that DEK was used for nothing else and no plaintext copy exists (search indexes, logs, analytics).</li>
</ul>

<h3>Searching encrypted fields</h3>
<p>Randomized encryption means the same email encrypts differently every time, so <code>WHERE email = ?</code> can't work. The usual fix for exact-match lookups is a <strong>blind index</strong>: store <code>HMAC(index_key, normalize(email))</code> in a separate column, and query on that. Use a separate key, and normalize first (case, whitespace). It leaks equality: anyone with the table sees which rows share a value, and low-cardinality fields (country, yes/no) are easy to guess. Range queries, <code>LIKE</code> and sorting still don't work.</p>

<h3>Layers compared</h3>
<table>
  <tr><th>Threat</th><th>Disk / volume encryption</th><th>Database TDE</th><th>Application / field-level</th></tr>
  <tr><td>Stolen or discarded drive</td><td>protected</td><td>protected</td><td>protected</td></tr>
  <tr><td>Leaked volume snapshot</td><td>protected only if the snapshot stays encrypted and its key is not shared with it</td><td>protected</td><td>protected</td></tr>
  <tr><td>Leaked logical backup (<code>pg_dump</code>, CSV export)</td><td>not protected: the dump is plaintext</td><td>not protected: made through the engine</td><td>protected: the dump holds ciphertext</td></tr>
  <tr><td>DB admin, cloud operator, read replica given to analysts</td><td>not protected</td><td>not protected (they query through the engine)</td><td>protected, unless they can also call the KMS</td></tr>
  <tr><td>SQL injection</td><td>not protected</td><td>not protected</td><td>mostly: injected queries return ciphertext</td></tr>
  <tr><td>Compromised app server</td><td>not protected</td><td>not protected</td><td>not protected: the app can decrypt (but the KMS log shows it)</td></tr>
  <tr><td>Cost to adopt</td><td>a checkbox (LUKS, BitLocker, cloud volume encryption)</td><td>config in the DB (e.g. SQL Server, Oracle TDE; MySQL InnoDB tablespace encryption)</td><td>code changes, key management, lost queries on those columns</td></tr>
</table>
<p>Turn on disk encryption everywhere; it is nearly free and auditors expect it. Add field-level encryption for the few columns whose leak would really hurt (national ids, health data, payment data, secrets you store for customers). TDE sits in between and mostly helps when you run the database yourself.</p>

<h2>Example</h2>
<p>A users table with an encrypted <code>email</code> column, a per-user DEK, a blind index, KEK rotation and crypto-shredding. Only Go stdlib: <code>crypto/aes</code>, <code>crypto/cipher</code>, <code>crypto/hmac</code>. The "KMS" is a <strong>toy</strong> in-process map of KEK versions so the example runs offline; in production it is AWS KMS, GCP Cloud KMS, Azure Key Vault or Vault Transit, or you let Google Tink (which has a KMS envelope AEAD) do the wiring. The AES-GCM calls are the real thing.</p>
<pre><code>// GenerateDataKey returns a fresh 256-bit DEK in plaintext (use it, then
// drop it) and the same DEK wrapped under the current KEK (store it).
// encCtx is bound as associated data, like a KMS "encryption context".
func (k *KMS) GenerateDataKey(encCtx string) ([]byte, WrappedKey, error) {
	dek := newKey()
	blob, err := seal(k.keks[k.current], dek, []byte(encCtx))
	return dek, WrappedKey{KEKVersion: k.current, Blob: blob}, err
}

// ReWrap moves a wrapped DEK to the current KEK inside the KMS. The DEK
// itself does not change, so data encrypted with it is not touched.
func (k *KMS) ReWrap(w WrappedKey, encCtx string) (WrappedKey, error) {
	dek, err := k.Decrypt(w, encCtx)
	if err != nil {
		return WrappedKey{}, err
	}
	blob, err := seal(k.keks[k.current], dek, []byte(encCtx))
	return WrappedKey{KEKVersion: k.current, Blob: blob}, err
}

// seal is AES-256-GCM with a random 96-bit nonce prepended to the output.
// Random nonces are safe for up to 2^32 messages per key.
func seal(key, plaintext, aad []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	aead, err := cipher.NewGCMWithRandomNonce(block)
	if err != nil {
		return nil, err
	}
	return aead.Seal(nil, nil, plaintext, aad), nil
}</code></pre>
<p><code>open</code> mirrors <code>seal</code>. The store wraps each user's DEK with context <code>"user:" + id</code> and uses the record id as AAD; <code>Get</code> (not shown) mirrors <code>Put</code> and returns <code>ErrShredded</code> when the DEK is gone.</p>
<pre><code>// Put encrypts email with the user's DEK. The record id is the associated
// data: the ciphertext only opens under this record id.
func (s *Store) Put(userID, recordID, email string) error {
	dek, err := s.dek(userID)
	if err != nil {
		return err
	}
	ct, err := seal(dek, []byte(email), []byte(recordID))
	if err != nil {
		return err
	}
	s.rows[recordID] = Row{UserID: userID, EmailCT: ct, EmailIndex: s.blindIndex(email)}
	return nil
}

// RotateKEK re-wraps every DEK under the KMS's current KEK.
// Rows are not read or rewritten: only the small wrapped keys change.
func (s *Store) RotateKEK() (int, error) {
	for userID, w := range s.dataKeys {
		nw, err := s.kms.ReWrap(w, "user:"+userID)
		if err != nil {
			return 0, err
		}
		s.dataKeys[userID] = nw
	}
	return len(s.dataKeys), nil
}

// Shred deletes the user's DEK. Every copy of their ciphertext (replicas,
// backups, exports) becomes noise without touching any of them.
func (s *Store) Shred(userID string) { delete(s.dataKeys, userID) }</code></pre>
<p>Three of the eight <code>Example</code> tests, with their pinned outputs. The others cover the round-trip (a 15-byte email is stored as 43 bytes: plus 12 nonce, plus 16 tag), a flipped bit on disk, retiring a KEK too early, crypto-shredding and the blind index.</p>
<pre><code>func Example_swapRows() {
	s := NewStore(NewKMS())
	s.Put("u42", "rec-1", "ana@example.com")
	s.Put("u42", "rec-2", "bob@example.com")

	// An attacker with write access to the table copies ana's ciphertext
	// into bob's row. Same user, same DEK, valid ciphertext: only the
	// associated data (the record id) catches it.
	r2 := s.rows["rec-2"]
	r2.EmailCT = s.rows["rec-1"].EmailCT
	s.rows["rec-2"] = r2
	_, err := s.Get("rec-2")
	fmt.Println(err)
	// Output:
	// open rec-2: cipher: message authentication failed
}

func Example_rotateKEK() {
	kms := NewKMS()
	s := NewStore(kms)
	for i, u := range []string{"u1", "u2", "u3"} {
		s.Put(u, fmt.Sprintf("rec-%d", i+1), u+"@example.com")
	}
	before := bytes.Clone(s.rows["rec-1"].EmailCT)

	v := kms.Rotate()
	n, _ := s.RotateKEK()
	kms.Retire(1) // safe only after every DEK was re-wrapped
	fmt.Printf("KEK v%d current; re-wrapped %d DEKs; v1 destroyed&#92;n", v, n)
	fmt.Println("u1's DEK now wrapped by KEK v", s.dataKeys["u1"].KEKVersion)
	fmt.Println("row ciphertext unchanged:", bytes.Equal(before, s.rows["rec-1"].EmailCT))
	email, err := s.Get("rec-1")
	fmt.Println(email, err)
	// Output:
	// KEK v2 current; re-wrapped 3 DEKs; v1 destroyed
	// u1's DEK now wrapped by KEK v 2
	// row ciphertext unchanged: true
	// u1@example.com &lt;nil&gt;
}

func Example_nonceReuse() {
	key := newKey()
	block, _ := aes.NewCipher(key)
	gcm, _ := cipher.NewGCM(block)
	nonce := make([]byte, gcm.NonceSize()) // BUG: same (zero) nonce every time

	p1 := []byte("salary=085000")
	p2 := []byte("salary=120000")
	c1 := gcm.Seal(nil, nonce, p1, nil)
	c2 := gcm.Seal(nil, nonce, p2, nil)

	// Same key + nonce = same keystream, so c1 XOR c2 == p1 XOR p2.
	// Knowing (or guessing) p1 gives p2 without the key.
	leak := make([]byte, len(p1))
	for i := range leak {
		leak[i] = c1[i] ^ c2[i] ^ p1[i]
	}
	fmt.Printf("nonce size %d bytes, recovered: %s&#92;n", gcm.NonceSize(), leak)
	fmt.Println("matches p2:", slices.Equal(leak, p2))
	// Output:
	// nonce size 12 bytes, recovered: salary=120000
	// matches p2: true
}</code></pre>
<pre><code>$ go vet ./... &amp;&amp; go test -v ./...        (laptop run)
--- PASS: Example_roundTrip (0.00s)
--- PASS: Example_tamper (0.00s)
--- PASS: Example_swapRows (0.00s)
--- PASS: Example_rotateKEK (0.00s)
--- PASS: Example_retireTooEarly (0.00s)
--- PASS: Example_cryptoShred (0.00s)
--- PASS: Example_blindIndex (0.00s)
--- PASS: Example_nonceReuse (0.00s)
ok  	example.com/encryption-at-rest	0.092s</code></pre>
<p>What the run shows: a flipped bit and a ciphertext moved to another row both fail with <code>cipher: message authentication failed</code>, never with wrong data. Rotation re-wrapped three keys and left the row bytes identical. Retiring KEK v1 <em>before</em> re-wrapping fails with <code>kms: KEK v1 not found</code>: in production, a data-loss incident. After <code>Shred("u42")</code> the backup's 43 bytes can't be opened, and other users are unaffected. Nonce reuse recovers <code>salary=120000</code> without the key.</p>

<p><strong>Real-world scenario (hypothetical).</strong> A SaaS with 2 million users stores 40 GB of profile data in Postgres, with 300 GB of backups kept 35 days. With volume encryption only, a misconfigured replica opened to an analytics vendor exposes every national id in plaintext. With field-level envelope encryption on three columns: one DEK per user means 2 million wrapped keys of about 60 bytes each in this scheme (12 nonce + 32 key + 16 tag), roughly 120 MB. A KEK rotation re-wraps them with 2 million small KMS calls; the 340 GB of data is not touched. A deletion request is one <code>DELETE</code> from <code>user_keys</code>, not a rewrite of 35 days of backups. The cost: a short-lived cache of unwrapped DEKs to avoid a KMS round-trip per page view, and no more <code>LIKE</code> queries on those columns.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Keys stored next to the data.</strong> A DEK in the same table as the ciphertext, a KEK in the same config file as the DB password, a key baked into the image: whoever steals one steals both. The KEK belongs in a KMS or HSM with its own access policy (<a href="#iam">IAM</a>), and wrapped DEKs are the only key material in the database.</li>
  <li><strong>Nonce reuse.</strong> Counters that reset on restart, a fixed nonce "for testing", many processes sharing one key with counters. Let the library pick random nonces and stay below 2<sup>32</sup> messages per key.</li>
  <li><strong>"Encrypted at rest" as the whole security story.</strong> Disk encryption is transparent to anyone who can query the DB or log into the app. A breach through the app, an over-broad replica or a leaked admin password reads plaintext. Know which threat each layer covers.</li>
  <li><strong>No AAD.</strong> Without associated data, an attacker with write access can swap valid ciphertexts between rows or users, and the app decrypts them happily. Bind the record id (and table/column) as AAD.</li>
  <li><strong>No rotation plan.</strong> KEK rotation is cheap with envelopes; re-encrypting data is a migration. With one DEK for everything, a leaked key means re-encrypting everything. Rehearse both.</li>
  <li><strong>Losing the key loses the data.</strong> Deleting a KMS key (or retiring a KEK version before every DEK is re-wrapped) is irreversible destruction of every byte it protects, including <a href="#backups">backups</a>. Use deletion waiting periods, alerts on key deletion, and a key backup plan that is part of <a href="#disaster-recovery">disaster recovery</a>.</li>
  <li><strong>Plaintext leaking around the encryption.</strong> Decrypted values end up in <a href="#logging">logs</a>, error messages, caches, search indexes and analytics exports. Crypto-shredding is only as complete as the list of places plaintext reached.</li>
</ul>
<div class="callout warn"><strong>Don't build your own scheme.</strong> Use AES-GCM or ChaCha20-Poly1305 through a vetted API (Go's <code>crypto/cipher</code>, Tink, your cloud's encryption SDK). ECB, CBC or CTR without a MAC, and hand-rolled key derivation pass every test and fail under attack.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>The layer decides the threat: disk encryption stops stolen hardware; only field-level encryption keeps plaintext from DB admins, dumps and SQL injection.</li>
  <li>Envelope encryption: a small-scope DEK encrypts data, a KEK in the KMS wraps the DEK. KEK rotation = re-wrap keys, not data.</li>
  <li>Use an AEAD (AES-GCM), never reuse a nonce, and bind the record id as associated data.</li>
  <li>Delete the DEK to delete the data everywhere (crypto-shredding); lose the KEK and you lose the data everywhere too.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#secrets-management">Secrets Management</a> · <a href="#iam">IAM</a> · <a href="#encryption-in-transit">Encryption in Transit</a> · <a href="#backups">Backups</a> · <a href="#sql-injection">SQL Injection</a> · <a href="#real-world-auth-encryption-stack">Real-World Auth &amp; Encryption Stack</a></p>
`;

CONTENT["encryption-in-transit"] = `
<p class="tldr"><strong>TL;DR</strong>: Encryption in transit means <em>every</em> network hop a request takes is encrypted and authenticated, not just the one from the browser to your load balancer. It is a chain of separate TLS connections, and each link is only as good as its certificate check. Treat your internal network like the public internet: TLS with verification to the database and cache, and mutual TLS (both sides show a certificate) between services, with certificates issued and rotated by machines.</p>

<h2>The problem it solves</h2>
<p>The old model was a castle: HTTPS at the edge, then plain HTTP inside the "trusted" network. That trust breaks constantly. A single compromised pod or laptop on the VPN can sniff or spoof internal traffic; cloud networks are shared infrastructure; a misconfigured mirror port or packet capture copies passwords into a file; traffic between regions or to a managed database crosses links you do not own. Once the edge TLS ends, every token, password and customer record crosses the inside in clear text.</p>
<p><strong>Zero trust</strong> (NIST SP 800-207) drops the idea that location equals trust: every connection is authenticated, authorized and encrypted on its own merits. For traffic, that means two jobs: encrypt each hop (<a href="#tls">TLS</a>), and know <em>which workload</em> is on the other end, so policy can say "checkout may call payments" instead of "anything in 10.0.0.0/8 may".</p>

<h2>How it works</h2>
<p><strong>Every hop is its own connection.</strong> TLS protects one TCP connection between two endpoints. A typical request crosses five or more, and at each proxy the traffic is decrypted, inspected, and (hopefully) encrypted again. Whoever terminates TLS holds a private key and sees plaintext.</p>
<figure class="diagram">
<svg viewBox="0 35 780 360" role="img" aria-label="Request path: browser to CDN to load balancer to checkout service to payments service, then to Postgres, Redis and Kafka. Each hop is a separate TLS connection; the CDN and load balancer decrypt and see plaintext.">
  <defs><marker id="arr-eit-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="10" y="50" width="110" height="60" rx="8"/>
  <text x="65" y="85" text-anchor="middle" class="title">browser</text>
  <rect class="box accent" x="170" y="50" width="110" height="60" rx="8"/>
  <text x="225" y="77" text-anchor="middle" class="title">CDN</text>
  <text x="225" y="96" text-anchor="middle" class="small">sees plaintext</text>
  <rect class="box accent" x="330" y="50" width="110" height="60" rx="8"/>
  <text x="385" y="77" text-anchor="middle" class="title">load balancer</text>
  <text x="385" y="96" text-anchor="middle" class="small">sees plaintext</text>
  <rect class="box ok" x="490" y="50" width="120" height="60" rx="8"/>
  <text x="550" y="77" text-anchor="middle" class="title">checkout</text>
  <text x="550" y="96" text-anchor="middle" class="small">+ mesh sidecar</text>
  <rect class="box ok" x="650" y="50" width="120" height="60" rx="8"/>
  <text x="710" y="77" text-anchor="middle" class="title">payments</text>
  <text x="710" y="96" text-anchor="middle" class="small">+ mesh sidecar</text>
  <path class="line ok" d="M120 80 H168" marker-end="url(#arr-eit-1)"/>
  <path class="line ok" d="M280 80 H328" marker-end="url(#arr-eit-1)"/>
  <path class="line ok" d="M440 80 H488" marker-end="url(#arr-eit-1)"/>
  <path class="line ok" d="M610 80 H648" marker-end="url(#arr-eit-1)"/>
  <text x="145" y="134" text-anchor="middle" class="small">1. TLS 1.3</text>
  <text x="145" y="148" text-anchor="middle" class="small">public cert</text>
  <text x="305" y="134" text-anchor="middle" class="small">2. TLS to</text>
  <text x="305" y="148" text-anchor="middle" class="small">origin</text>
  <text x="465" y="134" text-anchor="middle" class="small">3. TLS</text>
  <text x="465" y="148" text-anchor="middle" class="small">re-encrypt</text>
  <text x="630" y="134" text-anchor="middle" class="small">4. mTLS</text>
  <text x="630" y="148" text-anchor="middle" class="small">both certs</text>
  <rect class="box" x="400" y="250" width="120" height="60" rx="8"/>
  <text x="460" y="277" text-anchor="middle" class="title">Postgres</text>
  <text x="460" y="296" text-anchor="middle" class="small">verify-full</text>
  <rect class="box" x="560" y="250" width="100" height="60" rx="8"/>
  <text x="610" y="277" text-anchor="middle" class="title">Redis</text>
  <text x="610" y="296" text-anchor="middle" class="small">rediss://</text>
  <rect class="box" x="680" y="250" width="90" height="60" rx="8"/>
  <text x="725" y="277" text-anchor="middle" class="title">Kafka</text>
  <text x="725" y="296" text-anchor="middle" class="small">SSL</text>
  <path class="line ok" d="M725 110 V200 H460"/>
  <path class="line ok" d="M460 200 V248" marker-end="url(#arr-eit-1)"/>
  <path class="line ok" d="M610 200 V248" marker-end="url(#arr-eit-1)"/>
  <path class="line ok" d="M725 200 V248" marker-end="url(#arr-eit-1)"/>
  <text x="590" y="190" text-anchor="middle" class="small">5. client TLS to every data store</text>
  <rect class="box bad" x="10" y="200" width="330" height="120" rx="8"/>
  <text x="175" y="224" text-anchor="middle" class="title">common gaps</text>
  <text x="30" y="248" class="small">hop 3: LB to service in plain HTTP ("it's the VPC")</text>
  <text x="30" y="268" class="small">hop 4: mesh left in permissive mode</text>
  <text x="30" y="288" class="small">hop 5: sslmode=require or prefer: encrypted,</text>
  <text x="30" y="306" class="small">but the server is never verified</text>
  <text x="390" y="360" text-anchor="middle" class="small">each arrow is a separate TLS session with its own certificate check;</text>
  <text x="390" y="378" text-anchor="middle" class="small">every box that terminates TLS holds a private key and sees plaintext</text>
</svg>
<figcaption>The green arrows are the goal. The red box lists what is usually missing in practice.</figcaption>
</figure>

<p><strong>Termination, passthrough, re-encryption.</strong> A load balancer or reverse proxy (<a href="#load-balancing">load balancing</a>, <a href="#reverse-proxies">reverse proxies</a>) has three choices for TLS:</p>
<figure class="diagram">
<svg viewBox="0 0 780 290" role="img" aria-label="Three load balancer TLS modes: termination decrypts and forwards plain HTTP; passthrough forwards encrypted bytes at layer 4 to the backend; re-encryption decrypts then opens a new TLS connection to the backend.">
  <defs><marker id="arr-eit-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="48" class="title">termination</text>
  <rect class="box" x="150" y="25" width="90" height="40" rx="6"/><text x="195" y="50" text-anchor="middle">client</text>
  <path class="line ok" d="M240 45 H338" marker-end="url(#arr-eit-2)"/><text x="289" y="36" text-anchor="middle" class="small">TLS</text>
  <rect class="box accent" x="340" y="25" width="120" height="40" rx="6"/><text x="400" y="42" text-anchor="middle" class="small">LB decrypts</text><text x="400" y="57" text-anchor="middle" class="small">holds the cert key</text>
  <path class="line bad dashed" d="M460 45 H558" marker-end="url(#arr-eit-2)"/><text x="509" y="36" text-anchor="middle" class="small">plain HTTP</text>
  <rect class="box" x="560" y="25" width="90" height="40" rx="6"/><text x="605" y="50" text-anchor="middle">backend</text>
  <text x="665" y="42" class="small">simple, L7 routing;</text><text x="665" y="57" class="small">inside is exposed</text>
  <text x="20" y="138" class="title">passthrough</text>
  <rect class="box" x="150" y="115" width="90" height="40" rx="6"/><text x="195" y="140" text-anchor="middle">client</text>
  <path class="line ok" d="M240 135 H558" marker-end="url(#arr-eit-2)"/><text x="400" y="126" text-anchor="middle" class="small">one TLS session, end to end</text>
  <rect class="box muted" x="340" y="142" width="120" height="30" rx="6"/><text x="400" y="162" text-anchor="middle" class="small">LB: TCP only (L4)</text>
  <rect class="box" x="560" y="115" width="90" height="40" rx="6"/><text x="605" y="140" text-anchor="middle">backend</text>
  <text x="665" y="132" class="small">backend holds key;</text><text x="665" y="147" class="small">no L7 rules, no WAF</text>
  <text x="20" y="228" class="title">re-encryption</text>
  <rect class="box" x="150" y="205" width="90" height="40" rx="6"/><text x="195" y="230" text-anchor="middle">client</text>
  <path class="line ok" d="M240 225 H338" marker-end="url(#arr-eit-2)"/><text x="289" y="216" text-anchor="middle" class="small">TLS #1</text>
  <rect class="box accent" x="340" y="205" width="120" height="40" rx="6"/><text x="400" y="222" text-anchor="middle" class="small">LB decrypts,</text><text x="400" y="237" text-anchor="middle" class="small">routes, re-encrypts</text>
  <path class="line ok" d="M460 225 H558" marker-end="url(#arr-eit-2)"/><text x="509" y="216" text-anchor="middle" class="small">TLS #2</text>
  <rect class="box" x="560" y="205" width="90" height="40" rx="6"/><text x="605" y="230" text-anchor="middle">backend</text>
  <text x="665" y="222" class="small">L7 features and</text><text x="665" y="237" class="small">encrypted inside</text>
  <text x="390" y="280" text-anchor="middle" class="small">re-encryption only helps if the LB verifies the backend's certificate on TLS #2</text>
</svg>
<figcaption>Re-encryption is the usual default for zero trust; passthrough when the backend must own the key or see the client certificate.</figcaption>
</figure>

<p><strong>Mutual TLS and workload identity.</strong> In normal TLS only the server proves who it is. In <strong>mTLS</strong> the server also sends a <code>CertificateRequest</code>, and the client must present a certificate chaining to a CA the server trusts. Now both ends know each other's identity, and the server can authorize by it. The hard part is not the handshake but the certificates: every workload needs its own, short-lived, rotated automatically. <strong>SPIFFE</strong> standardizes that identity: a URI like <code>spiffe://example.test/ns/shop/sa/checkout</code>, delivered as an X.509 certificate with that URI in the SAN (an X.509-SVID). <strong>SPIRE</strong> is the reference implementation that attests workloads (which pod, which service account) before issuing SVIDs; both are CNCF graduated projects (2022). Service meshes do the same job with a sidecar or node proxy: Istio issues SPIFFE-format identities, and Linkerd turns on mTLS for all meshed TCP traffic by default with proxy certificates that expire after 24 hours.</p>
<figure class="diagram">
<svg viewBox="0 0 780 350" role="img" aria-label="Workload identity: a mesh CA or SPIRE server attests workloads and issues short-lived certificates with a SPIFFE ID. Sidecars of checkout and payments do mTLS; the app talks to its sidecar over localhost; a policy allows checkout to call payments.">
  <defs><marker id="arr-eit-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="260" y="15" width="260" height="62" rx="8"/>
  <text x="390" y="40" text-anchor="middle" class="title">mesh CA / SPIRE server</text>
  <text x="390" y="60" text-anchor="middle" class="small">attests the workload, then signs</text>
  <path class="line accent" d="M300 77 L170 140" marker-end="url(#arr-eit-3)"/>
  <path class="line accent" d="M480 77 L610 140" marker-end="url(#arr-eit-3)"/>
  <text x="182" y="100" text-anchor="middle" class="small">SVID, ~24 h,</text>
  <text x="182" y="114" text-anchor="middle" class="small">auto-rotated</text>
  <text x="598" y="100" text-anchor="middle" class="small">SVID, ~24 h,</text>
  <text x="598" y="114" text-anchor="middle" class="small">auto-rotated</text>
  <rect class="box" x="20" y="142" width="280" height="150" rx="10"/>
  <text x="160" y="164" text-anchor="middle" class="title">pod: checkout</text>
  <rect class="box" x="40" y="178" width="90" height="56" rx="6"/>
  <text x="85" y="210" text-anchor="middle">app</text>
  <rect class="box ok" x="170" y="178" width="110" height="56" rx="6"/>
  <text x="225" y="202" text-anchor="middle">sidecar</text>
  <text x="225" y="220" text-anchor="middle" class="small">cert + key</text>
  <path class="line dashed" d="M130 206 H168" marker-end="url(#arr-eit-3)"/>
  <text x="149" y="252" text-anchor="middle" class="small">localhost, plain</text>
  <text x="160" y="278" text-anchor="middle" class="small">spiffe://example.test/ns/shop/sa/checkout</text>
  <rect class="box" x="480" y="142" width="280" height="150" rx="10"/>
  <text x="620" y="164" text-anchor="middle" class="title">pod: payments</text>
  <rect class="box ok" x="500" y="178" width="110" height="56" rx="6"/>
  <text x="555" y="202" text-anchor="middle">sidecar</text>
  <text x="555" y="220" text-anchor="middle" class="small">checks policy</text>
  <rect class="box" x="650" y="178" width="90" height="56" rx="6"/>
  <text x="695" y="210" text-anchor="middle">app</text>
  <path class="line dashed" d="M610 206 H648" marker-end="url(#arr-eit-3)"/>
  <text x="620" y="278" text-anchor="middle" class="small">spiffe://example.test/ns/shop/sa/payments</text>
  <path class="line ok" d="M280 206 H498" marker-end="url(#arr-eit-3)"/>
  <text x="390" y="196" text-anchor="middle">mTLS</text>
  <text x="390" y="224" text-anchor="middle" class="small">both present certs</text>
  <rect class="box muted" x="200" y="306" width="380" height="36" rx="6"/>
  <text x="390" y="329" text-anchor="middle" class="small">policy: allow .../sa/checkout to call payments; deny the rest</text>
</svg>
<figcaption>Identity comes from attestation, not from an IP address. The app code stays plain HTTP to localhost; the mesh does the handshakes and rotation.</figcaption>
</figure>

<p><strong>HSTS: never start in plain HTTP.</strong> If a user types <code>example.com</code>, the first request is <code>http://</code>, and an attacker on that Wi-Fi can answer it and keep the user on HTTP forever ("SSL stripping"). The response header below (RFC 6797) tells browsers to use HTTPS only for this host for a year. It still leaves the very first visit exposed, so the <strong>preload list</strong> built into browsers closes that gap; hstspreload.org requires <code>max-age</code> of at least 31536000, <code>includeSubDomains</code> and <code>preload</code>. Preloading is hard to undo: every subdomain must serve HTTPS.</p>
<pre><code>Strict-Transport-Security: max-age=31536000; includeSubDomains; preload</code></pre>

<p><strong>Data stores.</strong> Database and cache clients are where verification is most often off. Postgres's <code>sslmode</code> decides what libpq checks (rows from the PostgreSQL docs, "Table 32.1"):</p>
<table>
  <tr><th><code>sslmode</code></th><th>Encrypted?</th><th>Checks the CA?</th><th>Checks the hostname?</th><th>Stops a man in the middle?</th></tr>
  <tr><td><code>disable</code></td><td>no</td><td>no</td><td>no</td><td>no</td></tr>
  <tr><td><code>allow</code></td><td>only if the server insists</td><td>no</td><td>no</td><td>no</td></tr>
  <tr><td><code>prefer</code> (libpq default)</td><td>if the server supports it; silently falls back</td><td>no</td><td>no</td><td>no</td></tr>
  <tr><td><code>require</code></td><td>yes</td><td>no*</td><td>no</td><td>no: any certificate is accepted</td></tr>
  <tr><td><code>verify-ca</code></td><td>yes</td><td>yes</td><td>no</td><td>only if your CA issues certs to nobody else</td></tr>
  <tr><td><code>verify-full</code></td><td>yes</td><td>yes</td><td>yes</td><td><strong>yes</strong>: use this</td></tr>
</table>
<p>* For backward compatibility, <code>require</code> behaves like <code>verify-ca</code> if a root CA file is present; the docs advise not to rely on that. Other stores have the same knobs: Redis (TLS since Redis 6) uses the <code>rediss://</code> scheme and a Go client with a <code>tls.Config</code> whose <code>RootCAs</code> holds your CA; Kafka clients use <code>security.protocol=SSL</code> or <code>SASL_SSL</code>, and hostname checking (<code>ssl.endpoint.identification.algorithm=https</code>) has been the default since Kafka 2.0 (KIP-294). Never set it to empty.</p>

<p><strong>Rotating certificates.</strong> Internal certificates should be short-lived and renewed by a controller, never by a person. In Kubernetes, <strong>cert-manager</strong> (CNCF graduated, 2024) turns a <code>Certificate</code> resource into a Secret holding cert and key, from ACME, Vault or a private CA issuer, and renews it by default two-thirds through its lifetime (default duration 90 days). Applications must pick up the new files without a restart: in Go, load them in <code>tls.Config.GetCertificate</code> (server) or <code>GetClientCertificate</code> (client), and trust both old and new CA during a CA rotation.</p>

<h2>Example</h2>
<p>An mTLS service in Go, standard library only. Each workload's certificate carries its SPIFFE ID in a URI SAN, like an X.509-SVID:</p>
<pre><code>// workloadCert issues a short-lived client certificate whose identity is a
// SPIFFE ID in the URI SAN, the way a mesh or SPIRE would.
func workloadCert(ca *issued, spiffeID string) tls.Certificate {
	id, _ := url.Parse(spiffeID)
	c := issue(&amp;x509.Certificate{
		URIs:        []*url.URL{id},
		KeyUsage:    x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth},
	}, ca)
	return tls.Certificate{Certificate: [][]byte{c.der}, PrivateKey: c.key}
}</code></pre>
<p>The server requires a client certificate from the mesh CA, then authorizes by the identity in it. Authentication (who) and authorization (may it?) stay separate steps:</p>
<pre><code>// newServerTLS requires every client to present a certificate signed by meshCA.
func newServerTLS(serverCert tls.Certificate, meshCA *x509.Certificate) *tls.Config {
	pool := x509.NewCertPool()
	pool.AddCert(meshCA)
	return &amp;tls.Config{
		Certificates: []tls.Certificate{serverCert},
		ClientAuth:   tls.RequireAndVerifyClientCert, // no cert, no connection
		ClientCAs:    pool,
		MinVersion:   tls.VersionTLS13,
	}
}

// authorize: authentication (mTLS) says WHO the caller is;
// this allowlist decides WHAT it may do.
func authorize(allowed map[string]bool, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// The handshake already verified the chain, so PeerCertificates[0] is trusted.
		id := r.TLS.PeerCertificates[0].URIs[0].String()
		if !allowed[id] {
			http.Error(w, "forbidden: "+id, http.StatusForbidden)
			return
		}
		next(w, r)
	}
}</code></pre>
<p>Five callers against the same <code>httptest</code> TLS server: no certificate, a certificate from a rogue CA (twice), the allowed workload, and a valid but unauthorized one. The output is pinned by <code>go test</code>:</p>
<pre><code>func Example_mTLS() {
	meshCA := newCA("mesh CA")
	srv := httptest.NewUnstartedServer(authorize(map[string]bool{
		"spiffe://example.test/ns/shop/sa/checkout": true,
	}, charge))
	srv.TLS = newServerTLS(serverCert(meshCA), meshCA.cert)
	srv.Config.ErrorLog = discard // handshake failures are shown client-side
	srv.StartTLS()
	defer srv.Close()

	roots := x509.NewCertPool()
	roots.AddCert(meshCA.cert)
	call := func(name string, cfg *tls.Config) {
		cfg.RootCAs = roots
		c := &amp;http.Client{Transport: &amp;http.Transport{TLSClientConfig: cfg}}
		resp, err := c.Post(srv.URL+"/charge", "text/plain", nil)
		if err != nil {
			var ue *url.Error
			errors.As(err, &amp;ue) // drop "Post https://127.0.0.1:&lt;port&gt;/charge:"
			fmt.Printf("%-16s error: %v&#92;n", name, ue.Err)
			return
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(resp.Body)
		fmt.Printf("%-16s %d %s&#92;n", name, resp.StatusCode, strings.TrimSpace(string(body)))
	}

	rogueCA := newCA("rogue CA")
	with := func(c tls.Certificate) *tls.Config { return &amp;tls.Config{Certificates: []tls.Certificate{c}} }
	rogue := workloadCert(rogueCA, "spiffe://example.test/ns/shop/sa/checkout")

	call("no cert", &amp;tls.Config{})
	// Go's client only sends a cert issued by a CA the server asked for...
	call("rogue cert", with(rogue))
	// ...so force it, as an attacker would.
	call("rogue, forced", &amp;tls.Config{
		GetClientCertificate: func(*tls.CertificateRequestInfo) (*tls.Certificate, error) { return &amp;rogue, nil },
	})
	call("checkout", with(workloadCert(meshCA, "spiffe://example.test/ns/shop/sa/checkout")))
	call("reports", with(workloadCert(meshCA, "spiffe://example.test/ns/data/sa/reports")))
	// Output:
	// no cert          error: remote error: tls: certificate required
	// rogue cert       error: remote error: tls: certificate required
	// rogue, forced    error: remote error: tls: unknown certificate authority
	// checkout         200 charged, caller=spiffe://example.test/ns/shop/sa/checkout
	// reports          403 forbidden: spiffe://example.test/ns/data/sa/reports
}</code></pre>
<p>Two details worth knowing. In TLS 1.3 the client finishes its side of the handshake before the server checks the client certificate, so the rejection arrives as an alert on the first read (<code>remote error: tls: certificate required</code>), not from <code>Dial</code>. And Go's client silently withholds a certificate whose issuer is not in the server's list of acceptable CAs: misconfigured clients see "certificate required", not "unknown authority", which is a useful hint when debugging.</p>
<p><strong>Postgres <code>sslmode</code>, for real.</strong> A Postgres 17 container with <code>ssl=on</code> and a certificate for <code>db.internal.test</code>, plus an impostor container that presents a certificate for the same name from a different CA. The client resolves <code>db.internal.test</code> to the impostor (as a poisoned DNS entry would):</p>
<pre><code># Postgres 17 with ssl=on and a cert for db.internal.test, signed by "db CA".
# An impostor on the same network has a cert for the same name from "rogue CA".
# psql run in a container on a Docker network (laptop run; the docker wrapper omitted).
$ psql "host=db.internal.test sslmode=disable"   # real db
connected, ssl=false
$ psql "host=db.internal.test sslmode=require"   # real db
connected, ssl=true, TLSv1.3
$ psql "host=db.internal.test sslmode=require"   # impostor (DNS points at it)
connected, ssl=true, TLSv1.3
$ psql "host=db.internal.test sslmode=verify-full sslrootcert=/ca.crt"   # impostor
psql: error: connection to server at "db.internal.test" (172.22.0.3), port 5432 failed: SSL error: certificate verify failed
$ psql "host=172.22.0.2 sslmode=verify-ca sslrootcert=/ca.crt"   # real db, by IP
connected, ssl=true, TLSv1.3
$ psql "host=172.22.0.2 sslmode=verify-full sslrootcert=/ca.crt"   # real db, by IP
psql: error: connection to server at "172.22.0.2", port 5432 failed: server certificate for "db.internal.test" (and 1 other name) does not match host name "172.22.0.2"
$ psql "host=db.internal.test sslmode=verify-full sslrootcert=/ca.crt"   # real db
connected, ssl=true, TLSv1.3</code></pre>
<p><code>require</code> happily encrypted to the impostor, and the client would then run its password authentication against it. Only <code>verify-full</code> refused. It also shows why you connect by the name in the certificate, not by IP.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A company has 40 services on Kubernetes behind an LB that terminates TLS. An attacker gets code execution in a forgotten internal admin tool. In the plain-HTTP setup, it can sniff session tokens from the node's traffic and call the payments API directly, because payments trusts anything inside the cluster. After rollout of a mesh in <code>STRICT</code> mode with identity policies, the same foothold sees only ciphertext between other pods, and its calls to payments are refused because its identity is <code>.../sa/admin-tool</code>, not <code>.../sa/checkout</code>. The cost is a sidecar per pod (memory, a little latency per hop); measure it, it is usually small next to the database call.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Plaintext behind the load balancer.</strong> "The VPC is private" is the castle model. Re-encrypt to the backend and have the LB verify the backend certificate, or the second hop is only encryption to whoever answers.</li>
  <li><strong><code>sslmode=require</code> (or the default <code>prefer</code>).</strong> Encrypted but unauthenticated, as the impostor run shows; <code>prefer</code> even falls back to plaintext. Use <code>verify-full</code> with the CA (managed databases publish their CA bundle), and connect by the certificate's hostname.</li>
  <li><strong>Mesh mTLS left in permissive mode.</strong> Istio's default (<code>PeerAuthentication</code> unset) is effectively <code>PERMISSIVE</code>: plaintext is still accepted, which is meant for migration. Check that all traffic is mTLS in the mesh telemetry, then switch to <code>STRICT</code> and add authorization policies; mTLS with "allow all" only gives you encryption.</li>
  <li><strong>Mixed content.</strong> An HTTPS page that loads a script or calls an API over <code>http://</code> undoes the page's TLS; browsers block active mixed content. Use HTTPS URLs everywhere and HSTS.</li>
  <li><strong>Long-lived internal certificates and manual CAs.</strong> A 10-year internal cert copied into five services cannot be rotated in a day when its key leaks. Short lifetimes (hours to weeks), automated issuance, apps that reload certs, and a rehearsed CA rotation with an overlap window where both CAs are trusted.</li>
  <li><strong>Trusting the network identity instead of the cert.</strong> IP allowlists and "requests from the sidecar port are trusted" break as soon as pods move or something else reaches that port. Authorize by the verified certificate identity.</li>
</ul>
<div class="callout warn"><strong>"TLS: yes" on a dashboard is not proof of safety.</strong> <code>require</code>, <code>InsecureSkipVerify</code>, a permissive mesh and an LB that skips backend verification all show as encrypted. The question for every hop is: who checks which certificate, against which CA, for which name?</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>A request crosses many hops, each its own TLS session; every proxy that terminates holds a key and sees plaintext. Encrypt and verify all of them, data stores included.</li>
  <li>Prefer re-encryption at load balancers; use <code>sslmode=verify-full</code> (and the equivalent for Redis and Kafka) with the server's real hostname.</li>
  <li>mTLS gives each workload a verifiable identity (SPIFFE ID in the SAN); authorize on that identity, and run the mesh in <code>STRICT</code> mode.</li>
  <li>Certificates are machine-managed and short-lived: cert-manager or the mesh issues and rotates, apps reload without restarts, HSTS keeps browsers on HTTPS.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#tls">TLS</a> · <a href="#iam">IAM</a> · <a href="#load-balancing">Load Balancing</a> · <a href="#reverse-proxies">Reverse Proxies</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#encryption-at-rest">Encryption at Rest</a></p>
`;

CONTENT["real-world-auth-encryption-stack"] = `
<p class="tldr"><strong>TL;DR</strong>: No single control keeps a system safe. A real stack layers seven: users sign in through OIDC (code + PKCE), the API checks short-lived JWTs against a rotating JWKS, services prove who they are to each other with mTLS, each workload gets short-lived cloud credentials from its identity, passwords live in a secret store and get rotated, and personal data is envelope-encrypted before it reaches the disk. Think of a hotel: a check-in desk that checks your passport (OIDC), a key card that expires at checkout (JWT), staff badges for back corridors (mTLS), a master-key cabinet that logs every use (secret store and KMS), and a safe in each room (field encryption). The question is never "is it locked?" but "what happens when one key is lost, and how fast can we change the locks?"</p>

<h2>The problem it solves</h2>
<p>The seven pages before this one each cover one control: <a href="#secrets-management">Secrets Management</a>, <a href="#iam">IAM</a>, <a href="#oauth">OAuth</a>, <a href="#jwt-rotation">JWT &amp; Key Rotation</a>, <a href="#tls">TLS</a>, <a href="#encryption-in-transit">Encryption in Transit</a> and <a href="#encryption-at-rest">Encryption at Rest</a>. Each one is fine alone. Real breaches happen at the seams:</p>
<ul>
  <li>The login uses PKCE, but the API accepts any token whose signature checks out, including ID tokens meant for the web app.</li>
  <li>The edge has perfect TLS, but traffic behind the load balancer is plaintext, so any compromised pod can read it or call any other service.</li>
  <li>The database disk is encrypted, but one SQL injection through the app reads every email in plain text.</li>
  <li>Everyone knows the signing key "can be rotated", but nobody has done it, and on the day it leaks the first attempt logs out every user.</li>
  <li>The same database password is used in dev, staging and prod, and it sits in a CI log from two years ago.</li>
</ul>
<p>This page follows one request through every layer of one product, shows which control stops which threat, and then runs the core of it for real in Go, including a planned key rotation and a leaked-key incident.</p>

<h2>How it works: the architecture</h2>
<figure class="diagram">
<svg viewBox="0 0 780 470" role="img" aria-label="Architecture with trust zones: a browser talks TLS to a web app backend, which runs OIDC code plus PKCE with the identity provider. The web app calls the API with a bearer JWT; the API checks it against a cached JWKS from the identity provider, then calls the records service over mTLS. The records service talks to Postgres over verified TLS, reads its password from a secret store and unwraps data keys in a KMS, all with short-lived IAM credentials.">
  <defs><marker id="arr-rwae-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="10" y="20" width="150" height="120" rx="10"/>
  <text x="20" y="40" class="title">Internet</text>
  <rect class="box muted" x="175" y="20" width="410" height="250" rx="10"/>
  <text x="185" y="40" class="title">Cluster: nothing trusted by network position</text>
  <rect class="box muted" x="600" y="20" width="170" height="120" rx="10"/>
  <text x="610" y="40" class="title">Identity provider</text>
  <rect class="box muted" x="175" y="290" width="595" height="165" rx="10"/>
  <text x="185" y="444" class="title">Data and keys: reached only with short-lived IAM role credentials</text>

  <rect class="box" x="25" y="60" width="120" height="55" rx="8"/>
  <text x="85" y="83" text-anchor="middle" class="title">Browser</text>
  <text x="85" y="101" text-anchor="middle" class="small">session cookie only</text>
  <rect class="box accent" x="195" y="55" width="170" height="55" rx="8"/>
  <text x="280" y="78" text-anchor="middle" class="title">Web app (BFF)</text>
  <text x="280" y="96" text-anchor="middle" class="small">tokens kept server-side</text>
  <rect class="box accent" x="615" y="55" width="140" height="55" rx="8"/>
  <text x="685" y="78" text-anchor="middle" class="title">IdP</text>
  <text x="685" y="96" text-anchor="middle" class="small">signs JWTs, JWKS</text>

  <path class="line" d="M145 85 H193" marker-end="url(#arr-rwae-1)"/>
  <text x="169" y="78" text-anchor="middle" class="small">TLS</text>
  <path class="line" d="M367 82 H613" marker-start="url(#arr-rwae-1)" marker-end="url(#arr-rwae-1)"/>
  <text x="489" y="74" text-anchor="middle" class="small">OIDC: code + PKCE, state, nonce</text>

  <path class="line" d="M260 110 V183" marker-end="url(#arr-rwae-1)"/>
  <text x="268" y="140" class="small">Bearer JWT</text>
  <text x="268" y="154" class="small">(5–15 min)</text>
  <path class="line dashed" d="M685 110 V165 H340 V183" marker-end="url(#arr-rwae-1)"/>
  <text x="520" y="158" text-anchor="middle" class="small">JWKS, cached 5 min</text>

  <rect class="box ok" x="195" y="185" width="170" height="60" rx="8"/>
  <text x="280" y="209" text-anchor="middle" class="title">API</text>
  <text x="280" y="228" text-anchor="middle" class="small">checks alg, iss, aud, exp</text>
  <path class="line ok" d="M365 215 H398" marker-end="url(#arr-rwae-1)"/>
  <text x="382" y="204" text-anchor="middle" class="small">mTLS</text>
  <rect class="box ok" x="400" y="185" width="170" height="60" rx="8"/>
  <text x="485" y="209" text-anchor="middle" class="title">Records service</text>
  <text x="485" y="228" text-anchor="middle" class="small">mTLS; allows sa/api only</text>

  <path class="line" d="M440 245 V330 H280 V358" marker-end="url(#arr-rwae-1)"/>
  <text x="288" y="350" class="small">TLS, verify-full</text>
  <path class="line" d="M485 245 V358" marker-end="url(#arr-rwae-1)"/>
  <text x="493" y="350" class="small">read password</text>
  <path class="line" d="M530 245 V330 H680 V358" marker-end="url(#arr-rwae-1)"/>
  <text x="688" y="350" class="small">unwrap DEK</text>

  <rect class="box" x="195" y="360" width="170" height="60" rx="8"/>
  <text x="280" y="384" text-anchor="middle" class="title">Postgres</text>
  <text x="280" y="403" text-anchor="middle" class="small">email = AES-GCM ciphertext</text>
  <rect class="box" x="400" y="360" width="170" height="60" rx="8"/>
  <text x="485" y="384" text-anchor="middle" class="title">Secret store</text>
  <text x="485" y="403" text-anchor="middle" class="small">DB password, rotated</text>
  <rect class="box" x="605" y="360" width="150" height="60" rx="8"/>
  <text x="680" y="384" text-anchor="middle" class="title">KMS</text>
  <text x="680" y="403" text-anchor="middle" class="small">KEK never leaves</text>
</svg>
<figcaption>Every arrow crosses or stays inside a trust zone, and every arrow is authenticated and encrypted. The browser never holds an access token (BFF pattern). Inside the cluster, network position proves nothing: each call carries either a user's JWT or a workload's certificate. The cache and token lifetimes are starting points, not standards.</figcaption>
</figure>

<h3>One request, layer by layer</h3>
<ol>
  <li><strong>Sign-in (<a href="#oauth">OAuth</a>).</strong> The web app's backend runs the OIDC authorization code flow with PKCE (S256), checks <code>state</code> against CSRF and <code>nonce</code> in the ID token against replay, and keeps the tokens on the server. The browser only gets an <code>HttpOnly</code> session cookie. The app never sees the user's password; MFA lives at the IdP.</li>
  <li><strong>Call the API (<a href="#jwt-rotation">JWT</a>).</strong> The backend sends the access token. The API accepts only <code>ES256</code> (or whatever you pinned), with the right <code>iss</code>, its own <code>aud</code> and a future <code>exp</code>. Keys come from the IdP's JWKS, cached for a few minutes, with a rate-limited refetch when an unknown <code>kid</code> appears.</li>
  <li><strong>Service to service (<a href="#encryption-in-transit">in transit</a>, <a href="#tls">TLS</a>).</strong> The API calls the records service over mTLS. TLS proves the client cert chains to the internal CA. Then the records service checks <em>which</em> workload it is (a SPIFFE-style URI such as <code>spiffe://example.test/ns/prod/sa/api</code>) against an allowlist. A mesh such as Istio or Linkerd can do both steps for you.</li>
  <li><strong>Cloud access (<a href="#iam">IAM</a>).</strong> The records service has no access keys. Its Kubernetes service account is federated to a cloud role (EKS Pod Identity or IRSA, GKE Workload Identity), and that role can read one secret and use one KMS key. Nothing else.</li>
  <li><strong>Database password (<a href="#secrets-management">secrets</a>).</strong> The password comes from the secret store as a mounted file the service watches and reloads. It's unique per service and per environment, and it's rotated using two credentials so the swap needs no downtime. The connection uses <code>sslmode=verify-full</code>, so the client checks the CA <em>and</em> the hostname.</li>
  <li><strong>Data at rest (<a href="#encryption-at-rest">at rest</a>).</strong> Disks and backups are encrypted by the platform. On top of that, the email column holds AES-256-GCM ciphertext under a per-record data key (DEK). The DEK is stored wrapped by a key-encryption key (KEK) that never leaves the KMS, and the record id is bound in as associated data.</li>
</ol>

<h3>Threat → control → page</h3>
<table>
  <tr><th>Threat</th><th>Control in this stack</th><th>Page</th></tr>
  <tr><td>Phished or reused password</td><td>OIDC login at the IdP with MFA; the app never handles passwords</td><td><a href="#oauth">OAuth</a></td></tr>
  <tr><td>Stolen authorization code</td><td>PKCE S256, exact redirect URI match, <code>state</code></td><td><a href="#oauth">OAuth</a></td></tr>
  <tr><td>Token stolen by XSS in the SPA</td><td>BFF: tokens stay server-side; the cookie is <code>HttpOnly</code>, <code>Secure</code>, <code>SameSite</code></td><td><a href="#oauth">OAuth</a>, <a href="#xss">XSS</a></td></tr>
  <tr><td>Forged, altered or wrong-audience token</td><td>Asymmetric signatures, algorithm allowlist, <code>iss</code>/<code>aud</code>/<code>exp</code> checks</td><td><a href="#jwt-rotation">JWT &amp; Key Rotation</a></td></tr>
  <tr><td>Signing key leak</td><td>Rotate and retire, short token TTL, bounded JWKS cache</td><td><a href="#jwt-rotation">JWT &amp; Key Rotation</a></td></tr>
  <tr><td>Sniffing or tampering on any hop</td><td>TLS 1.3 (1.2 minimum) everywhere, hostnames verified, HSTS at the edge</td><td><a href="#tls">TLS</a>, <a href="#encryption-in-transit">Encryption in Transit</a></td></tr>
  <tr><td>Compromised pod calls other services</td><td>mTLS plus a per-service caller allowlist by workload identity</td><td><a href="#encryption-in-transit">Encryption in Transit</a></td></tr>
  <tr><td>Leaked cloud access key</td><td>No long-lived keys: workload identity and short-lived role credentials</td><td><a href="#iam">IAM</a></td></tr>
  <tr><td>Leaked database password</td><td>Secret store, per-service users, rehearsed rotation, scanning in CI</td><td><a href="#secrets-management">Secrets Management</a></td></tr>
  <tr><td>Stolen disk, snapshot or backup</td><td>Platform encryption at rest, plus field encryption with keys in a KMS</td><td><a href="#encryption-at-rest">Encryption at Rest</a>, <a href="#backups">Backups</a></td></tr>
  <tr><td>SQL injection dumps a table</td><td>Parameterized queries first; the dumped PII column is still ciphertext</td><td><a href="#sql-injection">SQL Injection</a></td></tr>
  <tr><td>Tokens or secrets in logs</td><td>Redact <code>Authorization</code> and cookies at the logger, never log request bodies with credentials</td><td><a href="#logging">Logging</a></td></tr>
</table>
<p>Read the table from the other side too: a stack with perfect TLS and nothing else still loses to the last four rows. Defense in depth means each attack has to beat at least two controls.</p>

<h3>When a key leaks: what to rotate, in what order</h3>
<p>Every credential in the diagram will leak one day: through a log, a laptop, a CI run, a departing contractor. What matters is how fast you can swap it and what breaks while you do. Two common cases:</p>
<figure class="diagram">
<svg viewBox="0 0 780 320" role="img" aria-label="Two incident lanes. Signing key leak: detect, rotate to a new key, retire the leaked key, wait out the JWKS cache window, then tokens on the old key are rejected and users sign in again. Database password leak: create a second credential, write it to the secret store, apps reload, revoke the old credential, verify in audit logs.">
  <defs><marker id="arr-rwae-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="14" y="20" width="752" height="135" rx="10"/>
  <text x="22" y="64" class="title">Signing</text>
  <text x="22" y="82" class="title">key leak</text>
  <rect class="box bad" x="110" y="40" width="118" height="54" rx="6"/>
  <text x="169" y="62" text-anchor="middle">Detect</text>
  <text x="169" y="80" text-anchor="middle" class="small">forged token works</text>
  <path class="line" d="M228 67 H242" marker-end="url(#arr-rwae-2)"/>
  <rect class="box accent" x="244" y="40" width="118" height="54" rx="6"/>
  <text x="303" y="62" text-anchor="middle">Rotate</text>
  <text x="303" y="80" text-anchor="middle" class="small">sign with k3</text>
  <path class="line" d="M362 67 H376" marker-end="url(#arr-rwae-2)"/>
  <rect class="box accent" x="378" y="40" width="118" height="54" rx="6"/>
  <text x="437" y="62" text-anchor="middle">Retire k2</text>
  <text x="437" y="80" text-anchor="middle" class="small">drop from JWKS</text>
  <path class="line" d="M496 67 H510" marker-end="url(#arr-rwae-2)"/>
  <rect class="box bad" x="512" y="40" width="118" height="54" rx="6"/>
  <text x="571" y="62" text-anchor="middle">Cache window</text>
  <text x="571" y="80" text-anchor="middle" class="small">up to JWKS TTL</text>
  <path class="line" d="M630 67 H644" marker-end="url(#arr-rwae-2)"/>
  <rect class="box ok" x="646" y="40" width="112" height="54" rx="6"/>
  <text x="702" y="62" text-anchor="middle">k2 rejected</text>
  <text x="702" y="80" text-anchor="middle" class="small">users re-login</text>
  <text x="110" y="120" class="small">Stop signing with the leaked key first, then remove it. Exposure ends when every verifier's cache</text>
  <text x="110" y="136" class="small">has refreshed, not when you click "retire". Emergency retirement skips the usual overlap on purpose.</text>

  <rect class="box muted" x="14" y="170" width="752" height="135" rx="10"/>
  <text x="22" y="214" class="title">DB</text>
  <text x="22" y="232" class="title">password</text>
  <rect class="box accent" x="110" y="190" width="118" height="54" rx="6"/>
  <text x="169" y="212" text-anchor="middle">New credential</text>
  <text x="169" y="230" text-anchor="middle" class="small">2nd DB user</text>
  <path class="line" d="M228 217 H242" marker-end="url(#arr-rwae-2)"/>
  <rect class="box" x="244" y="190" width="118" height="54" rx="6"/>
  <text x="303" y="212" text-anchor="middle">Secret store</text>
  <text x="303" y="230" text-anchor="middle" class="small">write new version</text>
  <path class="line" d="M362 217 H376" marker-end="url(#arr-rwae-2)"/>
  <rect class="box" x="378" y="190" width="118" height="54" rx="6"/>
  <text x="437" y="212" text-anchor="middle">Apps reload</text>
  <text x="437" y="230" text-anchor="middle" class="small">file watch / restart</text>
  <path class="line" d="M496 217 H510" marker-end="url(#arr-rwae-2)"/>
  <rect class="box accent" x="512" y="190" width="118" height="54" rx="6"/>
  <text x="571" y="212" text-anchor="middle">Revoke old</text>
  <text x="571" y="230" text-anchor="middle" class="small">drop old credential</text>
  <path class="line" d="M630 217 H644" marker-end="url(#arr-rwae-2)"/>
  <rect class="box ok" x="646" y="190" width="112" height="54" rx="6"/>
  <text x="702" y="212" text-anchor="middle">Verify</text>
  <text x="702" y="230" text-anchor="middle" class="small">audit old logins</text>
  <text x="110" y="270" class="small">Two valid credentials at once make this a non-event. Revoking first takes production down;</text>
  <text x="110" y="286" class="small">never revoking leaves the leak open. Purge git history only after the credential is dead.</text>
</svg>
<figcaption>The same shape works for every credential: add the new one, move every user of the old one, remove the old one, check nothing still uses it. The red boxes are where the attacker still has access. Rehearse both lanes before you need them.</figcaption>
</figure>

<h3>Defaults to start with</h3>
<table>
  <tr><th>Layer</th><th>Start with</th><th>Avoid</th></tr>
  <tr><td>Login</td><td>OIDC authorization code + PKCE (S256); BFF for browser apps; <code>state</code> and <code>nonce</code></td><td>Implicit and password grants (RFC 9700, Jan 2025, says the password grant MUST NOT be used and the implicit grant SHOULD NOT)</td></tr>
  <tr><td>Access tokens</td><td>Signed JWT (ES256, EdDSA or RS256), minutes not days; rotating refresh tokens</td><td>HS256 shared across services, 30-day access tokens, PII in claims</td></tr>
  <tr><td>JWKS</td><td>Cache a few minutes, refetch on unknown <code>kid</code> with a rate limit, publish a new key before signing with it</td><td>Fetching per request; caching forever; removing a key while its tokens are alive</td></tr>
  <tr><td>Transport</td><td>TLS 1.3, 1.2 minimum; ACME / cert-manager renewals with expiry alerts; HSTS at the edge</td><td><code>InsecureSkipVerify</code>; plaintext behind the load balancer</td></tr>
  <tr><td>Service to service</td><td>mTLS in strict mode, caller allowlist by workload identity</td><td>"It's on the private network"; a mesh left in permissive mode</td></tr>
  <tr><td>Cloud credentials</td><td>Workload identity, one role per service, scoped to named resources</td><td>Long-lived access keys; <code>*</code> actions; one role shared by every service</td></tr>
  <tr><td>Secrets</td><td>Secret store, mounted as files, different per environment and per service, rotation rehearsed</td><td>Secrets in git, images, env dumps, CI logs; the same password in staging and prod</td></tr>
  <tr><td>Database link</td><td><code>sslmode=verify-full</code></td><td><code>require</code> (encrypts, but doesn't check who answered), or the libpq default <code>prefer</code></td></tr>
  <tr><td>Data at rest</td><td>Platform disk/backup encryption everywhere, plus AES-256-GCM envelope encryption for PII fields with the record id as AAD</td><td>Keys stored in the same database; a home-made cipher</td></tr>
</table>

<h2>Example</h2>
<p>The core of the stack in one Go module, all in-process with <code>httptest</code>: an issuer with a JWKS endpoint, an API that verifies JWTs (<code>github.com/golang-jwt/jwt/v5</code>), a records service behind mTLS with a CA generated at runtime, and an envelope-encrypted store with a toy in-process KMS. A fake clock drives token expiry and the JWKS cache. The OIDC login itself is the <a href="#oauth">OAuth</a> page's demo; here the issuer simply mints the access token it would return. Only the parts that teach are shown; everything below passed <code>go vet</code> and runs as an <code>Example</code> test with pinned output.</p>

<h3>1. The API verifies tokens against a cached JWKS</h3>
<p>The algorithm is pinned by the verifier, never taken from the token. The cache has a TTL, and an unknown <code>kid</code> triggers a refetch at most every 30 s, so random <code>kid</code>s can't turn the API into a JWKS flood:</p>
<pre><code>func (v *Verifier) Verify(raw string) (*Claims, error) {
	c := &amp;Claims{}
	_, err := jwt.ParseWithClaims(raw, c,
		func(t *jwt.Token) (any, error) {
			kid, _ := t.Header["kid"].(string)
			return v.key(kid)
		},
		jwt.WithValidMethods([]string{"ES256"}), // never trust the token's alg
		jwt.WithIssuer(v.Issuer),
		jwt.WithAudience(v.Audience), // an ID token for the web app fails here
		jwt.WithExpirationRequired(),
		jwt.WithTimeFunc(v.Now),
	)
	return c, err
}

func (v *Verifier) key(kid string) (*ecdsa.PublicKey, error) {
	v.mu.Lock()
	defer v.mu.Unlock()
	age := v.Now().Sub(v.fetchedAt)
	k, ok := v.keys[kid]
	if age &gt; v.CacheTTL || (!ok &amp;&amp; age &gt; v.MinRefetch) {
		if err := v.fetch(); err != nil &amp;&amp; !ok {
			return nil, err
		}
		k, ok = v.keys[kid]
	}
	if !ok {
		return nil, fmt.Errorf("unknown kid %q", kid)
	}
	return k, nil
}</code></pre>

<h3>2. The records service accepts one workload</h3>
<p>Both sides pin TLS 1.3. The server requires a client certificate from the internal CA; the client checks the server's name against the CA too:</p>
<pre><code>// ServerTLS requires a client certificate signed by ca.
func ServerTLS(ca *CA, cert tls.Certificate) *tls.Config {
	return &amp;tls.Config{
		MinVersion:   tls.VersionTLS13,
		Certificates: []tls.Certificate{cert},
		ClientAuth:   tls.RequireAndVerifyClientCert,
		ClientCAs:    ca.Pool,
	}
}

// ClientTLS presents cert and verifies the server as serverName.
func ClientTLS(ca *CA, cert *tls.Certificate, serverName string) *tls.Config {
	c := &amp;tls.Config{MinVersion: tls.VersionTLS13, RootCAs: ca.Pool, ServerName: serverName}
	if cert != nil {
		c.Certificates = []tls.Certificate{*cert}
	}
	return c
}</code></pre>
<p>A valid certificate only proves "this workload belongs to our CA". Authorization is a separate step:</p>
<pre><code>// in RecordsHandler, wrapped around the routes:
return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
	// The TLS layer already proved the cert chains to our CA.
	// Here we decide whether this workload may call us at all.
	caller := ""
	if r.TLS != nil &amp;&amp; len(r.TLS.PeerCertificates) &gt; 0 &amp;&amp; len(r.TLS.PeerCertificates[0].URIs) &gt; 0 {
		caller = r.TLS.PeerCertificates[0].URIs[0].String()
	}
	if caller != allowedCaller {
		http.Error(w, "caller "+caller+" not allowed", http.StatusForbidden)
		return
	}
	mux.ServeHTTP(w, r)
})</code></pre>

<h3>3. PII is envelope-encrypted per record</h3>
<p>Each record gets its own data key. Rotating the KEK only re-wraps the small DEKs; the data ciphertext is never touched:</p>
<pre><code>func (s *Store) Put(id, email string) {
	dek, wrapped, kekID := s.kms.GenerateDataKey()
	// The row id is associated data: a ciphertext copied to another row won't open.
	ct := seal(newGCM(dek), []byte(email), []byte(id))
	s.mu.Lock()
	defer s.mu.Unlock()
	s.Rows[id] = &amp;Row{ID: id, KEKID: kekID, WrappedDEK: wrapped, EmailCT: ct}
}

// Rewrap moves every DEK to the current KEK. Data ciphertext is untouched.
func (s *Store) Rewrap() (n int, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, r := range s.Rows {
		dek, err := s.kms.Decrypt(r.KEKID, r.WrappedDEK)
		if err != nil {
			return n, err
		}
		r.WrappedDEK, r.KEKID = s.kms.Encrypt(dek)
		n++
	}
	return n, nil
}</code></pre>

<h3>4. Run it: normal traffic, rotation, an incident</h3>
<p>The test wires everything up, then plays five scenes. Scene 4 is the leak: the attacker holds key <code>k2</code> and mints a token for <code>alice</code>:</p>
<pre><code>fmt.Println("== 4. incident: k2 private key leaked (t+11m)")
forged := Sign(idp.Key("k2"), "k2", iss, "alice", aud, rw, clock.Now(), time.Hour)
fmt.Println("attacker, forged k2 token:", call("GET", forged, ""))
fmt.Println("issuer now signs with", idp.Rotate(), "and k2 is retired at once")
idp.Retire("k2")
fmt.Println("attacker, JWKS still cached:", call("GET", forged, ""))
clock.Advance(5*time.Minute + time.Second)
fmt.Println("t+16m, cache expired; attacker:", call("GET", forged, ""))</code></pre>
<p>The real output of all five scenes. It is the test's pinned <code>// Output:</code> block, so <code>go test</code> fails if any line changes; on a laptop run it reports <code>--- PASS: Example (0.01s)</code>:</p>
<pre><code>== 1. normal traffic, signing key k1
PUT /me: 201
GET /me: 200 {"email":"alice@example.com"}
DB row: kek=kek-1, plaintext in row: false
== 2. guard rails
no token: 401 missing bearer token
ID token (aud=web-app): 401 token has invalid claims: token has invalid audience
HS256 keyed with public key: 401 token signature is invalid: signing method HS256 is invalid
read-only token, PUT: 403 missing scope records:write
records, no client cert: remote error: tls: certificate required
records, cert from other CA: remote error: tls: certificate required
records, sa/batch identity: 403 caller spiffe://example.test/ns/prod/sa/batch not allowed
== 3. planned rotation k1 -&gt; k2 (t+1m)
issuer now signs with k2
alice, old k1 token: 200 {"email":"alice@example.com"}
bob, new k2 token: 201 | JWKS fetches: 2
t+11m, k1 retired; alice, old k1 token: 401 token is unverifiable: error while executing keyfunc: unknown kid "k1"
== 4. incident: k2 private key leaked (t+11m)
attacker, forged k2 token: 200 {"email":"alice@example.com"}
issuer now signs with k3 and k2 is retired at once
attacker, JWKS still cached: 200 {"email":"alice@example.com"}
t+16m, cache expired; attacker: 401 token is unverifiable: error while executing keyfunc: unknown kid "k2"
bob, honest k2 token: 401 token is unverifiable: error while executing keyfunc: unknown kid "k2"
bob signs in again (k3): 200 {"email":"bob@example.com"}
== 5. KEK rotation: re-wrap DEKs only
rewrapped rows: 2 &lt;nil&gt; | now under kek-2 | email ciphertext unchanged: true
GET /me: 200 {"email":"alice@example.com"}</code></pre>
<p>What the run shows, scene by scene:</p>
<ul>
  <li><strong>Scene 1.</strong> The database row has a KEK id, a wrapped DEK and ciphertext. Dump the table and the email isn't there.</li>
  <li><strong>Scene 2.</strong> Each layer rejects its own kind of bad input. An ID token for the web app is a valid, signed token, and only the <code>aud</code> check stops it. The HS256 token signed with the public key (the classic algorithm-confusion attack) dies on the pinned algorithm. A cert from another CA is never even sent: Go's TLS client offers only a certificate that chains to a CA the server asked for, so the server sees no certificate. A valid cert with the wrong identity gets a 403 from the allowlist, not from TLS.</li>
  <li><strong>Scene 3.</strong> A planned rotation is invisible to users. The old <code>k1</code> token keeps working during the overlap, and the first <code>k2</code> token triggers one JWKS refetch (fetch number 2). <code>k1</code> is retired only after its last tokens could have expired.</li>
  <li><strong>Scene 4.</strong> The uncomfortable part. Even after <code>k2</code> is retired, the forged token works until the API's cache expires. <strong>Your revocation time is the JWKS cache TTL across every instance</strong>, plus however long it takes to notice. Honest <code>k2</code> users are rejected too and must sign in again; with refresh tokens, that happens without a visible login.</li>
  <li><strong>Scene 5.</strong> The KEK rotation re-wraps 2 DEKs and leaves alice's ciphertext byte-for-byte the same, and reads keep working.</li>
</ul>

<h3>A hypothetical incident, with numbers</h3>
<p><em>Hypothetical.</em> A team runs this stack with 15-minute access tokens, a 5-minute JWKS cache on 40 API pods, and rotating refresh tokens. At 14:05 an alert fires: a JWT signing key shows up in a public repository, pushed by mistake along with a debug script.</p>
<ul>
  <li><strong>14:05–14:12, rotate the signing key.</strong> On-call runs the rotation runbook they rehearsed last quarter: the IdP starts signing with a new key and drops the leaked one from the JWKS. Seven minutes, mostly reading the runbook.</li>
  <li><strong>14:12–14:17, the cache window.</strong> Pods refresh their JWKS caches over the next 5 minutes. After that, no forged token works. Users' access tokens on the old key fail; their clients use refresh tokens, which were not leaked, and get new tokens. Most users notice nothing.</li>
  <li><strong>14:17–15:30, look for abuse.</strong> Search the API logs for tokens signed by the leaked <code>kid</code> whose <code>jti</code> or session the IdP never issued. Only then remove the key from git history and check how it got there (a secret scanner in CI would have blocked the push).</li>
  <li><strong>What if it hadn't been rehearsed?</strong> A typical first attempt removes the old key from the JWKS before the new one is in use, logs everyone out, then rolls back and leaves the leaked key live for hours. The difference between 12 minutes and a day is practice, not technology.</li>
</ul>
<p>If the leaked thing were the database password instead, the order is the second lane in the diagram above: create the second credential, publish it, let the pods reload, revoke the old one, then check the database's connection logs for logins with the old user from unknown addresses. Because the password is unique to one service in one environment, the blast radius is one database, not everything.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>One strong layer and nine weak ones.</strong> Teams spend weeks on mTLS and then log full request headers, or put the KMS key policy at <code>*</code>. Attackers go for the weakest link. Walk the threat table above and make sure each row has a real, tested control.</li>
  <li><strong>Rotation that was never rehearsed.</strong> Signing keys, DB passwords, KEKs and internal CAs all need a runbook and a practice run in staging. A rotation you have never done is a rotation that will cause an outage on the worst possible day.</li>
  <li><strong>Secrets reused across environments.</strong> If staging and prod share a password or signing key, a staging leak (weaker access controls, more people) is a prod leak. Different values per environment, and per service.</li>
  <li><strong>Logging tokens and secrets.</strong> Access logs with <code>Authorization</code> headers, debug dumps of request bodies, error messages that echo the token. Redact at the logger, and treat a token found in logs as leaked (<a href="#logging">Logging</a>).</li>
  <li><strong>Revocation time you can't state.</strong> With stateless JWTs, revoking means waiting: up to the token TTL for a stolen token, up to the JWKS cache TTL for a stolen key. Choose both deliberately; if minutes are too long, add a <code>jti</code> denylist for high-risk actions.</li>
  <li><strong>Encryption the attacker walks around.</strong> Disk encryption doesn't help when the attacker is inside the app, which can read everything. Field-level encryption raises the bar only if decryption needs a KMS call the attacker's foothold can't make; keep the KMS permission on the one service that needs it.</li>
  <li><strong>Trusting the network.</strong> "Internal only" endpoints without auth are how a single SSRF or compromised pod becomes a full breach (<a href="#ssrf">SSRF</a>). Every hop authenticates, as the records service does above.</li>
</ul>

<div class="callout warn"><strong>Losing a key is worse than leaking it.</strong> A leaked key can be rotated. A deleted KEK makes every record it wrapped unreadable forever, and that includes backups. Protect KMS keys against deletion (most KMSes enforce a waiting period before a key is destroyed) and test restoring a backup with the current keys.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Layer the controls so each threat meets at least two: OIDC + PKCE, short JWTs with pinned algorithms and audiences, TLS on every hop, mTLS with identity allowlists, workload identity, a secret store, and field encryption.</li>
  <li>Nothing is trusted by network position. Each call carries a user token or a workload certificate, and each service checks it.</li>
  <li>Every key and password needs an owner, a rotation runbook and a practice run. Your real revocation time is the token TTL plus the cache TTL plus the time to notice.</li>
  <li>Keep secrets unique per environment and service, out of logs, and out of git; when one leaks, rotate first and clean up after.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#oauth">OAuth</a> · <a href="#jwt-rotation">JWT &amp; Key Rotation</a> · <a href="#encryption-in-transit">Encryption in Transit</a> · <a href="#encryption-at-rest">Encryption at Rest</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#iam">IAM</a></p>
`;
