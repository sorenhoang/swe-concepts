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
