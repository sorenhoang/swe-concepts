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
CONTENT["helm-charts"] = `
<p class="tldr"><strong>TL;DR</strong>: Helm is the package manager for Kubernetes. A <em>chart</em> is a versioned folder of templated manifests plus default values; <code>helm upgrade --install</code> renders it with your values, applies the result and records a numbered <em>revision</em> you can roll back to. Think of a package manager and a YAML template engine in one tool.</p>

<h2>The problem it solves</h2>
<p>A service is a handful of Kubernetes objects: Deployment, Service, ConfigMap, maybe an Ingress. Dev, staging and prod need the same objects with a few different numbers: replicas, image tag, limits, hostnames. Copy-pasted YAML per environment drifts within weeks.</p>
<p>Plain <code>kubectl apply -f</code> also has no idea that these objects belong together. It can't tell you what was deployed yesterday, it can't roll the whole set back, and it won't delete an object you removed from the folder. Helm adds three things on top of the manifests: <strong>parameters</strong> (values), a <strong>package</strong> you can version and share (the chart), and a <strong>release</strong> with history. It is also how most third-party software is installed on Kubernetes: databases, ingress controllers, monitoring stacks.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 350" role="img" aria-label="How Helm renders a chart. On the left, the chart folder: Chart.yaml, values.yaml, templates, _helpers.tpl, charts for subcharts and crds. In the middle, your values from -f files and --set flags, where later wins, flow with the chart into the template engine, which merges values and renders Go templates with Sprig functions. The engine outputs plain manifests, which go to the API server with server-side apply in Helm 4, and Helm stores a release record Secret per revision.">
  <defs><marker id="arr-helm-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="30" width="240" height="262" rx="8"/>
  <text x="140" y="56" text-anchor="middle" class="title">app/  (the chart)</text>
  <text x="36" y="84">Chart.yaml</text><text x="36" y="98" class="small">name, version, appVersion</text>
  <text x="36" y="120">values.yaml</text><text x="36" y="134" class="small">default values</text>
  <text x="36" y="156">templates/</text><text x="36" y="170" class="small">Go templates → manifests</text>
  <text x="36" y="192">templates/_helpers.tpl</text><text x="36" y="206" class="small">named snippets (define)</text>
  <text x="36" y="228">charts/</text><text x="36" y="242" class="small">subcharts (dependencies)</text>
  <text x="36" y="264">crds/</text><text x="36" y="278" class="small">CRDs, installed once</text>
  <rect class="box" x="300" y="40" width="200" height="80" rx="8"/>
  <text x="400" y="62" text-anchor="middle" class="title">your values</text>
  <text x="400" y="82" text-anchor="middle" class="small">-f env/prod.yaml</text>
  <text x="400" y="98" text-anchor="middle" class="small">--set image.tag=1.1.0</text>
  <text x="400" y="113" text-anchor="middle" class="small">(later wins)</text>
  <rect class="box accent" x="300" y="170" width="200" height="80" rx="8"/>
  <text x="400" y="194" text-anchor="middle" class="title">template engine</text>
  <text x="400" y="213" text-anchor="middle" class="small">merge values, render templates</text>
  <text x="400" y="229" text-anchor="middle" class="small">Go text/template + Sprig</text>
  <path class="line" d="M260 210 H298" marker-end="url(#arr-helm-1)"/>
  <path class="line" d="M400 120 V168" marker-end="url(#arr-helm-1)"/>
  <rect class="box" x="560" y="40" width="200" height="80" rx="8"/>
  <text x="660" y="62" text-anchor="middle" class="title">manifests</text>
  <text x="660" y="82" text-anchor="middle" class="small">Deployment, Service, …</text>
  <text x="660" y="98" text-anchor="middle" class="small">plain YAML, values filled in</text>
  <path class="line" d="M500 195 H530 V80 H558" marker-end="url(#arr-helm-1)"/>
  <rect class="box ok" x="560" y="170" width="200" height="60" rx="8"/>
  <text x="660" y="194" text-anchor="middle" class="title">API server</text>
  <text x="660" y="214" text-anchor="middle" class="small">server-side apply (Helm 4)</text>
  <path class="line" d="M660 120 V168" marker-end="url(#arr-helm-1)"/>
  <rect class="box muted" x="560" y="260" width="200" height="64" rx="8"/>
  <text x="660" y="282" text-anchor="middle" class="title">release record</text>
  <text x="660" y="300" text-anchor="middle" class="small">one Secret per revision</text>
  <text x="660" y="315" text-anchor="middle" class="small">sh.helm.release.v1.web.vN</text>
  <path class="line dashed" d="M400 250 V292 H558" marker-end="url(#arr-helm-1)"/>
  <text x="480" y="284" text-anchor="middle" class="small">records revision</text>
  <text x="390" y="342" text-anchor="middle" class="small">helm template stops at the manifests. install, upgrade and rollback also apply them and record a revision.</text>
</svg>
<figcaption>A chart plus values goes in; plain Kubernetes manifests and a numbered release revision come out.</figcaption>
</figure>
<h3>Chart layout</h3>
<p><code>Chart.yaml</code> declares <code>apiVersion: v2</code> (Helm 3 and 4; <code>v1</code> was Helm 2), the chart's own SemVer <code>version</code> (bump it whenever the chart changes) and <code>appVersion</code> (the app inside, often the default image tag). <code>values.yaml</code> is the chart's public interface; an optional <code>values.schema.json</code> makes Helm reject bad values. In <code>templates/</code>, files starting with <code>_</code> hold <code>define</code>d snippets instead of manifests, and <code>NOTES.txt</code> is printed after install.</p>

<h3>Templating</h3>
<p>Templates use Go's <code>text/template</code> plus the Sprig function library, with <code>.Values</code>, <code>.Release</code>, <code>.Chart</code> and <code>.Capabilities</code> as data. Daily functions: <code>default</code>, <code>quote</code>, <code>required</code> (fail with a message if a value is missing), <code>toYaml | nindent</code> to drop a block in at the right indent, and <code>include</code> to call a named template (unlike <code>template</code>, its output can be piped). Rendering happens on your machine: <code>helm template</code> prints the manifests without a cluster, which makes it the main tool for reviewing and testing charts.</p>

<h3>Values and precedence</h3>
<p>Lowest to highest: the chart's <code>values.yaml</code> → a parent chart's values for its subcharts → <code>-f</code>/<code>--values</code> files, the right-most winning → <code>--set</code> (and <code>--set-string</code>, <code>--set-file</code>), the right-most winning. Maps are merged key by key; lists are replaced whole; setting a key to <code>null</code> deletes a default. The common pattern is one small file per environment holding only the differences (<code>env/prod.yaml</code> below), checked into Git.</p>

<h3>Releases and revisions</h3>
<p>A <strong>release</strong> is one installed instance of a chart, identified by name and namespace; you can install the same chart many times under different names. Every install, upgrade and rollback creates a new <strong>revision</strong>. By default Helm stores each revision in a Secret of type <code>helm.sh/release.v1</code>, named <code>sh.helm.release.v1.&lt;release&gt;.v&lt;N&gt;</code>, in the release's namespace. It holds the rendered manifests, the chart and your values: what <code>helm history</code>, <code>helm get values</code> and <code>helm rollback</code> read. There is no server-side Helm component.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Timeline of the real release history from the example. Revision 1 install with image 1.0.0, revision 2 upgrade to 1.1.0, revision 3 a bad tag without wait that Helm still called deployed, revision 4 rollback to revision 2, revision 5 a bad upgrade with wait marked failed, revision 6 a bad upgrade with rollback-on-failure, revision 7 the automatic rollback to revision 4, revision 8 an upgrade that set only replicas and silently moved the image back to 1.0.0. Dashed arrows show rollbacks pointing back to the revision they copy.">
  <defs><marker id="arr-helm-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M20 135 H760" marker-end="url(#arr-helm-2)"/>
  <rect class="box" x="20" y="60" width="80" height="48" rx="8"/><text x="60" y="80" text-anchor="middle" class="title">rev 1</text><text x="60" y="98" text-anchor="middle" class="small">superseded</text>
  <text x="60" y="156" text-anchor="middle" class="small">install</text>
  <text x="60" y="170" text-anchor="middle" class="small">image 1.0.0</text>
  <rect class="box" x="115" y="60" width="80" height="48" rx="8"/><text x="155" y="80" text-anchor="middle" class="title">rev 2</text><text x="155" y="98" text-anchor="middle" class="small">superseded</text>
  <text x="155" y="156" text-anchor="middle" class="small">upgrade</text>
  <text x="155" y="170" text-anchor="middle" class="small">image 1.1.0</text>
  <rect class="box bad" x="210" y="60" width="80" height="48" rx="8"/><text x="250" y="80" text-anchor="middle" class="title">rev 3</text><text x="250" y="98" text-anchor="middle" class="small">superseded</text>
  <text x="250" y="156" text-anchor="middle" class="small">upgrade 9.9.9</text>
  <text x="250" y="170" text-anchor="middle" class="small">no --wait: says</text>
  <text x="250" y="184" text-anchor="middle" class="small">&quot;deployed&quot;</text>
  <rect class="box ok" x="305" y="60" width="80" height="48" rx="8"/><text x="345" y="80" text-anchor="middle" class="title">rev 4</text><text x="345" y="98" text-anchor="middle" class="small">superseded</text>
  <text x="345" y="156" text-anchor="middle" class="small">rollback 2</text>
  <text x="345" y="170" text-anchor="middle" class="small">1.1.0 again</text>
  <rect class="box bad" x="400" y="60" width="80" height="48" rx="8"/><text x="440" y="80" text-anchor="middle" class="title">rev 5</text><text x="440" y="98" text-anchor="middle" class="small">failed</text>
  <text x="440" y="156" text-anchor="middle" class="small">upgrade 9.9.9</text>
  <text x="440" y="170" text-anchor="middle" class="small">--wait 60s:</text>
  <text x="440" y="184" text-anchor="middle" class="small">marked failed</text>
  <rect class="box bad" x="495" y="60" width="80" height="48" rx="8"/><text x="535" y="80" text-anchor="middle" class="title">rev 6</text><text x="535" y="98" text-anchor="middle" class="small">failed</text>
  <text x="535" y="156" text-anchor="middle" class="small">upgrade 9.9.9</text>
  <text x="535" y="170" text-anchor="middle" class="small">--rollback-on-</text>
  <text x="535" y="184" text-anchor="middle" class="small">failure</text>
  <rect class="box ok" x="590" y="60" width="80" height="48" rx="8"/><text x="630" y="80" text-anchor="middle" class="title">rev 7</text><text x="630" y="98" text-anchor="middle" class="small">superseded</text>
  <text x="630" y="156" text-anchor="middle" class="small">automatic</text>
  <text x="630" y="170" text-anchor="middle" class="small">rollback to 4</text>
  <rect class="box accent" x="685" y="60" width="80" height="48" rx="8"/><text x="725" y="80" text-anchor="middle" class="title">rev 8</text><text x="725" y="98" text-anchor="middle" class="small">deployed</text>
  <text x="725" y="156" text-anchor="middle" class="small">--set replicas</text>
  <text x="725" y="170" text-anchor="middle" class="small">image falls back</text>
  <text x="725" y="184" text-anchor="middle" class="small">to 1.0.0 (!)</text>
  <path class="line" d="M60 108 V135 M155 108 V135 M250 108 V135 M345 108 V135 M440 108 V135 M535 108 V135 M630 108 V135 M725 108 V135"/>
  <path class="line dashed" d="M250 58 C250 26, 155 26, 155 56" marker-end="url(#arr-helm-2)"/>
  <text x="202" y="20" text-anchor="middle" class="small">copies rev 2</text>
  <path class="line dashed" d="M535 58 C535 26, 345 26, 345 56" marker-end="url(#arr-helm-2)"/>
  <text x="440" y="20" text-anchor="middle" class="small">copies rev 4</text>
  <text x="390" y="222" text-anchor="middle" class="small">A rollback never rewinds the counter: it writes a NEW revision with an old revision's chart and values.</text>
  <text x="390" y="238" text-anchor="middle" class="small">Revision numbers only go up; helm upgrade keeps the last 10 by default (--history-max).</text>
</svg>
<figcaption>The real history of the <code>web</code> release from the example below. Red = the pods or the upgrade failed.</figcaption>
</figure>
<h3>Dependencies, hooks, registries</h3>
<ul>
  <li><strong>Subcharts.</strong> A <code>dependencies:</code> list in <code>Chart.yaml</code> (name, version range, <code>repository</code> as <code>https://</code>, <code>oci://</code> or <code>file://</code>, optional <code>condition</code> and <code>alias</code>). <code>helm dependency update</code> downloads them into <code>charts/</code> and pins them in <code>Chart.lock</code>. The parent configures a subchart through values under the subchart's name; <code>global:</code> values are shared by all.</li>
  <li><strong>Hooks.</strong> A template with the annotation <code>helm.sh/hook</code> (<code>pre-</code>/<code>post-</code> <code>install</code>, <code>upgrade</code>, <code>rollback</code>, <code>delete</code>, and <code>test</code>) runs at that point instead of with the rest. The classic use is a <code>pre-upgrade</code> Job that runs <a href="#database-migrations">database migrations</a>. Hook resources are not managed as part of the release: use <code>helm.sh/hook-delete-policy</code> or they pile up.</li>
  <li><strong>OCI registries.</strong> Charts can be pushed to and installed from any OCI registry, the same kind that stores container images: <code>helm push chart.tgz oci://…</code>, <code>helm install web oci://…/app --version 0.1.0</code>. We pushed the example chart to a throwaway local <code>registry:2</code> this way. Helm 4 can also install a chart by digest and refuses one whose digest doesn't match. The older index-based HTTP chart repositories still work.</li>
</ul>

<h3>What changed in Helm 4</h3>
<p>Helm 4.0.0 was released on 12 November 2025, the first major version in about six years. Chart <code>apiVersion: v2</code> is unchanged, so Helm 3 charts keep working. The changes that matter day to day:</p>
<ul>
  <li><strong>Server-side apply by default for new releases.</strong> The API server merges the manifest and tracks which manager owns each field. Releases created by Helm 3 keep client-side apply; <code>--server-side true|false|auto</code> overrides it. On the kind cluster used below, the Deployment's <code>managedFields</code> showed manager <code>helm</code> with operation <code>Apply</code>.</li>
  <li><strong>Renamed flags.</strong> <code>--atomic</code> is now <code>--rollback-on-failure</code> and <code>--force</code> is now <code>--force-replace</code>; the old names still work with a deprecation warning.</li>
  <li><strong>Wait strategies.</strong> <code>--wait</code> now takes a strategy: <code>watcher</code> (what bare <code>--wait</code> means; Helm 4 integrates kstatus for resource status), <code>hookOnly</code> (the default when you pass nothing) or <code>legacy</code>. <code>--rollback-on-failure</code> turns on <code>watcher</code>.</li>
  <li><strong>Plugins.</strong> A new plugin system with an optional WebAssembly runtime; post-renderers are now plugins, so <code>--post-renderer</code> takes a plugin name rather than any executable.</li>
  <li><strong>Smaller items.</strong> Multi-document values files, <code>helm registry login</code> takes only a domain, and an experimental chart API v3.</li>
</ul>

<h3>Helm and its alternatives</h3>
<table>
  <tr><th>Approach</th><th>How you vary it per environment</th><th>Release history and rollback</th><th>Good for</th><th>Watch out</th></tr>
  <tr><td><strong>Plain YAML</strong> + <code>kubectl apply</code></td><td>Copies per environment</td><td>None; Git is your history</td><td>A few objects, one environment</td><td>Copies drift; deleted files leave orphan objects</td></tr>
  <tr><td><strong>Helm</strong></td><td>Templates + values files</td><td>Revisions in the cluster, <code>helm rollback</code></td><td>Distributing software; many environments; third-party apps</td><td>Templates grow into a language; whitespace bugs; values sprawl</td></tr>
  <tr><td><strong>Kustomize</strong></td><td>A base plus overlays that patch it; no templates</td><td>None itself (leave it to Git or a GitOps tool)</td><td>Your own apps; small per-environment patches</td><td>Big variations become many patches; no packaging or versioning</td></tr>
  <tr><td><strong>jsonnet / cdk8s</strong></td><td>A real language (jsonnet, or TypeScript/Python/Go in cdk8s) generates the YAML</td><td>None; output is applied by another tool</td><td>Large platforms with heavy reuse</td><td>Another language and toolchain for the team</td></tr>
</table>
<p>They combine: Argo CD and Flux render Helm charts from Git, and many teams use Helm for third-party software and Kustomize (built into <code>kubectl apply -k</code>) for their own apps.</p>

<h2>Example</h2>
<p>A chart for a small Go HTTP service (the image is built as in <a href="#docker">Docker</a>: multi-stage, distroless, version set with <code>-ldflags</code>; two tags, <code>swe-c/app:1.0.0</code> and <code>1.1.0</code>, loaded into a local kind cluster). Everything below was linted, rendered and installed for real.</p>
<pre><code>apiVersion: v2
name: app
description: A small Go HTTP service
type: application
version: 0.1.0        # chart version: bump when the chart changes
appVersion: "1.0.0"   # app version: the default image tag</code></pre>
<pre><code>replicaCount: 2

image:
  repository: swe-c/app
  tag: ""             # empty = use .Chart.AppVersion
  pullPolicy: IfNotPresent

greeting: hello

service:
  type: ClusterIP
  port: 80

resources:
  requests: { cpu: 50m, memory: 32Mi }
  limits: { memory: 64Mi }</code></pre>
<pre><code># chart/env/prod.yaml: only what differs in prod
replicaCount: 4
greeting: hello from prod
resources:
  requests: { cpu: 200m, memory: 128Mi }
  limits: { memory: 256Mi }</code></pre>
<pre><code>{{/* Full name: release name + chart name, cut to the 63-char DNS limit. */}}
{{- define "app.fullname" -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "app.selectorLabels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "app.labels" -}}
{{ include "app.selectorLabels" . }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
app.kubernetes.io/version: {{ .Values.image.tag | default .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}</code></pre>
<pre><code>apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "app.fullname" . }}
  labels:
    {{- include "app.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      {{- include "app.selectorLabels" . | nindent 6 }}
  template:
    metadata:
      labels:
        {{- include "app.selectorLabels" . | nindent 8 }}
    spec:
      containers:
        - name: app
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          env:
            - name: GREETING
              value: {{ .Values.greeting | quote }}
          ports:
            - name: http
              containerPort: 8080
          readinessProbe:
            httpGet: { path: /healthz, port: http }
          {{- with .Values.resources }}
          resources:
            {{- toYaml . | nindent 12 }}
          {{- end }}</code></pre>
<p><code>service.yaml</code> follows the same pattern. Note <code>trunc 63</code> (object names must fit DNS labels) and that the selector labels are a subset of all labels: selectors are immutable, so they must not include anything that changes between releases, like the version.</p>

<p><strong>1. Lint and render</strong> (laptop run, Helm 4.2.0):</p>
<pre><code>$ helm lint ./app -f env/prod.yaml
==&gt; Linting ./app
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed

$ helm template web ./app -f env/prod.yaml --set image.tag=1.1.0 -s templates/deployment.yaml
---
# Source: app/templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-app
  labels:
    app.kubernetes.io/name: app
    app.kubernetes.io/instance: web
    helm.sh/chart: app-0.1.0
    app.kubernetes.io/version: "1.1.0"
    app.kubernetes.io/managed-by: Helm
spec:
  replicas: 4
  …
      containers:
        - name: app
          image: "swe-c/app:1.1.0"
          imagePullPolicy: IfNotPresent
          …
          resources:
            limits:
              memory: 256Mi
            requests:
              cpu: 200m
              memory: 128Mi</code></pre>

<p><strong>2. Install, upgrade, a bad upgrade, rollback</strong> on a local kind cluster (laptop run, timestamps trimmed):</p>
<pre><code>$ helm install web ./app -f env/dev.yaml --wait --timeout 2m
NAME: web
NAMESPACE: default
STATUS: deployed
REVISION: 1
DESCRIPTION: Install complete

$ helm upgrade web ./app -f env/dev.yaml --set image.tag=1.1.0 --wait --timeout 2m
Release "web" has been upgraded. Happy Helming!
STATUS: deployed
REVISION: 2

# A bad tag, without --wait: Helm only waits for hooks by default
$ helm upgrade web ./app -f env/dev.yaml --set image.tag=9.9.9
STATUS: deployed
REVISION: 3
DESCRIPTION: Upgrade complete

$ kubectl get pods -l app.kubernetes.io/instance=web     # 20 s later
NAME                       READY   STATUS             RESTARTS   AGE
web-app-7b4f95f5b8-dt29d   1/1     Running            0          28s
web-app-bd9bb9989-48cgj    0/1     ImagePullBackOff   0          20s

$ helm rollback web 2 --wait
Rollback was a success! Happy Helming!</code></pre>
<p>Revision 3 is the lesson: <code>STATUS: deployed</code> only means the API server accepted the objects. Without <code>--wait</code> Helm doesn't look at the pods. The service stayed up only because the rolling update kept the old 1.1.0 pod while the new one failed (see <a href="#rolling-deployments">rolling deployments</a>). With waiting turned on:</p>
<pre><code>$ helm upgrade web ./app -f env/dev.yaml --set image.tag=9.9.9 --wait --timeout 60s
Error: UPGRADE FAILED: resource Deployment/default/web-app not ready. status: InProgress, message: Pending termination: 1
context deadline exceeded

$ helm upgrade web ./app -f env/dev.yaml --set image.tag=9.9.9 --rollback-on-failure --timeout 60s
Error: UPGRADE FAILED: release web failed, and has been rolled back due to rollback-on-failure being set: resource Deployment/default/web-app not ready. …

$ helm history web
REVISION  STATUS      CHART      APP VERSION  DESCRIPTION
1         superseded  app-0.1.0  1.0.0        Install complete
2         superseded  app-0.1.0  1.0.0        Upgrade complete
3         superseded  app-0.1.0  1.0.0        Upgrade complete
4         superseded  app-0.1.0  1.0.0        Rollback to 2
5         failed      app-0.1.0  1.0.0        Upgrade "web" failed: resource Deployment/default/web-app not ready. …
6         failed      app-0.1.0  1.0.0        Upgrade "web" failed: resource Deployment/default/web-app not ready. …
7         deployed    app-0.1.0  1.0.0        Rollback to 4

$ kubectl get secrets -l owner=helm,name=web
NAME                        TYPE                 DATA   AGE
sh.helm.release.v1.web.v1   helm.sh/release.v1   1      2m36s
…                           (v2 to v6)
sh.helm.release.v1.web.v7   helm.sh/release.v1   1      7s</code></pre>
<p>Two details in that output. The <code>APP VERSION</code> column says 1.0.0 for every revision, although 1.1.0 and 9.9.9 were deployed: it comes from <code>Chart.yaml</code>, not from <code>--set image.tag</code>. And the release Secrets are the whole history: delete them and Helm forgets the release, while the objects keep running.</p>

<p><strong>3. <code>--set</code> drift.</strong> When an upgrade passes any <code>-f</code> or <code>--set</code>, Helm starts again from the chart defaults plus what you passed now. Earlier <code>--set</code> values are dropped (the <code>--reuse-values</code>, <code>--reset-values</code> and <code>--reset-then-reuse-values</code> flags change this). Real run:</p>
<pre><code>$ helm get values web
USER-SUPPLIED VALUES:
greeting: hello from dev
image:
  tag: 1.1.0
replicaCount: 1

# a teammate only wants 2 replicas
$ helm upgrade web ./app -f env/dev.yaml --set replicaCount=2 --wait
STATUS: deployed
REVISION: 8

$ kubectl get pods -l app.kubernetes.io/instance=web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[0].image'
NAME                       IMAGE
web-app-76bb495d6f-2z7jp   swe-c/app:1.0.0
web-app-76bb495d6f-frjfp   swe-c/app:1.0.0
web-app-7b4f95f5b8-cj97r   swe-c/app:1.1.0     # being replaced
web-app-7b4f95f5b8-dt29d   swe-c/app:1.1.0     # being replaced</code></pre>
<p>Hypothetical but common: at 14:05 an on-call engineer ships a hotfix with <code>--set image.tag=2.4.1</code>. At 16:30 CI deploys an unrelated config change with <code>-f env/prod.yaml</code>. All 12 prod pods roll back to the <code>appVersion</code> 2.3.0, the bug returns, and nobody changed the image on purpose. The fix: the tag lives in a values file in Git (or CI always passes it), never only in someone's shell history.</p>

<p><strong>4. A policy check in Go.</strong> <code>helm lint</code> checks that a chart is well formed, not that it is safe to run. This test renders the chart for every environment with the real <code>helm</code> binary and fails if any container lacks CPU/memory requests or a memory limit (without them the scheduler and the kernel can't protect neighbours; see <a href="#kubernetes">Kubernetes</a>). It uses <code>sigs.k8s.io/yaml</code> to parse the output.</p>
<pre><code>// Only the fields the check needs. Deployments, StatefulSets, Jobs and
// DaemonSets all keep their pod template at spec.template.spec.
type workload struct {
	Kind     string &#96;json:"kind"&#96;
	Metadata struct {
		Name string &#96;json:"name"&#96;
	} &#96;json:"metadata"&#96;
	Spec struct {
		Template struct {
			Spec struct {
				InitContainers []container &#96;json:"initContainers"&#96;
				Containers     []container &#96;json:"containers"&#96;
			} &#96;json:"spec"&#96;
		} &#96;json:"template"&#96;
	} &#96;json:"spec"&#96;
}

type container struct {
	Name      string &#96;json:"name"&#96;
	Resources struct {
		Requests map[string]string &#96;json:"requests"&#96;
		Limits   map[string]string &#96;json:"limits"&#96;
	} &#96;json:"resources"&#96;
}

// render runs the real helm binary: the check sees exactly what would be applied.
func render(t *testing.T, args ...string) []workload {
	t.Helper()
	cmd := exec.Command("helm", append([]string{"template", "ci", "../chart/app"}, args...)...)
	var stderr bytes.Buffer
	cmd.Stderr = &amp;stderr
	out, err := cmd.Output()
	if err != nil {
		t.Fatalf("helm template: %v&#92;n%s", err, stderr.String())
	}
	var ws []workload
	for _, doc := range strings.Split(string(out), "&#92;n---") {
		var w workload
		if err := yaml.Unmarshal([]byte(doc), &amp;w); err != nil {
			t.Fatalf("parse: %v", err)
		}
		if w.Kind != "" {
			ws = append(ws, w)
		}
	}
	return ws
}

func TestEveryContainerHasLimits(t *testing.T) {
	for _, env := range []string{"dev", "prod"} {
		t.Run(env, func(t *testing.T) {
			for _, w := range render(t, "-f", "../chart/env/"+env+".yaml") {
				spec := w.Spec.Template.Spec
				for _, c := range append(spec.InitContainers, spec.Containers...) {
					r := c.Resources
					if r.Requests["cpu"] == "" || r.Requests["memory"] == "" || r.Limits["memory"] == "" {
						t.Errorf("%s/%s container %q: needs requests.cpu, requests.memory and limits.memory",
							w.Kind, w.Metadata.Name, c.Name)
					}
				}
			}
		})
	}
}</code></pre>
<p>Real runs. The first chart version had <code>resources: {}</code> in <code>values.yaml</code>, as <code>helm create</code> scaffolds it. Prod passed because its file sets resources; dev, with no override, failed:</p>
<pre><code>$ go test ./... -v     # values.yaml had "resources: {}", as helm create scaffolds it
=== RUN   TestEveryContainerHasLimits
=== RUN   TestEveryContainerHasLimits/dev
    limits_test.go:69: Deployment/ci-app container "app": needs requests.cpu, requests.memory and limits.memory
=== RUN   TestEveryContainerHasLimits/prod
--- FAIL: TestEveryContainerHasLimits (0.06s)
    --- FAIL: TestEveryContainerHasLimits/dev (0.03s)
    --- PASS: TestEveryContainerHasLimits/prod (0.03s)
FAIL
FAIL	example.com/policy	0.171s</code></pre>
<p>After adding default requests and a memory limit to <code>values.yaml</code>, both subtests pass: <code>ok  example.com/policy  0.176s</code>.</p>
<p>Run it in <a href="#ci-cd">CI</a> next to <code>helm lint</code>. Policy tools such as Conftest do the same with ready-made rule sets.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Templates that become a programming language.</strong> Nested loops, <code>if</code> chains on ten flags, every field configurable "just in case". Expose what really varies, keep the rest literal, review the rendered output.</li>
  <li><strong>Secrets in <code>values.yaml</code>.</strong> They end up in Git, in CI logs, and in the release Secret (compressed and base64-encoded, not encrypted) that anyone allowed to read Secrets in the namespace can decode. Reference an existing Secret instead, filled by an external secrets tool (<a href="#secrets-management">secrets management</a>).</li>
  <li><strong>Values that only live in a command line.</strong> <code>--set</code> on a laptop is drift: the next upgrade with different flags silently undoes it, as in the example. Keep values in files, in Git, and deploy from CI or GitOps.</li>
  <li><strong>Trusting <code>deployed</code>.</strong> Without <code>--wait</code> (or <code>--rollback-on-failure</code>) Helm returns as soon as the API accepts the objects. Use it in CI, with a <code>--timeout</code> longer than a normal rollout, and good <a href="#liveness-readiness-probes">readiness probes</a>; an auto-rollback also hides the failure from people unless the pipeline goes red (<a href="#rollbacks">rollbacks</a>).</li>
  <li><strong>CRDs.</strong> Files in <code>crds/</code> are installed on first install only; Helm never upgrades or deletes them. CRDs shipped in <code>templates/</code> instead are deleted on uninstall, taking every custom resource with them. Many teams manage CRDs separately.</li>
  <li><strong>Hand edits fight Helm.</strong> A <code>kubectl edit</code> or <code>kubectl scale</code> changes the live object but not the release. With server-side apply the next upgrade can stop on a field-ownership conflict (<code>--force-conflicts</code> takes the fields back); either way, the cluster no longer matches Git (<a href="#infrastructure-as-code">infrastructure as code</a>).</li>
  <li><strong>No <code>helm lint</code> / <code>helm template</code> in CI.</strong> Indentation bugs and values-key typos then surface during the production deploy.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>A chart is templates + default values + metadata; values per environment are small files layered with <code>-f</code>, and <code>--set</code> wins over everything.</li>
  <li>Each install, upgrade and rollback is a numbered revision stored in a Secret; a rollback writes a new revision with old content.</li>
  <li><code>deployed</code> is not healthy: use <code>--wait</code> or <code>--rollback-on-failure</code> (Helm 4's name for <code>--atomic</code>) with a sensible <code>--timeout</code>.</li>
  <li>Test charts like code: <code>helm lint</code>, <code>helm template</code>, and a policy check on the rendered output in CI.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#kubernetes">Kubernetes</a> · <a href="#docker">Docker</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#ci-cd">CI/CD</a> · <a href="#infrastructure-as-code">Infrastructure as Code</a></p>
`;
CONTENT["infrastructure-as-code"] = `
<p class="tldr"><strong>TL;DR</strong>: Infrastructure as Code (IaC) means you describe servers, networks, databases and clusters in text files, keep them in Git, and let a tool make reality match the files. It is a recipe instead of a cook's memory: anyone can read it, review a change to it, and get the same dish twice. The heart of every IaC tool is one loop: <em>desired state → diff (plan) → apply → actual state</em>, run again and again.</p>

<h2>The problem it solves</h2>
<p>Without IaC, infrastructure is built by hand: clicks in a cloud console, commands typed over SSH, a wiki page that was right two years ago. This is called <strong>click-ops</strong>, and it causes the same problems everywhere:</p>
<ul>
  <li><strong>Snowflake servers.</strong> Every machine was set up a little differently. Nobody knows which differences matter, so nobody dares to rebuild one.</li>
  <li><strong>No review.</strong> A firewall rule opened to the whole internet goes live the moment someone clicks Save. Nobody else ever sees it.</li>
  <li><strong>No history.</strong> "Who changed the database instance size, and why?" has no answer. There is nothing to diff and nothing to roll back to.</li>
  <li><strong>No repeatability.</strong> Building staging "like prod" is a week of guesswork. Rebuilding prod after a disaster is worse (<a href="#disaster-recovery">disaster recovery</a>).</li>
</ul>
<p>IaC turns infrastructure into code, so it gets everything code already has: version control, pull requests, CI checks, blame, revert, and copies that really are copies.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="The IaC loop. Code in Git describes desired state. The tool reads the actual state from the provider APIs and from its state record, computes a plan (create, update, delete), a human or policy reviews it, and apply calls the APIs. Actual state now matches. A manual change in the console causes drift, which the next plan detects.">
  <defs><marker id="arr-iac-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="30" y="40" width="170" height="70" rx="8"/>
  <text x="115" y="66" text-anchor="middle" class="title">desired state</text>
  <text x="115" y="84" text-anchor="middle" class="small">code in Git (.tf, YAML,</text>
  <text x="115" y="98" text-anchor="middle" class="small">Go, TypeScript…)</text>
  <rect class="box" x="300" y="40" width="180" height="70" rx="8"/>
  <text x="390" y="66" text-anchor="middle" class="title">plan (diff)</text>
  <text x="390" y="84" text-anchor="middle" class="small">+ create  ~ update</text>
  <text x="390" y="98" text-anchor="middle" class="small">- delete</text>
  <rect class="box ok" x="580" y="40" width="170" height="70" rx="8"/>
  <text x="665" y="66" text-anchor="middle" class="title">apply</text>
  <text x="665" y="84" text-anchor="middle" class="small">call provider APIs,</text>
  <text x="665" y="98" text-anchor="middle" class="small">one call per change</text>
  <path class="line" d="M200 75 H298" marker-end="url(#arr-iac-1)"/>
  <path class="line" d="M480 75 H578" marker-end="url(#arr-iac-1)"/>
  <text x="529" y="66" text-anchor="middle" class="small">review</text>
  <rect class="box" x="580" y="200" width="170" height="70" rx="8"/>
  <text x="665" y="226" text-anchor="middle" class="title">actual state</text>
  <text x="665" y="244" text-anchor="middle" class="small">real VMs, DNS records,</text>
  <text x="665" y="258" text-anchor="middle" class="small">buckets, clusters</text>
  <path class="line" d="M665 110 V198" marker-end="url(#arr-iac-1)"/>
  <rect class="box muted" x="300" y="200" width="180" height="70" rx="8"/>
  <text x="390" y="226" text-anchor="middle" class="title">state / inventory</text>
  <text x="390" y="244" text-anchor="middle" class="small">what the tool created</text>
  <text x="390" y="258" text-anchor="middle" class="small">(ids, attributes, owner)</text>
  <path class="line dashed" d="M578 235 H482" marker-end="url(#arr-iac-1)"/>
  <text x="530" y="227" text-anchor="middle" class="small">refresh</text>
  <path class="line" d="M390 198 V112" marker-end="url(#arr-iac-1)"/>
  <text x="400" y="160" class="small">read actual</text>
  <rect class="box bad" x="30" y="200" width="170" height="70" rx="8"/>
  <text x="115" y="226" text-anchor="middle" class="title">manual change</text>
  <text x="115" y="244" text-anchor="middle" class="small">console click, SSH,</text>
  <text x="115" y="258" text-anchor="middle" class="small">kubectl edit</text>
  <path class="line bad dashed" d="M115 270 V300 H665 V272" marker-end="url(#arr-iac-1)"/>
  <text x="390" y="316" text-anchor="middle" class="small">drift: actual moves away from desired; the next plan shows it and apply puts it back</text>
</svg>
<figcaption>Every IaC tool is this loop. They differ in the language, where the state lives and who runs the loop.</figcaption>
</figure>

<h3>Declarative vs imperative</h3>
<p>An <strong>imperative</strong> script lists steps: "create 2 servers, then add them to the load balancer". A <strong>declarative</strong> file describes the result: "there are 2 servers behind the load balancer". The tool works out the steps by comparing that result with what exists. The difference shows up the second time you run it.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Before and after. Left: an imperative script that creates 2 servers is run twice, for example after a CI retry, and leaves 4 servers. Right: a declarative file that says 2 servers is applied twice; the second run finds no difference and does nothing, leaving 2 servers.">
  <defs><marker id="arr-iac-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="195" y="28" text-anchor="middle" class="title">imperative: "create 2 servers"</text>
  <text x="585" y="28" text-anchor="middle" class="title">declarative: "2 servers exist"</text>
  <path class="line dashed" d="M390 15 V235" style="stroke: var(--line)"/>
  <rect class="box" x="30" y="50" width="100" height="40" rx="6"/><text x="80" y="75" text-anchor="middle">run 1</text>
  <rect class="box" x="30" y="150" width="100" height="40" rx="6"/><text x="80" y="175" text-anchor="middle">run 2 (retry)</text>
  <path class="line" d="M130 70 H178" marker-end="url(#arr-iac-2)"/>
  <path class="line" d="M130 170 H178" marker-end="url(#arr-iac-2)"/>
  <rect class="box ok" x="180" y="50" width="80" height="40" rx="6"/><text x="220" y="75" text-anchor="middle" class="small">srv-1, srv-2</text>
  <rect class="box bad" x="180" y="140" width="190" height="60" rx="6"/><text x="275" y="165" text-anchor="middle" class="small">srv-1, srv-2, srv-3, srv-4</text><text x="275" y="182" text-anchor="middle" class="small">double the bill</text>
  <rect class="box" x="420" y="50" width="100" height="40" rx="6"/><text x="470" y="75" text-anchor="middle">apply 1</text>
  <rect class="box" x="420" y="150" width="100" height="40" rx="6"/><text x="470" y="175" text-anchor="middle">apply 2</text>
  <path class="line" d="M520 70 H568" marker-end="url(#arr-iac-2)"/>
  <path class="line" d="M520 170 H568" marker-end="url(#arr-iac-2)"/>
  <rect class="box ok" x="570" y="50" width="180" height="40" rx="6"/><text x="660" y="68" text-anchor="middle" class="small">diff: +web-1, +web-2</text><text x="660" y="82" text-anchor="middle" class="small">→ 2 servers</text>
  <rect class="box ok" x="570" y="140" width="180" height="60" rx="6"/><text x="660" y="165" text-anchor="middle" class="small">diff: nothing to do</text><text x="660" y="182" text-anchor="middle" class="small">→ still 2 servers</text>
  <text x="195" y="228" text-anchor="middle" class="small">steps don't know they already ran</text>
  <text x="585" y="228" text-anchor="middle" class="small">idempotent: f(f(x)) = f(x)</text>
</svg>
<figcaption>Idempotence is what makes "just run it again" safe after a timeout, a crash halfway through, or a CI retry.</figcaption>
</figure>

<h3>The core ideas</h3>
<ul>
  <li><strong>Desired state.</strong> The files are the source of truth. If prod and the files disagree, the files win, or you change the files.</li>
  <li><strong>Plan, then apply.</strong> A good tool shows the diff before it acts, so a human (or a policy) can read "1 to destroy" before it happens.</li>
  <li><strong>Idempotence.</strong> Applying the same files twice gives the same result as applying them once. The second run is a no-op.</li>
  <li><strong>State and ownership.</strong> The tool must know which real objects it manages: to map <code>web-1</code> in the code to <code>i-0abc…</code> in the cloud, and to know what to delete when a block is removed. Terraform keeps a state file; CloudFormation keeps stacks inside AWS; Kubernetes controllers use labels and owner references. Things the tool does not own are left alone.</li>
  <li><strong>Drift.</strong> When reality changes outside the tool (a console click, an auto-repair, another tool), actual state drifts from desired state. A plan with no apply is a drift detector.</li>
  <li><strong>Immutable vs mutable infrastructure.</strong> Mutable: log in and patch the existing server. Immutable: never change a running server; build a new image, start new servers from it, delete the old ones. Immutable is easier to reason about, because every server is exactly what an image and a file say. Containers made it the default for apps (<a href="#docker">Docker</a>).</li>
</ul>

<h3>Who runs the loop: push vs GitOps</h3>
<p>In a <strong>push</strong> model, a CI job runs the tool after a merge (<code>terraform apply</code>, <code>helm upgrade</code>). It needs credentials to the target, and it only reconciles when a pipeline runs. In <strong>GitOps</strong>, an agent inside the target pulls the desired state from Git and reconciles all the time. The OpenGitOps project lists four principles: desired state is <em>declarative</em>, <em>versioned and immutable</em>, <em>pulled automatically</em>, and <em>continuously reconciled</em>. Argo CD and Flux are the two common GitOps agents for Kubernetes (both are CNCF graduated projects).</p>
<figure class="diagram">
<svg viewBox="0 0 780 240" role="img" aria-label="Push vs pull. Top: a developer merges to Git, a CI job holding cluster credentials runs apply against the target once per pipeline. Bottom: a developer merges to Git, and an agent running inside the target polls Git and reconciles continuously; no credentials leave the cluster, and drift is reverted between deploys.">
  <defs><marker id="arr-iac-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="34" class="title">push</text>
  <rect class="box" x="80" y="15" width="120" height="34" rx="6"/><text x="140" y="37" text-anchor="middle">Git merge</text>
  <rect class="box" x="280" y="15" width="200" height="34" rx="6"/><text x="380" y="37" text-anchor="middle">CI job (has credentials)</text>
  <rect class="box" x="580" y="15" width="170" height="34" rx="6"/><text x="665" y="37" text-anchor="middle">target (cloud, cluster)</text>
  <path class="line" d="M200 32 H278" marker-end="url(#arr-iac-3)"/>
  <path class="line" d="M480 32 H578" marker-end="url(#arr-iac-3)"/>
  <text x="529" y="72" text-anchor="middle" class="small">apply once, when the pipeline runs</text>
  <text x="20" y="144" class="title">pull</text>
  <rect class="box" x="80" y="125" width="120" height="34" rx="6"/><text x="140" y="147" text-anchor="middle">Git merge</text>
  <rect class="box ok" x="420" y="110" width="330" height="80" rx="8"/>
  <text x="585" y="130" text-anchor="middle" class="small">target</text>
  <rect class="box accent" x="440" y="140" width="150" height="34" rx="6"/><text x="515" y="162" text-anchor="middle">GitOps agent</text>
  <rect class="box" x="620" y="140" width="110" height="34" rx="6"/><text x="675" y="162" text-anchor="middle">workloads</text>
  <path class="line" d="M438 150 H202" marker-end="url(#arr-iac-3)"/>
  <text x="320" y="142" text-anchor="middle" class="small">poll / webhook</text>
  <path class="line" d="M590 157 H618" marker-end="url(#arr-iac-3)"/>
  <text x="585" y="212" text-anchor="middle" class="small">reconciles on a timer: drift is reverted between deploys</text>
</svg>
<figcaption>GitOps keeps credentials inside the target and keeps reconciling between deploys. Push is simpler and fits cloud resources that have no "inside" to run an agent in.</figcaption>
</figure>

<h3>Environments, promotion, policy and tests</h3>
<ul>
  <li><strong>Environments.</strong> Dev, staging and prod should use the same code with different inputs (a variables file, a values file, an overlay), never three copies. A change is <em>promoted</em>: merged and applied to dev, then the same commit to staging, then to prod.</li>
  <li><strong>Policy as code.</strong> Rules like "no public buckets" or "every resource has an owner tag" are written as code and checked against the plan in CI. Examples: Open Policy Agent (Rego) with Conftest, HashiCorp Sentinel in HCP Terraform / Terraform Enterprise, and Kyverno for Kubernetes.</li>
  <li><strong>Testing levels</strong>, cheapest first: format and validate (syntax, types), lint (tflint and similar), static security scans, plan review (read the diff, run policies on it), and integration tests that create real resources in a sandbox account and destroy them (<code>terraform test</code>, Terratest).</li>
</ul>

<h3>Tools</h3>
<table>
  <tr><th>Tool</th><th>Language</th><th>Declarative?</th><th>State</th><th>Scope</th></tr>
  <tr><td><strong><a href="#terraform">Terraform</a></strong></td><td>HCL</td><td>Yes</td><td>State file (local or remote backend)</td><td>Any API with a provider: clouds, DNS, SaaS, Kubernetes</td></tr>
  <tr><td><strong>OpenTofu</strong></td><td>HCL</td><td>Yes</td><td>State file, same format family</td><td>Open-source fork of Terraform under the Linux Foundation</td></tr>
  <tr><td><strong>Pulumi</strong></td><td>Go, TypeScript, Python, C#, Java, YAML</td><td>Yes: code builds a desired graph, the engine diffs it</td><td>Pulumi Cloud or a self-managed backend (e.g. a bucket)</td><td>Multi-cloud, like Terraform</td></tr>
  <tr><td><strong>CloudFormation</strong></td><td>JSON / YAML templates</td><td>Yes</td><td>Kept by AWS as a "stack"</td><td>AWS only</td></tr>
  <tr><td><strong>AWS CDK</strong></td><td>TypeScript, Python, Java, C#, Go</td><td>Code that generates a declarative template</td><td>Synthesizes to CloudFormation, so AWS keeps it</td><td>AWS only</td></tr>
  <tr><td><strong>Crossplane</strong></td><td>Kubernetes YAML (custom resources)</td><td>Yes, continuously reconciled</td><td>The Kubernetes API (etcd)</td><td>Cloud resources managed by controllers in a cluster</td></tr>
  <tr><td><strong>Ansible</strong></td><td>YAML playbooks</td><td>Mostly procedural: ordered tasks, each module tries to be idempotent</td><td>None: it checks the hosts on each run</td><td>Configuring machines over SSH; can call cloud APIs too</td></tr>
</table>

<h2>Example</h2>
<p>The loop is small enough to write in Go. Desired state is a map of names to specs; the "cloud" is a fake API with a call counter. <code>Plan</code> is a pure diff; <code>Apply</code> does one API call per change. Notice the ownership check: <code>Plan</code> only deletes what it created.</p>
<pre><code>// Spec is what we want a resource to look like.
type Spec struct {
	Size  string
	Image string
}

// Resource is what the (fake) cloud API reports.
type Resource struct {
	Spec
	ManagedBy string // ownership tag; real tools use a state file for this
}

// Change is one step of a plan, like a line in "terraform plan".
type Change struct {
	Op   string // "create", "update", "delete"
	Name string
	From Spec
	To   Spec
}

// Plan compares desired with actual and returns the steps that close the gap.
// It is pure: it reads, it never changes anything.
func Plan(desired map[string]Spec, actual map[string]Resource) []Change {
	var plan []Change
	for _, name := range slices.Sorted(maps.Keys(desired)) {
		want := desired[name]
		got, ok := actual[name]
		switch {
		case !ok:
			plan = append(plan, Change{Op: "create", Name: name, To: want})
		case got.Spec != want:
			plan = append(plan, Change{Op: "update", Name: name, From: got.Spec, To: want})
		}
	}
	for _, name := range slices.Sorted(maps.Keys(actual)) {
		_, wanted := desired[name]
		if !wanted &amp;&amp; actual[name].ManagedBy == "iac" { // never touch what we don't own
			plan = append(plan, Change{Op: "delete", Name: name, From: actual[name].Spec})
		}
	}
	return plan
}

// Apply executes a plan against the cloud, one API call per change.
func Apply(c *Cloud, plan []Change) {
	for _, ch := range plan {
		c.Calls++
		switch ch.Op {
		case "create", "update":
			c.Resources[ch.Name] = Resource{Spec: ch.To, ManagedBy: "iac"}
		case "delete":
			delete(c.Resources, ch.Name)
		}
	}
}</code></pre>
<p><strong>1. First apply on an empty account, then run it again and again.</strong> The first run creates three resources with three API calls. Later runs compute an empty plan and make zero calls: that is idempotence.</p>
<pre><code>func Example_idempotent() {
	cloud := &amp;Cloud{Resources: map[string]Resource{}}
	for run := 1; run &lt;= 3; run++ {
		Apply(cloud, Plan(desired, cloud.Resources))
		fmt.Printf("run %d: resources=%d api calls=%d&#92;n", run, len(cloud.Resources), cloud.Calls)
	}
	Print(Plan(desired, cloud.Resources))
}</code></pre>
<pre><code>// Output of Example_firstApply:
  + db     {large pg:17}
  + web-1  {small app:1.4}
  + web-2  {small app:1.4}
Plan: 3 to add, 0 to change, 0 to destroy.
resources: 3 api calls: 3
// Output of Example_idempotent:
run 1: resources=3 api calls=3
run 2: resources=3 api calls=3
run 3: resources=3 api calls=3
No changes. Actual state matches desired state.</code></pre>
<p><strong>2. Drift.</strong> Someone resizes <code>web-1</code> by hand, deletes <code>web-2</code>, and starts a <code>debug-vm</code> from the console. A plan shows exactly what moved. The <code>debug-vm</code> is not in the plan: it is tagged as owned by the console, and a tool must never delete what it does not own. (Finding unmanaged resources is a separate job, often for a cloud inventory or a policy scanner.)</p>
<pre><code>func Example_drift() {
	cloud := &amp;Cloud{Resources: map[string]Resource{}}
	Apply(cloud, Plan(desired, cloud.Resources))

	// 14:10, someone "fixes" production by hand in the console:
	cloud.Resources["web-1"] = Resource{Spec{Size: "xlarge", Image: "app:1.4"}, "iac"}
	delete(cloud.Resources, "web-2")
	cloud.Resources["debug-vm"] = Resource{Spec{Size: "small", Image: "ubuntu"}, "console"}

	Print(Plan(desired, cloud.Resources)) // drift detection = a plan with no apply
}</code></pre>
<pre><code>  ~ web-1  {xlarge app:1.4} -&gt; {small app:1.4}
  + web-2  {small app:1.4}
Plan: 1 to add, 1 to change, 0 to destroy.</code></pre>
<p><strong>3. Changing the code.</strong> Deleting a block from the desired state deletes the real resource on the next apply; bumping a field updates it in place.</p>
<pre><code>// delete(desired, "web-2"); desired["db"] = Spec{"large", "pg:18"}
  ~ db     {large pg:17} -&gt; {large pg:18}
  - web-2  {small app:1.4}
Plan: 0 to add, 1 to change, 1 to destroy.</code></pre>
<p><strong>4. The imperative version run twice.</strong> A CI job ran a "create 2 servers" script, timed out on the response, and was retried:</p>
<pre><code>// CreateServers is the imperative version: "run this command to make 2 servers".
// It says what to DO, not what should EXIST, so it can't tell it already ran.
func CreateServers(c *Cloud, n int, spec Spec) {
	for range n {
		c.Calls++
		name := fmt.Sprintf("srv-%d", len(c.Resources)+1)
		c.Resources[name] = Resource{Spec: spec, ManagedBy: "script"}
	}
}

func Example_imperativeTwice() {
	cloud := &amp;Cloud{Resources: map[string]Resource{}}
	CreateServers(cloud, 2, Spec{Size: "small", Image: "app:1.4"})
	CreateServers(cloud, 2, Spec{Size: "small", Image: "app:1.4"}) // CI job retried
	fmt.Println(slices.Sorted(maps.Keys(cloud.Resources)), "api calls:", cloud.Calls)
}</code></pre>
<pre><code>[srv-1 srv-2 srv-3 srv-4] api calls: 4</code></pre>
<p>All outputs are pinned <code>// Output:</code> blocks in <code>Example</code> tests, so they are checked on every <code>go test</code>. Real tools add what this toy skips: a dependency graph so things are created in the right order, parallel API calls, and partial failure handling, which is why state is saved after every change.</p>

<p><strong>Real-world scenario (hypothetical).</strong> A team runs 12 API pods. At 14:10 during an incident, an engineer runs <code>kubectl scale --replicas=20</code> on prod to absorb load. Nobody updates Git. At 16:00 an unrelated merge triggers the pipeline, the apply sets replicas back to the declared 12, and the incident comes back during the evening peak. With GitOps and self-heal on, it would have been reverted within minutes instead, which is clearer but just as surprising. The fix is process, not tooling: in an incident, change the code (a one-line PR with a fast-path review), or pause reconciliation explicitly and write down that you did.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Manual changes "just this once".</strong> Every hand edit is drift that the next apply will silently undo, or that blocks the next apply. Make the code path fast enough that people use it during incidents, and run a scheduled plan to detect drift.</li>
  <li><strong>State as a single point of failure.</strong> If the state is lost or corrupted, the tool no longer knows what it owns. Keep it in a remote, versioned, locked backend; never edit it by hand; back it up (<a href="#backups">backups</a>).</li>
  <li><strong>Giant monolithic stacks.</strong> One stack for network, database and 40 services means slow plans, a huge blast radius and everyone blocked on one lock. Split by lifecycle and owner: network, data, cluster, apps.</li>
  <li><strong>Copy-paste environments.</strong> Three copied folders for dev, staging and prod drift apart within months. Use one module with per-environment inputs, and promote the same commit.</li>
  <li><strong>Secrets in code.</strong> A database password in a <code>.tf</code> or values file is in Git history forever. Reference a secrets manager instead (<a href="#secrets-management">secrets management</a>), and remember the state may still hold the value.</li>
  <li><strong>Two tools owning one resource.</strong> Terraform sets replicas, the HPA sets replicas: they fight forever. Give each field exactly one owner, and tell the other tool to ignore it.</li>
  <li><strong>Applying without reading the plan.</strong> "1 to destroy" on a database is one line in a long plan. Make destroys fail CI unless someone approves them (the <a href="#terraform">Terraform</a> page has a Go guard for that).</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>IaC = infrastructure described in files, reviewed in Git, and made real by a tool that runs desired → plan → apply.</li>
  <li>Declarative + idempotent means "run it again" is always safe; imperative scripts double things on retry.</li>
  <li>The tool must track what it owns (state); a plan without apply is your drift detector.</li>
  <li>Keep stacks small, environments as one module with different inputs, secrets out of code, and every field owned by exactly one tool.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#terraform">Terraform</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#helm-charts">Helm Charts</a> · <a href="#ci-cd">CI/CD</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#real-world-infrastructure-stack">Real-World Infrastructure Stack</a></p>
`;

CONTENT["terraform"] = `
<p class="tldr"><strong>TL;DR</strong>: Terraform is a declarative <a href="#infrastructure-as-code">infrastructure as code</a> tool. You describe resources in HCL files; <code>terraform plan</code> compares them with a <strong>state file</strong> and the real world and prints a diff; <code>terraform apply</code> makes the diff real by calling provider APIs. Think of the state file as the tool's inventory list: it is how Terraform knows that <code>aws_s3_bucket.assets</code> in your code is that bucket in your account.</p>

<h2>The problem it solves</h2>
<p>A system spans many APIs: a cloud, a DNS provider, a CDN, a Kubernetes cluster, a monitoring SaaS, each with its own console. Terraform puts them behind one language and one workflow, with one plan that shows every change before it happens. <strong>Providers</strong> (plugins) translate HCL into each API's calls.</p>

<h2>How it works</h2>
<p>A configuration is a folder of <code>.tf</code> files in HCL (HashiCorp Configuration Language). Its blocks: <code>terraform</code> (versions, required providers, backend), <code>provider</code> (configures a plugin), <code>resource</code> (something Terraform creates, updates and deletes), <code>data</code> (something it only <em>reads</em>, like an existing VPC or a file), <code>variable</code> / <code>locals</code> / <code>output</code> (inputs, named expressions, results) and <code>module</code> (a call to another folder of <code>.tf</code> files: the unit of reuse).</p>
<figure class="diagram">
<svg viewBox="0 0 780 320" role="img" aria-label="Terraform lifecycle. init downloads providers and modules and writes the lock file. plan reads the configuration, the state file, and refreshes real objects through provider APIs, then writes a plan. apply executes the saved plan through the providers and writes the new state after each change. destroy is a plan that deletes everything in state.">
  <defs><marker id="arr-tf-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="30" width="140" height="64" rx="8"/>
  <text x="90" y="55" text-anchor="middle" class="title">init</text>
  <text x="90" y="73" text-anchor="middle" class="small">providers, modules,</text>
  <text x="90" y="86" text-anchor="middle" class="small">lock file, backend</text>
  <rect class="box accent" x="230" y="30" width="150" height="64" rx="8"/>
  <text x="305" y="55" text-anchor="middle" class="title">plan</text>
  <text x="305" y="73" text-anchor="middle" class="small">diff config vs state</text>
  <text x="305" y="86" text-anchor="middle" class="small">vs refreshed reality</text>
  <rect class="box" x="440" y="38" width="110" height="48" rx="8"/>
  <text x="495" y="60" text-anchor="middle">saved plan</text>
  <text x="495" y="76" text-anchor="middle" class="small">-out=x.tfplan</text>
  <rect class="box ok" x="610" y="30" width="150" height="64" rx="8"/>
  <text x="685" y="55" text-anchor="middle" class="title">apply</text>
  <text x="685" y="73" text-anchor="middle" class="small">exactly that plan,</text>
  <text x="685" y="86" text-anchor="middle" class="small">in dependency order</text>
  <path class="line" d="M160 62 H228" marker-end="url(#arr-tf-1)"/>
  <path class="line" d="M380 62 H438" marker-end="url(#arr-tf-1)"/>
  <path class="line" d="M550 62 H608" marker-end="url(#arr-tf-1)"/>
  <text x="579" y="54" text-anchor="middle" class="small">review</text>
  <rect class="box" x="20" y="190" width="140" height="56" rx="8"/>
  <text x="90" y="214" text-anchor="middle" class="title">*.tf config</text>
  <text x="90" y="232" text-anchor="middle" class="small">desired state, in Git</text>
  <rect class="box muted" x="230" y="190" width="150" height="56" rx="8"/>
  <text x="305" y="214" text-anchor="middle" class="title">terraform.tfstate</text>
  <text x="305" y="232" text-anchor="middle" class="small">address → real id</text>
  <rect class="box" x="560" y="190" width="200" height="56" rx="8"/>
  <text x="660" y="214" text-anchor="middle" class="title">real objects</text>
  <text x="660" y="232" text-anchor="middle" class="small">via provider APIs</text>
  <path class="line dashed" d="M120 188 L260 96" marker-end="url(#arr-tf-1)"/>
  <path class="line dashed" d="M305 188 V96" marker-end="url(#arr-tf-1)"/>
  <path class="line dashed" d="M558 218 H382" marker-end="url(#arr-tf-1)"/>
  <text x="470" y="236" text-anchor="middle" class="small">refresh</text>
  <path class="line ok" d="M700 94 V188" marker-end="url(#arr-tf-1)"/>
  <text x="708" y="150" class="small">change</text>
  <path class="line ok" d="M640 94 V150 H340 V188" marker-end="url(#arr-tf-1)"/>
  <text x="490" y="142" text-anchor="middle" class="small">write state after each change</text>
  <text x="390" y="282" text-anchor="middle" class="small">destroy = a plan that deletes everything in state · plan -refresh-only = update state, change nothing real</text>
  <text x="390" y="302" text-anchor="middle" class="small">resources run in parallel when the graph allows it (default -parallelism=10)</text>
</svg>
<figcaption>Plan reads three things: your code, the state, and the real objects. Apply changes the real objects and the state, never your code.</figcaption>
</figure>

<h3>Providers and the lock file</h3>
<p><code>terraform init</code> downloads the providers in <code>required_providers</code> and records exact versions and checksums in <code>.terraform.lock.hcl</code>. Commit it so every machine uses the same build; upgrade on purpose with <code>init -upgrade</code>. From the run below:</p>
<pre><code>provider "registry.terraform.io/hashicorp/local" {
  version     = "2.9.1"
  constraints = "~&gt; 2.5"
  hashes = [
    "h1:OZGJN0LSSat5QIxZPxDXtVr4XpHb2oG7cVKJhSqBFIE=",
    …
  ]
}</code></pre>

<h3>The dependency graph</h3>
<p>Terraform does not run blocks top to bottom. It builds a graph from references (<code>local_file.config</code> uses <code>random_id.suffix.hex</code>, so the id comes first), runs unrelated nodes in parallel, and destroys in reverse order. <code>depends_on</code> is only for dependencies no reference shows.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Dependency graph of the example configuration. var.services, local.prefix, data.local_file.version and random_id.suffix all feed the three local_file.config instances api, worker and web, which feed output.files. random_password.db has no edges, so it is created in parallel with everything else. terraform graph reported the edges from local_file.config to data.local_file.version and random_id.suffix.">
  <defs><marker id="arr-tf-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="20" width="160" height="34" rx="6"/><text x="100" y="42" text-anchor="middle">var.services</text>
  <rect class="box" x="20" y="70" width="160" height="34" rx="6"/><text x="100" y="92" text-anchor="middle">local.prefix</text>
  <rect class="box muted" x="20" y="120" width="160" height="34" rx="6"/><text x="100" y="142" text-anchor="middle">data.local_file.version</text>
  <rect class="box accent" x="20" y="170" width="160" height="34" rx="6"/><text x="100" y="192" text-anchor="middle">random_id.suffix</text>
  <rect class="box muted" x="285" y="28" width="230" height="168" rx="8"/>
  <rect class="box ok" x="300" y="40" width="200" height="34" rx="6"/><text x="400" y="62" text-anchor="middle">local_file.config["api"]</text>
  <rect class="box ok" x="300" y="95" width="200" height="34" rx="6"/><text x="400" y="117" text-anchor="middle">local_file.config["worker"]</text>
  <rect class="box ok" x="300" y="150" width="200" height="34" rx="6"/><text x="400" y="172" text-anchor="middle">local_file.config["web"]</text>
  <rect class="box" x="600" y="95" width="150" height="34" rx="6"/><text x="675" y="117" text-anchor="middle">output.files</text>
  <rect class="box accent" x="580" y="190" width="180" height="34" rx="6"/><text x="670" y="212" text-anchor="middle">random_password.db</text>
  <path class="line" d="M180 37 L283 60" marker-end="url(#arr-tf-2)"/>
  <path class="line" d="M180 87 L283 95" marker-end="url(#arr-tf-2)"/>
  <path class="line" d="M180 137 L283 130" marker-end="url(#arr-tf-2)"/>
  <path class="line" d="M180 187 L283 165" marker-end="url(#arr-tf-2)"/>
  <path class="line" d="M515 112 H598" marker-end="url(#arr-tf-2)"/>
  <text x="670" y="242" text-anchor="middle" class="small">no edges: created in parallel</text>
  <text x="400" y="214" text-anchor="middle" class="small">each instance depends on all four inputs</text>
</svg>
<figcaption>Edges come from references in your code. Missing a reference (and the dependency) is how you get "bucket does not exist yet" races.</figcaption>
</figure>

<h3>State</h3>
<p>The state file (<code>terraform.tfstate</code>, JSON) maps each resource address to the real object's id and <strong>all of its attributes</strong>, as of the last apply or refresh. It is how Terraform knows what it owns and what to delete. Three consequences:</p>
<ul>
  <li><strong>State holds secrets in plain text.</strong> Marking an output <code>sensitive</code> only hides it from the CLI. Generated passwords, private keys and database connection strings are all in the file (see the real run below). Encrypt it, restrict who can read it.</li>
  <li><strong>Teams need remote state with locking.</strong> Two people applying at once corrupt a shared state. A <em>backend</em> stores it remotely (S3, GCS, Azure Blob, HCP Terraform, …) and locks it during plan and apply. The S3 backend now locks with a lock file next to the state (<code>use_lockfile</code>, added in Terraform 1.10); the old DynamoDB lock table is deprecated. If a run crashes holding a lock, <code>terraform force-unlock</code> exists for that case only.</li>
  <li><strong>One state = one blast radius.</strong> Huge states mean slow plans and wide locks. Split by layer (network, data, cluster, apps); read across with data sources or <code>terraform_remote_state</code>.</li>
</ul>
<p><strong>Workspaces</strong> (<code>terraform workspace new staging</code>) give several states for the same configuration in the same backend. Fine for short-lived copies; HashiCorp's docs advise against them when environments need separate credentials and access controls, so for dev/staging/prod use separate root folders that call the same modules.</p>

<h3>count vs for_each</h3>
<p><code>count = 3</code> creates instances addressed by <strong>position</strong>: <code>[0]</code>, <code>[1]</code>, <code>[2]</code>. <code>for_each</code> over a set or map creates instances addressed by <strong>key</strong>: <code>["api"]</code>, <code>["worker"]</code>. Remove the first item of a <code>count</code> list and every later item shifts down one index, so Terraform sees changed arguments at every position. The real plan below shows it. Rule of thumb: <code>count</code> for "0 or 1" (an optional resource) or truly identical copies; <code>for_each</code> for anything with a name.</p>

<h3>Refactoring and lifecycle without surprises</h3>
<ul>
  <li><strong><code>moved</code> block</strong> (Terraform 1.1+): "this address is now that address". Renames, <code>count</code> → <code>for_each</code>, moving into a module: the plan shows a move instead of destroy + create.</li>
  <li><strong><code>import</code> block</strong> (1.5+): adopt an existing object through a normal plan and apply; <code>plan -generate-config-out=gen.tf</code> drafts the resource block.</li>
  <li><strong><code>removed</code> block</strong> (1.7+): stop managing an object without destroying it (the config version of <code>terraform state rm</code>).</li>
  <li><strong><code>lifecycle</code></strong>: <code>create_before_destroy</code> (create the replacement first, for zero-downtime swaps), <code>prevent_destroy</code> (any plan that would delete this fails), <code>ignore_changes</code> (let another system own a field, e.g. replicas set by an autoscaler), <code>replace_triggered_by</code> (replace when something else changes).</li>
</ul>

<h3>Licence and OpenTofu</h3>
<p>On 10 August 2023 HashiCorp announced that future Terraform releases would move from the open-source MPL 2.0 licence to the Business Source License (BSL 1.1), which limits use in competing products. Community members forked the last MPL version; the Linux Foundation announced the fork as <strong>OpenTofu</strong> in September 2023, and OpenTofu 1.6.0 became generally available on 10 January 2024. It joined the CNCF as a sandbox project in April 2025. Both share HCL and the provider ecosystem; newer features have diverged (OpenTofu added client-side state encryption, for example).</p>

<table>
  <tr><th>Command</th><th>What it does</th><th>When</th></tr>
  <tr><td><code>init</code></td><td>Download providers/modules, set up backend, write lock file</td><td>First run, new provider/module, <code>-upgrade</code> to move versions</td></tr>
  <tr><td><code>fmt</code> / <code>validate</code></td><td>Format; check syntax and types (no API calls)</td><td>Every commit, in CI</td></tr>
  <tr><td><code>plan -out=f</code></td><td>Refresh, diff, save the exact plan</td><td>Every PR; read it like code</td></tr>
  <tr><td><code>apply f</code></td><td>Apply exactly the saved, reviewed plan</td><td>After review, from CI</td></tr>
  <tr><td><code>plan -refresh-only</code></td><td>Show drift: what changed outside Terraform</td><td>Scheduled drift checks; accept drift with <code>apply -refresh-only</code></td></tr>
  <tr><td><code>state list</code> / <code>state show</code></td><td>Inspect state</td><td>Debugging; prefer <code>moved</code>/<code>removed</code> blocks over <code>state mv</code>/<code>rm</code></td></tr>
  <tr><td><code>destroy</code></td><td>Delete everything in this state</td><td>Short-lived environments; never casually on prod</td></tr>
</table>

<h2>Example</h2>
<p>Real runs (Terraform 1.15.4, laptop, local state) with the credential-free <code>local</code> and <code>random</code> providers. The configuration writes one file per service:</p>
<pre><code>terraform {
  required_version = "&gt;= 1.5"
  required_providers {
    local  = { source = "hashicorp/local", version = "~&gt; 2.5" }
    random = { source = "hashicorp/random", version = "~&gt; 3.6" }
  }
}

variable "env" {
  type    = string
  default = "dev"
}

variable "services" {
  type    = list(string)
  default = ["api", "worker", "web"]
}

locals {
  prefix = "shop-&#36;{var.env}"
}

# A data source only reads something that already exists.
data "local_file" "version" {
  filename = "&#36;{path.module}/VERSION"
}

# Resources are things Terraform creates and owns.
resource "random_id" "suffix" {
  byte_length = 2
}

resource "local_file" "config" {
  count    = length(var.services)
  filename = "&#36;{path.module}/out/&#36;{var.services[count.index]}.conf"
  content  = "name=&#36;{local.prefix}-&#36;{var.services[count.index]}-&#36;{random_id.suffix.hex}&#92;nversion=&#36;{trimspace(data.local_file.version.content)}&#92;n"
}

output "files" {
  value = local_file.config[*].filename
}</code></pre>
<p><strong>1. init, plan, apply, plan again.</strong> Plan output trimmed: hash attributes removed.</p>
<pre><code>$ terraform init   # installs hashicorp/local v2.9.1, hashicorp/random v3.9.1, writes .terraform.lock.hcl
$ terraform plan -out=v1.tfplan
  # local_file.config[0] will be created
  + resource "local_file" "config" {
      + content              = (known after apply)
      + filename             = "./out/api.conf"
      + id                   = (known after apply)
    }
  … config[1], config[2], random_id.suffix …
Plan: 4 to add, 0 to change, 0 to destroy.</code></pre>
<pre><code>$ terraform apply v1.tfplan
random_id.suffix: Creation complete after 0s [id=9a4]
local_file.config[0]: Creation complete after 0s [id=54930dd…]
local_file.config[2]: Creation complete after 0s [id=3486d3f…]
local_file.config[1]: Creation complete after 0s [id=9e097ec…]

Apply complete! Resources: 4 added, 0 changed, 0 destroyed.
$ cat out/api.conf
name=shop-dev-api-f5ae
version=1.4.2
$ terraform plan
…
No changes. Your infrastructure matches the configuration.

Terraform has compared your real infrastructure against your configuration
and found no differences, so no changes are needed.</code></pre>
<p><strong>2. Drift.</strong> Someone edits one file by hand and deletes another. The <code>local</code> provider checks content by checksum, so an edited file counts as gone. <code>-refresh-only</code> reports drift without proposing fixes; a normal plan proposes putting things back:</p>
<pre><code>$ echo debug=true &gt;&gt; out/api.conf; rm out/web.conf     # "quick fixes" by hand
$ terraform plan -refresh-only
…
Note: Objects have changed outside of Terraform

Terraform detected the following changes made outside of Terraform since the
last "terraform apply" which may have affected this plan:

  # local_file.config[0] has been deleted
  - resource "local_file" "config" {
      …
  # local_file.config[2] has been deleted
  …
$ terraform plan
…
Plan: 2 to add, 0 to change, 0 to destroy.</code></pre>
<p><strong>3. The count index shift.</strong> Remove <code>"api"</code>, the first item of the list. Everything shifts: <code>[0]</code> becomes worker, <code>[1]</code> becomes web, <code>[2]</code> is out of range. Two replacements and a delete, where one delete was meant. On real infrastructure that is two servers rebuilt for no reason.</p>
<pre><code>$ terraform plan -var='services=["worker","web"]' -out=shift.tfplan
  # local_file.config[0] must be replaced
-/+ resource "local_file" "config" {
      ~ content              = &lt;&lt;-EOT # forces replacement
          - name=shop-dev-api-f5ae
          + name=shop-dev-worker-f5ae
            version=1.4.2
        EOT
      ~ filename             = "./out/api.conf" -&gt; "./out/worker.conf" # forces replacement
      ~ id                   = "54930dd…" -&gt; (known after apply)
        # (2 unchanged attributes hidden)
    }

  # local_file.config[1] must be replaced     (worker.conf -&gt; web.conf, same pattern)
  …

  # local_file.config[2] will be destroyed
  # (because index [2] is out of range for count)
  - resource "local_file" "config" {
      …
      - filename             = "./out/web.conf" -&gt; null
      - id                   = "3486d3f…" -&gt; null
    }

Plan: 2 to add, 0 to change, 3 to destroy.</code></pre>
<p><strong>4. Switch to <code>for_each</code> with <code>moved</code> blocks</strong>, so state addresses are renamed instead of objects replaced:</p>
<pre><code>resource "local_file" "config" {
  for_each = toset(var.services)
  filename = "&#36;{path.module}/out/&#36;{each.key}.conf"
  content  = "name=&#36;{local.prefix}-&#36;{each.key}-&#36;{random_id.suffix.hex}&#92;nversion=&#36;{trimspace(data.local_file.version.content)}&#92;n"
}

# Tell Terraform the objects were renamed, not replaced.
moved {
  from = local_file.config[0]
  to   = local_file.config["api"]
}
moved {
  from = local_file.config[1]
  to   = local_file.config["worker"]
}
moved {
  from = local_file.config[2]
  to   = local_file.config["web"]
}</code></pre>
<pre><code>$ terraform plan -out=moved.tfplan
  # local_file.config[0] has moved to local_file.config["api"]
    resource "local_file" "config" {
        id                   = "54930dd…"
        # (10 unchanged attributes hidden)
    }

  … config[1] → ["worker"], config[2] → ["web"] …
Plan: 0 to add, 0 to change, 0 to destroy.</code></pre>
<p>Now the same list change is what you meant:</p>
<pre><code>$ terraform plan -var='services=["worker","web"]'     # same change, now with for_each
  # local_file.config["api"] will be destroyed
  # (because key ["api"] is not in for_each map)
Plan: 0 to add, 0 to change, 1 to destroy.</code></pre>
<p><strong>5. Secrets in state, and <code>prevent_destroy</code>.</strong> Add a generated password with a lifecycle guard:</p>
<pre><code>resource "random_password" "db" {
  length = 20

  lifecycle {
    prevent_destroy = true
  }
}

output "db_password" {
  value     = random_password.db.result
  sensitive = true
}</code></pre>
<pre><code>$ terraform output
db_password = &lt;sensitive&gt;
…
$ grep '"result"' terraform.tfstate
            "result": "DeP=icO%…",        # the real password, in plain text</code></pre>
<pre><code>$ terraform destroy
…
Error: Instance cannot be destroyed

  on main.tf line 57:
  57: resource "random_password" "db" {

Resource random_password.db has lifecycle.prevent_destroy set, but the plan
calls for this resource to be destroyed. To avoid this error and continue
with the plan, either disable lifecycle.prevent_destroy or reduce the scope
of the plan using the -target option.</code></pre>
<p>With <code>prevent_destroy = false</code>, <code>terraform destroy</code> removed all 5 resources and left the state empty.</p>

<h3>A CI guard in Go: fail if the plan destroys anything</h3>
<p><code>terraform show -json</code> turns a saved plan into JSON; each <code>resource_changes</code> entry has <code>change.actions</code>, where a replacement is <code>["delete","create"]</code> (or <code>["create","delete"]</code> with <code>create_before_destroy</code>). A few lines of Go turn that into a merge check:</p>
<pre><code>// plan is the small part of "terraform show -json" output we need.
type plan struct {
	ResourceChanges []struct {
		Address string &#96;json:"address"&#96;
		Change  struct {
			Actions []string &#96;json:"actions"&#96;
		} &#96;json:"change"&#96;
	} &#96;json:"resource_changes"&#96;
}

// Destroys lists every resource the plan would delete, including
// replacements (actions ["delete","create"] or ["create","delete"]).
func Destroys(planJSON []byte) ([]string, error) {
	var p plan
	if err := json.Unmarshal(planJSON, &amp;p); err != nil {
		return nil, err
	}
	var out []string
	for _, rc := range p.ResourceChanges {
		if slices.Contains(rc.Change.Actions, "delete") {
			out = append(out, fmt.Sprintf("%s %q", rc.Address, rc.Change.Actions))
		}
	}
	return out, nil
}</code></pre>
<pre><code>// Run in CI after "terraform plan -out=$TF_PLAN":
//
//	TF_DIR=../stack TF_PLAN=shift.tfplan go test -v
func TestPlanDestroysNothing(t *testing.T) {
	dir, file := os.Getenv("TF_DIR"), os.Getenv("TF_PLAN")
	if dir == "" || file == "" {
		t.Skip("set TF_DIR and TF_PLAN")
	}
	cmd := exec.Command("terraform", "show", "-json", file)
	cmd.Dir = dir
	out, err := cmd.Output()
	if err != nil {
		t.Fatalf("terraform show: %v", err)
	}
	destroys, err := Destroys(out)
	if err != nil {
		t.Fatal(err)
	}
	for _, d := range destroys {
		t.Errorf("plan deletes %s", d)
	}
	if len(destroys) &gt; 0 {
		t.Log("a human must review this plan before apply")
	}
}</code></pre>
<p>Run on the real <code>count</code> shift plan from step 3, then on the <code>moved</code> plan from step 4:</p>
<pre><code>$ TF_DIR=../stack TF_PLAN=shift.tfplan go test -v
=== RUN   TestPlanDestroysNothing
    guard_test.go:28: plan deletes local_file.config[0] ["delete" "create"]
    guard_test.go:28: plan deletes local_file.config[1] ["delete" "create"]
    guard_test.go:28: plan deletes local_file.config[2] ["delete"]
    guard_test.go:31: a human must review this plan before apply
--- FAIL: TestPlanDestroysNothing (0.35s)
FAIL
exit status 1
FAIL	example.com/planguard	0.721s

$ TF_DIR=../stack TF_PLAN=moved.tfplan go test -v
=== RUN   TestPlanDestroysNothing
--- PASS: TestPlanDestroysNothing (0.10s)
PASS
ok  	example.com/planguard	0.197s</code></pre>

<h3>Illustration: remote state and import on AWS</h3>
<p>For shape only. This was checked with <code>terraform init -backend=false</code> and <code>terraform validate</code> (no credentials needed), and was never planned or applied:</p>
<pre><code># ILLUSTRATION ONLY: validated with "init -backend=false" + "validate".
# Never planned or applied.
terraform {
  required_version = "&gt;= 1.10"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~&gt; 6.0" }
  }
  backend "s3" {
    bucket       = "acme-tfstate"
    key          = "shop/prod/terraform.tfstate"
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true # S3-native lock file, no DynamoDB table
  }
}

provider "aws" {
  region = "eu-west-1"
}

# Adopt a bucket that was created by hand, instead of recreating it.
import {
  to = aws_s3_bucket.assets
  id = "acme-shop-assets-prod"
}

resource "aws_s3_bucket" "assets" {
  bucket = "acme-shop-assets-prod"

  lifecycle {
    prevent_destroy = true
  }
}</code></pre>

<p><strong>Real-world scenario (hypothetical).</strong> A <code>count</code>-based list holds 6 queue worker VMs. A PR removes the second one. The plan says "4 to add, 0 to change, 5 to destroy" in 400 lines, and the reviewer skims it. Apply rebuilds four healthy VMs and the queue backs up for 12 minutes. With <code>for_each</code> the plan says "1 to destroy"; with the guard, the merge waits for a human.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Secrets in state.</strong> Anyone who can read the state can read every generated password. Encrypt the backend, limit read access, and prefer letting the platform own secrets (<a href="#secrets-management">secrets management</a>), passing only references through Terraform.</li>
  <li><strong><code>count</code> over a list of names.</strong> Index shifts replace things you didn't touch. Use <code>for_each</code>, and migrate with <code>moved</code> blocks.</li>
  <li><strong>Manual edits.</strong> Console changes are drift: the next apply reverts them, or worse, a later plan mixes the revert with your real change. Run scheduled <code>plan -refresh-only</code> and fix the code, not the console.</li>
  <li><strong><code>-target</code> as a habit.</strong> It applies part of the graph and leaves the rest unchecked. It is for recovery, not for daily work.</li>
  <li><strong>Unpinned providers and versions.</strong> No version constraint plus no committed lock file means a new provider major can arrive on any run. Pin with <code>~&gt;</code>, commit <code>.terraform.lock.hcl</code>, upgrade in a dedicated PR.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Terraform diffs three things: code, state and reality. Plan shows the diff; apply changes reality and state, never code.</li>
  <li>State is sensitive and shared: remote backend, locking, encryption, small blast radius.</li>
  <li>Prefer <code>for_each</code> to <code>count</code>, and <code>moved</code> / <code>import</code> / <code>removed</code> blocks to state surgery.</li>
  <li>Review saved plans in CI, apply exactly that file, and make destroys need a human.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#infrastructure-as-code">Infrastructure as Code</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#helm-charts">Helm Charts</a> · <a href="#ci-cd">CI/CD</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#real-world-infrastructure-stack">Real-World Infrastructure Stack</a></p>
`;

CONTENT["real-world-infrastructure-stack"] = `
<p class="tldr"><strong>TL;DR</strong>: A real infrastructure stack is four tools stacked in layers, each owning one thing. Docker turns a commit into an immutable image tagged with its git SHA. Helm describes how that image runs. Kubernetes keeps it running. Terraform builds the ground it all stands on: network, cluster, add-ons. Environments differ only in values, changes reach production through Git, and every resource has exactly one owner. Think of a theatre: the set is built once by carpenters (Terraform), the script is printed once (the image), the stage directions say how to perform it (the chart), and the stage manager (Kubernetes) keeps the show running every night. If two people move the same piece of scenery, the show breaks.</p>

<h2>The problem it solves</h2>
<p>The five pages before this one each cover one tool: <a href="#docker">Docker</a>, <a href="#kubernetes">Kubernetes</a>, <a href="#helm-charts">Helm</a>, <a href="#infrastructure-as-code">Infrastructure as Code</a> and <a href="#terraform">Terraform</a>. Each works fine alone. The trouble starts at the seams:</p>
<ul>
  <li>Which version is running in prod? The tag says <code>latest</code>, Git says one commit, the cluster runs another.</li>
  <li>Staging passed, prod failed, because the two environments were built by hand and drifted apart.</li>
  <li>Terraform and Helm both think they own the same Deployment, and each one undoes the other.</li>
  <li>A database password sits in <code>values.yaml</code>, in the Terraform state file and in CI logs.</li>
  <li>A bad deploy is live, and nobody knows the command to go back.</li>
</ul>
<p>This page follows one Go service from commit to running pod, and one infrastructure change through the same pipeline. The Example runs it for real on a local <a href="https://kind.sigs.k8s.io/">kind</a> cluster.</p>

<h2>How it works: the architecture</h2>
<figure class="diagram">
<svg viewBox="0 0 780 430" role="img" aria-label="Architecture: app repo, CI, registry and env config repo feed a GitOps controller that deploys one chart into dev, staging and prod namespaces; an infra repo feeds Terraform, which builds the cluster and add-ons; a secrets manager feeds secrets in.">
  <defs><marker id="arr-rwis-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="30" width="100" height="50" rx="8"/>
  <text x="70" y="52" text-anchor="middle" class="title">Developer</text>
  <text x="70" y="70" text-anchor="middle" class="small">git push</text>
  <path class="line" d="M120 55 H148" marker-end="url(#arr-rwis-1)"/>
  <rect class="box" x="150" y="30" width="160" height="50" rx="8"/>
  <text x="230" y="52" text-anchor="middle" class="title">App repo</text>
  <text x="230" y="70" text-anchor="middle" class="small">code, Dockerfile, chart</text>
  <path class="line" d="M310 55 H338" marker-end="url(#arr-rwis-1)"/>
  <rect class="box accent" x="340" y="30" width="160" height="50" rx="8"/>
  <text x="420" y="52" text-anchor="middle" class="title">CI</text>
  <text x="420" y="70" text-anchor="middle" class="small">test → build → tag = SHA</text>
  <path class="line" d="M500 55 H528" marker-end="url(#arr-rwis-1)"/>
  <rect class="box" x="530" y="30" width="230" height="50" rx="8"/>
  <text x="645" y="52" text-anchor="middle" class="title">Registry</text>
  <text x="645" y="70" text-anchor="middle" class="small">app:8b41d07 @sha256:bc44…</text>
  <path class="line" d="M420 80 V118" marker-end="url(#arr-rwis-1)"/>
  <text x="428" y="104" class="small">PR: bump tag</text>
  <rect class="box" x="340" y="120" width="160" height="50" rx="8"/>
  <text x="420" y="142" text-anchor="middle" class="title">Env config repo</text>
  <text x="420" y="160" text-anchor="middle" class="small">image.tag + values per env</text>
  <path class="line dashed" d="M420 170 V230" marker-end="url(#arr-rwis-1)"/>
  <text x="428" y="192" class="small">pulled</text>
  <text x="742" y="100" text-anchor="end" class="small">pull by tag or digest</text>
  <rect class="box" x="20" y="120" width="160" height="50" rx="8"/>
  <text x="100" y="142" text-anchor="middle" class="title">Infra repo</text>
  <text x="100" y="160" text-anchor="middle" class="small">Terraform modules</text>
  <path class="line" d="M100 170 V218" marker-end="url(#arr-rwis-1)"/>
  <rect class="box accent" x="20" y="220" width="240" height="80" rx="8"/>
  <text x="140" y="244" text-anchor="middle" class="title">Terraform (plan → apply)</text>
  <text x="140" y="264" text-anchor="middle" class="small">network, cluster, node pools,</text>
  <text x="140" y="280" text-anchor="middle" class="small">IAM, platform add-ons</text>
  <path class="line" d="M260 260 H298" marker-end="url(#arr-rwis-1)"/>
  <rect class="box ok" x="20" y="330" width="240" height="60" rx="8"/>
  <text x="140" y="354" text-anchor="middle" class="title">Secrets manager</text>
  <text x="140" y="372" text-anchor="middle" class="small">secret values live only here</text>
  <path class="line dashed" d="M260 360 H298" marker-end="url(#arr-rwis-1)"/>
  <rect class="box muted" x="300" y="200" width="460" height="220" rx="12"/>
  <text x="314" y="220" class="title">Kubernetes cluster</text>
  <path class="line dashed" d="M752 80 V360 H747" marker-end="url(#arr-rwis-1)"/>
  <rect class="box accent" x="316" y="232" width="200" height="50" rx="8"/>
  <text x="416" y="252" text-anchor="middle" class="title">Argo CD / Flux</text>
  <text x="416" y="270" text-anchor="middle" class="small">applies the env repo</text>
  <rect class="box" x="540" y="232" width="205" height="50" rx="8"/>
  <text x="642" y="252" text-anchor="middle" class="title">Platform add-ons</text>
  <text x="642" y="270" text-anchor="middle" class="small">ingress, cert-manager, ESO</text>
  <path class="line" d="M416 282 V305"/>
  <path class="line" d="M383 305 H677"/>
  <path class="line" d="M383 305 V328" marker-end="url(#arr-rwis-1)"/>
  <path class="line" d="M530 305 V328" marker-end="url(#arr-rwis-1)"/>
  <path class="line" d="M677 305 V328" marker-end="url(#arr-rwis-1)"/>
  <rect class="box ok" x="316" y="330" width="135" height="60" rx="8"/>
  <text x="383" y="354" text-anchor="middle" class="title">app-dev</text>
  <text x="383" y="372" text-anchor="middle" class="small">2 pods, auto</text>
  <rect class="box ok" x="463" y="330" width="135" height="60" rx="8"/>
  <text x="530" y="354" text-anchor="middle" class="title">app-staging</text>
  <text x="530" y="372" text-anchor="middle" class="small">3 pods, auto</text>
  <rect class="box ok" x="610" y="330" width="135" height="60" rx="8"/>
  <text x="677" y="354" text-anchor="middle" class="title">app-prod</text>
  <text x="677" y="372" text-anchor="middle" class="small">6 pods, approved</text>
  <text x="530" y="408" text-anchor="middle" class="small">one chart, one image digest; only values differ per environment</text>
</svg>
<figcaption>Two pipelines meet at the cluster. Application changes go app repo → CI → registry + env repo → GitOps controller. Infrastructure changes go infra repo → Terraform. Secret values stay in the secrets manager and are synced in by an add-on such as External Secrets Operator (ESO). Pod counts are illustrative.</figcaption>
</figure>

<h3>The layers, bottom to top</h3>
<ol>
  <li><strong>Foundation and cluster (Terraform).</strong> Network, IAM, DNS, managed databases, the cluster. Rare, risky changes, each one a reviewed plan; remote locked state per environment and layer (<a href="#terraform">Terraform</a>).</li>
  <li><strong>Platform add-ons (Terraform or GitOps, pick one).</strong> Ingress controller, cert-manager, a secrets syncer, the GitOps controller itself.</li>
  <li><strong>Image (Dockerfile + CI).</strong> One image per commit, tagged with the git SHA; the same digest is promoted from dev to prod, never rebuilt (<a href="#docker">Docker</a>).</li>
  <li><strong>Release (Helm, applied by GitOps or CD).</strong> One chart, one <code>values-&lt;env&gt;.yaml</code> per environment; promotion changes <code>image.tag</code> (<a href="#helm-charts">Helm Charts</a>).</li>
  <li><strong>Runtime (Kubernetes).</strong> Controllers keep pods running; fast-changing things like HPA replica counts stay out of Git (<a href="#kubernetes">Kubernetes</a>, <a href="#autoscaling">Autoscaling</a>).</li>
</ol>

<h3>Push-based CD or GitOps?</h3>
<p>In <strong>push-based</strong> CD, the CI pipeline runs <code>helm upgrade</code> or <code>terraform apply</code> against the cluster. In <strong>GitOps</strong>, CI only writes to Git; a controller in the cluster (Argo CD or Flux) pulls the desired state and applies it. The <a href="https://opengitops.dev/">OpenGitOps</a> principles name it: declarative, versioned and immutable, pulled automatically, continuously reconciled.</p>
<table>
  <tr><th></th><th>Push-based (CI runs the deploy)</th><th>GitOps (controller pulls)</th></tr>
  <tr><td>Cluster credentials</td><td>CI holds them, often admin-level</td><td>Stay inside the cluster; CI only needs Git write access</td></tr>
  <tr><td>Drift</td><td>Noticed only if the next run happens to touch it</td><td>Compared continuously; can be reverted automatically (Argo CD <code>selfHeal</code>)</td></tr>
  <tr><td>Rollback</td><td>Re-run an old pipeline or <code>helm rollback</code></td><td><code>git revert</code> the tag bump (<a href="#rollbacks">Rollbacks</a>)</td></tr>
  <tr><td>Audit trail</td><td>Pipeline logs</td><td>Git history: who, what, when, approved by whom</td></tr>
  <tr><td>Cost</td><td>Nothing extra to run</td><td>One more component to install, upgrade and monitor</td></tr>
</table>
<p>A common split: Terraform runs push-based (plan on the PR, apply after review) for the foundation, and GitOps runs the apps. Either way, the deploy itself is a <a href="#rolling-deployments">rolling update</a> or a <a href="#canary-releases">canary</a>, and the pipeline around it is <a href="#ci-cd">CI/CD</a>.</p>

<h3>How a change flows</h3>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Two swimlanes. A code change goes commit, CI build, dev, staging, prod. An infra change goes PR, policy and plan, plan review, apply per environment, nightly drift check.">
  <defs><marker id="arr-rwis-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box muted" x="14" y="20" width="752" height="122" rx="10"/>
  <text x="22" y="64" class="title">Code</text>
  <text x="22" y="82" class="title">change</text>
  <rect class="box accent" x="110" y="40" width="118" height="54" rx="6"/>
  <text x="169" y="62" text-anchor="middle">Commit 8b41d07</text>
  <text x="169" y="80" text-anchor="middle" class="small">PR, tests, review</text>
  <path class="line" d="M228 67 H242" marker-end="url(#arr-rwis-2)"/>
  <rect class="box" x="244" y="40" width="118" height="54" rx="6"/>
  <text x="303" y="62" text-anchor="middle">CI build</text>
  <text x="303" y="80" text-anchor="middle" class="small">image :8b41d07</text>
  <path class="line" d="M362 67 H376" marker-end="url(#arr-rwis-2)"/>
  <rect class="box" x="378" y="40" width="118" height="54" rx="6"/>
  <text x="437" y="62" text-anchor="middle">dev</text>
  <text x="437" y="80" text-anchor="middle" class="small">auto, smoke test</text>
  <path class="line" d="M496 67 H510" marker-end="url(#arr-rwis-2)"/>
  <rect class="box" x="512" y="40" width="118" height="54" rx="6"/>
  <text x="571" y="62" text-anchor="middle">staging</text>
  <text x="571" y="80" text-anchor="middle" class="small">same digest</text>
  <path class="line" d="M630 67 H644" marker-end="url(#arr-rwis-2)"/>
  <rect class="box ok" x="646" y="40" width="112" height="54" rx="6"/>
  <text x="702" y="62" text-anchor="middle">prod</text>
  <text x="702" y="80" text-anchor="middle" class="small">approval, rollout</text>
  <text x="110" y="122" class="small">Rollback: set image.tag back to 3f9c2e1 (a git revert), same path. Minutes, and nothing is rebuilt.</text>
  <rect class="box muted" x="14" y="158" width="752" height="122" rx="10"/>
  <text x="22" y="202" class="title">Infra</text>
  <text x="22" y="220" class="title">change</text>
  <rect class="box accent" x="110" y="178" width="118" height="54" rx="6"/>
  <text x="169" y="200" text-anchor="middle">PR to infra</text>
  <text x="169" y="218" text-anchor="middle" class="small">fmt, validate, lint</text>
  <path class="line" d="M228 205 H242" marker-end="url(#arr-rwis-2)"/>
  <rect class="box" x="244" y="178" width="118" height="54" rx="6"/>
  <text x="303" y="200" text-anchor="middle">Policy + plan</text>
  <text x="303" y="218" text-anchor="middle" class="small">plan posted on PR</text>
  <path class="line" d="M362 205 H376" marker-end="url(#arr-rwis-2)"/>
  <rect class="box" x="378" y="178" width="118" height="54" rx="6"/>
  <text x="437" y="200" text-anchor="middle">Review plan</text>
  <text x="437" y="218" text-anchor="middle" class="small">2nd person reads it</text>
  <path class="line" d="M496 205 H510" marker-end="url(#arr-rwis-2)"/>
  <rect class="box" x="512" y="178" width="118" height="54" rx="6"/>
  <text x="571" y="200" text-anchor="middle">Apply per env</text>
  <text x="571" y="218" text-anchor="middle" class="small">one env at a time</text>
  <path class="line" d="M630 205 H644" marker-end="url(#arr-rwis-2)"/>
  <rect class="box ok" x="646" y="178" width="112" height="54" rx="6"/>
  <text x="702" y="200" text-anchor="middle">Drift check</text>
  <text x="702" y="218" text-anchor="middle" class="small">plan: no changes</text>
  <text x="110" y="260" class="small">Rollback: revert the commit and apply again. A deleted database can't be reverted, so the plan review is the real safety net.</text>
</svg>
<figcaption>Both lanes go through Git, review and the same order of environments. The difference is what "undo" means: an app rollback is a tag change; an infra rollback may be impossible, which is why infra changes are reviewed as plans, not as code alone.</figcaption>
</figure>

<h3>Which tool owns which layer</h3>
<table>
  <tr><th>Layer</th><th>Examples</th><th>Owner</th><th>Changes</th><th>Source of truth</th></tr>
  <tr><td>Foundation</td><td>VPC, subnets, IAM roles, DNS zones, managed DB</td><td>Terraform</td><td>Weeks</td><td>Infra repo + remote state</td></tr>
  <tr><td>Cluster</td><td>Control plane version, node pools</td><td>Terraform</td><td>Months</td><td>Infra repo</td></tr>
  <tr><td>Platform add-ons</td><td>Ingress controller, cert-manager, ESO, Argo CD</td><td>Terraform <em>or</em> GitOps, never both</td><td>Weeks</td><td>Infra repo or platform env repo</td></tr>
  <tr><td>Image</td><td>Go binary on distroless</td><td>Dockerfile + CI</td><td>Every commit</td><td>Registry: tag = git SHA, plus digest</td></tr>
  <tr><td>Release</td><td>Deployment, Service, per-env config</td><td>Helm chart via GitOps or CD</td><td>Every deploy</td><td>Env config repo</td></tr>
  <tr><td>Secrets</td><td>DB password, API keys</td><td>Secrets manager (+ ESO)</td><td>On rotation</td><td>Secrets manager, never Git</td></tr>
  <tr><td>Runtime</td><td>Live replica count, pod placement</td><td>Kubernetes controllers, HPA</td><td>Seconds</td><td>The cluster; keep it out of Git</td></tr>
</table>

<h3>Symptom → layer → fix</h3>
<table>
  <tr><th>Symptom</th><th>Layer</th><th>Likely cause</th><th>Fix</th></tr>
  <tr><td>"Deployed", but users still see the old behaviour</td><td>Image / release</td><td>Mutable tag (<code>latest</code>) cached on nodes, or a manual rollback nobody recorded</td><td>Tag by SHA or pin the digest; smoke-test <code>/version</code> after every deploy</td></tr>
  <tr><td>Every <code>plan</code> or sync wants to reset replicas</td><td>Release vs runtime</td><td>The chart sets <code>replicas</code> and the HPA changes it</td><td>Leave replicas out of the chart when an HPA is on (<a href="#autoscaling">Autoscaling</a>)</td></tr>
  <tr><td>Deploy hangs, pods in <code>ErrImagePull</code></td><td>Image</td><td>Tag never pushed, wrong registry, missing pull secret</td><td>Deploy only digests CI produced; fail fast and roll back automatically</td></tr>
  <tr><td>Works in staging, breaks in prod</td><td>Environment</td><td>Hand-built environments drifted; different images per env</td><td>Same modules, same chart, same digest; only values differ, and the diff is reviewed</td></tr>
  <tr><td>Plan wants to destroy and recreate a cluster or DB</td><td>Foundation</td><td>A renamed resource or an attribute that forces replacement</td><td><code>moved</code> blocks, <code>prevent_destroy</code>, a CI guard on deletes (<a href="#terraform">Terraform</a>)</td></tr>
  <tr><td>A hotfix made with <code>kubectl</code> or <code>helm</code> vanishes, or silently stays forever</td><td>Ownership</td><td>Change made outside the owning tool</td><td>Make every change in Git; let the owner apply it (see the Example)</td></tr>
</table>

<h2>Example</h2>
<p>The whole path, run for real on a laptop: a kind cluster stands in for the managed cluster, and Terraform installs the Helm release directly (push-based) so that one <code>apply</code> covers everything. Every file below was built, linted or applied as shown. Outputs are from one laptop run, trimmed with <code>…</code>; ids and ages will differ on yours. The git SHAs <code>3f9c2e1</code> and <code>8b41d07</code> are made up.</p>

<h3>1. Commit → image tagged with its SHA</h3>
<p>The binary knows its own version, so a test can later ask the running service which commit it is:</p>
<pre><code>// version is stamped at build time: -ldflags "-X main.version=&lt;git sha&gt;".
var version = "dev"

// in main():
mux.HandleFunc("GET /version", func(w http.ResponseWriter, r *http.Request) {
	json.NewEncoder(w).Encode(map[string]string{
		"version": version,
		"env":     os.Getenv("APP_ENV"), // set by the Helm chart per environment
	})
})</code></pre>
<p>The Dockerfile is the short version of the one on the <a href="#docker">Docker</a> page: multi-stage, static binary, distroless, non-root. CI passes the SHA as a build argument:</p>
<pre><code># syntax=docker/dockerfile:1
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY app/ ./app/
ARG VERSION=dev
RUN --mount=type=cache,target=/root/.cache/go-build &#92;
    CGO_ENABLED=0 go build -ldflags "-s -w -X main.version=&#36;{VERSION}" -o /out/app ./app

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/app /app
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app"]</code></pre>
<pre><code>$ docker build --build-arg VERSION=8b41d07 -t swe-e/app:8b41d07 .   # and 3f9c2e1
$ docker images --digests
REPOSITORY   TAG       DIGEST                    IMAGE ID       SIZE
swe-e/app    8b41d07   sha256:bc44a907b15b…      bc44a907b15b   14.9MB
swe-e/app    3f9c2e1   sha256:79a961399e88…      79a961399e88   14.9MB</code></pre>

<h3>2. Image → chart</h3>
<p>Defaults in <code>values.yaml</code>; production overrides only what differs. <code>image.tag</code> has no usable default, so a release can't silently fall back to some old or floating tag:</p>
<pre><code>replicas: 2
image:
  repository: swe-e/app
  tag: ""          # required: the git SHA, set by the pipeline
env: dev
resources:
  requests: { cpu: 50m, memory: 32Mi }
  limits: { memory: 64Mi }</code></pre>
<pre><code># values-prod.yaml
replicas: 6
env: prod
resources:
  requests: { cpu: 250m, memory: 128Mi }
  limits: { memory: 256Mi }</code></pre>
<p>The container part of the template. <code>required</code> fails the render when no tag is given, and <code>GOMEMLIMIT</code> is derived from the memory limit (90%) so the Go GC works to stay under it (<a href="#garbage-collection">Garbage Collection</a>):</p>
<pre><code>      containers:
        - name: app
          image: "{{ .Values.image.repository }}:{{ required "image.tag is required" .Values.image.tag }}"
          imagePullPolicy: IfNotPresent
          env:
            - { name: APP_ENV, value: {{ .Values.env | quote }} }
            - { name: GOMEMLIMIT, value: "{{ div (mul (trimSuffix "Mi" .Values.resources.limits.memory) 9) 10 }}MiB" }
          ports: [{ containerPort: 8080 }]
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }
            periodSeconds: 2
          resources: {{- toYaml .Values.resources | nindent 12 }}</code></pre>
<pre><code>$ helm lint . --set image.tag=x &amp;&amp; helm lint . -f values-prod.yaml --set image.tag=x
==&gt; Linting .
[INFO] Chart.yaml: icon is recommended

1 chart(s) linted, 0 chart(s) failed
…</code></pre>

<h3>3. Chart → cluster, through Terraform</h3>
<p>Both providers point at the kind kubeconfig explicitly: never let a provider fall back to whatever your default kubeconfig happens to point at. <code>atomic</code> makes a failed upgrade roll itself back:</p>
<pre><code>terraform {
  required_version = "&gt;= 1.10"
  required_providers {
    kubernetes = { source = "hashicorp/kubernetes", version = "~&gt; 3.0" }
    helm       = { source = "hashicorp/helm", version = "~&gt; 3.0" }
  }
}

variable "kubeconfig" { type = string } # path to the kind cluster's kubeconfig, never the default
variable "env" { type = string }        # dev | staging | prod
variable "image_tag" { type = string }  # git SHA, set by CI

provider "kubernetes" {
  config_path = var.kubeconfig
}

provider "helm" {
  kubernetes = { config_path = var.kubeconfig }
}

resource "kubernetes_namespace_v1" "app" {
  metadata { name = "app-&#36;{var.env}" }
}

resource "helm_release" "app" {
  name      = "app"
  namespace = kubernetes_namespace_v1.app.metadata[0].name
  chart     = "&#36;{path.module}/../chart"
  values    = fileexists("&#36;{path.module}/../chart/values-&#36;{var.env}.yaml") ? [file("&#36;{path.module}/../chart/values-&#36;{var.env}.yaml")] : []
  set = [
    { name = "image.tag", value = var.image_tag },
    { name = "env", value = var.env },
  ]
  wait    = true # apply fails if pods never become Ready...
  atomic  = true # ...and Helm rolls the release back
  timeout = 120
}

output "release" {
  value = "&#36;{helm_release.app.name} rev &#36;{helm_release.app.metadata.revision} in &#36;{helm_release.app.namespace}"
}</code></pre>
<pre><code>$ terraform apply -var-file=dev.tfvars -var image_tag=3f9c2e1
…
Plan: 2 to add, 0 to change, 0 to destroy.
kubernetes_namespace_v1.app: Creation complete after 1s [id=app-dev]
helm_release.app: Creation complete after 10s [id=app]

Apply complete! Resources: 2 added, 0 changed, 0 destroyed.
release = "app rev 1 in app-dev"

$ kubectl -n app-dev get deploy,pods,svc     # columns trimmed
NAME                            READY   UP-TO-DATE   AVAILABLE   IMAGES
deployment.apps/app             2/2     2            2           swe-e/app:3f9c2e1
NAME                      READY   STATUS    RESTARTS   AGE
pod/app-6c8dd84c9-pqnf5   1/1     Running   0          18s
pod/app-6c8dd84c9-zvn7f   1/1     Running   0          18s
NAME          TYPE        CLUSTER-IP    PORT(S)
service/app   ClusterIP   10.96.19.98   80/TCP

$ terraform plan -var-file=dev.tfvars -var image_tag=3f9c2e1
No changes. Your infrastructure matches the configuration.</code></pre>

<h3>4. A smoke test that knows which commit should answer</h3>
<p>Pods being Ready only proves that <em>something</em> answers <code>/healthz</code>. This test also proves it is the commit the pipeline meant to ship, in the right environment:</p>
<pre><code>package smoke

import (
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

// Run after every deploy:
//   SMOKE_URL=http://localhost:18080 WANT_VERSION=&lt;git sha&gt; WANT_ENV=dev go test ./smoke -v
func TestDeployedService(t *testing.T) {
	base := os.Getenv("SMOKE_URL")
	if base == "" {
		t.Skip("SMOKE_URL not set")
	}
	client := &amp;http.Client{Timeout: 3 * time.Second}

	resp, err := client.Get(base + "/healthz")
	if err != nil {
		t.Fatalf("healthz: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("healthz: status %d", resp.StatusCode)
	}

	resp, err = client.Get(base + "/version")
	if err != nil {
		t.Fatalf("version: %v", err)
	}
	defer resp.Body.Close()
	var got struct{ Version, Env string }
	if err := json.NewDecoder(resp.Body).Decode(&amp;got); err != nil {
		t.Fatalf("version: %v", err)
	}
	// The pipeline deployed one SHA; prove that SHA is what answers.
	if want := os.Getenv("WANT_VERSION"); !strings.EqualFold(got.Version, want) {
		t.Fatalf("version = %q, want %q (old pods still serving?)", got.Version, want)
	}
	if want := os.Getenv("WANT_ENV"); got.Env != want {
		t.Fatalf("env = %q, want %q", got.Env, want)
	}
	t.Logf("healthz ok, version %s, env %s", got.Version, got.Env)
}</code></pre>
<pre><code>$ kubectl -n app-dev port-forward svc/app 18080:80 &amp;
$ SMOKE_URL=http://localhost:18080 WANT_VERSION=3f9c2e1 WANT_ENV=dev go test ./smoke -v
=== RUN   TestDeployedService
    smoke_test.go:46: healthz ok, version 3f9c2e1, env dev
--- PASS: TestDeployedService (0.01s)
PASS
ok  	example.com/rwis/smoke	0.374s</code></pre>

<h3>5. A code change: bump the tag</h3>
<p>The only input that changes is <code>image_tag</code>. The plan shows one in-place update and nothing else, which is exactly what a reviewer wants to see:</p>
<pre><code>$ terraform plan -var-file=dev.tfvars -var image_tag=8b41d07 -out=bump.plan
  # helm_release.app will be updated in-place
  ~ resource "helm_release" "app" {
      …
      ~ set                        = [
          ~ {
                name  = "image.tag"
              ~ value = "3f9c2e1" -&gt; "8b41d07"
            },
            # (1 unchanged element hidden)
        ]
    }
Plan: 0 to add, 1 to change, 0 to destroy.

$ terraform apply bump.plan
helm_release.app: Modifications complete after 2s [id=app]
Apply complete! Resources: 0 added, 1 changed, 0 destroyed.
release = "app rev 2 in app-dev"

$ kubectl -n app-dev rollout status deploy/app
deployment "app" successfully rolled out
$ kubectl -n app-dev get rs
NAME            DESIRED   CURRENT   READY   AGE   IMAGES
app-6c8dd84c9   0         0         0       35s   swe-e/app:3f9c2e1
app-dc7d96956   2         2         2       2s    swe-e/app:8b41d07
$ … go test ./smoke -v    (WANT_VERSION=8b41d07)
    smoke_test.go:46: healthz ok, version 8b41d07, env dev
--- PASS: TestDeployedService (0.01s)</code></pre>
<p>The old ReplicaSet is kept at 0 replicas: that is Kubernetes' own rollback path.</p>

<h3>6. A bad deploy rolls itself back</h3>
<p>Now a tag that was never built, the classic "CI deployed before the push finished". The new pod can't pull its image; the readiness gate keeps the old pods serving; after the 120 s timeout Helm rolls back:</p>
<pre><code>$ terraform apply -var-file=dev.tfvars -var image_tag=deadbee
helm_release.app: Still modifying... [id=app, 02m00s elapsed]
Error: Error upgrading chart
Upgrade failed: release app failed, and has been rolled back due to atomic
being set: context deadline exceeded

$ kubectl -n app-dev get pods          # 40 s into the apply
NAME                   READY   STATUS         RESTARTS   AGE
app-589c749dbd-nl5tz   0/1     ErrImagePull   0          40s
app-dc7d96956-4wdfp    1/1     Running        0          63s
app-dc7d96956-4z4h5    1/1     Running        0          64s

$ helm -n app-dev history app        # columns trimmed
REVISION  STATUS      DESCRIPTION
1         superseded  Install complete
2         superseded  Upgrade complete
3         failed      Upgrade "app" failed: context deadline exceeded
4         deployed    Rollback to 2</code></pre>
<p>Users never lost capacity: the rolling update added one new pod and removed none, because it never became Ready. With <code>wait = false</code>, the apply would have reported success at once.</p>

<h3>7. Two owners for one thing</h3>
<p>Now someone fixes things by hand. First, <code>kubectl scale</code>; then a <code>helm rollback</code> to the first revision:</p>
<pre><code>$ kubectl -n app-dev scale deploy/app --replicas=5
$ terraform plan -var-file=dev.tfvars -var image_tag=8b41d07
No changes. Your infrastructure matches the configuration.

$ helm -n app-dev rollback app 1 --wait
Rollback was a success! Happy Helming!
$ terraform plan -var-file=dev.tfvars -var image_tag=8b41d07
Note: Objects have changed outside of Terraform
  # helm_release.app has changed
      ~ metadata = {
          ~ revision       = 2 -&gt; 5
…
You can apply this plan to save these new output values to the Terraform
state, without changing any real infrastructure.

$ … go test ./smoke    (WANT_VERSION=8b41d07)
--- FAIL: TestDeployedService (0.01s)
    smoke_test.go:41: version = "3f9c2e1", want "8b41d07" (old pods still serving?)
FAIL</code></pre>
<p>Terraform's <code>helm_release</code> compares the <em>release</em> (chart and values it sent), not the live objects. So it saw neither the extra replicas nor the old image. Git and the Terraform state both say <code>8b41d07</code>; the cluster runs <code>3f9c2e1</code>. Only the smoke test noticed.</p>
<p>It gets worse. In the same run, one unrelated extra <code>set</code> value was applied: Helm re-sent all values, including <code>image.tag=8b41d07</code>, and the deployment was back on <code>8b41d07</code>. A <strong>hypothetical</strong> night: at 02:10 the on-call engineer runs <code>helm rollback</code> on prod to stop a 30% error rate from <code>8b41d07</code>; at 10:30 a teammate's unrelated replica change is applied, silently redeploys <code>8b41d07</code>, and the errors return. The fix is process: roll back by reverting the tag in Git, so the owner applies it and the record matches reality. A GitOps controller with self-heal would also have reverted both manual changes.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Two tools managing the same resource.</strong> Terraform and Argo CD both installing the ingress controller, or Helm and an HPA both setting replicas, means each undoes the other, or (as above) one never sees the other's change. Write down the owner per layer and enforce it.</li>
  <li><strong>Mutable tags.</strong> <code>latest</code> or <code>v1</code> can point at a different image tomorrow, and a node with <code>IfNotPresent</code> may keep running yesterday's. Tag by git SHA, promote the digest, and never rebuild an image per environment.</li>
  <li><strong>Secrets leaking into state and values.</strong> Anything passed to a Terraform resource, including a <code>helm_release</code> value, is stored in the state file in plain text (write-only arguments, such as this provider's <code>set_wo</code>, are the exception). Keep values in a secrets manager and sync them in-cluster; Terraform should only know the secret's name (<a href="#secrets-management">Secrets Management</a>, <a href="#iam">IAM</a>).</li>
  <li><strong>Snowflake environments.</strong> If staging was built by hand, a green staging run proves little. Build every environment from the same modules and chart; let values differ, and keep that diff small enough to review.</li>
  <li><strong>No rollback path.</strong> "Re-run the old pipeline" fails when the old image was garbage-collected from the registry or the old chart no longer renders. Keep old images, use <code>wait</code> plus automatic rollback on deploy, and practise a rollback before you need one (<a href="#rollbacks">Rollbacks</a>).</li>
  <li><strong>Ready is not "the right version".</strong> Probes only show that pods answer. Check the version and environment after every deploy, like the smoke test above (<a href="#health-checks">Health Checks</a>).</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Stack the tools by layer: Terraform for foundation and cluster, Docker for the image, Helm for the release, Kubernetes for runtime, and exactly one owner per resource.</li>
  <li>Build one image per commit, tag it with the SHA, and promote the same digest through dev, staging and prod; only values differ.</li>
  <li>Every change goes through Git, including rollbacks. A manual fix that the owning tool can't see will come back to bite you.</li>
  <li>Deploy with <code>wait</code> and automatic rollback, then prove the right version answers with a smoke test.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#docker">Docker</a> · <a href="#kubernetes">Kubernetes</a> · <a href="#helm-charts">Helm Charts</a> · <a href="#infrastructure-as-code">Infrastructure as Code</a> · <a href="#terraform">Terraform</a> · <a href="#ci-cd">CI/CD</a></p>
`;

