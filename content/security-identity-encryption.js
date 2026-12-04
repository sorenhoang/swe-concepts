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

