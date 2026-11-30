CONTENT["docker"] = `
<p class="tldr"><strong>TL;DR</strong>: Docker packages your program with everything it needs to run (files, libraries, config) into an <strong>image</strong>: a read-only stack of layers. A <strong>container</strong> is a running process started from that image, isolated by the Linux kernel. A <strong>registry</strong> stores and serves images. Think of a class (image), its instances (containers) and a package repository (registry). For a Go service, a good image is a few MB, runs as non-root, and shuts down cleanly on SIGTERM.</p>

<h2>The problem it solves</h2>
<p>"Works on my machine" is a packaging problem: the server has another libc, no CA bundle or a different time zone file, and servers that should be identical drift apart. An image fixes the <em>whole</em> userspace, your binary plus every file it reads, and the same digest runs on a laptop, in CI and in production. VMs can do this too, but each boots its own kernel and weighs gigabytes; a container is a fenced-off process that starts in milliseconds.</p>

<h2>How it works</h2>
<p><strong>Image, container, registry.</strong> <code>docker build</code> runs a <code>Dockerfile</code> against a <em>build context</em> (the files you send, usually <code>.</code>). Each filesystem step (<code>FROM</code>, <code>COPY</code>, <code>RUN</code>) produces a <em>layer</em>: a tar of the files it added or changed. An image is a manifest listing those layers plus a config (entrypoint, env, user), in the OCI image format that Docker, containerd, Podman and Kubernetes all read. Everything is <strong>content-addressed</strong> by sha256 digest. A <strong>tag</strong> (<code>app:1.4.2</code>) is a movable name pointing at a digest; a digest (<code>app@sha256:…</code>) always means the same bytes.</p>
<figure class="diagram">
<svg viewBox="0 0 780 340" role="img" aria-label="Dockerfile builds an image of read-only layers; the image is pushed to and pulled from a registry; docker run starts three containers, each with its own writable layer.">
  <defs><marker id="arr-dock-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="60" width="150" height="70" rx="8"/>
  <text x="95" y="88" text-anchor="middle" class="title">Dockerfile</text>
  <text x="95" y="108" text-anchor="middle" class="small">+ build context (.)</text>
  <path class="line" d="M170 95 H228" marker-end="url(#arr-dock-1)"/>
  <text x="199" y="86" text-anchor="middle" class="small">build</text>
  <rect class="box accent" x="230" y="20" width="220" height="190" rx="8"/>
  <text x="340" y="42" text-anchor="middle" class="title">image (read-only)</text>
  <rect class="box" x="250" y="56" width="180" height="26" rx="4"/><text x="340" y="73" text-anchor="middle" class="small">layer 3: /app binary (5.45 MB)</text>
  <rect class="box" x="250" y="88" width="180" height="26" rx="4"/><text x="340" y="105" text-anchor="middle" class="small">layer 2: CA certs, tzdata</text>
  <rect class="box" x="250" y="120" width="180" height="26" rx="4"/><text x="340" y="137" text-anchor="middle" class="small">layer 1: base files, passwd</text>
  <text x="340" y="170" text-anchor="middle" class="small">+ config: entrypoint, env, user</text>
  <text x="340" y="192" text-anchor="middle" class="small">id = sha256 digest of the content</text>
  <path class="line" d="M450 80 H568" marker-end="url(#arr-dock-1)"/>
  <text x="509" y="71" text-anchor="middle" class="small">push</text>
  <path class="line" d="M570 140 H452" marker-end="url(#arr-dock-1)"/>
  <text x="509" y="158" text-anchor="middle" class="small">pull</text>
  <rect class="box" x="570" y="50" width="190" height="110" rx="8"/>
  <text x="665" y="76" text-anchor="middle" class="title">registry</text>
  <text x="665" y="98" text-anchor="middle" class="small">Docker Hub, GHCR, ECR…</text>
  <text x="665" y="118" text-anchor="middle" class="small">tag app:1.4.2 → sha256:3889…</text>
  <text x="665" y="138" text-anchor="middle" class="small">(tags move, digests don't)</text>
  <path class="line" d="M340 210 V248" marker-end="url(#arr-dock-1)"/>
  <text x="352" y="234" class="small">docker run (×3)</text>
  <rect class="box ok" x="60" y="250" width="200" height="80" rx="8"/>
  <rect class="box ok" x="290" y="250" width="200" height="80" rx="8"/>
  <rect class="box ok" x="520" y="250" width="200" height="80" rx="8"/>
  <text x="160" y="274" text-anchor="middle" class="title">container 1</text>
  <text x="390" y="274" text-anchor="middle" class="title">container 2</text>
  <text x="620" y="274" text-anchor="middle" class="title">container 3</text>
  <text x="160" y="296" text-anchor="middle" class="small">own writable layer</text>
  <text x="390" y="296" text-anchor="middle" class="small">own writable layer</text>
  <text x="620" y="296" text-anchor="middle" class="small">own writable layer</text>
  <text x="160" y="314" text-anchor="middle" class="small">PID 1 = /app</text>
  <text x="390" y="314" text-anchor="middle" class="small">PID 1 = /app</text>
  <text x="620" y="314" text-anchor="middle" class="small">PID 1 = /app</text>
</svg>
<figcaption>Build once, run many. Layers are shared on disk; a container's writes vanish with it, so durable data goes to a volume or database.</figcaption>
</figure>

<p><strong>Layers and the build cache.</strong> BuildKit (the default builder since Docker Engine 23.0) reuses a step if its instruction and inputs are unchanged and the step before it was reused. Once one step misses, <em>every later step rebuilds</em>, so order the Dockerfile from rarely to often changing: for Go, copy <code>go.mod</code>/<code>go.sum</code>, download modules, then copy the source. <strong>Cache mounts</strong> (<code>RUN --mount=type=cache,target=…</code>) keep a directory between builds without storing it in the image; mount Go's module cache and build cache and only changed packages recompile.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Naive order: a code change misses at COPY . . and go build reruns in 3.3 s. Ordered: module steps stay cached and go build with cache mounts takes 0.3 s.">
  <defs><marker id="arr-dock-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="200" y="30" text-anchor="middle" class="title">naive: COPY . . first</text>
  <text x="200" y="50" text-anchor="middle" class="small">one line of main.go changed</text>
  <text x="580" y="30" text-anchor="middle" class="title">ordered: deps first, cache mounts</text>
  <text x="580" y="50" text-anchor="middle" class="small">same one-line change</text>
  <rect class="box ok" x="30" y="70" width="340" height="30" rx="6"/><text x="42" y="89" class="small">FROM golang</text><text x="358" y="89" text-anchor="end" class="small">cached</text>
  <rect class="box ok" x="30" y="110" width="340" height="30" rx="6"/><text x="42" y="129" class="small">WORKDIR /app</text><text x="358" y="129" text-anchor="end" class="small">cached</text>
  <rect class="box bad" x="30" y="150" width="340" height="30" rx="6"/><text x="42" y="169" class="small">COPY . .</text><text x="358" y="169" text-anchor="end" class="small">changed</text>
  <rect class="box bad" x="30" y="190" width="340" height="30" rx="6"/><text x="42" y="209" class="small">RUN go build -o app .</text><text x="358" y="209" text-anchor="end" class="small">rebuilt: 3.3 s</text>
  <rect class="box ok" x="410" y="70" width="340" height="30" rx="6"/><text x="422" y="89" class="small">FROM golang:1.27.4 AS build</text><text x="738" y="89" text-anchor="end" class="small">cached</text>
  <rect class="box ok" x="410" y="110" width="340" height="30" rx="6"/><text x="422" y="129" class="small">COPY go.mod go.sum* ./</text><text x="738" y="129" text-anchor="end" class="small">cached</text>
  <rect class="box ok" x="410" y="150" width="340" height="30" rx="6"/><text x="422" y="169" class="small">RUN go mod download</text><text x="738" y="169" text-anchor="end" class="small">cached</text>
  <rect class="box bad" x="410" y="190" width="340" height="30" rx="6"/><text x="422" y="209" class="small">COPY . .</text><text x="738" y="209" text-anchor="end" class="small">changed</text>
  <rect class="box accent" x="410" y="230" width="340" height="30" rx="6"/><text x="422" y="249" class="small">RUN go build (cache mounts)</text><text x="738" y="249" text-anchor="end" class="small">rebuilt: 0.3 s</text>
  <path class="line bad" d="M20 165 V225" marker-end="url(#arr-dock-2)"/>
  <path class="line bad" d="M400 205 V265" marker-end="url(#arr-dock-2)"/>
  <text x="200" y="250" text-anchor="middle" class="small">the miss at COPY invalidates everything below it;</text>
  <text x="200" y="266" text-anchor="middle" class="small">with real dependencies, all modules download again</text>
  <text x="580" y="288" text-anchor="middle" class="small">modules layer reused; compiler reuses its cache</text>
</svg>
<figcaption>Real timings from the rebuilds below: a miss at step N rebuilds N and everything after it.</figcaption>
</figure>

<p><strong>Containers vs virtual machines.</strong> A VM runs a full guest kernel on virtual hardware. A container is an ordinary Linux process fenced in by the host kernel: <strong>namespaces</strong> give it its own process ids (your app can be PID 1), network, mounts, hostname and users; <strong>cgroups</strong> cap its CPU, memory and PIDs. One kernel is shared by all containers, which makes them light and also a weaker security boundary than VMs. On macOS and Windows, Docker Desktop runs your containers inside a small Linux VM.</p>
<figure class="diagram">
<svg viewBox="0 0 780 275" role="img" aria-label="VMs each run a guest kernel on a hypervisor; containers are processes sharing one host kernel, isolated by namespaces and cgroups.">
  <defs><marker id="arr-dock-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="190" y="24" text-anchor="middle" class="title">virtual machines</text>
  <rect class="box" x="30" y="40" width="150" height="130" rx="8"/>
  <rect class="box" x="200" y="40" width="150" height="130" rx="8"/>
  <text x="105" y="66" text-anchor="middle">app + libs</text>
  <text x="275" y="66" text-anchor="middle">app + libs</text>
  <rect class="box bad" x="45" y="110" width="120" height="44" rx="6"/>
  <rect class="box bad" x="215" y="110" width="120" height="44" rx="6"/>
  <text x="105" y="128" text-anchor="middle" class="small">guest OS</text><text x="105" y="144" text-anchor="middle" class="small">+ its own kernel</text>
  <text x="275" y="128" text-anchor="middle" class="small">guest OS</text><text x="275" y="144" text-anchor="middle" class="small">+ its own kernel</text>
  <rect class="box muted" x="30" y="185" width="320" height="34" rx="6"/><text x="190" y="207" text-anchor="middle">hypervisor</text>
  <rect class="box muted" x="30" y="230" width="320" height="34" rx="6"/><text x="190" y="252" text-anchor="middle">hardware</text>
  <text x="590" y="24" text-anchor="middle" class="title">containers</text>
  <rect class="box ok" x="420" y="40" width="105" height="70" rx="8"/>
  <rect class="box ok" x="537" y="40" width="105" height="70" rx="8"/>
  <rect class="box ok" x="654" y="40" width="105" height="70" rx="8"/>
  <text x="472" y="70" text-anchor="middle">app</text><text x="472" y="90" text-anchor="middle" class="small">+ its files</text>
  <text x="589" y="70" text-anchor="middle">app</text><text x="589" y="90" text-anchor="middle" class="small">+ its files</text>
  <text x="706" y="70" text-anchor="middle">app</text><text x="706" y="90" text-anchor="middle" class="small">+ its files</text>
  <rect class="box muted" x="420" y="122" width="339" height="30" rx="6"/><text x="589" y="142" text-anchor="middle" class="small">container runtime (containerd + runc)</text>
  <rect class="box accent" x="420" y="162" width="339" height="57" rx="6"/>
  <text x="589" y="182" text-anchor="middle">one shared host Linux kernel</text>
  <text x="589" y="198" text-anchor="middle" class="small">namespaces: pid, net, mnt, uts, ipc, user</text>
  <text x="589" y="212" text-anchor="middle" class="small">cgroups: CPU, memory, pids limits</text>
  <rect class="box muted" x="420" y="230" width="339" height="34" rx="6"/><text x="589" y="252" text-anchor="middle">hardware</text>
</svg>
<figcaption>A container is not a small VM: one kernel, shared by every container on the host.</figcaption>
</figure>

<p><strong>PID 1 and stopping.</strong> <code>docker stop</code> (and Kubernetes, deleting a pod) sends <strong>SIGTERM</strong> to PID 1, waits a grace period (10 s documented default for <code>docker stop</code>, set with <code>-t</code>; 30 s <code>terminationGracePeriodSeconds</code> for a pod), then sends <strong>SIGKILL</strong>. The kernel applies no default signal actions to PID 1, so a PID 1 without a SIGTERM handler just ignores it. The entrypoint form decides who PID 1 is:</p>
<ul>
  <li><strong>Exec form</strong> <code>ENTRYPOINT ["/app"]</code>: your binary is PID 1 and gets SIGTERM.</li>
  <li><strong>Shell form</strong> <code>CMD ./app</code> runs <code>/bin/sh -c ./app</code>. In our run <code>sh</code> stayed PID 1, ignored SIGTERM and never passed it on; the app was SIGKILLed: exit 137 (128 + 9).</li>
</ul>
<figure class="diagram">
<svg viewBox="0 30 780 222" role="img" aria-label="docker stop timeline: exec form drains and exits 0 at 4.8 s; shell form ignores SIGTERM and is killed at 10 s with exit 137.">
  <defs><marker id="arr-dock-4" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M140 200 H740"/>
  <path class="line" d="M140 200 V205"/><text x="140" y="220" text-anchor="middle" class="small">0 s</text>
  <path class="line" d="M330 200 V205"/><text x="330" y="220" text-anchor="middle" class="small">4.8 s</text>
  <path class="line" d="M540 200 V205"/><text x="540" y="220" text-anchor="middle" class="small">10 s</text>
  <text x="440" y="242" text-anchor="middle" class="small">time after docker stop -t 10</text>
  <text x="20" y="64" class="title">exec form</text>
  <text x="20" y="82" class="small">/app is PID 1</text>
  <rect class="box ok" x="140" y="45" width="190" height="40" rx="6"/>
  <text x="235" y="62" text-anchor="middle" class="small">SIGTERM → stop accepting,</text>
  <text x="235" y="77" text-anchor="middle" class="small">finish in-flight request</text>
  <text x="340" y="70" class="small">exit 0, clean</text>
  <text x="20" y="144" class="title">shell form</text>
  <text x="20" y="162" class="small">sh is PID 1</text>
  <rect class="box bad" x="140" y="125" width="400" height="40" rx="6"/>
  <text x="340" y="142" text-anchor="middle" class="small">SIGTERM goes to sh, which ignores it; the app never hears it</text>
  <text x="340" y="157" text-anchor="middle" class="small">and keeps accepting new requests</text>
  <path class="line bad" d="M540 105 V123" marker-end="url(#arr-dock-4)"/>
  <text x="540" y="99" text-anchor="middle" class="small">SIGKILL</text>
  <text x="550" y="150" class="small">exit 137, no drain</text>
</svg>
<figcaption>Measured below. A request still running at 10 s would have got a reset connection.</figcaption>
</figure>
<p>Fix: exec form plus a SIGTERM handler that drains. A wrapper script must end with <code>exec /app</code>; or use <code>docker run --init</code> (tini), which forwards signals and reaps zombies.</p>

<h3>Choosing a base image</h3>
<p>A Go binary built with <code>CGO_ENABLED=0</code> is static and needs no libc. The runtime image only supplies what it <em>reads</em>: CA certificates for outbound TLS, zone data for <code>time.LoadLocation</code>, and a non-root user. Sizes from <code>docker images</code> below.</p>
<table>
  <tr><th>Runtime base</th><th>Our image (disk)</th><th>Shell / package manager</th><th>libc</th><th>CA certs, tzdata, non-root user</th><th>Attack surface</th></tr>
  <tr><td><strong><code>golang</code></strong> (single stage)</td><td>1.43 GB</td><td>bash, apt, the whole Go toolchain</td><td>glibc</td><td>yes, but runs as root by default</td><td>largest: a full OS and a compiler</td></tr>
  <tr><td><strong><code>alpine</code></strong></td><td>24.6 MB</td><td>busybox sh, apk</td><td>musl (matters only for cgo binaries)</td><td>add with <code>apk add ca-certificates tzdata</code>; set <code>USER</code></td><td>small; a shell helps you and attackers</td></tr>
  <tr><td><strong>distroless <code>static</code></strong></td><td>14.4 MB</td><td>none</td><td>none</td><td>included; <code>:nonroot</code> tag runs as uid 65532</td><td>very small: a few files, no shell</td></tr>
  <tr><td><strong><code>scratch</code></strong></td><td>10.4 MB</td><td>none (empty image)</td><td>none</td><td>copy them in yourself; <code>USER 65532</code> by number</td><td>smallest: only what you copy</td></tr>
</table>
<p>Distroless is a good default: nearly <code>scratch</code>-sized, with certs, tzdata and a non-root user in place. Need a shell? Use <code>alpine</code>, or <code>kubectl debug</code> to attach a debug container. Go can also embed zone data (<code>import _ "time/tzdata"</code>, about 450 KB).</p>

<h2>Example</h2>
<p>A small Go service with a slow <code>/work</code> endpoint, so a request can be in flight during shutdown. <code>signal.NotifyContext</code> turns SIGTERM into a cancelled context; <code>http.Server.Shutdown</code> closes the listener and waits for active requests. The 8 s drain is shorter than the 10 s grace period. (An <code>Example</code> test in the repo cancels the context mid-request and pins the 200 response and the log lines.)</p>
<pre><code>func main() {
	// Docker and Kubernetes stop a container with SIGTERM; Ctrl-C sends SIGINT.
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
	defer stop()

	ln, err := net.Listen("tcp", ":8080")
	if err != nil {
		log.Fatal(err)
	}
	// Drain for less than the stop grace period (docker stop: 10 s by default).
	logger := log.New(os.Stdout, "", log.Ltime)
	logger.Printf("pid %d listening on %s", os.Getpid(), ln.Addr())
	if err := serve(ctx, ln, 8*time.Second, logger); err != nil {
		logger.Printf("shutdown: %v", err)
		os.Exit(1)
	}
}

func serve(ctx context.Context, ln net.Listener, drain time.Duration, logger *log.Logger) error {
	mux := http.NewServeMux() // GET /healthz, GET /work?ms=N (sleeps N ms)
	// … handlers not shown
	srv := &amp;http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}

	errc := make(chan error, 1)
	go func() { errc &lt;- srv.Serve(ln) }()

	select {
	case err := &lt;-errc:
		return err // the listener failed; nothing to drain
	case &lt;-ctx.Done():
	}
	logger.Printf("signal received: draining in-flight requests (max %s)", drain)
	sctx, cancel := context.WithTimeout(context.Background(), drain)
	defer cancel()
	// Shutdown closes the listener, then waits for active requests to finish.
	if err := srv.Shutdown(sctx); err != nil {
		srv.Close() // drain timed out: cut the remaining connections
		return err
	}
	if err := &lt;-errc; !errors.Is(err, http.ErrServerClosed) {
		return err
	}
	logger.Printf("drained, exiting cleanly")
	return nil
}</code></pre>
<p><strong>The naive Dockerfile</strong>: a single stage, the <code>latest</code> tag, everything copied first, running as root, shell form:</p>
<pre><code>FROM golang:latest
WORKDIR /app
COPY . .
RUN go build -o app .
EXPOSE 8080
CMD ./app</code></pre>
<p><strong>The production Dockerfile</strong>: a build stage plus three runtime options (<code>--target</code>; the last stage is the default), base pinned by digest, cache mounts, exec form.</p>
<pre><code># syntax=docker/dockerfile:1

# ---- build stage: full Go toolchain, never shipped ----
FROM golang:1.27.4 AS build
WORKDIR /src
# Dependencies change rarely: copy only the module files first, so this layer
# stays cached until go.mod/go.sum change. (go.sum* : this demo has no deps yet.)
COPY go.mod go.sum* ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
# Source changes often: copy it last.
COPY . .
RUN --mount=type=cache,target=/go/pkg/mod &#92;
    --mount=type=cache,target=/root/.cache/go-build &#92;
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/app .

# ---- runtime option 1: alpine (has a shell and apk; musl libc) ----
FROM alpine:3.23 AS run-alpine
RUN apk add --no-cache ca-certificates tzdata
COPY --from=build /out/app /app
USER 65532:65532
ENTRYPOINT ["/app"]

# ---- runtime option 2: scratch (empty; bring your own CA certs and tzdata) ----
FROM scratch AS run-scratch
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=build /usr/share/zoneinfo /usr/share/zoneinfo
COPY --from=build /out/app /app
USER 65532:65532
ENTRYPOINT ["/app"]

# ---- runtime option 3 (default, last stage): distroless static, pinned by digest ----
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87…da279b5 AS run-distroless
COPY --from=build /out/app /app
EXPOSE 8080
ENTRYPOINT ["/app"]</code></pre>
<pre><code># Keep the build context small and secrets out of it.
.git
*.md
*.png
Dockerfile*
.env
*.pem
bin/
tmp/</code></pre>
<p>Build each with <code>docker build --target run-distroless -t swe-A/app:distroless .</code> (and so on):</p>
<pre><code>$ docker images --filter label=swe-concepts=A        (laptop run, arm64)
IMAGE                  ID             DISK USAGE   CONTENT SIZE
swe-A/app:alpine       1d8306dab4cc       24.6MB         6.91MB
swe-A/app:distroless   97d7987cbd8c       14.4MB         3.17MB
swe-A/app:naive        0729a380e49b       1.43GB          335MB
swe-A/app:scratch      dd1bf9c48127       10.4MB         2.62MB</code></pre>
<p><em>Disk usage</em> is the unpacked size; <em>content size</em> is the compressed bytes a node pulls. <code>docker history</code> explains the 1.43 GB: Debian packages, the Go toolchain (290 MB) and a 101 MB <code>go build</code> layer holding the binary plus the compiler's cache. The <code>scratch</code> image is the 5.45 MB binary plus 2.3 MB of certs and zone files.</p>
<p><strong>Rebuild after a code-only change</strong>: one line appended to <code>main.go</code>:</p>
<pre><code># one line appended to main.go, then rebuild (laptop run, trimmed)
$ docker build --progress=plain -f Dockerfile.naive -t swe-A/app:naive .
#7 [3/4] COPY . .                    DONE 0.0s
#8 [4/4] RUN go build -o app .       DONE 3.3s     &lt;- compiles everything again

$ docker build --progress=plain -t swe-A/app:distroless .
#11 [build 3/6] COPY go.mod go.sum* ./                          CACHED
#12 [build 4/6] RUN --mount=type=cache,… go mod download        CACHED
#13 [build 5/6] COPY . .                                        DONE 0.0s
#14 [build 6/6] RUN --mount=type=cache,… go build …             DONE 0.3s</code></pre>
<p>With no dependencies the naive build only loses 3 s; with a real module graph it also re-downloads every module on every commit.</p>
<p><strong>Stopping with a request in flight.</strong> Start each container, send <code>GET /work?ms=5000</code>, run <code>docker stop</code> 0.5 s later:</p>
<pre><code># a 5-second request is in flight when docker stop runs (laptop run)

## exec form, distroless image: the app is PID 1 and gets SIGTERM
$ time docker stop -t 10 swe-A-good
curl: done after 5000ms
real 4.83
$ docker inspect -f '{{.State.ExitCode}}' swe-A-good
0
$ docker logs swe-A-good
11:13:59 pid 1 listening on [::]:8080
11:14:01 signal received: draining in-flight requests (max 8s)
11:14:06 drained, exiting cleanly

## shell form (CMD ./app), naive image
$ docker exec swe-A-shellform ps -o pid,args
    PID COMMAND
      1 /bin/sh -c ./app
      7 ./app
     15 ps -o pid,args
$ time docker stop -t 10 swe-A-shellform
curl: done after 5000ms
real 10.17
$ docker inspect -f '{{.State.ExitCode}}' swe-A-shellform
137
$ docker logs swe-A-shellform
11:14:06 pid 7 listening on [::]:8080</code></pre>
<p><strong>Real-world scenario (hypothetical).</strong> A team ships the naive image to Kubernetes: 1.4 GB, root, <code>CMD ./server</code>. Every old pod in a rollout waits the full 30 s grace period, then SIGKILL: each wave is 30 s slower and every request still open at the kill gets a reset, so errors spike on each deploy. New nodes spend about a minute pulling the image. Exec form, a SIGTERM drain and distroless make pods exit in about a second and the pull a 3 MB download.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Deploying <code>:latest</code> (or any reused tag).</strong> Two nodes can run different code under one name, and "roll back to latest" means nothing. Tag by version or git SHA, deploy by digest, pin base images.</li>
  <li><strong>Secrets in layers or build args.</strong> <code>COPY .env</code> then <code>RUN rm .env</code> still ships the file in the earlier layer; <code>ARG</code>/<code>ENV</code> values show in <code>docker history</code>. Use <code>RUN --mount=type=secret</code> and inject runtime secrets from the platform (<a href="#secrets-management">secrets management</a>).</li>
  <li><strong>Running as root.</strong> Without <code>USER</code> the process is uid 0, making an escape or a mounted host path far more dangerous. Use a numeric non-root <code>USER</code> (<code>runAsNonRoot</code> can only verify numeric uids).</li>
  <li><strong><code>COPY . .</code> first, no <code>.dockerignore</code>.</strong> Every commit re-downloads modules and recompiles everything (<a href="#build-caching">build caching</a>), and <code>.git</code>, test data and local <code>.env</code> files are sent to the builder and can land in a layer.</li>
  <li><strong>Shell-form entrypoint or no SIGTERM handler.</strong> Every stop waits the full grace period and ends in SIGKILL. Use exec form, drain for less than the grace period, and in Kubernetes fail readiness first (<a href="#liveness-readiness-probes">probes</a>); Kubernetes ignores the Dockerfile <code>HEALTHCHECK</code> (<a href="#health-checks">health checks</a>).</li>
  <li><strong>Ignoring the memory limit.</strong> Cross the cgroup limit and the kernel OOM-kills the process (exit 137 again). Since Go 1.25 <code>GOMAXPROCS</code> follows the cgroup CPU limit, but the runtime does not read the memory limit: set <code>GOMEMLIMIT</code> a bit below it, e.g. <code>460MiB</code> for 512 MiB (<a href="#garbage-collection">garbage collection</a>).</li>
</ul>
<div class="callout warn"><strong>Exit code 137 means SIGKILL</strong>, not "crashed". It is either the end of an ignored grace period (check PID 1 and your signal handling) or the OOM killer (check <code>docker inspect</code> <code>OOMKilled</code> or the pod's last state).</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Image = immutable, content-addressed layers; container = a fenced Linux process (namespaces + cgroups) plus a writable layer. Tags move, digests don't.</li>
  <li>Order the Dockerfile from rarely to often changing, and use cache mounts: 0.3 s instead of 3.3 s here.</li>
  <li>For Go: multi-stage, <code>CGO_ENABLED=0</code>, distroless or scratch, non-root <code>USER</code>: 14 MB instead of 1.43 GB.</li>
  <li>Exec-form <code>ENTRYPOINT</code> plus a SIGTERM drain shorter than the grace period: exit 0 in 4.8 s instead of SIGKILL after 10 s.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#kubernetes">Kubernetes</a> · <a href="#build-caching">Build Caching</a> · <a href="#health-checks">Health Checks</a> · <a href="#garbage-collection">Garbage Collection</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#ci-cd">CI/CD</a></p>
`;
CONTENT["kubernetes"] = `
<p class="tldr"><strong>TL;DR</strong>: Kubernetes runs containers across a fleet of machines. You write down what you want (3 replicas of image v2, 64 MiB each, reachable as <code>web</code>), and controllers keep comparing it with reality and fixing the difference. A thermostat for your deployment, not a script.</p>

<h2>The problem it solves</h2>
<p>A <a href="#docker">Docker</a> image makes one process portable. Production needs more: place it on a machine with room, restart it when it crashes, replace it when the machine dies, run 4 copies then 12, roll out versions without downtime, give the copies one stable address, hand them config.</p>
<p>Scripts and SSH work for 3 machines. At 50 machines and 200 services, nobody knows what runs where, and a dead machine is a 3 a.m. page. Kubernetes turns all of that into one API with one model: <strong>declare desired state, let controllers converge to it</strong>.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 380" role="img" aria-label="Kubernetes architecture: kubectl talks to the API server; scheduler, controller manager and etcd sit behind it; kubelets on two nodes watch it and run pods.">
  <defs><marker id="arr-k8s-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="300" y="12" width="240" height="40" rx="8"/><text x="420" y="37" text-anchor="middle">kubectl apply / CI / Argo CD</text>
  <rect class="box muted" x="30" y="66" width="720" height="134" rx="10"/>
  <text x="740" y="86" text-anchor="end" class="title">control plane</text>
  <rect class="box" x="50" y="84" width="220" height="44" rx="6"/><text x="160" y="102" text-anchor="middle">kube-scheduler</text><text x="160" y="119" text-anchor="middle" class="small">picks a node for each new pod</text>
  <rect class="box" x="50" y="142" width="220" height="50" rx="6"/><text x="160" y="161" text-anchor="middle">kube-controller-manager</text><text x="160" y="179" text-anchor="middle" class="small">Deployment, ReplicaSet, Job … loops</text>
  <rect class="box accent" x="330" y="104" width="180" height="62" rx="8"/><text x="420" y="129" text-anchor="middle" class="title">kube-apiserver</text><text x="420" y="148" text-anchor="middle" class="small">auth · validate · store · watch</text>
  <rect class="box" x="570" y="110" width="160" height="50" rx="6"/><text x="650" y="131" text-anchor="middle">etcd</text><text x="650" y="148" text-anchor="middle" class="small">the only database</text>
  <path class="line" d="M420 52 V102" marker-end="url(#arr-k8s-1)"/>
  <path class="line" d="M510 135 H568" marker-end="url(#arr-k8s-1)"/>
  <path class="line" d="M270 106 L328 122" marker-start="url(#arr-k8s-1)" marker-end="url(#arr-k8s-1)"/>
  <path class="line" d="M270 167 L328 150" marker-start="url(#arr-k8s-1)" marker-end="url(#arr-k8s-1)"/>
  <path class="line dashed" d="M420 166 V222 H200 V238" marker-end="url(#arr-k8s-1)"/>
  <path class="line dashed" d="M420 222 H580 V238" marker-end="url(#arr-k8s-1)"/>
  <text x="300" y="216" text-anchor="middle" class="small">watch: pods bound to my node</text>
  <text x="510" y="216" text-anchor="middle" class="small">report pod status</text>
  <rect class="box muted" x="30" y="240" width="340" height="120" rx="10"/>
  <text x="44" y="260" class="title">node 1</text>
  <rect class="box" x="44" y="272" width="150" height="40" rx="6"/><text x="119" y="289" text-anchor="middle">kubelet</text><text x="119" y="304" text-anchor="middle" class="small">runs pods via the CRI</text>
  <rect class="box" x="208" y="272" width="148" height="40" rx="6"/><text x="282" y="289" text-anchor="middle">kube-proxy</text><text x="282" y="304" text-anchor="middle" class="small">Service → pod rules</text>
  <rect class="box ok" x="44" y="322" width="96" height="28" rx="6"/><text x="92" y="340" text-anchor="middle" class="small">pod</text>
  <rect class="box ok" x="150" y="322" width="96" height="28" rx="6"/><text x="198" y="340" text-anchor="middle" class="small">pod</text>
  <rect class="box ok" x="256" y="322" width="96" height="28" rx="6"/><text x="304" y="340" text-anchor="middle" class="small">pod</text>

  <rect class="box muted" x="410" y="240" width="340" height="120" rx="10"/>
  <text x="424" y="260" class="title">node 2</text>
  <rect class="box" x="424" y="272" width="150" height="40" rx="6"/><text x="499" y="289" text-anchor="middle">kubelet</text><text x="499" y="304" text-anchor="middle" class="small">runs pods via the CRI</text>
  <rect class="box" x="588" y="272" width="148" height="40" rx="6"/><text x="662" y="289" text-anchor="middle">kube-proxy</text><text x="662" y="304" text-anchor="middle" class="small">Service → pod rules</text>
  <rect class="box ok" x="424" y="322" width="96" height="28" rx="6"/><text x="472" y="340" text-anchor="middle" class="small">pod</text>
  <rect class="box ok" x="530" y="322" width="96" height="28" rx="6"/><text x="578" y="340" text-anchor="middle" class="small">pod</text>

  <text x="390" y="376" text-anchor="middle" class="small">Components only talk to the API server; only the API server talks to etcd.</text>
</svg>
<figcaption>The control plane stores and decides; nodes run the containers. Managed services (EKS, GKE, AKS) run the control plane for you.</figcaption>
</figure>
<p><strong>kube-apiserver</strong> authenticates, validates, stores objects in <strong>etcd</strong> (a Raft-replicated key-value store, see <a href="#leader-election">leader election</a>; back it up) and lets clients <em>watch</em> for changes. The <strong>scheduler</strong> picks a node where a new pod's <em>requests</em> fit and writes <code>nodeName</code>. The <strong>controller manager</strong> runs the built-in loops (Deployment, ReplicaSet, Job, EndpointSlice …). On each node the <strong>kubelet</strong> starts containers through the runtime (containerd, CRI-O), runs probes and reports status, and <strong>kube-proxy</strong> turns Services into packet-rewrite rules (iptables, or nftables, GA since 1.33; some network plugins such as Cilium replace it with eBPF).</p>
<p>On <code>kubectl apply</code> of a Deployment: the API server stores it; the Deployment controller creates a ReplicaSet; the ReplicaSet controller creates 2 pods; the scheduler binds each to a node; that node's kubelet starts the containers and marks the pod Ready once its readiness probe passes; the EndpointSlice controller puts the pod's IP behind the Service. No component called another: each reacted to a change it watched.</p>

<h3>Desired state and the reconciliation loop</h3>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Reconciliation loop: desired, actual, diff, act. A Deployment owns a ReplicaSet that replaces a deleted pod.">
  <defs><marker id="arr-k8s-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="30" y="40" width="180" height="60" rx="8"/><text x="120" y="64" text-anchor="middle" class="title">1. desired</text><text x="120" y="84" text-anchor="middle" class="small">spec: replicas 3</text>
  <rect class="box" x="250" y="40" width="180" height="60" rx="8"/><text x="340" y="64" text-anchor="middle" class="title">2. actual</text><text x="340" y="84" text-anchor="middle" class="small">2 pods match the selector</text>
  <rect class="box bad" x="250" y="180" width="180" height="60" rx="8"/><text x="340" y="204" text-anchor="middle" class="title">3. diff</text><text x="340" y="224" text-anchor="middle" class="small">want 3, have 2</text>
  <rect class="box ok" x="30" y="180" width="180" height="60" rx="8"/><text x="120" y="204" text-anchor="middle" class="title">4. act</text><text x="120" y="224" text-anchor="middle" class="small">create 1 pod via the API</text>
  <path class="line" d="M210 70 H248" marker-end="url(#arr-k8s-2)"/>
  <path class="line" d="M340 100 V178" marker-end="url(#arr-k8s-2)"/>
  <path class="line" d="M250 210 H212" marker-end="url(#arr-k8s-2)"/>
  <path class="line" d="M120 180 V102" marker-end="url(#arr-k8s-2)"/>
  <text x="230" y="136" text-anchor="middle" class="small">repeat on every</text><text x="230" y="151" text-anchor="middle" class="small">watch event + resync</text>
  <path class="line dashed" d="M455 20 V280" style="stroke: var(--line)"/>
  <rect class="box accent" x="490" y="20" width="250" height="44" rx="8"/><text x="615" y="39" text-anchor="middle" class="title">Deployment web</text><text x="615" y="55" text-anchor="middle" class="small">replicas: 3 · pod template v2</text>
  <rect class="box" x="490" y="96" width="250" height="44" rx="8"/><text x="615" y="115" text-anchor="middle">ReplicaSet web-76857d66fc</text><text x="615" y="131" text-anchor="middle" class="small">one per template version</text>
  <path class="line" d="M615 64 V94" marker-end="url(#arr-k8s-2)"/>
  <path class="line" d="M530 140 V170" marker-end="url(#arr-k8s-2)"/><path class="line" d="M615 140 V170" marker-end="url(#arr-k8s-2)"/><path class="line" d="M700 140 V170" marker-end="url(#arr-k8s-2)"/>
  <rect class="box ok" x="495" y="172" width="70" height="40" rx="6"/><text x="530" y="197" text-anchor="middle" class="small">pod</text>
  <rect class="box bad" x="580" y="172" width="70" height="40" rx="6"/><text x="615" y="197" text-anchor="middle" class="small">deleted</text>
  <rect class="box ok" x="665" y="172" width="70" height="40" rx="6"/><text x="700" y="197" text-anchor="middle" class="small">pod</text>
  <rect class="box ok" x="580" y="238" width="70" height="32" rx="6"/><text x="615" y="259" text-anchor="middle" class="small">new pod</text>
  <path class="line ok dashed" d="M615 212 V236" marker-end="url(#arr-k8s-2)"/>
  <text x="615" y="292" text-anchor="middle" class="small">ReplicaSet controller: 2 ≠ 3 → create one</text>
</svg>
<figcaption>Every controller runs the same loop. You change the spec; controllers move the world toward it, and keep moving it back when something breaks.</figcaption>
</figure>
<p>Every object has a <code>spec</code> (what you want) and a <code>status</code> (what is, written by controllers). Controllers are level-based: they act on the current difference, not on which event happened. So a lost event is harmless, and one loop handles "scaled to 3", "node died" and "pod deleted".</p>
<p>Objects are linked by <strong>labels and selectors</strong>, not by names. The ReplicaSet owns pods whose labels match <code>app=web</code>; the Service sends traffic to Ready pods with <code>app=web</code>. A typo in a label means a Service with no endpoints and no error message.</p>

<h3>Core objects</h3>
<table>
  <tr><th>Object</th><th>What it is</th><th>Use it for</th></tr>
  <tr><td><strong>Pod</strong></td><td>One or more containers sharing a network namespace (one IP) and volumes; the unit of scheduling</td><td>Almost never created directly: a controller creates them</td></tr>
  <tr><td><strong>ReplicaSet</strong></td><td>Keeps N pods matching a selector running</td><td>Managed by a Deployment; one per pod-template version</td></tr>
  <tr><td><strong>Deployment</strong></td><td>Manages ReplicaSets for rolling updates and rollbacks of stateless pods</td><td>Web services, APIs, workers (<a href="#rolling-deployments">rolling deployments</a>)</td></tr>
  <tr><td><strong>StatefulSet / DaemonSet</strong></td><td>Stable names and per-pod volumes / one pod per node</td><td>Databases, brokers / log and metrics agents</td></tr>
  <tr><td><strong>Job / CronJob</strong></td><td>Run pods to completion, with retries / on a schedule</td><td>Migrations, batch work (<a href="#cron-jobs">cron jobs</a>)</td></tr>
  <tr><td><strong>Service</strong></td><td>Stable virtual IP and DNS name in front of a set of pods</td><td>In-cluster calls (<a href="#service-discovery">service discovery</a>)</td></tr>
  <tr><td><strong>Ingress / Gateway API</strong></td><td>HTTP routing from outside to Services. The Ingress API is frozen; Gateway API (GA since v1.0, 2023) is its successor</td><td>Host and path routing, TLS (<a href="#reverse-proxies">reverse proxies</a>)</td></tr>
  <tr><td><strong>ConfigMap / Secret</strong></td><td>Key-value config injected as env vars or files. Secret values are only base64-encoded</td><td>Config; credentials (<a href="#secrets-management">secrets management</a>)</td></tr>
  <tr><td><strong>Namespace</strong></td><td>A name scope for objects, with its own quotas and access rules</td><td>Teams, apps, environments in one cluster. Not a security boundary on its own</td></tr>
</table>
<p><strong>Service types.</strong> <code>ClusterIP</code> (default): in-cluster only. <code>NodePort</code>: plus a port (30000–32767) on every node. <code>LoadBalancer</code>: plus a cloud load balancer (<a href="#load-balancing">load balancing</a>). <code>ExternalName</code>: a DNS CNAME. <em>Headless</em> (<code>clusterIP: None</code>): DNS returns the pod IPs.</p>

<h3>How a request reaches a pod</h3>
<figure class="diagram">
<svg viewBox="0 0 780 310" role="img" aria-label="Request path: DNS gives the ClusterIP; node rules rewrite it to one Ready pod IP from the EndpointSlice.">
  <defs><marker id="arr-k8s-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="20" width="150" height="50" rx="8"/><text x="95" y="41" text-anchor="middle">CoreDNS</text><text x="95" y="59" text-anchor="middle" class="small">→ 10.96.19.192</text>
  <rect class="box" x="20" y="130" width="150" height="60" rx="8"/><text x="95" y="155" text-anchor="middle" class="title">client pod</text><text x="95" y="174" text-anchor="middle" class="small">GET http://web.shop</text>
  <path class="line dashed" d="M95 128 V72" marker-end="url(#arr-k8s-3)"/><text x="103" y="104" class="small">1. DNS</text>
  <rect class="box accent" x="210" y="130" width="170" height="60" rx="8"/><text x="295" y="152" text-anchor="middle" class="title">Service web</text><text x="295" y="170" text-anchor="middle" class="small">ClusterIP 10.96.19.192:80</text><text x="295" y="210" text-anchor="middle" class="small">virtual IP: nothing listens</text>
  <path class="line" d="M170 160 H208" marker-end="url(#arr-k8s-3)"/><text x="190" y="150" text-anchor="middle" class="small">2. TCP</text>
  <rect class="box" x="420" y="130" width="160" height="60" rx="8"/><text x="500" y="152" text-anchor="middle">node rules</text><text x="500" y="170" text-anchor="middle" class="small">iptables / nftables DNAT</text>
  <path class="line" d="M380 160 H418" marker-end="url(#arr-k8s-3)"/>
  <rect class="box ok" x="620" y="50" width="140" height="40" rx="6"/><text x="690" y="75" text-anchor="middle" class="small">10.244.0.5:8080</text>
  <rect class="box ok" x="620" y="140" width="140" height="40" rx="6"/><text x="690" y="165" text-anchor="middle" class="small">10.244.0.6:8080</text>
  <rect class="box bad" x="620" y="230" width="140" height="40" rx="6"/><text x="690" y="248" text-anchor="middle" class="small">10.244.0.9 (not Ready)</text><text x="690" y="262" text-anchor="middle" class="small">left out</text>
  <path class="line" d="M580 150 L618 72" marker-end="url(#arr-k8s-3)"/>
  <path class="line" d="M580 160 H618" marker-end="url(#arr-k8s-3)"/>
  <text x="588" y="112" text-anchor="end" class="small">3. pick one</text>
  <rect class="box" x="420" y="240" width="160" height="50" rx="8"/><text x="500" y="261" text-anchor="middle">EndpointSlice</text><text x="500" y="278" text-anchor="middle" class="small">Ready pods, app=web</text>
  <path class="line dashed" d="M500 238 V192" marker-end="url(#arr-k8s-3)"/><text x="508" y="222" class="small">kube-proxy watches</text>
</svg>
<figcaption>The Service is a stable name and IP; the EndpointSlice is the changing list of Ready pods behind it. Readiness decides who gets traffic.</figcaption>
</figure>
<p>No process listens on the ClusterIP. kube-proxy programs rules on every node that rewrite packets for <code>10.96.19.192:80</code> to one pod's <code>IP:8080</code>, chosen per connection. Two consequences: long-lived connections (gRPC, HTTP/2) stick to one pod and don't rebalance when you scale out (use client-side balancing over a headless Service, or a max connection age); and a pod that is not Ready is removed from the slice, which is why readiness matters (<a href="#liveness-readiness-probes">liveness &amp; readiness probes</a>).</p>

<h3>Requests, limits and QoS</h3>
<ul>
  <li><strong>Requests</strong> are a reservation. The scheduler only places a pod where the sum of requests fits. CPU requests also set the pod's share when the node is busy. HPA utilization is a percentage of the request (<a href="#autoscaling">autoscaling</a>).</li>
  <li><strong>Limits</strong> are enforced by the kernel through cgroups. Over the CPU limit, the container is <em>throttled</em> (slower, not killed). Over the memory limit, the kernel OOM-kills it: <code>OOMKilled</code>, exit code 137 (128 + SIGKILL's 9). If you set only a limit, the request defaults to it.</li>
</ul>
<p><strong>QoS classes</strong> decide who is evicted first when a node runs short of memory: <strong>BestEffort</strong> (no requests or limits) first, then <strong>Burstable</strong> (some set, roughly by how far over its requests), and <strong>Guaranteed</strong> (every container's CPU and memory requests equal its limits) last.</p>
<p>For Go, set <code>GOMEMLIMIT</code> a bit below the memory limit (around 90%) so the GC works harder before the kernel kills the process (<a href="#garbage-collection">garbage collection</a>).</p>

<h2>Example</h2>
<p>A small Go service in the style of the <a href="#docker">Docker</a> page: it answers with its pod name and version, and drains on SIGTERM, which the kubelet sends when a pod is deleted. Not shown: an optional <code>ALLOC_MB</code> env var that allocates memory at startup, used for the OOM demo.</p>
<pre><code>func main() {
	…
	host, _ := os.Hostname() // the pod name
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "ok")
	})
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "hello from %s (version %s)&#92;n", host, version)
	})
	srv := &amp;http.Server{Addr: ":8080", Handler: mux}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
	defer stop()
	go func() {
		if err := srv.ListenAndServe(); err != http.ErrServerClosed {
			log.Fatal(err)
		}
	}()
	log.Printf("listening on :8080 version=%s", version)

	&lt;-ctx.Done() // kubelet sends SIGTERM when the pod is deleted
	log.Print("SIGTERM: draining")
	shutdown, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdown); err != nil {
		log.Print(err)
	}
	log.Print("bye")
}</code></pre>
<p>It's built into a distroless image twice, as <code>swe-b/app:v1</code> and <code>v2</code> (<code>-ldflags "-X main.version=…"</code>), and loaded into a local kind cluster (Kubernetes 1.37 in Docker). The manifest: a namespace, a Deployment and a Service.</p>
<pre><code>apiVersion: v1
kind: Namespace
metadata:
  name: shop
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: shop
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web            # must match the pod template labels
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: web
          image: swe-b/app:v1   # pinned tag, never :latest
          ports:
            - containerPort: 8080
          resources:
            requests:            # what the scheduler reserves
              cpu: 50m
              memory: 32Mi
            limits:              # what the kernel enforces
              memory: 64Mi
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: web
  namespace: shop
spec:
  selector:
    app: web               # traffic goes to Ready pods with this label
  ports:
    - port: 80
      targetPort: 8080</code></pre>
<p>All outputs below are from one real laptop run (ids, IPs and ages will differ).</p>
<p><strong>1. Apply, and look at the chain</strong> Deployment → ReplicaSet → pods, plus the Service and its EndpointSlice:</p>
<pre><code>$ kind load docker-image swe-b/app:v1 swe-b/app:v2 --name swe-b
$ kubectl apply -f app.yaml
namespace/shop created
deployment.apps/web created
service/web created
$ kubectl -n shop get deploy,rs,pods,svc      (columns trimmed)
NAME                  READY   UP-TO-DATE   AVAILABLE   IMAGES
deployment.apps/web   2/2     2            2           swe-b/app:v1

NAME                             DESIRED   CURRENT   READY
replicaset.apps/web-79758d8f8b   2         2         2

NAME                       READY   STATUS    RESTARTS   IP
pod/web-79758d8f8b-9gflj   1/1     Running   0          10.244.0.6
pod/web-79758d8f8b-tmpqm   1/1     Running   0          10.244.0.5

NAME          TYPE        CLUSTER-IP     PORT(S)   SELECTOR
service/web   ClusterIP   10.96.19.192   80/TCP    app=web
$ kubectl -n shop get endpointslices
NAME        ADDRESSTYPE   PORTS   ENDPOINTS               AGE
web-x4whp   IPv4          8080    10.244.0.6,10.244.0.5   7s</code></pre>
<p><strong>2. Self-healing and scaling.</strong> Delete a pod: the ReplicaSet sees 1 of 2 and creates a new one (4 s old). Then change the desired count:</p>
<pre><code>$ kubectl -n shop delete pod/web-79758d8f8b-9gflj
pod "web-79758d8f8b-9gflj" deleted from shop namespace
$ kubectl -n shop get pods
NAME                   READY   STATUS    RESTARTS   AGE
web-79758d8f8b-tmpqm   1/1     Running   0          11s
web-79758d8f8b-wmz7z   1/1     Running   0          4s
$ kubectl -n shop scale deploy/web --replicas=4
deployment.apps/web scaled
$ kubectl -n shop get deploy web
NAME   READY   UP-TO-DATE   AVAILABLE   AGE
web    4/4     4            4           12s</code></pre>
<p><strong>3. Rolling update to v2.</strong> A new pod template means a new ReplicaSet. The Deployment scales it up and the old one down within <code>maxSurge</code>/<code>maxUnavailable</code> (both default to 25%: with 4 replicas, at most 5 pods and at least 3 available). The old ReplicaSet stays at 0 for <code>kubectl rollout undo</code> (<a href="#rollbacks">rollbacks</a>).</p>
<pre><code>$ kubectl -n shop set image deploy/web web=swe-b/app:v2
deployment.apps/web image updated
$ kubectl -n shop rollout status deploy/web     # repeated lines removed
Waiting for deployment "web" rollout to finish: 2 out of 4 new replicas have been updated...
Waiting for deployment "web" rollout to finish: 3 out of 4 new replicas have been updated...
Waiting for deployment "web" rollout to finish: 1 old replicas are pending termination...
Waiting for deployment "web" rollout to finish: 3 of 4 updated replicas are available...
deployment "web" successfully rolled out
$ kubectl -n shop get rs
NAME             DESIRED   CURRENT   READY   AGE
web-76857d66fc   4         4         4       1s
web-79758d8f8b   0         0         0       18s</code></pre>
<p><strong>4. Calling the Service by DNS name</strong> from another pod. Each <code>wget</code> is a new connection, so it lands on a pod chosen by the node's rules: here 4 of 6 hit the same pod, because the choice is random per connection, not round-robin.</p>
<pre><code>$ kubectl -n shop run client --rm -i --restart=Never --image=busybox:1.37 &#92;
    -- sh -c 'for i in 1 2 3 4 5 6; do wget -qO- http://web.shop.svc.cluster.local; done'
hello from web-76857d66fc-x5sqr (version v2)
hello from web-76857d66fc-6j77m (version v2)
hello from web-76857d66fc-x5sqr (version v2)
hello from web-76857d66fc-x5sqr (version v2)
hello from web-76857d66fc-wvmtb (version v2)
hello from web-76857d66fc-x5sqr (version v2)</code></pre>
<p><strong>5. Graceful shutdown.</strong> On delete, the pod is removed from the endpoints and the kubelet sends SIGTERM; the process has <code>terminationGracePeriodSeconds</code> (default 30 s) before SIGKILL:</p>
<pre><code>$ kubectl -n shop logs -f &lt;pod&gt; &amp;  kubectl -n shop delete &lt;pod&gt;
2026/11/30 11:12:02 listening on :8080 version=v2
2026/11/30 11:16:42 SIGTERM: draining
2026/11/30 11:16:42 bye</code></pre>
<p>Endpoint removal and SIGTERM happen in parallel, so requests can still arrive after SIGTERM. A short <code>preStop</code> sleep lets every node's rules catch up first.</p>
<p><strong>6. OOMKilled.</strong> A bare pod with the same image, <code>ALLOC_MB=100</code> and only <code>limits.memory: 32Mi</code>:</p>
<pre><code>$ kubectl -n shop get pod hungry
NAME     READY   STATUS      RESTARTS      AGE
hungry   0/1     OOMKilled   2 (24s ago)   25s
$ kubectl -n shop describe pod hungry
…
    State:          Terminated
      Reason:       OOMKilled
      Exit Code:    137
…
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
…
    Restart Count:  2
    Limits:
      memory:  32Mi
    Requests:
      memory:  32Mi
…
QoS Class:                   Burstable
…
$ kubectl -n shop get pod hungry -o jsonpath='{.status.containerStatuses[0].state}'   # a minute later
{"waiting":{"message":"back-off 2m40s restarting failed container=app pod=hungry_shop(…)","reason":"CrashLoopBackOff"}}</code></pre>
<p>Exit code 137, reason <code>OOMKilled</code>: the kernel killed it, so the app logged nothing. The request was copied from the limit, yet QoS is <strong>Burstable</strong>, because no CPU was set. The kubelet restarts it with exponential back-off (10 s, 20 s, 40 s …, capped at 5 minutes, reset after 10 minutes of clean running); "2m40s" is the fifth delay, 10 s × 2⁴. That waiting state is <code>CrashLoopBackOff</code>: a symptom. The cause is in <code>Last State</code> and <code>kubectl logs --previous</code>.</p>
<p><strong>7. Secrets are base64, not encryption:</strong></p>
<pre><code>$ kubectl -n shop create secret generic db --from-literal=password=hunter2
secret/db created
$ kubectl -n shop get secret db -o jsonpath='{.data.password}'
aHVudGVyMg==
$ kubectl -n shop get secret db -o jsonpath='{.data.password}' | base64 -d
hunter2</code></pre>
<p><strong>Real-world scenario (hypothetical).</strong> A checkout service runs 6 pods with no requests or limits (BestEffort). A batch job lands on the same nodes, memory runs low, and the kubelet evicts BestEffort pods first: 4 of 6 checkout pods go at once, at peak. Fix: requests from real usage (a week's p95), a memory limit with <code>GOMEMLIMIT</code> at 90% of it, and the batch job in its own namespace with a ResourceQuota.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>No requests or limits.</strong> The scheduler packs blind, the HPA can't compute CPU utilization, and the pods are evicted first. Set requests everywhere and a memory limit; be careful with CPU limits, which throttle even when the node has idle CPU.</li>
  <li><strong>Thinking Secrets are secret.</strong> Base64 is an encoding (step 7): anyone who can read Secrets in the namespace has the password, and committed Secret YAML puts it in Git. Use RBAC, encryption at rest for etcd, or an external store (<a href="#secrets-management">secrets management</a>).</li>
  <li><strong><code>:latest</code> and mutable tags.</strong> With <code>imagePullPolicy: IfNotPresent</code>, each node runs whatever it pulled first under that tag, so replicas can run different code (<code>:latest</code> or no tag defaults to <code>Always</code>). Re-pushing a tag also doesn't change the pod template, so nothing rolls out. Use immutable tags (git SHA) or digests.</li>
  <li><strong>Missing or wrong probes.</strong> No readiness probe: traffic arrives before the app can serve. No liveness probe: a deadlocked pod lives forever. A liveness probe that checks the database restarts every pod when it blips (<a href="#liveness-readiness-probes">probes</a>).</li>
  <li><strong>No PodDisruptionBudget.</strong> Node drains during upgrades are voluntary disruptions; without a PDB, a drain can evict all replicas that happen to share a node at once. A PDB doesn't help with crashes or node failures, so also spread replicas across nodes and zones.</li>
  <li><strong><code>kubectl edit</code> in production.</strong> The change works, nobody reviews it, and the next deploy from Git silently reverts it (or a GitOps controller reverts it in minutes). Change the source in Git (<a href="#infrastructure-as-code">infrastructure as code</a>).</li>
  <li><strong>Kubernetes for a small system.</strong> A cluster is a distributed system you must operate and upgrade. For a few services, a managed container platform may be the better trade.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Declare desired state; controllers reconcile it forever. That gives self-healing and also reverts manual changes.</li>
  <li>Everything goes through the API server; objects are tied together by labels and selectors.</li>
  <li>A Service is a stable name and virtual IP over the Ready pods in an EndpointSlice; readiness decides who gets traffic.</li>
  <li>Requests drive scheduling, limits are enforced by the kernel: over the memory limit means <code>OOMKilled</code>, exit 137, then CrashLoopBackOff.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#docker">Docker</a> · <a href="#helm-charts">Helm Charts</a> · <a href="#liveness-readiness-probes">Liveness &amp; Readiness Probes</a> · <a href="#autoscaling">Autoscaling</a> · <a href="#rolling-deployments">Rolling Deployments</a> · <a href="#service-discovery">Service Discovery</a></p>
`;
