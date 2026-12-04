CONTENT["backups"] = `
<p class="tldr"><strong>TL;DR</strong>: A backup is a copy of your data that lives somewhere else and lets you go back in time: before the bad migration, the <code>DELETE</code> without a <code>WHERE</code>, the ransomware. Think of save points in a game: replication keeps a second player in sync, mistakes included; a save point lets you reload from before the mistake. A backup only counts once you have restored it and checked the data.</p>

<h2>The problem it solves</h2>
<p><a href="#replication">Replication</a> and <a href="#failover">failover</a> protect you from losing a <em>machine</em>. They do nothing against losing <em>data</em>: a bad <code>DELETE</code>, a buggy migration or an attacker's <code>DROP</code> reaches every replica within milliseconds. Disks fail, cloud accounts get compromised, an engineer runs a command on the wrong host. The only fix for "the data is wrong now" is a copy from <em>before</em>, stored where the same mistake, outage or attacker cannot reach it. Two numbers describe it: how much recent data you can lose (the recovery point, RPO) and how long the restore takes (part of the recovery time, RTO; see <a href="#disaster-recovery">disaster recovery</a>).</p>

<h2>How it works</h2>
<p><strong>Full, incremental, differential.</strong> A <em>full</em> backup copies everything. An <em>incremental</em> copies what changed since the previous backup of any kind: small and fast to take, but a restore needs the full plus every incremental in the chain. A <em>differential</em> copies what changed since the last <em>full</em>: it grows each day, but a restore needs only two pieces. Real tools mix them, for example a weekly full plus daily incrementals. PostgreSQL 17 added incremental physical backups (<code>pg_basebackup --incremental</code>, then <code>pg_combinebackup</code> to rebuild a full one at restore time).</p>
<figure class="diagram">
<svg viewBox="0 0 780 270" role="img" aria-label="Two rows over Sunday to Thursday. Incremental: a full backup on Sunday, then small daily changes; restoring Thursday needs the full plus all four incrementals. Differential: a full on Sunday, then growing backups of all changes since Sunday; restoring Thursday needs the full plus Thursday only.">
  <defs><marker id="arr-bak-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="220" y="34" text-anchor="middle" class="title">Sun</text>
  <text x="330" y="34" text-anchor="middle" class="title">Mon</text>
  <text x="440" y="34" text-anchor="middle" class="title">Tue</text>
  <text x="550" y="34" text-anchor="middle" class="title">Wed</text>
  <text x="660" y="34" text-anchor="middle" class="title">Thu</text>
  <text x="20" y="74" class="title">incremental</text>
  <text x="20" y="92" class="small">Δ since previous backup</text>
  <rect class="box accent" x="175" y="50" width="90" height="60" rx="8"/>
  <text x="220" y="76" text-anchor="middle" class="title">full</text>
  <text x="220" y="92" text-anchor="middle" class="small">everything</text>
  <rect class="box ok" x="285" y="90" width="90" height="20" rx="4"/>
  <text x="330" y="104" text-anchor="middle">+ Mon Δ</text>
  <rect class="box ok" x="395" y="90" width="90" height="20" rx="4"/>
  <text x="440" y="104" text-anchor="middle">+ Tue Δ</text>
  <rect class="box ok" x="505" y="90" width="90" height="20" rx="4"/>
  <text x="550" y="104" text-anchor="middle">+ Wed Δ</text>
  <rect class="box ok" x="615" y="90" width="90" height="20" rx="4"/>
  <text x="660" y="104" text-anchor="middle">+ Thu Δ</text>
  <text x="440" y="132" text-anchor="middle" class="small">restore Thu = full + Mon + Tue + Wed + Thu: 5 pieces, every link must be good</text>
  <text x="20" y="194" class="title">differential</text>
  <text x="20" y="212" class="small">Δ since last full</text>
  <rect class="box accent" x="175" y="170" width="90" height="60" rx="8"/>
  <text x="220" y="196" text-anchor="middle" class="title">full</text>
  <text x="220" y="212" text-anchor="middle" class="small">everything</text>
  <rect class="box muted" x="285" y="210" width="90" height="20" rx="4"/>
  <text x="330" y="224" text-anchor="middle">Mon Δ</text>
  <rect class="box muted" x="395" y="200" width="90" height="30" rx="4"/>
  <text x="440" y="219" text-anchor="middle">Mon–Tue Δ</text>
  <rect class="box muted" x="505" y="190" width="90" height="40" rx="4"/>
  <text x="550" y="214" text-anchor="middle">Mon–Wed Δ</text>
  <rect class="box ok" x="615" y="180" width="90" height="50" rx="4"/>
  <text x="660" y="209" text-anchor="middle">Mon–Thu Δ</text>
  <text x="440" y="252" text-anchor="middle" class="small">restore Thu = full + Thu: 2 pieces, but each differential grows until the next full</text>
</svg>
<figcaption>Box height is backup size. Green boxes are what you need to restore Thursday.</figcaption>
</figure>

<p><strong>Logical vs physical.</strong> A <em>logical</em> backup (<code>pg_dump</code>, <code>mysqldump</code>) stores SQL-level content: table definitions and rows. It is portable across versions and platforms and can restore one table, but restoring means re-inserting every row and rebuilding every index, which gets slow on large databases. A <em>physical</em> backup (<code>pg_basebackup</code>, file-system copies) stores the database's data files as they are. Restore is a file copy, it works only with the same major version, and it is all or nothing for the cluster. Only physical backups can be combined with the write-ahead log (WAL) for point-in-time recovery; the PostgreSQL docs say outright that <code>pg_dump</code> output cannot be used for that.</p>

<p><strong>Snapshots are not backups until they leave home.</strong> A storage snapshot (EBS, LVM, ZFS, a managed database snapshot) is fast and cheap, because it shares blocks with the live volume. But it usually lives in the same account and region, under the same credentials. Copy snapshots to another account or region to make them a backup. Also, a volume snapshot of a running database is only <em>crash-consistent</em>: like pulling the power. PostgreSQL recovers from that, provided all its volumes are captured at the same instant.</p>

<table>
  <tr><th>Type</th><th>What it copies</th><th>Size</th><th>Restore</th><th>PITR?</th><th>Watch out for</th></tr>
  <tr><td><strong>Full</strong></td><td>everything</td><td>largest</td><td>one piece, simplest</td><td>with WAL</td><td>slow to take daily on big data</td></tr>
  <tr><td><strong>Incremental</strong></td><td>changes since the last backup</td><td>smallest</td><td>full + every link in the chain</td><td>with WAL</td><td>one broken link breaks every later restore</td></tr>
  <tr><td><strong>Differential</strong></td><td>changes since the last full</td><td>grows until the next full</td><td>full + latest differential</td><td>with WAL</td><td>late in the cycle it is almost a full</td></tr>
  <tr><td><strong>Logical</strong> (<code>pg_dump</code>)</td><td>schema + rows as SQL data</td><td>small (no indexes, no bloat); 730 KB here</td><td>replay inserts, rebuild indexes: slowest on big data</td><td>no</td><td>must use a <code>pg_dump</code> at least as new as the server</td></tr>
  <tr><td><strong>Physical</strong> (<code>pg_basebackup</code>)</td><td>data files of the whole cluster</td><td>larger (indexes, catalogs); 5.2 MB here</td><td>copy files, replay WAL: fast</td><td>yes, with a WAL archive</td><td>same major version; whole cluster only</td></tr>
  <tr><td><strong>Snapshot</strong> (EBS, LVM, ZFS)</td><td>storage blocks</td><td>only changed blocks</td><td>very fast (lazy load)</td><td>no, unless managed by the DB service</td><td>same account and region until copied out</td></tr>
  <tr><td><strong>Continuous WAL archive</strong></td><td>every change, as it commits</td><td>proportional to write volume</td><td>base backup + replay</td><td>yes, to the second</td><td>a gap in the archive stops recovery at the gap</td></tr>
</table>

<h3>Point-in-time recovery</h3>
<p>PostgreSQL writes every change to the WAL before it changes data files. Set <code>archive_mode = on</code> and an <code>archive_command</code>, and every finished 16 MB WAL segment is copied to an archive. To recover, restore a base backup, set <code>restore_command</code> (how to fetch archived segments) and <code>recovery_target_time</code>, and create a <code>recovery.signal</code> file. The server replays WAL and stops at the target; <code>recovery_target_action</code> defaults to <code>pause</code>, so you can look before you <code>promote</code>. The recovered server starts a new <em>timeline</em>, so its WAL never overwrites the old history. <code>archive_timeout</code> forces a segment switch on a quiet server, which bounds how old the newest archived change can be.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Timeline: a base backup on Sunday at 02:00, then a continuous WAL archive. A bad DELETE at 14:07:31. Point-in-time recovery restores the base backup and replays WAL up to 14:07:30, losing nothing. With only a nightly dump you go back to 02:00 and lose the day.">
  <defs><marker id="arr-bak-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M40 170 H750"/>
  <rect class="box accent" x="40" y="70" width="130" height="50" rx="8"/>
  <text x="105" y="91" text-anchor="middle" class="title">base backup</text>
  <text x="105" y="107" text-anchor="middle" class="small">Sun 02:00</text>
  <path class="line" d="M105 120 V162" marker-end="url(#arr-bak-2)"/>
  <rect class="box ok" x="190" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="238" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="286" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="334" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="382" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="430" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="478" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="526" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="574" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="622" y="132" width="40" height="26" rx="3"/>
  <rect class="box ok" x="670" y="132" width="40" height="26" rx="3"/>
  <text x="380" y="120" text-anchor="middle" class="small">WAL archive: every committed change, in order</text>
  <path class="line accent dashed" d="M588 60 V200"/>
  <text x="583" y="54" text-anchor="end" class="small">recovery_target_time 14:07:30</text>
  <path class="line bad" d="M612 60 V200"/>
  <text x="618" y="74" text-anchor="start" class="small">14:07:31</text>
  <text x="618" y="90" text-anchor="start" class="small">DELETE FROM orders</text>
  <path class="line ok" d="M105 228 H584" marker-end="url(#arr-bak-2)"/>
  <text x="345" y="220" text-anchor="middle" class="small">restore = base backup + replay WAL up to the target: nothing lost</text>
  <path class="line bad dashed" d="M105 262 H608"/>
  <path class="line bad" d="M105 254 V270"/>
  <path class="line bad" d="M608 254 V270"/>
  <text x="356" y="288" text-anchor="middle" class="small">nightly dump only: back to 02:00, every order since then is lost</text>
</svg>
<figcaption>Point-in-time recovery: a physical base backup plus the WAL after it lets you stop the replay one second before the mistake. Times are a hypothetical example.</figcaption>
</figure>

<h3>3-2-1, immutability, retention, encryption</h3>
<ul>
  <li><strong>3-2-1</strong> (commonly credited to photographer Peter Krogh): 3 copies of the data, on 2 different kinds of storage, 1 of them off-site. Backup vendors (Veeam among them) extend it to <strong>3-2-1-1-0</strong>: plus 1 copy that is offline, air-gapped or immutable, and 0 errors when the backup is verified by a restore.</li>
  <li><strong>Immutable copies against ransomware.</strong> An attacker with your production credentials will delete your backups first. Object stores can enforce write-once-read-many: S3 Object Lock (it needs bucket versioning) has <em>governance</em> mode, where users with the <code>s3:BypassGovernanceRetention</code> permission can still delete, and <em>compliance</em> mode, where nobody, not even the account's root user, can delete or shorten the retention until it expires. Put backups in a separate account whose credentials production never holds.</li>
  <li><strong>Retention.</strong> A common scheme keeps dailies for a week, weeklies for a month and monthlies for a year. Keep it long enough to cover how long a silent corruption can go unnoticed. Legal rules can also set the minimum or the maximum, for example when personal data must be deleted.</li>
  <li><strong>Encryption.</strong> Backups contain all your data, so encrypt them (<a href="#encryption-at-rest">encryption at rest</a>). Then the key becomes part of the backup: if the key lives only in the account you just lost, the backup is noise. Store and test key access separately.</li>
</ul>

<h3>Restore testing</h3>
<p>The only proof that a backup works is a restore. A job that exits 0 shows that a command ran, not that the file holds your data. Automate the restore: restore into a scratch database on a schedule, compare row counts and checksums with what the backup should contain, run a smoke test of the app against it, and record how long it took. That duration is your real restore time.</p>
<figure class="diagram">
<svg viewBox="0 0 780 296" role="img" aria-label="Top row: a typical backup job runs pg_dump, uploads, and shows green when the exit code is 0, which stays green for many silent failures. Bottom row: take backup with a manifest, copy off-site and locked, restore into a scratch database, compare counts and checksums, run an app smoke test, record restore time and age, and alert on any failure.">
  <defs><marker id="arr-bak-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="26" class="title">what most jobs check: "backup succeeded"</text>
  <rect class="box" x="20" y="40" width="170" height="50" rx="8"/>
  <text x="105" y="69" text-anchor="middle">cron runs pg_dump</text>
  <path class="line" d="M190 65 H238" marker-end="url(#arr-bak-3)"/>
  <rect class="box" x="240" y="40" width="170" height="50" rx="8"/>
  <text x="325" y="69" text-anchor="middle">upload to bucket</text>
  <path class="line" d="M410 65 H458" marker-end="url(#arr-bak-3)"/>
  <rect class="box ok" x="460" y="40" width="170" height="50" rx="8"/>
  <text x="545" y="61" text-anchor="middle">dashboard: green</text>
  <text x="545" y="77" text-anchor="middle" class="small">job exit code 0</text>
  <text x="20" y="116" class="small">still green when: the dump tool is the wrong version · the file is empty · it dumped the wrong database ·</text>
  <text x="20" y="132" class="small">the encryption key is gone · the failure email bounced · the restore takes 18 hours</text>
  <text x="20" y="172" class="title">what proves you can recover: "restore verified"</text>
  <rect class="box" x="15" y="188" width="110" height="54" rx="8"/>
  <text x="70" y="211" text-anchor="middle">take backup</text>
  <text x="70" y="227" text-anchor="middle" class="small">+ manifest</text>
  <path class="line" d="M125 215 H141" marker-end="url(#arr-bak-3)"/>
  <rect class="box" x="143" y="188" width="110" height="54" rx="8"/>
  <text x="198" y="211" text-anchor="middle">copy off-site,</text>
  <text x="198" y="227" text-anchor="middle" class="small">locked, other acct</text>
  <path class="line" d="M253 215 H269" marker-end="url(#arr-bak-3)"/>
  <rect class="box accent" x="271" y="188" width="110" height="54" rx="8"/>
  <text x="326" y="211" text-anchor="middle">restore into</text>
  <text x="326" y="227" text-anchor="middle" class="small">scratch DB</text>
  <path class="line" d="M381 215 H397" marker-end="url(#arr-bak-3)"/>
  <rect class="box accent" x="399" y="188" width="110" height="54" rx="8"/>
  <text x="454" y="211" text-anchor="middle">compare counts</text>
  <text x="454" y="227" text-anchor="middle" class="small">+ checksums</text>
  <path class="line" d="M509 215 H525" marker-end="url(#arr-bak-3)"/>
  <rect class="box accent" x="527" y="188" width="110" height="54" rx="8"/>
  <text x="582" y="211" text-anchor="middle">app smoke test</text>
  <text x="582" y="227" text-anchor="middle" class="small">read + write</text>
  <path class="line" d="M637 215 H653" marker-end="url(#arr-bak-3)"/>
  <rect class="box accent" x="655" y="188" width="110" height="54" rx="8"/>
  <text x="710" y="211" text-anchor="middle">record restore</text>
  <text x="710" y="227" text-anchor="middle" class="small">time + age</text>
  <path class="line bad dashed" d="M710 242 V266 H70 V246" marker-end="url(#arr-bak-3)"/>
  <text x="390" y="284" text-anchor="middle" class="small">alert when any step fails, or the newest verified restore is older than the RPO allows</text>
</svg>
<figcaption>The top pipeline measures that a job ran. The bottom one measures that you can get the data back, and how long it takes.</figcaption>
</figure>

<h2>Example</h2>
<p>All of this ran on a laptop, against <code>postgres:17-alpine</code> containers. A Docker volume stands in for an off-site bucket. The source has WAL archiving on:</p>
<pre><code># Source database with WAL archiving on.
docker run -d --name swe-dr-a-src --label $L -e POSTGRES_PASSWORD=$PW -e POSTGRES_DB=shop &#92;
  -v swe-dr-a-bak:/backup -p 127.0.0.1:55431:5432 $IMG &#92;
  -c wal_level=replica -c archive_mode=on -c archive_timeout=60 &#92;
  -c archive_command='test ! -f /backup/wal/%f &amp;&amp; cp %p /backup/wal/%f' &gt;/dev/null</code></pre>
<p>Load 100,000 orders, then take the nightly backups. <code>-c fast</code> asks for an immediate checkpoint; without it, <code>pg_basebackup</code> waits for a spread checkpoint, and in our first run that took 1 minute 38 seconds on an idle database.</p>
<pre><code>time docker exec swe-dr-a-src pg_dump -U postgres -d shop -Fc -f /backup/shop.dump
time docker exec swe-dr-a-src pg_basebackup -U postgres -D /backup/base -Ft -z -X stream -c fast</code></pre>
<p>Each night the job also restores the dump into a scratch container and runs this test. The fingerprint reads the table in one query, so it is one consistent snapshot:</p>
<pre><code>type Fingerprint struct {
	Rows  int64
	MaxID int64
	MD5   string
}

// TableFingerprint reads the whole table in one consistent snapshot.
// One md5 over all rows is fine for ~1M rows; hash per id range beyond that.
func TableFingerprint(ctx context.Context, conn *pgx.Conn) (Fingerprint, error) {
	var f Fingerprint
	err := conn.QueryRow(ctx, &#96;
		SELECT count(*), coalesce(max(id), 0),
		       coalesce(md5(string_agg(o::text, ',' ORDER BY id)), '')
		FROM orders o&#96;).Scan(&amp;f.Rows, &amp;f.MaxID, &amp;f.MD5)
	return f, err
}</code></pre>
<pre><code>// TestRestoreMatchesSource is the "restore verified" step of a backup job:
// restore the fresh dump somewhere, then compare it with the source snapshot.
func TestRestoreMatchesSource(t *testing.T) {
	src, dst := os.Getenv("SRC_DSN"), os.Getenv("RESTORE_DSN")
	if src == "" || dst == "" {
		t.Skip("set SRC_DSN and RESTORE_DSN")
	}
	ctx := context.Background()
	want, err := fingerprintOf(ctx, src)
	if err != nil {
		t.Fatalf("source: %v", err)
	}
	got, err := fingerprintOf(ctx, dst)
	if err != nil {
		t.Fatalf("restore: %v", err) // an unreadable backup is a failed backup
	}
	t.Logf("source:  %v", want)
	t.Logf("restore: %v", got)
	if got != want {
		t.Fatalf("restore does not match source")
	}
}</code></pre>
<pre><code>== 2. nightly backups (laptop run, timings trimmed)
pg_dump -Fc            real 0m0.13s
pg_basebackup -c fast  real 0m0.54s
730.1K  /backup/shop.dump
  5.2M  /backup/base/base.tar.gz        (the whole cluster, catalogs included)
 16.7K  /backup/base/pg_wal.tar.gz
177.3K  /backup/base/backup_manifest

== 2b. nightly restore test: restore the dump into a scratch container, compare
=== RUN   TestRestoreMatchesSource
    verify_test.go:25: source:  rows=100000 max_id=100000 md5=b38451f23641…
    verify_test.go:26: restore: rows=100000 max_id=100000 md5=b38451f23641…
--- PASS: TestRestoreMatchesSource (0.11s)
PASS</code></pre>
<p>Then 2,000 more orders arrive during the day, and someone runs <code>DELETE FROM orders</code> without a <code>WHERE</code>. Recovery path A restores last night's dump into a fresh container. Path B is PITR: unpack the base backup into a fresh data directory, point it at the WAL archive and stop just before the <code>DELETE</code>:</p>
<pre><code>docker run --rm --label $L -v swe-dr-a-bak:/backup:ro -v swe-dr-a-pitrdata:/pgdata $IMG sh -c "
  tar -xzf /backup/base/base.tar.gz -C /pgdata &amp;&amp;
  tar -xzf /backup/base/pg_wal.tar.gz -C /pgdata/pg_wal &amp;&amp;
  echo &#92;"restore_command = 'cp /backup/wal/%f %p'&#92;" &gt;&gt; /pgdata/postgresql.auto.conf &amp;&amp;
  echo &#92;"recovery_target_time = '$TARGET'&#92;" &gt;&gt; /pgdata/postgresql.auto.conf &amp;&amp;
  echo &#92;"recovery_target_action = 'promote'&#92;" &gt;&gt; /pgdata/postgresql.auto.conf &amp;&amp;
  touch /pgdata/recovery.signal &amp;&amp; chown -R postgres:postgres /pgdata &amp;&amp; chmod 700 /pgdata"</code></pre>
<pre><code>== 3. the day goes on: 2,000 more orders
102000
last good moment: 2026-12-04 10:51:00.519767+00
rows=102000 max_id=102000 md5=c50c99d647fd…     (fingerprint of the source, for later)

== 4. the incident
$ psql -c "DELETE FROM orders"          # forgot the WHERE
0                                       (rows left)
$ ls /backup/wal
000000010000000000000001
000000010000000000000002
000000010000000000000003
000000010000000000000003.00000028.backup
000000010000000000000004

== 5a. restore the dump into a fresh container
pg_restore             real 0m0.18s
100000                                  (rows: the 2,000 orders since the dump are gone)

== 5b. point-in-time recovery into a fresh container
LOG:  restored log file "000000010000000000000003" from archive
LOG:  starting point-in-time recovery to 2026-12-04 10:51:00.519767+00
LOG:  restored log file "000000010000000000000004" from archive
LOG:  recovery stopping before commit of transaction 742, time 2026-12-04 10:51:01.80241+00
LOG:  selected new timeline ID: 2
LOG:  database system is ready to accept connections
102000

== 6. fingerprints of the two restores
rows=102000 max_id=102000 md5=c50c99d647fd…     PITR: identical to the source before the DELETE
rows=100000 max_id=100000 md5=b38451f23641…     dump: identical to last night</code></pre>
<p>The dump gives back 100,000 rows: everything since the backup is gone, so the RPO is "since last night". PITR gives back all 102,000 rows, and the fingerprint matches the one taken from the source a second before the <code>DELETE</code>. The log shows why: replay stopped "before commit of transaction 742", the <code>DELETE</code>, and the server moved to timeline 2.</p>

<h3>A real one: GitLab.com, 31 January 2017</h3>
<p>From GitLab's own postmortem. While fighting replication lag, an engineer meant to wipe the PostgreSQL data directory on the secondary and ran the command on the primary; about 300 GB was gone before it was stopped. Then the backups failed one by one:</p>
<ul>
  <li>The nightly <code>pg_dump</code> was version 9.2 against a 9.6 server, so it failed, and the S3 bucket for dumps was <strong>empty</strong>.</li>
  <li>The failure emails from cron were rejected (no DMARC for them), so nobody knew.</li>
  <li>Azure disk snapshots were enabled for the NFS servers, <strong>not</strong> for the database servers.</li>
  <li>What saved them was an LVM snapshot taken by hand about 6 hours earlier to refresh staging. Copying it back to production was slow, because the disks were the bottleneck.</li>
</ul>
<p>Result: about 18 hours of downtime and roughly 6 hours of lost database changes (the postmortem estimates about 5,000 projects, 5,000 comments and 700 new user accounts). Git repositories and wikis were not affected. Every failure on that list is something the "restore verified" pipeline above would have caught on a normal Tuesday.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Never testing restores.</strong> Untested backups fail in ways you only see during the restore: wrong tool version, missing roles or extensions, an empty file, a restore that takes days. Restore on a schedule and alert on failure.</li>
  <li><strong>Backups that fail silently.</strong> A job whose failure goes to an unread inbox is a job with no failures. Alert on the <em>age of the newest verified backup</em>, not only on job errors; a job that stops running sends no error at all.</li>
  <li><strong>Backups in the same account or region, deletable with prod credentials.</strong> One compromised key, one wrong <code>terraform destroy</code> or one regional outage takes both. Use a separate account with write-only access from production, plus object lock.</li>
  <li><strong>No PITR, so you lose a day.</strong> Nightly dumps mean an RPO of up to 24 hours. A WAL archive (or your managed database's PITR setting) shrinks it to seconds. Check that archiving actually works: monitor <code>pg_stat_archiver</code> for failures.</li>
  <li><strong>Forgetting the restore's other inputs.</strong> Encryption keys, database roles and passwords, extensions, and the exact version of the restore tool. A backup you can't decrypt is lost data.</li>
</ul>
<div class="callout warn"><strong>Replication is not a backup.</strong> It protects against losing a machine, not against losing data. Every <code>DELETE</code>, bad migration and ransomware write reaches the replicas within milliseconds.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Logical dumps are portable and selective; physical base backups plus a WAL archive restore faster and give point-in-time recovery to the second.</li>
  <li>3-2-1, with one copy immutable and in another account: the people and keys that can break production must not be able to delete the backups.</li>
  <li>"Backup succeeded" means nothing. Restore on a schedule, compare counts and checksums, and alert on the age of the newest <em>verified</em> restore.</li>
  <li>Here: the nightly dump lost 2,000 orders; PITR to one second before the <code>DELETE</code> lost none.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#disaster-recovery">Disaster Recovery</a> · <a href="#replication">Replication</a> · <a href="#failover">Failover</a> · <a href="#encryption-at-rest">Encryption at Rest</a> · <a href="#database-migrations">Database Migrations</a> · <a href="#real-world-dr-playbook">Real-World DR Playbook</a></p>
`;
CONTENT["failover"] = `
<p class="tldr"><strong>TL;DR</strong>: Failover is moving work from a component that died to a standby that can take its place, without a human in the loop. Think of a co-pilot taking the controls: it only works if someone notices the pilot is out, everyone agrees who is flying now, the co-pilot is ready, and the old pilot doesn't grab the stick again. In systems those four steps are <strong>detect, decide, promote, redirect</strong>, and the hard parts are deciding safely (no split brain) and getting clients to follow.</p>

<h2>The problem it solves</h2>
<p>Disks die, kernels panic, hosts get rebooted for patches, zones lose power. If one database primary is the only path to your data, its failure is your outage, and it lasts until a person wakes up and fixes it. A spare that nobody switches to doesn't help either. Failover is the <em>mechanism</em> that turns a spare into availability: it notices the failure, picks a replacement, makes it ready, and sends traffic to it, in seconds instead of a person's response time.</p>
<p>Things that commonly fail over:</p>
<table>
  <tr><th>Component</th><th>Failure is detected by</th><th>What takes over</th><th>Typical tooling</th></tr>
  <tr><td>Stateless app instance</td><td>load balancer <a href="#health-checks">health checks</a></td><td>the other instances already running</td><td>any LB, Kubernetes Services + <a href="#liveness-readiness-probes">readiness probes</a></td></tr>
  <tr><td>Database primary</td><td>an HA manager watching the primary</td><td>a <a href="#replication">replica</a>, promoted to primary</td><td>Patroni, managed services (RDS Multi-AZ, Cloud SQL HA)</td></tr>
  <tr><td>Load balancer / proxy</td><td>a peer pair exchanging heartbeats</td><td>the peer, which takes over a virtual IP</td><td>keepalived (VRRP), cloud-managed LBs</td></tr>
  <tr><td>Whole zone or region</td><td>health checks from outside the region</td><td>a second zone or region</td><td>DNS failover, global LBs (see <a href="#multi-region-deployment">Multi-Region Deployment</a>)</td></tr>
</table>
<p>Stateless tiers are easy. The hard case is <strong>stateful</strong>: exactly one database node may accept writes, and everyone must agree which.</p>

<h2>How it works</h2>
<h3>Active-passive vs active-active</h3>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Left, active-passive: clients go through a VIP or DNS name to the primary, which takes all traffic and streams changes to an idle standby. Right, active-active: a load balancer splits traffic 50/50 across nodes A and B; each must be able to take 100 percent if the other fails.">
  <defs><marker id="arr-fo-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="190" y="24" text-anchor="middle" class="title">active-passive</text>
  <text x="590" y="24" text-anchor="middle" class="title">active-active</text>
  <path class="line dashed" d="M390 10 V320" style="stroke: var(--line)"/>

  <rect class="box" x="115" y="40" width="150" height="34" rx="6"/><text x="190" y="62" text-anchor="middle">clients</text>
  <rect class="box accent" x="115" y="104" width="150" height="34" rx="6"/><text x="190" y="126" text-anchor="middle">VIP / DNS name</text>
  <rect class="box ok" x="25" y="190" width="150" height="54" rx="8"/><text x="100" y="212" text-anchor="middle" class="title">primary</text><text x="100" y="232" text-anchor="middle" class="small">100% of traffic</text>
  <rect class="box muted" x="210" y="190" width="150" height="54" rx="8"/><text x="285" y="212" text-anchor="middle" class="title">standby</text><text x="285" y="232" text-anchor="middle" class="small">idle, replicating</text>
  <path class="line" d="M190 74 V102" marker-end="url(#arr-fo-1)"/>
  <path class="line" d="M170 138 L110 188" marker-end="url(#arr-fo-1)"/>
  <path class="line dashed" d="M210 138 L270 188" marker-end="url(#arr-fo-1)"/>
  <text x="275" y="160" class="small">after failover</text>
  <path class="line accent dashed" d="M175 217 H208" marker-end="url(#arr-fo-1)"/>
  <text x="192" y="268" text-anchor="middle" class="small">changes stream to the standby</text>
  <text x="192" y="296" text-anchor="middle" class="small">simple, no write conflicts;</text>
  <text x="192" y="312" text-anchor="middle" class="small">you pay for capacity that sits idle</text>

  <rect class="box" x="515" y="40" width="150" height="34" rx="6"/><text x="590" y="62" text-anchor="middle">clients</text>
  <rect class="box accent" x="515" y="104" width="150" height="34" rx="6"/><text x="590" y="126" text-anchor="middle">load balancer</text>
  <rect class="box ok" x="425" y="190" width="150" height="54" rx="8"/><text x="500" y="212" text-anchor="middle" class="title">node A</text><text x="500" y="232" text-anchor="middle" class="small">50% of traffic</text>
  <rect class="box ok" x="610" y="190" width="150" height="54" rx="8"/><text x="685" y="212" text-anchor="middle" class="title">node B</text><text x="685" y="232" text-anchor="middle" class="small">50% of traffic</text>
  <path class="line" d="M590 74 V102" marker-end="url(#arr-fo-1)"/>
  <path class="line" d="M570 138 L510 188" marker-end="url(#arr-fo-1)"/>
  <path class="line" d="M610 138 L675 188" marker-end="url(#arr-fo-1)"/>
  <text x="592" y="268" text-anchor="middle" class="small">failover = stop sending to the dead node</text>
  <text x="592" y="296" text-anchor="middle" class="small">no idle capacity, but each node must</text>
  <text x="592" y="312" text-anchor="middle" class="small">absorb 100% alone (run at under 50%)</text>
</svg>
<figcaption>Active-passive is the normal shape for a database primary. Active-active is the normal shape for stateless services; for writable data it needs conflict handling (see <a href="#multi-region-deployment">Multi-Region Deployment</a>).</figcaption>
</figure>
<p>A <em>hot</em> standby is running and up to date (a streaming replica); a <em>cold</em> one must be started or restored first. The hotter, the faster the failover. In active-active, the catch is capacity: two nodes at 70% each can't absorb each other's load.</p>

<h3>The four steps</h3>
<p>Every failover, by Patroni, a cloud provider or a load balancer, runs the same steps:</p>
<ol>
  <li><strong>Detect.</strong> Health checks or heartbeats fail. To avoid reacting to one dropped packet, you need several failures in a row: with a 5 s interval and a threshold of 3, detection takes about 15 s.</li>
  <li><strong>Decide.</strong> Someone must be <em>sure</em> the old node is gone before naming a new one, which is a <a href="#leader-election">leader election</a> problem. Patroni keeps a leader key with a TTL in a consensus store (etcd, Consul, ZooKeeper or Kubernetes); if the primary stops renewing it, the key expires (default <code>ttl</code> 30 s) and replicas race to take it. Replicas lagging more than <code>maximum_lag_on_failover</code> bytes may not run.</li>
  <li><strong>Promote.</strong> The chosen replica replays the WAL it already received, leaves recovery and starts a new timeline. In Postgres that's <code>SELECT pg_promote()</code> (or <code>pg_ctl promote</code>). Usually seconds, longer if the replica was far behind.</li>
  <li><strong>Redirect.</strong> Clients must find the new primary: a DNS record changes, a virtual IP moves, a proxy switches backend, or clients try the next host in their list. Then every client has to drop dead connections and reconnect.</li>
</ol>

<figure class="diagram">
<svg viewBox="0 0 780 290" role="img" aria-label="Failover timeline as four consecutive segments: detect (several missed health checks, about 15 seconds), decide (lease or leader key expiry, up to the TTL, for example 30 seconds), promote (replay remaining WAL, seconds), redirect (DNS TTL plus client reconnect, seconds to minutes). Below, the demo on this page: kill at 2.6 s, scripted 4 s for detect and decide, promote under a second, client reconnects at 7.0 s, 4.4 s of errors.">
  <defs><marker id="arr-fo-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="20" y="28" class="title">typical managed failover</text>
  <rect class="box bad" x="20" y="44" width="160" height="56" rx="6"/><text x="100" y="66" text-anchor="middle" class="title">detect</text><text x="100" y="86" text-anchor="middle" class="small">3 missed checks x 5 s</text>
  <rect class="box accent" x="180" y="44" width="250" height="56" rx="6"/><text x="305" y="66" text-anchor="middle" class="title">decide</text><text x="305" y="86" text-anchor="middle" class="small">wait for the lease / leader key to expire</text>
  <rect class="box ok" x="430" y="44" width="90" height="56" rx="6"/><text x="475" y="66" text-anchor="middle" class="title">promote</text><text x="475" y="86" text-anchor="middle" class="small">replay WAL</text>
  <rect class="box accent" x="520" y="44" width="240" height="56" rx="6"/><text x="640" y="66" text-anchor="middle" class="title">redirect</text><text x="640" y="86" text-anchor="middle" class="small">DNS TTL, pools reconnect</text>
  <text x="100" y="122" text-anchor="middle" class="small">tuned by interval x threshold</text>
  <text x="305" y="122" text-anchor="middle" class="small">dominates when TTLs are long</text>
  <text x="475" y="122" text-anchor="middle" class="small">grows with lag</text>
  <text x="640" y="122" text-anchor="middle" class="small">dominates when clients cache DNS</text>
  <path class="line" d="M20 140 H758" marker-end="url(#arr-fo-2)"/>
  <text x="20" y="158" class="small">primary dies</text><text x="760" y="158" text-anchor="end" class="small">writes succeed again</text>

  <text x="20" y="200" class="title">the demo below (laptop, Docker)</text>
  <path class="line" d="M20 250 H758" marker-end="url(#arr-fo-2)"/>
  <rect class="box ok" x="20" y="216" width="150" height="24" rx="4"/><text x="95" y="233" text-anchor="middle" class="small">writes OK, 0 to 2.6 s</text>
  <rect class="box bad" x="170" y="216" width="300" height="24" rx="4"/><text x="320" y="233" text-anchor="middle" class="small">errors: 4 s scripted "detect + decide"</text>
  <rect class="box accent" x="470" y="216" width="60" height="24" rx="4"/><text x="500" y="233" text-anchor="middle" class="small">promote</text>
  <rect class="box ok" x="530" y="216" width="228" height="24" rx="4"/><text x="644" y="233" text-anchor="middle" class="small">reconnected at 7.0 s</text>
  <text x="320" y="272" text-anchor="middle" class="small">4.4 s of failed writes; almost all of it was the decision delay</text>
</svg>
<figcaption>Downtime is the sum of four steps. Shrinking one (faster promotion) doesn't help if another (a 300 s DNS TTL cached by clients) dominates.</figcaption>
</figure>
<p>For calibration, the managed services publish their numbers. AWS documents that an <strong>RDS Multi-AZ DB instance</strong> failover typically takes 60 to 120 seconds, and longer with large transactions or a long recovery; a <strong>Multi-AZ DB cluster</strong> (one writer, two readable standbys) typically fails over in under 35 seconds. In both cases RDS repoints the instance's DNS record, so applications must reconnect, and AWS warns JVM users to keep the DNS cache TTL at 60 seconds or less.</p>

<h3>Split brain and fencing</h3>
<p>The dangerous failure isn't "the primary died". It's "the primary <em>looks</em> dead but isn't": a <a href="#network-partitions">network partition</a>, a long GC or I/O pause, an overloaded host. If the system promotes a replica while the old primary is still accepting writes from some clients, you now have <strong>two primaries</strong>. Each accepts writes the other never sees. That's split brain, and merging the two histories afterwards is manual and often lossy.</p>
<figure class="diagram">
<svg viewBox="0 0 780 260" role="img" aria-label="Without fencing: a partition separates old primary A from the manager; B is promoted; clients on A's side keep writing to A while others write to B; histories diverge. With fencing: before promoting B, the manager makes sure A cannot write: power it off (STONITH), revoke its lease so it demotes itself, or a watchdog reboots it.">
  <defs><marker id="arr-fo-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="190" y="24" text-anchor="middle" class="title">without fencing</text>
  <text x="590" y="24" text-anchor="middle" class="title">with fencing</text>
  <path class="line dashed" d="M390 10 V250" style="stroke: var(--line)"/>
  <rect class="box bad" x="25" y="70" width="130" height="50" rx="8"/><text x="90" y="92" text-anchor="middle" class="title">A: primary</text><text x="90" y="110" text-anchor="middle" class="small">still writing</text>
  <rect class="box bad" x="225" y="70" width="130" height="50" rx="8"/><text x="290" y="92" text-anchor="middle" class="title">B: primary</text><text x="290" y="110" text-anchor="middle" class="small">just promoted</text>
  <path class="line bad dashed" d="M190 50 V140"/><text x="190" y="44" text-anchor="middle" class="small">partition</text>
  <rect class="box" x="25" y="160" width="130" height="30" rx="6"/><text x="90" y="180" text-anchor="middle" class="small">some clients</text>
  <rect class="box" x="225" y="160" width="130" height="30" rx="6"/><text x="290" y="180" text-anchor="middle" class="small">other clients</text>
  <path class="line" d="M90 160 V122" marker-end="url(#arr-fo-3)"/>
  <path class="line" d="M290 160 V122" marker-end="url(#arr-fo-3)"/>
  <text x="190" y="220" text-anchor="middle" class="small">two histories, both "committed";</text>
  <text x="190" y="236" text-anchor="middle" class="small">someone has to merge them by hand</text>

  <rect class="box muted" x="425" y="70" width="130" height="50" rx="8"/><text x="490" y="92" text-anchor="middle" class="title">A: fenced</text><text x="490" y="110" text-anchor="middle" class="small">cannot write</text>
  <rect class="box ok" x="625" y="70" width="130" height="50" rx="8"/><text x="690" y="92" text-anchor="middle" class="title">B: primary</text><text x="690" y="110" text-anchor="middle" class="small">promoted second</text>
  <path class="line ok" d="M557 95 H623" marker-end="url(#arr-fo-3)"/><text x="590" y="88" text-anchor="middle" class="small">then</text>
  <text x="590" y="160" text-anchor="middle" class="small">fence first, using one of:</text>
  <text x="590" y="182" text-anchor="middle" class="small">STONITH: power off A via its BMC or cloud API</text>
  <text x="590" y="200" text-anchor="middle" class="small">lease: A demotes itself when it can't renew</text>
  <text x="590" y="218" text-anchor="middle" class="small">watchdog: A's host reboots before its lease ends</text>
  <text x="590" y="236" text-anchor="middle" class="small">storage / network: revoke A's disk or IP</text>
</svg>
<figcaption>Fencing means "make sure the old leader can't act" before trusting a new one. Electing B safely is only half the job.</figcaption>
</figure>
<p>Two ideas prevent it. Decide by <strong>quorum</strong>: the manager needs a majority of a consensus store (three or five etcd nodes) to take the leader key, so a node cut off from the majority can't promote anything (see <a href="#cap-theorem">CAP</a>). And <strong>fence</strong> the old primary. STONITH ("shoot the other node in the head") powers it off. Patroni stops Postgres when it can't renew its leader key, and can use a Linux watchdog as a backstop: if Patroni itself hangs, the watchdog resets the machine, by default 5 s before the key's TTL runs out.</p>

<h3>Redirecting clients</h3>
<table>
  <tr><th>Method</th><th>How clients find the new primary</th><th>Speed</th><th>Catch</th></tr>
  <tr><td>DNS record update</td><td>the name now resolves to the new node (how RDS does it)</td><td>TTL + client caching: seconds to minutes</td><td>clients and runtimes that cache DNS longer than the TTL; pooled connections keep pointing at the old IP</td></tr>
  <tr><td>Virtual / floating IP</td><td>the new node claims the same IP (VRRP with keepalived, or a cloud API call)</td><td>seconds</td><td>usually limited to one subnet or zone</td></tr>
  <tr><td>Proxy in front</td><td>HAProxy (polling each node's Patroni REST API) or a cloud proxy such as RDS Proxy routes to whichever node is primary</td><td>seconds; the proxy can hold or retry connections</td><td>the proxy itself needs HA</td></tr>
  <tr><td>Client-side host list</td><td>the driver tries each host and keeps the one that accepts writes (<code>target_session_attrs=read-write</code> in libpq and pgx)</td><td>next connect attempt</td><td>every client must be configured with all hosts; adding a node means a config change</td></tr>
  <tr><td>Service discovery</td><td>clients look up "primary" in Consul, etcd or Kubernetes (e.g. a Service whose endpoint is the leader)</td><td>watch or poll interval</td><td>another moving part; clients must re-resolve</td></tr>
</table>
<p>Whatever the method, connections to the dead node don't heal: they hang or fail on the next query. Clients need <a href="#timeouts">timeouts</a>, must discard broken connections, and should <a href="#retries">retry</a> with backoff. A write whose reply was lost may or may not have committed, so retried writes must be <a href="#idempotency">idempotent</a>.</p>

<h3>Failback</h3>
<p>The old primary may hold WAL the new one never received, on the old timeline. Before it rejoins it must be <strong>rebuilt</strong> as a replica of the new primary: re-cloned with <code>pg_basebackup</code>, or rewound with <code>pg_rewind</code>, which discards its divergent changes. Moving back is then a planned <em>switchover</em> in a quiet hour; many teams simply let the new primary stay.</p>

<h2>Example</h2>
<p><strong>A real Postgres failover on a laptop.</strong> Two Postgres 17 containers: <code>pg1</code> is the primary and <code>pg2</code> a streaming replica cloned with <code>pg_basebackup -R</code>. These are the commands that were run:</p>
<pre><code># Two Postgres 17 containers on one network: pg1 = primary, pg2 = streaming replica.
docker network create --label swe-concepts=dr-b swe-dr-b-net
docker run -d --name swe-dr-b-pg1 --label swe-concepts=dr-b --network swe-dr-b-net &#92;
  -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=example-db-password -e POSTGRES_DB=app &#92;
  postgres:17-alpine
sleep 5
# Allow replication connections from the Docker network, then reload.
docker exec swe-dr-b-pg1 sh -c 'echo "host replication all all scram-sha-256" &gt;&gt; /var/lib/postgresql/data/pg_hba.conf'
docker exec swe-dr-b-pg1 psql -U postgres -c "SELECT pg_reload_conf()"
docker exec swe-dr-b-pg1 psql -U postgres -d app -c "CREATE TABLE orders (id bigserial PRIMARY KEY, at timestamptz DEFAULT now())"
# The replica clones the primary with pg_basebackup -R (writes standby.signal + primary_conninfo).
docker run -d --name swe-dr-b-pg2 --label swe-concepts=dr-b --network swe-dr-b-net &#92;
  -p 127.0.0.1:55433:5432 -e PGPASSWORD=example-db-password --user postgres &#92;
  --entrypoint sh postgres:17-alpine -c '
    pg_basebackup -h swe-dr-b-pg1 -U postgres -D /var/lib/postgresql/data -R -X stream &amp;&amp;
    chmod 700 /var/lib/postgresql/data &amp;&amp; exec postgres'
sleep 10
docker exec swe-dr-b-pg2 psql -U postgres -c "SELECT pg_is_in_recovery()"
docker exec swe-dr-b-pg1 psql -U postgres -c "SELECT client_addr, state, sync_state FROM pg_stat_replication"</code></pre>
<p>The last two queries confirm <code>pg2</code> is a standby (<code>pg_is_in_recovery = t</code>) and the primary sees it <code>streaming</code>, <code>async</code>.</p>
<p>The Go client lists <strong>both hosts</strong> and asks pgx for a writable session. pgx tries the hosts in order and rejects any that is read-only, so the client follows the primary without DNS or a proxy. The loop inserts a row every 100 ms, throws away broken connections, reconnects, and prints each new kind of error once:</p>
<pre><code>// Command writer inserts one order every 100 ms and fails over to whichever
// host is writable. Run it, then kill the primary and promote the replica.
package main

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// Both hosts are listed; target_session_attrs=read-write makes pgx skip any
// host that is still a read-only standby. connect_timeout bounds each try.
const dsn = "postgres://postgres:example-db-password@127.0.0.1:55432,127.0.0.1:55433/app" +
	"?target_session_attrs=read-write&amp;connect_timeout=2&amp;sslmode=disable"

func main() {
	start := time.Now()
	since := func() string { return fmt.Sprintf("t=%4.1fs", time.Since(start).Seconds()) }
	var conn *pgx.Conn
	var acked int64  // inserts the database confirmed
	var lastID int64 // highest id the client saw committed
	var downSince time.Time
	lastErr := ""

	for time.Since(start) &lt; 15*time.Second {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		err := func() error {
			if conn == nil { // (re)connect: pgx tries each host in order
				c, err := pgx.Connect(ctx, dsn)
				if err != nil {
					return err
				}
				conn = c
				fmt.Printf("%s connected to %s&#92;n", since(), c.PgConn().Conn().RemoteAddr())
			}
			return conn.QueryRow(ctx, "INSERT INTO orders DEFAULT VALUES RETURNING id").Scan(&amp;lastID)
		}()
		cancel()

		if err != nil {
			if conn != nil { // a broken connection is never reused
				conn.Close(context.Background())
				conn = nil
			}
			if downSince.IsZero() {
				downSince = time.Now()
			}
			if msg := short(err); msg != lastErr { // print each new kind of error once
				fmt.Printf("%s write failed: %s&#92;n", since(), msg)
				lastErr = msg
			}
			time.Sleep(250 * time.Millisecond) // ponytail: fixed pause; use backoff with jitter in real code
			continue
		}
		acked++
		if !downSince.IsZero() {
			fmt.Printf("%s writes back after %.1fs of errors&#92;n", since(), time.Since(downSince).Seconds())
			downSince, lastErr = time.Time{}, ""
		}
		time.Sleep(100 * time.Millisecond)
	}
	fmt.Printf("acked inserts: %d, last id seen: %d&#92;n", acked, lastID)
	if conn != nil {
		conn.Close(context.Background())
	}
}

// short keeps one line per error so the log stays readable.
func short(err error) string {
	return strings.Join(strings.Fields(err.Error()), " ")
}</code></pre>
<p>While it runs, a script plays the HA manager. It kills the primary after 3 s, waits 4 s to stand in for detection and the decision, then promotes the replica:</p>
<pre><code># Started 3 s after the writer: the primary dies, 4 s pass for "detect + decide",
# then the replica is promoted.
sleep 3;  echo "--- docker kill swe-dr-b-pg1";  docker kill swe-dr-b-pg1 &gt;/dev/null
sleep 4;  echo "--- pg_promote() on swe-dr-b-pg2"
docker exec swe-dr-b-pg2 psql -U postgres -tAc "SELECT pg_promote()"</code></pre>
<p>Real output from one laptop run (the long connect error is wrapped and trimmed with …):</p>
<pre><code>t= 0.0s connected to 127.0.0.1:55432
--- docker kill swe-dr-b-pg1
t= 2.6s write failed: FATAL: terminating connection due to unexpected postmaster exit (SQLSTATE 57P01)
t= 2.9s write failed: failed to connect to &#96;user=postgres database=app&#96;:
         127.0.0.1:55432 … connect: connection refused
         127.0.0.1:55433 … ValidateConnect failed: read only connection
--- pg_promote() on swe-dr-b-pg2
t
t= 7.0s connected to 127.0.0.1:55433
t= 7.0s writes back after 4.4s of errors
acked inserts: 103, last id seen: 111
$ docker exec swe-dr-b-pg2 psql -U postgres -d app -c "SELECT count(*) AS rows, max(id) FROM orders"
 rows | max 
------+-----
  103 | 111
(1 row)</code></pre>
<p>What happened, in order:</p>
<ul>
  <li><strong>The in-flight connection died</strong> (<code>57P01</code>), then reconnects failed two ways: <code>pg1</code> refused, and <code>pg2</code> answered but pgx rejected it as <code>read only</code>. The client never wrote to a standby.</li>
  <li><strong>4.4 s of failed writes</strong>, 4 s of it the scripted decision delay. Promotion plus reconnect took under half a second. Real setups are the same: the timers dominate, not the database.</li>
  <li><strong>No acknowledged write was lost</strong>: 103 rows on <code>pg2</code>, the same 103 the client saw acknowledged. That's a tiny load, not a guarantee. With async replication, commits the replica hadn't received are gone; synchronous replication (<code>synchronous_standby_names</code>) closes the gap at the cost of write latency.</li>
  <li><strong>The ids jumped</strong> from 25 to 34 (max id 111). Postgres WAL-logs sequences ahead in batches, so a promoted replica skips values. Ids are not gap-free.</li>
</ul>
<p><strong>Then the split brain.</strong> Nothing fenced <code>pg1</code>. Starting it again, as a well-meaning restart policy or an on-call engineer might, gives this (real output):</p>
<pre><code>$ bash splitbrain.sh
swe-dr-b-pg1: in_recovery=f rows=25
swe-dr-b-pg2: in_recovery=f rows=103</code></pre>
<p>Both nodes are primaries (<code>in_recovery=f</code>) with different data. Running the client again printed <code>connected to 127.0.0.1:55432</code>: it wrote to the <em>old</em> primary, first in its list. That's why HA managers fence the old node and rebuild it as a replica before it returns.</p>
<p><strong>Hypothetical scenario.</strong> A checkout API on Postgres has a synchronous replica in another zone, managed by Patroni (<code>ttl</code> 30 s). The primary's host loses power. The leader key expires within 30 s, the replica promotes in about 2 s, and HAProxy (check every 2 s, 2 failures) moves traffic within 4 s more: about 36 s of failed writes. At 400 writes/s that's roughly 14,000 failed requests, retried by clients with idempotency keys; no committed order is lost because the replica was synchronous. The next improvement is a shorter <code>ttl</code>, traded against more false failovers, not a faster database.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Health checks too sensitive.</strong> One GC pause triggers a failover, which causes errors, then fails back: flapping. Require several consecutive failures and a cool-down.</li>
  <li><strong>Health checks too slow or shallow.</strong> 60 s &times; 5 failures is five minutes before anything happens. "Port open" misses a primary with a full disk; check a real query.</li>
  <li><strong>DNS TTLs that clients ignore.</strong> A 30 s TTL does nothing for a process that resolved once at startup, or a pool full of connections to the old IP. Test what your runtime and pool do.</li>
  <li><strong>No fencing.</strong> Promoting without stopping the old primary is how you get split brain, as the demo showed. Use a quorum-based manager, not a script that pings and promotes.</li>
  <li><strong>A standby that can't take the load.</strong> A smaller instance "because it's only the replica", or one already busy with reads, falls over right after failover. Size it like the primary.</li>
  <li><strong>Async replication data loss.</strong> What the replica hadn't received is gone. Alert on replication lag; go synchronous where losing acknowledged writes is unacceptable.</li>
  <li><strong>Never tested.</strong> An unexercised path fails when needed: wrong replica credentials, a missing <code>pg_hba</code> line, clients pinned to an IP. Run switchovers on purpose (see <a href="#chaos-engineering">Chaos Engineering</a>).</li>
</ul>

<div class="callout warn"><strong>A failed-over primary must not come back as a primary.</strong> Restart policies, auto-healing VMs and helpful humans all try to "fix" the old node. Unless it's rebuilt as a replica of the new primary (<code>pg_rewind</code> or a fresh clone), you get two writable databases and diverging data.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Failover = detect + decide + promote + redirect. Downtime is their sum, and the timers (check intervals, lease TTLs, DNS TTLs) usually dominate.</li>
  <li>Deciding safely needs quorum, and promoting safely needs fencing; otherwise a partition produces split brain.</li>
  <li>Clients are half of failover: timeouts, discarding broken connections, reconnect with retries, and idempotent writes.</li>
  <li>Async replicas can lose recent commits on failover; and an untested failover path is a guess, not a plan.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#replication">Replication</a> · <a href="#leader-election">Leader Election</a> · <a href="#network-partitions">Network Partitions</a> · <a href="#health-checks">Health Checks</a> · <a href="#disaster-recovery">Disaster Recovery</a> · <a href="#multi-region-deployment">Multi-Region Deployment</a></p>
`;

CONTENT["disaster-recovery"] = `
<p class="tldr"><strong>TL;DR</strong>: Disaster recovery (DR) is how you bring a service back after losing much more than a server: a whole data center or region, a cloud account, or the data itself. You pick two targets per service, <strong>RPO</strong> (how much recent data you may lose) and <strong>RTO</strong> (how long you may be down), choose the cheapest strategy that meets them, and prove it with drills. A DR plan nobody has run is like a fire escape nobody has opened: you find out it is painted shut during the fire.</p>

<h2>The problem it solves</h2>
<p>High availability handles the failures you expect every week: a crashed instance, a lost disk, one zone down. <a href="#failover">Failover</a>, <a href="#replication">replication</a> and <a href="#health-checks">health checks</a> make those invisible. DR is for the rare events those mechanisms can't absorb: a region-wide outage, a compromised account whose attacker deletes everything, ransomware, or a bad migration that corrupted data and replicated it everywhere. These are rare, so teams skip them. When one hits without a plan, recovery is improvised by tired people in the middle of the night, and it takes days instead of hours.</p>

<h2>How it works</h2>
<p><strong>RPO and RTO.</strong> The <em>recovery point objective</em> is the maximum acceptable data loss, measured as time before the disaster: an RPO of 15 minutes means you may lose at most the last 15 minutes of writes. The <em>recovery time objective</em> is the maximum acceptable time from the disruption until the service works again. Both are business decisions: ask "what does an hour of downtime cost us?" and "can we re-create the lost data?" Then they become engineering constraints.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Timeline: the last recovery point, then the disaster. The span between them is the RPO, the writes that are lost. After the disaster come detect, decide, restore and rebuild, verify, and switch; the span from the disaster to service back is the RTO.">
  <defs><marker id="arr-dr-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M20 150 H770"/>
  <path class="line ok" d="M100 80 V160"/>
  <text x="100" y="178" text-anchor="middle" class="small">last recovery point</text>
  <text x="100" y="193" text-anchor="middle" class="small">(backup or replica)</text>
  <path class="line bad" d="M340 60 V160"/>
  <text x="340" y="178" text-anchor="middle" class="title">disaster</text>
  <path class="line bad dashed" d="M100 74 H338"/>
  <path class="line bad" d="M100 66 V82"/>
  <text x="220" y="60" text-anchor="middle" class="small">RPO: writes in this window are lost</text>
  <rect class="box" x="340" y="110" width="70" height="34" rx="4"/>
  <text x="375" y="131" text-anchor="middle">detect</text>
  <rect class="box" x="410" y="110" width="70" height="34" rx="4"/>
  <text x="445" y="131" text-anchor="middle">decide</text>
  <rect class="box accent" x="480" y="110" width="140" height="34" rx="4"/>
  <text x="550" y="131" text-anchor="middle">restore + rebuild</text>
  <rect class="box" x="620" y="110" width="70" height="34" rx="4"/>
  <text x="655" y="131" text-anchor="middle">verify</text>
  <rect class="box" x="690" y="110" width="70" height="34" rx="4"/>
  <text x="725" y="131" text-anchor="middle">switch</text>
  <text x="550" y="100" text-anchor="middle" class="small">who notices? who may declare it?</text>
  <path class="line ok" d="M760 80 V160"/>
  <text x="760" y="178" text-anchor="end" class="small">service back</text>
  <path class="line accent dashed" d="M342 214 H758"/>
  <path class="line accent" d="M342 206 V222"/>
  <path class="line accent" d="M758 206 V222"/>
  <text x="550" y="240" text-anchor="middle" class="small">RTO: time until users are served again, detection and decision included</text>
  <text x="390" y="272" text-anchor="middle" class="small">RPO is set by how often data leaves the site: backup interval, archive timeout, replication lag.</text>
  <text x="390" y="290" text-anchor="middle" class="small">RTO is set by how much must be rebuilt, how automated it is, and how fast people respond.</text>
</svg>
<figcaption>RPO looks backwards from the disaster, RTO looks forwards. Both are targets you choose per service, then prove in drills.</figcaption>
</figure>

<p><strong>Four strategies.</strong> The AWS whitepaper <em>Disaster Recovery of Workloads on AWS</em> and the Well-Architected Reliability pillar describe four patterns. They apply to any cloud or data center. They are ordered by rising cost and falling RPO and RTO:</p>
<table>
  <tr><th>Strategy</th><th>What runs in the recovery site</th><th>RPO / RTO (AWS ranges)</th><th>Standing cost</th><th>On disaster you must…</th></tr>
  <tr><td><strong>Backup &amp; restore</strong></td><td>nothing; only <a href="#backups">backups</a> copied there, plus infrastructure as code</td><td>hours / up to a day</td><td>lowest: storage only</td><td>build all infrastructure, restore data, deploy, switch traffic</td></tr>
  <tr><td><strong>Pilot light</strong></td><td>data stores, replicated live; app servers defined but switched off</td><td>minutes / tens of minutes</td><td>low: databases only</td><td>start and scale compute, promote the database, switch traffic</td></tr>
  <tr><td><strong>Warm standby</strong></td><td>a scaled-down but working copy of everything</td><td>seconds / minutes</td><td>medium</td><td>scale up, promote the database, switch traffic</td></tr>
  <tr><td><strong>Multi-site active/active</strong></td><td>full production in every site, all serving users (see <a href="#multi-region-deployment">multi-region</a>)</td><td>near zero / near zero</td><td>highest: 2× or more, plus complexity</td><td>route users away from the failed site; nothing to "fail over"</td></tr>
</table>
<p>Two rules from the same AWS guidance are worth memorizing. First, <strong>replication is not enough</strong>: it copies corruption and deletion as faithfully as good data, so every strategy also needs point-in-time backups. Second, <strong>recover using the data plane, not the control plane</strong>. During a regional event, the APIs that create and change resources (launch instances, edit DNS records, scale groups) are often the first to break. Resources that already exist and only need to serve traffic usually keep working.</p>
<figure class="diagram">
<svg viewBox="0 0 780 300" role="img" aria-label="Chart: standing cost on the vertical axis, recovery time on the horizontal axis. Active/active costs most and recovers in seconds; warm standby recovers in minutes; pilot light in tens of minutes; backup and restore costs least and takes hours to a day. A vertical RTO target line and a horizontal budget line leave only pilot light inside both.">
  <defs><marker id="arr-dr-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M90 250 V22" marker-end="url(#arr-dr-2)"/>
  <path class="line" d="M90 250 H758" marker-end="url(#arr-dr-2)"/>
  <text x="100" y="24" text-anchor="start" class="small">standing cost (always-on resources, operations)</text>
  <path class="line" d="M175 250 V256"/>
  <text x="175" y="270" text-anchor="middle" class="small">seconds</text>
  <path class="line" d="M315 250 V256"/>
  <text x="315" y="270" text-anchor="middle" class="small">minutes</text>
  <path class="line" d="M455 250 V256"/>
  <text x="455" y="270" text-anchor="middle" class="small">tens of minutes</text>
  <path class="line" d="M660 250 V256"/>
  <text x="660" y="270" text-anchor="middle" class="small">hours to a day</text>
  <text x="424" y="292" text-anchor="middle" class="title">recovery time (RTO)</text>
  <path class="line dashed" d="M175 55 L315 110 L455 175 L660 220"/>
  <rect class="box muted" x="110" y="35" width="130" height="40" rx="8"/>
  <text x="175" y="51" text-anchor="middle">active/active</text>
  <text x="175" y="67" text-anchor="middle" class="small">RPO, RTO near 0</text>
  <rect class="box muted" x="250" y="90" width="130" height="40" rx="8"/>
  <text x="315" y="106" text-anchor="middle">warm standby</text>
  <text x="315" y="122" text-anchor="middle" class="small">RPO s, RTO min</text>
  <rect class="box ok" x="385" y="155" width="140" height="40" rx="8"/>
  <text x="455" y="171" text-anchor="middle">pilot light</text>
  <text x="455" y="187" text-anchor="middle" class="small">RPO min, RTO 10s min</text>
  <rect class="box muted" x="590" y="200" width="140" height="40" rx="8"/>
  <text x="660" y="216" text-anchor="middle">backup &amp; restore</text>
  <text x="660" y="232" text-anchor="middle" class="small">RPO h, RTO up to 1 day</text>
  <path class="line bad dashed" d="M545 40 V246"/>
  <text x="551" y="52" text-anchor="start" class="small">your RTO target</text>
  <path class="line bad dashed" d="M92 145 H750"/>
  <text x="745" y="138" text-anchor="end" class="small">your budget</text>
  <text x="660" y="172" text-anchor="middle" class="small">fits both: pilot light</text>
</svg>
<figcaption>Illustrative shape, not measured. The RPO and RTO ranges are the ones AWS gives in Well-Architected REL13-BP02. Pick the cheapest strategy that meets the target, not the fanciest.</figcaption>
</figure>

<h3>DR is more than data</h3>
<p>Restoring the database is often the easy part. The recovery site also needs everything the service needs to start, and none of it may depend on the failed site:</p>
<table>
  <tr><th>Dependency</th><th>How it bites</th><th>What to have ready</th></tr>
  <tr><td><strong>Infrastructure</strong></td><td>a hand-built network nobody can reproduce</td><td>everything in <a href="#terraform">Terraform</a> or similar, applied to the DR region on a schedule</td></tr>
  <tr><td><strong>Container images, artifacts</strong></td><td>the only registry lives in the failed region</td><td>images replicated to the recovery region, pinned by digest</td></tr>
  <tr><td><strong>Secrets and keys</strong></td><td>backups are encrypted with a key that lived in the lost account</td><td>keys and secrets replicated, with access tested in drills (<a href="#secrets-management">secrets management</a>)</td></tr>
  <tr><td><strong>Identity and access</strong></td><td>SSO, or the single auth service, is down too; no one can log in to fix things</td><td>break-glass accounts, stored offline and tested (<a href="#iam">IAM</a>)</td></tr>
  <tr><td><strong>DNS and routing</strong></td><td>clients cache old answers; changing records needs a control-plane API</td><td>short TTLs set beforehand, failover records or health-checked routing (<a href="#dns">DNS</a>)</td></tr>
  <tr><td><strong>CI/CD</strong></td><td>you can't ship the fix because the pipeline ran in the lost region</td><td>a pipeline that can deploy to the recovery site on its own (<a href="#ci-cd">CI/CD</a>)</td></tr>
  <tr><td><strong>Observability</strong></td><td>dashboards and alerts went down with the region</td><td>monitoring hosted outside the site it watches</td></tr>
  <tr><td><strong>People and runbooks</strong></td><td>the runbook is in a wiki in the failed region; the only expert is on a plane</td><td>runbooks stored outside, a named incident lead, an on-call rotation (<a href="#on-call">on-call</a>)</td></tr>
</table>

<h3>Plans, runbooks and drills</h3>
<p>A DR plan says, per service: the RPO and RTO, the strategy, who may declare a disaster, and how to fail back. The <strong>runbook</strong> is the step-by-step version: commands, expected output, who to call, and how to tell that each step worked. Prefer a script with checkpoints over prose, and make "declare a disaster" a human decision with automated steps after it. Automatic failover on a false alarm also costs data and downtime.</p>
<p>Drills come in increasing order of realism:</p>
<ul>
  <li><strong>Tabletop:</strong> walk through a scenario on paper. It costs an hour and finds missing owners and missing access.</li>
  <li><strong>Component drill:</strong> restore one database into the recovery account, on a schedule, and time it (the example below).</li>
  <li><strong>Game day:</strong> fail a whole service over to the recovery site, serve real traffic from it, then fail back. Use <a href="#chaos-engineering">chaos engineering</a> tools to inject the failure.</li>
</ul>
<p>Every drill ends with measured RPO and RTO and a list of what broke, handled like a <a href="#postmortems">postmortem</a>. Failback (returning to the primary site) is part of the drill: the recovery site now holds the newest data, so the old primary has to be re-synced from it first.</p>

<h3>Real regional outages</h3>
<ul>
  <li><strong>AWS us-east-1, 7 December 2021.</strong> An automated scaling activity triggered a surge of connections that congested the devices between AWS's internal network and its main network (from 7:30 AM PST; network devices fully recovered at 2:22 PM PST). Running EC2 instances kept working, but the EC2 APIs and new launches were impaired, Route 53 <em>APIs</em> were impaired while existing DNS records still resolved, and AWS's own monitoring and Service Health Dashboard updates were affected. A DR plan that needed to launch instances or edit DNS in that region would have stalled. A plan that ran on existing resources would have worked.</li>
  <li><strong>AWS us-east-1, 19–20 October 2025.</strong> A latent race condition in DynamoDB's automated DNS management left the regional endpoint <code>dynamodb.us-east-1.amazonaws.com</code> with an empty DNS record (from 11:48 PM PDT; DNS restored by 2:25 AM). EC2's instance-management system depends on DynamoDB, fell behind and could not recover quickly, so instance launches failed or lacked network connectivity for hours. AWS declared the event over at 2:20 PM PDT. The data store came back in under three hours; the services that depended on it took another twelve.</li>
</ul>
<p>Both lessons point the same way: know your hidden dependencies (control planes, a "global" service that really lives in one region), and have recovery capacity that already exists rather than capacity you must create during the outage.</p>

<h2>Example</h2>
<p>A DR drill is a test with a stopwatch. This Go harness runs a <em>backup &amp; restore</em> drill against local Docker. Setup: a production Postgres with 50,000 orders, a <code>pg_dump</code> backup with a manifest, then live writes every 20 ms. Then it destroys production (container and volume) and times each recovery step until the app can read and write again. The manifest is what makes the drill measurable:</p>
<pre><code>// Manifest is written next to every backup. Without taken_at you cannot state
// your RPO; without the fingerprint you cannot prove the restore is complete.
type Manifest struct {
	TakenAt time.Time &#96;json:"taken_at"&#96;
	Rows    int64     &#96;json:"rows"&#96;
	MD5     string    &#96;json:"md5"&#96;
}</code></pre>
<pre><code>// ---- setup (not timed): production DB, a backup with a manifest, live writes ----
// … then the disaster:
must(docker(ctx, nil, "rm", "-f", "-v", "swe-dr-a-prod"))
disaster := time.Now()

// ---- the drill: every step timed ----
var restored *pgx.Conn
cfg := filepath.Join(dir, "app.json")
steps := []struct {
	name string
	run  func() error
}{
	{"provision new DB", …},   // docker run + poll until it accepts TCP connections
	{"restore dump", …},       // pg_restore of the newest backup
	{"verify vs manifest", func() error {
		rows, sum, err := fingerprint(ctx, restored)
		if err != nil {
			return err
		}
		if rows != man.Rows || sum != man.MD5 {
			return fmt.Errorf("restore mismatch: %d rows, want %d", rows, man.Rows)
		}
		return nil
	}},
	{"switch app config", func() error {
		if err := writeConfig(cfg, dsn(55442)); err != nil {
			return err
		}
		return smokeTest(ctx, cfg) // the app's own path: read config, read, write
	}},
}

for _, s := range steps {
	t0 := time.Now()
	if err := s.run(); err != nil {
		log.Fatalf("drill FAILED at %q: %v", s.name, err) // a failed drill is a finding, not a flake
	}
	d := time.Since(t0)
	fmt.Printf("  %-20s %6.2fs&#92;n", s.name, d.Seconds())
}
rto := time.Since(disaster)
fmt.Printf("&#92;nRTO measured: %.1fs (from disaster to app serving)&#92;n", rto.Seconds())
fmt.Printf("RPO measured: %.1fs (disaster - backup taken_at)&#92;n", disaster.Sub(man.TakenAt).Seconds())
fmt.Printf("data lost:    %d orders written after the backup&#92;n", written.Load())</code></pre>
<pre><code>$ go run .        (laptop run, Docker Desktop)
backup taken at 10:52:09Z: 50000 rows
disaster at 10:52:17Z: production destroyed

  provision new DB       0.95s
  restore dump           0.10s
  verify vs manifest     0.01s
  switch app config      0.01s

RTO measured: 1.1s (from disaster to app serving)
RPO measured: 8.3s (disaster - backup taken_at)
data lost:    361 orders written after the backup</code></pre>
<p>The measured RTO here is about one second, because the dataset is tiny, the image is cached, and "disaster declared" is instant. The useful part is the shape. The run gives one number per step, a verified restore, and an honest RPO: 8.3 s since the backup, or 361 orders that are gone. In production, restore time grows with data size. It is easy to measure in a drill and very hard to guess. Add the time to notice and decide, which a harness can't measure but a game day can.</p>
<p><strong>Real-world scenario (hypothetical).</strong> A payments team writes "RPO 15 min, RTO 1 h" in its DR plan while running nightly <code>pg_dump</code> backups of an 800 GB database. Their first drill: the newest dump is up to 24 hours old, so the real RPO is 24 h. The restore takes about 6 hours, mostly index rebuilds, and the decryption key sits in the production account, so the restore fails outright in the DR account. The fixes: a WAL archive with PITR (RPO now set by <code>archive_timeout</code>, 60 s); a pilot-light replica in the recovery region (promotion in minutes instead of a 6-hour restore); keys replicated to the recovery account. The next drill measures RPO under 1 min and RTO of 25 min, including 10 minutes to page someone and decide.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>A DR plan that has never been exercised.</strong> Every untested step is a guess: expired credentials, a missing quota in the DR region, a runbook for last year's architecture. Drill at least yearly per tier, more often for tier-1 services, and after big architecture changes.</li>
  <li><strong>Dependencies in the failed region.</strong> The recovery path calls a control plane, an auth service, a registry or a secrets store that lives in the region you lost. Map dependencies, and test with the primary region blocked, not just "also available".</li>
  <li><strong>An RTO that assumes people are awake.</strong> Detection, paging, getting on a laptop, finding access and deciding often take longer than the technical recovery. Measure them in game days, at 3 AM-style hours if you can.</li>
  <li><strong>Backups without the keys or config to use them.</strong> Encrypted backups with the key in the lost account, a dump without the roles and extensions it needs, or images only in the dead registry.</li>
  <li><strong>Choosing a strategy stricter than the business needs.</strong> Active/active for an internal reporting tool doubles cost and complexity for nothing. Tier services and give each tier its own target.</li>
  <li><strong>Forgetting failback.</strong> After the event, the recovery site holds the newest data. Failing back without re-syncing the old primary loses whatever was written during the outage.</li>
</ul>
<div class="callout warn"><strong>Your RTO is what your last drill measured,</strong> not what the plan says. If you have never measured it, you don't know it.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>RPO = how much data you can lose (set by how often data leaves the site); RTO = how long you can be down (set by what must be rebuilt, and by people).</li>
  <li>Backup &amp; restore, pilot light, warm standby, active/active: pick the cheapest that meets each tier's targets, and keep point-in-time backups in every case.</li>
  <li>DR covers infrastructure, images, keys, identity, DNS, CI/CD, monitoring and people, none of which may depend on the failed site; recover through the data plane.</li>
  <li>Drill with a stopwatch: a harness that reports per-step times, a verified restore, and the real RPO (here 8.3 s and 361 lost orders).</li>
</ul></div>

<p><strong>Related:</strong> <a href="#backups">Backups</a> · <a href="#failover">Failover</a> · <a href="#multi-region-deployment">Multi-Region Deployment</a> · <a href="#chaos-engineering">Chaos Engineering</a> · <a href="#slos">SLOs</a> · <a href="#real-world-dr-playbook">Real-World DR Playbook</a></p>
`;
CONTENT["multi-region-deployment"] = `
<p class="tldr"><strong>TL;DR</strong>: Multi-region deployment runs your service in two or more geographic regions, so users get served from nearby and a whole region can fail without taking you down. Stateless code copies easily; <strong>data</strong> is the hard part, because regions are tens to hundreds of milliseconds apart and replication between them is usually asynchronous. Like a company with offices on two continents: easy to answer the phone in both, hard to keep one shared ledger that both can write to at once.</p>

<h2>The problem it solves</h2>
<p>A single cloud region is built from several availability zones, and a well-built single-region service survives losing one zone. It does not survive problems at the <strong>region</strong> level: a regional control-plane failure, a bad deploy of a regional service your stack depends on, a large network event, or the provider's own regional outage. Those are rare but real, and when they happen, every zone in the region can be affected at once.</p>
<p>There are three reasons to go multi-region, and they lead to different designs:</p>
<ul>
  <li><strong>Availability.</strong> Survive a regional outage by moving traffic elsewhere. Active-passive is often enough; this is the <a href="#disaster-recovery">disaster recovery</a> view.</li>
  <li><strong>Latency.</strong> Light in fiber covers roughly 200 km per millisecond, so a user on another continent pays tens to over a hundred milliseconds per round trip, and a page that makes several sequential calls pays it several times. Serving from a nearby region is the only fix that physics allows (a <a href="#cdn">CDN</a> helps for static content only).</li>
  <li><strong>Data residency.</strong> Laws and contracts may require some users' personal data to be stored or processed in a given jurisdiction. The EU's GDPR, for example, restricts transfers of personal data outside the EEA unless specific safeguards apply. That forces per-region data placement, whatever you'd choose for latency.</li>
</ul>
<p>And reasons <em>not</em> to: you pay for capacity in every region (often idle), you pay for data crossing between them, every deploy, migration and on-call runbook becomes N times harder, and you have to pick a consistency model for data that can't be in two places at the same instant (see <a href="#cap-theorem">CAP</a>). Many products are better served by one region with multiple zones, good backups, and a tested DR plan.</p>

<h2>How it works</h2>
<h3>Active-passive vs active-active</h3>
<figure class="diagram">
<svg viewBox="0 0 780 350" role="img" aria-label="Left, active-passive: global routing sends all users to region A, which takes reads and writes; region B receives async replication and serves at most reads until failover. Right, active-active: users go to the nearest region; both regions take reads and writes and replicate to each other asynchronously, so concurrent writes can conflict.">
  <defs><marker id="arr-mreg-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <text x="190" y="24" text-anchor="middle" class="title">active-passive</text>
  <text x="590" y="24" text-anchor="middle" class="title">active-active</text>
  <path class="line dashed" d="M390 10 V340" style="stroke: var(--line)"/>

  <rect class="box" x="115" y="40" width="150" height="34" rx="6"/><text x="190" y="62" text-anchor="middle">all users</text>
  <rect class="box accent" x="115" y="100" width="150" height="34" rx="6"/><text x="190" y="122" text-anchor="middle">global routing</text>
  <rect class="box ok" x="20" y="180" width="160" height="70" rx="8"/><text x="100" y="204" text-anchor="middle" class="title">region A</text><text x="100" y="224" text-anchor="middle" class="small">app + primary DB</text><text x="100" y="240" text-anchor="middle" class="small">reads and writes</text>
  <rect class="box muted" x="210" y="180" width="160" height="70" rx="8"/><text x="290" y="204" text-anchor="middle" class="title">region B</text><text x="290" y="224" text-anchor="middle" class="small">app (scaled down)</text><text x="290" y="240" text-anchor="middle" class="small">replica DB</text>
  <path class="line" d="M190 74 V98" marker-end="url(#arr-mreg-1)"/>
  <path class="line" d="M170 134 L110 178" marker-end="url(#arr-mreg-1)"/>
  <path class="line dashed" d="M210 134 L270 178" marker-end="url(#arr-mreg-1)"/>
  <text x="262" y="152" class="small">on failover</text>
  <path class="line accent dashed" d="M180 215 H208" marker-end="url(#arr-mreg-1)"/>
  <text x="195" y="274" text-anchor="middle" class="small">one-way async replication</text>
  <text x="195" y="304" text-anchor="middle" class="small">no write conflicts; far users pay latency;</text>
  <text x="195" y="320" text-anchor="middle" class="small">RPO = replication lag at failover</text>

  <rect class="box" x="420" y="40" width="130" height="34" rx="6"/><text x="485" y="62" text-anchor="middle">users near A</text>
  <rect class="box" x="630" y="40" width="130" height="34" rx="6"/><text x="695" y="62" text-anchor="middle">users near B</text>
  <rect class="box accent" x="515" y="100" width="150" height="34" rx="6"/><text x="590" y="122" text-anchor="middle">global routing</text>
  <rect class="box ok" x="420" y="180" width="160" height="70" rx="8"/><text x="500" y="204" text-anchor="middle" class="title">region A</text><text x="500" y="224" text-anchor="middle" class="small">app + DB</text><text x="500" y="240" text-anchor="middle" class="small">reads and writes</text>
  <rect class="box ok" x="610" y="180" width="160" height="70" rx="8"/><text x="690" y="204" text-anchor="middle" class="title">region B</text><text x="690" y="224" text-anchor="middle" class="small">app + DB</text><text x="690" y="240" text-anchor="middle" class="small">reads and writes</text>
  <path class="line" d="M485 74 L560 98" marker-end="url(#arr-mreg-1)"/>
  <path class="line" d="M695 74 L620 98" marker-end="url(#arr-mreg-1)"/>
  <path class="line" d="M570 134 L510 178" marker-end="url(#arr-mreg-1)"/>
  <path class="line" d="M610 134 L680 178" marker-end="url(#arr-mreg-1)"/>
  <path class="line accent dashed" d="M582 208 H608" marker-end="url(#arr-mreg-1)"/>
  <path class="line accent dashed" d="M608 226 H582" marker-end="url(#arr-mreg-1)"/>
  <text x="595" y="274" text-anchor="middle" class="small">two-way async replication</text>
  <text x="595" y="304" text-anchor="middle" class="small">low latency everywhere, no idle region;</text>
  <text x="595" y="320" text-anchor="middle" class="small">the same row can be written in both: conflicts</text>
</svg>
<figcaption>Active-passive keeps one writer and moves it on failover. Active-active lets every region write, which means you must decide what happens when two regions change the same thing within the replication lag.</figcaption>
</figure>
<p><strong>Active-passive</strong> is <a href="#failover">failover</a> at region scale: one region owns all writes, others hold async copies and maybe serve reads. Regional failover means promoting the copy and moving traffic, and anything written in the old region but not yet replicated is lost. <strong>Active-active</strong> serves everyone locally, but now two regions can accept writes for the same record, and you need a rule for conflicts. A common middle ground: active-active for <em>traffic</em>, but each piece of data has one <strong>home region</strong> that takes its writes.</p>

<h3>Global traffic routing</h3>
<table>
  <tr><th>Method</th><th>How the user reaches a region</th><th>Failover speed</th><th>Watch out for</th></tr>
  <tr><td>GeoDNS / geolocation DNS</td><td>the <a href="#dns">DNS</a> server answers with a region based on where the resolver appears to be</td><td>DNS TTL plus resolver and client caching</td><td>the resolver's location is not always the user's (corporate VPNs, public resolvers)</td></tr>
  <tr><td>Latency-based DNS</td><td>answers with the region that has measured lowest latency from that network (Route 53 calls this latency routing)</td><td>same as above</td><td>nearest by latency may not be allowed by residency rules</td></tr>
  <tr><td>Anycast</td><td>the same IP is announced via BGP from many locations; the internet's routing delivers packets to a "nearby" one</td><td>as fast as BGP withdraws a route: no client caching involved</td><td>you don't control the path; long-lived TCP connections can break when routes shift</td></tr>
  <tr><td>Global load balancer / edge proxy</td><td>an anycast front end (a CDN or a cloud global LB) terminates the connection and forwards to a healthy region</td><td>seconds, driven by its health checks</td><td>the global layer itself becomes a dependency for every region</td></tr>
  <tr><td>Client-side region list</td><td>apps or SDKs know several regional endpoints and switch on errors</td><td>next request</td><td>needs app releases to change; mobile apps stay old for a long time</td></tr>
</table>
<p>All of these need <a href="#health-checks">health checks</a> that judge a region from the outside, and a deliberate rule for when to shift traffic: automatic shifting on a flaky check can push a healthy region's load onto another region that can't take it.</p>

<h3>Data: lag, conflicts and ownership</h3>
<p>Cross-region <a href="#replication">replication</a> is almost always <strong>asynchronous</strong>: waiting for another continent on every commit would add a long round trip to every write. That has three consequences, which the Go simulation below reproduces:</p>
<ul>
  <li><strong>Stale reads.</strong> A user writes in region A, and their next request lands in B before the change arrives. They don't see their own write. Fixes: route a user to one region consistently (sticky by user), or read from the home region after a write. See <a href="#eventual-consistency">Eventual Consistency</a>.</li>
  <li><strong>Write conflicts.</strong> If A and B both update the same row within the lag window, each region accepts its own write. When the changes cross, something must pick. <strong>Last-writer-wins</strong> (LWW) keeps the one with the later timestamp and silently drops the other, and "later" is judged by clocks that can disagree (see <a href="#clock-skew">Clock Skew</a>).</li>
  <li><strong>Data loss on evacuation.</strong> If region A dies, writes it accepted but hadn't shipped are stuck there. That's your RPO for a regional failure.</li>
</ul>
<p>The common way out of conflicts is <strong>single ownership per key</strong>: each user, tenant or account has a home region (often the one nearest them, or the one residency rules require). Writes for that key go to the home region, even if the request arrived elsewhere; reads can be served anywhere if slightly stale data is fine. There's then exactly one writer per key, so no conflicts. The cost is a cross-region round trip for the occasional user who is travelling, and a process for moving a home when a region is evacuated. Conflict-free data types (CRDTs) are another option for data like counters and sets, where merges can be defined.</p>

<h3>Globally distributed databases</h3>
<p>Some databases do the cross-region replication for you, each with a different answer to the trade-off:</p>
<table>
  <tr><th>Database</th><th>Writes</th><th>Consistency across regions</th></tr>
  <tr><td>Google Cloud Spanner</td><td>synchronous Paxos replication; a write commits when a majority of voting replicas agree</td><td>external consistency, using TrueTime timestamps; writes pay cross-region latency</td></tr>
  <tr><td>CockroachDB</td><td>Raft replication; tables can be <code>REGIONAL BY ROW</code> (each row has a home region), <code>REGIONAL BY TABLE</code> or <code>GLOBAL</code></td><td>serializable by default; a survival goal of zone (default) or region decides what failures it tolerates</td></tr>
  <tr><td>DynamoDB global tables</td><td>every region's replica accepts writes</td><td>default multi-Region eventual consistency: async, usually within a second, conflicts resolved by last writer wins per item; optional multi-Region strong consistency across exactly three Regions, RPO zero</td></tr>
  <tr><td>Aurora Global Database</td><td>one primary region takes writes; up to 10 read-only secondary regions</td><td>storage-level replication, typically under a second of lag; switchover (planned, no data loss) or failover to a secondary</td></tr>
</table>
<p>Note what DynamoDB's default mode does on a conflict: the same LWW the simulation shows losing a write. That's fine for data where the last update really should win (a profile field), and dangerous for read-modify-write data (a cart, a balance).</p>

<h3>Cells and static stability</h3>
<p>Two ideas from large cloud providers make regions fail smaller and recover without heroics. A <strong>cell-based architecture</strong> splits the service into many independent copies (cells), each with its own app instances and data, serving a slice of customers; a thin router maps each customer to a cell. A bad deploy or a poison request takes out one cell, not everyone. Cells can live within a region, and regions are just the biggest cells. <strong>Static stability</strong>, as Amazon's Builders' Library puts it, means "the overall system keeps working even when a dependency becomes impaired": capacity for a failover is provisioned <em>before</em> the failure, so recovery doesn't depend on launching instances or calling a control plane that may be failing too.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="A thin cell router maps customers to cells 1 to 4, two in each region. Cell 2 fails and only its quarter of customers is affected. Below, static stability: before, each region runs at 50 percent of its capacity; region A fails; after, region B serves 100 percent with capacity that already existed, no scaling or control plane calls.">
  <defs><marker id="arr-mreg-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="290" y="14" width="200" height="34" rx="6"/><text x="390" y="36" text-anchor="middle">cell router (thin, static map)</text>
  <rect class="box muted" x="20" y="70" width="360" height="106" rx="10"/><text x="200" y="170" text-anchor="middle" class="small">region A</text>
  <rect class="box muted" x="400" y="70" width="360" height="106" rx="10"/><text x="580" y="170" text-anchor="middle" class="small">region B</text>
  <rect class="box ok" x="40" y="86" width="150" height="56" rx="6"/><text x="115" y="108" text-anchor="middle" class="title">cell 1</text><text x="115" y="128" text-anchor="middle" class="small">customers 1/4</text>
  <rect class="box bad" x="210" y="86" width="150" height="56" rx="6"/><text x="285" y="108" text-anchor="middle" class="title">cell 2: failed</text><text x="285" y="128" text-anchor="middle" class="small">only these 1/4 hit</text>
  <rect class="box ok" x="420" y="86" width="150" height="56" rx="6"/><text x="495" y="108" text-anchor="middle" class="title">cell 3</text><text x="495" y="128" text-anchor="middle" class="small">customers 1/4</text>
  <rect class="box ok" x="590" y="86" width="150" height="56" rx="6"/><text x="665" y="108" text-anchor="middle" class="title">cell 4</text><text x="665" y="128" text-anchor="middle" class="small">customers 1/4</text>
  <path class="line" d="M330 48 L130 84" marker-end="url(#arr-mreg-2)"/>
  <path class="line bad" d="M370 48 L295 84" marker-end="url(#arr-mreg-2)"/>
  <path class="line" d="M410 48 L485 84" marker-end="url(#arr-mreg-2)"/>
  <path class="line" d="M450 48 L655 84" marker-end="url(#arr-mreg-2)"/>

  <text x="390" y="204" text-anchor="middle" class="title">static stability: capacity is already there</text>
  <text x="120" y="232" text-anchor="middle" class="small">before</text>
  <rect class="box muted" x="30" y="240" width="80" height="60" rx="4"/><rect class="box ok" x="30" y="270" width="80" height="30" rx="4"/><text x="70" y="318" text-anchor="middle" class="small">A: 50%</text>
  <rect class="box muted" x="130" y="240" width="80" height="60" rx="4"/><rect class="box ok" x="130" y="270" width="80" height="30" rx="4"/><text x="170" y="318" text-anchor="middle" class="small">B: 50%</text>
  <path class="line" d="M240 270 H330" marker-end="url(#arr-mreg-2)"/><text x="285" y="262" text-anchor="middle" class="small">A fails</text>
  <text x="430" y="232" text-anchor="middle" class="small">after</text>
  <rect class="box bad" x="350" y="240" width="80" height="60" rx="4"/><text x="390" y="275" text-anchor="middle" class="small">down</text><text x="390" y="318" text-anchor="middle" class="small">A: 0%</text>
  <rect class="box ok" x="450" y="240" width="80" height="60" rx="4"/><text x="490" y="318" text-anchor="middle" class="small">B: 100%</text>
  <text x="560" y="258" class="small">no autoscaling wait,</text>
  <text x="560" y="276" class="small">no control plane calls,</text>
  <text x="560" y="294" class="small">just shift traffic</text>
</svg>
<figcaption>Cells shrink the blast radius of a failure; pre-provisioned headroom means an evacuation is a routing change, not a scramble for capacity in the middle of an outage.</figcaption>
</figure>

<h3>Cross-region costs</h3>
<p>Besides duplicate compute and storage, cloud providers charge for data transferred between regions, typically more than for traffic inside a region. Replication streams, cross-region service calls, log shipping and backups copied to another region all add up, and a chatty design that makes cross-region calls per request pays in money as well as latency. Check your provider's current data transfer pricing and measure cross-region bytes before and after the move.</p>

<h2>Example</h2>
<p><strong>A two-region simulation in Go.</strong> Real cross-region lag can't be reproduced deterministically on a laptop, so this is a small in-memory model: each region has its own copy of the data, writes ship to the other region after <code>Lag</code> (300 ms), and a forwarded write costs <code>RTT</code> (80 ms). The operation is a shopping-cart "add item", a read-modify-write, which is exactly the kind of update LWW handles badly. The core:</p>
<pre><code>// World holds the regions, a simulated clock and the replication queue.
type World struct {
	Now      time.Duration
	Lag      time.Duration // async replication delay between regions
	RTT      time.Duration // cross-region round trip, paid by forwarded writes
	Regions  map[string]*Region
	Home     map[string]string // key -&gt; owning region; empty means "any region writes" (LWW)
	inflight []msg
}

func NewWorld(lag, rtt time.Duration, names ...string) *World {
	w := &amp;World{Lag: lag, RTT: rtt, Regions: map[string]*Region{}, Home: map[string]string{}}
	for _, n := range names {
		w.Regions[n] = &amp;Region{Name: n, data: map[string]Version{}}
	}
	return w
}

var ErrRegionDown = errors.New("region down")

// AddItem is a read-modify-write: read the cart in a region, append, write back.
// It returns the latency the caller saw.
func (w *World) AddItem(region, key, item string) (time.Duration, error) {
	at, latency := region, time.Duration(0)
	if home, ok := w.Home[key]; ok &amp;&amp; home != region {
		at, latency = home, w.RTT // forward the write to the key's home region
	}
	r := w.Regions[at]
	if r.Down {
		return latency, ErrRegionDown
	}
	v := r.data[key]
	nv := Version{Items: append(slices.Clone(v.Items), item), TS: w.Now + r.Skew, Origin: at}
	r.data[key] = nv
	for name := range w.Regions { // ship the change to every other region, later
		if name != at {
			w.inflight = append(w.inflight, msg{to: name, key: key, v: nv, at: w.Now + w.Lag})
		}
	}
	return latency, nil
}

// Read returns the cart as the given region sees it right now.
func (w *World) Read(region, key string) []string { return w.Regions[region].data[key].Items }

// Advance moves time forward and applies replication that has arrived.
// Conflicts are resolved by last-writer-wins on TS (ties: origin name).
func (w *World) Advance(d time.Duration) {
	w.Now += d
	var left []msg
	for _, m := range w.inflight {
		if m.at &gt; w.Now || w.Regions[m.to].Down || w.Regions[m.v.Origin].Down {
			left = append(left, m)
			continue
		}
		r := w.Regions[m.to]
		cur, ok := r.data[m.key]
		if !ok || m.v.TS &gt; cur.TS || (m.v.TS == cur.TS &amp;&amp; m.v.Origin &gt; cur.Origin) {
			r.data[m.key] = m.v
		}
	}
	w.inflight = left
}

// Evacuate moves a failed region's keys to target. Changes it had not
// shipped yet are gone with it; they are dropped and counted.
func (w *World) Evacuate(region, target string) (lost int) {
	for k, h := range w.Home {
		if h == region {
			w.Home[k] = target
		}
	}
	var left []msg
	for _, m := range w.inflight {
		if m.v.Origin == region {
			lost++ // ponytail: one message per (change, peer); with 2 regions that is one per change
			continue
		}
		left = append(left, m)
	}
	w.inflight = left
	return lost
}</code></pre>
<p><strong>Stale read.</strong> A user adds a book in <code>eu</code>; their next request lands in <code>us</code>. Pinned output of <code>Example_staleRead</code>:</p>
<pre><code>t=0ms    eu=[book] us=[]
t=100ms  eu=[book] us=[] &lt;- us read is stale
t=300ms  eu=[book] us=[book]</code></pre>
<p><strong>Conflict: LWW vs a home region.</strong> Both examples run the same two writes. <code>us</code>'s clock runs 50 ms fast (<a href="#clock-skew">clock skew</a>):</p>
<pre><code>// Active-active, any region takes writes, last-writer-wins on timestamps.
// us's clock runs 50 ms fast, which decides the winner.
func Example_lastWriterWins() {
	w := NewWorld(300*time.Millisecond, 80*time.Millisecond, "eu", "us")
	w.Regions["us"].Skew = 50 * time.Millisecond

	w.AddItem("us", "cart:42", "pen") // stamped 0+50 = 50ms
	w.Advance(20 * time.Millisecond)
	w.AddItem("eu", "cart:42", "book") // stamped 20ms, really happened later
	fmt.Println("before replication:", w.Snapshot("cart:42"))
	w.Advance(time.Second)
	fmt.Println("after replication: ", w.Snapshot("cart:42"), "&lt;- book lost")
	// Output:
	// before replication: eu=[book] us=[pen]
	// after replication:  eu=[pen] us=[pen] &lt;- book lost
}

// Same writes, but cart:42 has a home region. us forwards its write to eu,
// which applies both read-modify-writes in order.
func Example_homeRegion() {
	w := NewWorld(300*time.Millisecond, 80*time.Millisecond, "eu", "us")
	w.Regions["us"].Skew = 50 * time.Millisecond
	w.Home["cart:42"] = "eu"

	lat, _ := w.AddItem("us", "cart:42", "pen")
	fmt.Println("us write latency:", lat)
	w.Advance(20 * time.Millisecond)
	lat, _ = w.AddItem("eu", "cart:42", "book")
	fmt.Println("eu write latency:", lat)
	w.Advance(time.Second)
	fmt.Println("after replication:", w.Snapshot("cart:42"), "&lt;- nothing lost")
	// Output:
	// us write latency: 80ms
	// eu write latency: 0s
	// after replication: eu=[pen book] us=[pen book] &lt;- nothing lost
}</code></pre>
<p>With LWW, the book was added <em>later</em> in real time but carries the earlier timestamp, so it is dropped in both regions, and nothing reports an error. With <code>eu</code> as the cart's home region, the <code>us</code> write pays 80 ms to be forwarded, and both items survive because one region applies them in order.</p>
<p><strong>Region evacuation.</strong> The home region fails 100 ms after accepting a write it hadn't shipped yet:</p>
<pre><code>// eu fails 100 ms after a write it has not shipped yet. Ownership of its
// keys moves to us; the unshipped change is the data lost (the RPO).
func Example_evacuation() {
	w := NewWorld(300*time.Millisecond, 80*time.Millisecond, "eu", "us")
	w.Home["cart:42"] = "eu"
	w.AddItem("eu", "cart:42", "book")
	w.Advance(time.Second) // book reaches us
	w.AddItem("eu", "cart:42", "lamp")
	w.Advance(100 * time.Millisecond)
	w.Regions["eu"].Down = true // the region fails

	_, err := w.AddItem("us", "cart:42", "mug")
	fmt.Println("us write forwarded to eu:", err)

	lost := w.Evacuate("eu", "us")
	fmt.Println("evacuate eu -&gt; us, unshipped changes lost:", lost)
	lat, err := w.AddItem("us", "cart:42", "mug")
	fmt.Println("us write, now local:", lat, err)
	fmt.Println(w.Snapshot("cart:42"), "&lt;- lamp only ever existed in eu")
	// Output:
	// us write forwarded to eu: region down
	// evacuate eu -&gt; us, unshipped changes lost: 1
	// us write, now local: 0s &lt;nil&gt;
	// eu=[book lamp] us=[book mug] &lt;- lamp only ever existed in eu
}</code></pre>
<p>Until the evacuation, writes for <code>eu</code>-homed keys fail even though <code>us</code> is healthy, so evacuation must be fast and practiced. After it, <code>us</code> owns the key and writes are local. The lamp is the regional RPO: it exists only in the dead region. All four examples pass under <code>go test</code> with their pinned <code>// Output:</code> blocks.</p>
<p><strong>Hypothetical scenario with numbers.</strong> A SaaS product with 60% of customers in Europe and 40% in North America runs active-active in two regions, each tenant homed in its nearer region, async replication with a typical lag of 0.5 s, and each region at no more than 45% of capacity so either can take everything. When one region's database fails, the team evacuates: they flip the tenant-to-region map and shift traffic, which takes 6 minutes including the decision. Tenants homed there lose writes from the last ~0.5 s before the failure, and their latency rises from ~20 ms to ~100 ms until failback. No capacity had to be launched, because it was already running.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Active-active with naive LWW.</strong> Read-modify-write data (carts, balances, counters, inventory) silently loses updates, as the simulation shows. Use a home region per key, CRDTs, or a database with synchronous cross-region consensus for that data.</li>
  <li><strong>Hidden global dependencies.</strong> Two healthy regions don't help if both call one auth service, one secrets store, one config database or one DNS provider in a single region. List every dependency on the request path and ask where it runs.</li>
  <li><strong>Untested evacuation.</strong> Teams find out during the outage that the second region lacks capacity, a feature flag, a secret or an IAM role. Evacuate regions on purpose, on a schedule (see <a href="#chaos-engineering">Chaos Engineering</a>).</li>
  <li><strong>Chatty cross-region calls.</strong> A request that makes five sequential calls to another region adds five long round trips. Keep each request's work in one region; replicate data instead of calling for it.</li>
  <li><strong>Scaling up during the failure.</strong> Relying on autoscaling or provisioning APIs to absorb an evacuated region's traffic depends on the control plane at its worst moment. Pre-provision the headroom (static stability).</li>
  <li><strong>Ignoring replication lag.</strong> Lag is your regional RPO and the window for stale reads and conflicts. Measure it, alert on it, and know what happens to writes inside it.</li>
  <li><strong>Residency as an afterthought.</strong> Backups, logs, analytics copies and support tools also hold personal data. Placement rules have to cover them, not just the primary database.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Go multi-region for availability, latency or residency, and accept the cost: double infrastructure, cross-region transfer fees and harder operations.</li>
  <li>Cross-region replication is async: expect stale reads, an RPO equal to the lag, and conflicts if more than one region writes the same data.</li>
  <li>Prefer one home region per key over last-writer-wins for anything read-modify-write.</li>
  <li>Make evacuation boring: cells, pre-provisioned headroom, no single-region dependencies, and regular drills.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#failover">Failover</a> · <a href="#disaster-recovery">Disaster Recovery</a> · <a href="#replication">Replication</a> · <a href="#eventual-consistency">Eventual Consistency</a> · <a href="#clock-skew">Clock Skew</a> · <a href="#load-balancing">Load Balancing</a></p>
`;

CONTENT["chaos-engineering"] = `
<p class="tldr"><strong>TL;DR</strong>: Chaos engineering is running <strong>controlled experiments</strong> that inject real-world failures (a slow dependency, a killed instance, a lost zone) to check that your system keeps its <strong>steady state</strong>. It is a fire drill for software: you find out whether the exits work on a calm Tuesday, with the fire brigade standing by, instead of during the real fire.</p>

<h2>The problem it solves</h2>
<p>You added <a href="#timeouts">timeouts</a>, <a href="#retries">retries</a>, <a href="#circuit-breakers">circuit breakers</a>, <a href="#failover">failover</a> and a fallback page. All of it is code that runs only when something breaks, so it almost never runs. Unit tests use mocks, not a TCP connection that hangs or a pool that fills up. The first real test is usually an outage.</p>
<p>Chaos engineering turns that around: state "healthy" as a number, predict it survives a fault, inject the fault on purpose with a small blast radius and a kill switch, and watch. Either your confidence now rests on evidence, or you found a weakness before your customers did.</p>
<p>The idea grew up at Netflix after its move to AWS. Its 2011 blog post "The Netflix Simian Army" described <strong>Chaos Monkey</strong> (randomly terminates instances in production, so every service must survive losing one), <strong>Latency Monkey</strong> (adds artificial delays to client-server calls) and <strong>Chaos Gorilla</strong> (simulates the loss of a whole availability zone). Netflix open-sourced Chaos Monkey in July 2012.</p>

<h2>How it works</h2>
<p>The <a href="https://principlesofchaos.org/">Principles of Chaos Engineering</a> define it as "the discipline of experimenting on a system in order to build confidence in the system's capability to withstand turbulent conditions in production". The key word is <em>experimenting</em>: this is the scientific method, not random breakage.</p>
<ol>
  <li><strong>Define steady state</strong> as a measurable output that shows normal behaviour. Prefer business or user-facing metrics (orders per minute, success rate, p99 latency) over CPU graphs, because they tell you whether users noticed.</li>
  <li><strong>Hypothesise</strong> that steady state will continue in both the <em>control group</em> (no fault) and the <em>experiment group</em> (fault injected).</li>
  <li><strong>Introduce variables that reflect real-world events</strong>: servers crash, disks fail, network connections are severed, a dependency gets slow.</li>
  <li><strong>Try to disprove the hypothesis</strong> by looking for a difference in steady state between the two groups.</li>
</ol>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Experiment loop: define steady state, hypothesise, inject a fault, compare experiment to control. No difference raises confidence; a difference is a weakness to fix. A stop condition watches the injection and aborts it. Repeat continuously.">
  <defs><marker id="arr-chaos-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="20" y="40" width="165" height="70" rx="8"/>
  <text x="102" y="64" text-anchor="middle" class="title">1. Steady state</text>
  <text x="102" y="82" text-anchor="middle" class="small">a measurable output:</text>
  <text x="102" y="97" text-anchor="middle" class="small">ok rate, p99, orders/min</text>
  <rect class="box" x="210" y="40" width="165" height="70" rx="8"/>
  <text x="292" y="64" text-anchor="middle" class="title">2. Hypothesis</text>
  <text x="292" y="82" text-anchor="middle" class="small">it holds in control and</text>
  <text x="292" y="97" text-anchor="middle" class="small">in experiment groups</text>
  <rect class="box accent" x="400" y="40" width="165" height="70" rx="8"/>
  <text x="482" y="64" text-anchor="middle" class="title">3. Inject a fault</text>
  <text x="482" y="82" text-anchor="middle" class="small">a real-world event,</text>
  <text x="482" y="97" text-anchor="middle" class="small">small blast radius</text>
  <rect class="box" x="590" y="40" width="170" height="70" rx="8"/>
  <text x="675" y="64" text-anchor="middle" class="title">4. Compare</text>
  <text x="675" y="82" text-anchor="middle" class="small">experiment vs control:</text>
  <text x="675" y="97" text-anchor="middle" class="small">any difference?</text>
  <path class="line" d="M185 75 H208" marker-end="url(#arr-chaos-1)"/>
  <path class="line" d="M375 75 H398" marker-end="url(#arr-chaos-1)"/>
  <path class="line" d="M565 75 H588" marker-end="url(#arr-chaos-1)"/>
  <rect class="box bad" x="400" y="190" width="170" height="70" rx="8"/>
  <text x="485" y="214" text-anchor="middle" class="title">difference found</text>
  <text x="485" y="232" text-anchor="middle" class="small">a weakness: fix it,</text>
  <text x="485" y="247" text-anchor="middle" class="small">then rerun the experiment</text>
  <rect class="box ok" x="590" y="190" width="170" height="70" rx="8"/>
  <text x="675" y="214" text-anchor="middle" class="title">no difference</text>
  <text x="675" y="232" text-anchor="middle" class="small">confidence up: widen the</text>
  <text x="675" y="247" text-anchor="middle" class="small">blast radius, automate it</text>
  <path class="line bad" d="M630 110 L520 188" marker-end="url(#arr-chaos-1)"/>
  <path class="line ok" d="M700 110 V188" marker-end="url(#arr-chaos-1)"/>
  <rect class="box bad" x="130" y="190" width="235" height="70" rx="8"/>
  <text x="247" y="214" text-anchor="middle" class="title">stop condition (guardrail)</text>
  <text x="247" y="232" text-anchor="middle" class="small">watched during steps 3 and 4</text>
  <text x="247" y="247" text-anchor="middle" class="small">breached: abort, remove the fault</text>
  <path class="line bad dashed" d="M300 190 V150 H450 V113" marker-end="url(#arr-chaos-1)"/>
  <text x="375" y="143" text-anchor="middle" class="small">abort</text>
  <path class="line dashed" d="M675 260 V300 H60 V113" marker-end="url(#arr-chaos-1)"/>
  <path class="line dashed" d="M485 260 V300"/>
  <text x="400" y="318" text-anchor="middle" class="small">repeat: run it again after every change, ideally automatically</text>
</svg>
<figcaption>The experiment loop. A run where nothing breaks is still a result: it is evidence, not just hope.</figcaption>
</figure>

<p>The principles add five practices on top of the loop: <strong>build the hypothesis around steady-state behaviour</strong> (what users get, not how it works inside); <strong>vary real-world events</strong>, weighted by likelihood and damage; <strong>run experiments in production</strong>, because staging has different traffic, data and configuration (you earn this step by step); <strong>automate experiments to run continuously</strong>, since a fixed weakness can return with the next deploy; and <strong>minimise blast radius</strong>.</p>

<h3>Fault types and the tools that inject them</h3>
<table>
  <tr><th>Fault</th><th>Real event it mimics</th><th>What it tests</th><th>How to inject it</th></tr>
  <tr><td><strong>Latency</strong></td><td>slow dependency, GC pause, saturated link</td><td><a href="#timeouts">timeouts</a>, pool sizing, <a href="#tail-latency">tail latency</a> amplification</td><td>Toxiproxy <code>latency</code>; Chaos Mesh NetworkChaos delay; Litmus <code>pod-network-latency</code>; Gremlin Latency; FIS <code>aws:ecs:task-network-latency</code>, <code>aws:eks:pod-network-latency</code></td></tr>
  <tr><td><strong>Errors</strong></td><td>dependency returns 5xx, throttling</td><td><a href="#retries">retries</a> with backoff, fallbacks, error budgets</td><td>Chaos Mesh HTTPChaos; Litmus <code>pod-http-status-code</code>; FIS <code>aws:fis:inject-api-internal-error</code> (AWS API calls); in-process fault flags</td></tr>
  <tr><td><strong>Kill</strong></td><td>crashed process, terminated VM or pod</td><td>redundancy, <a href="#health-checks">health checks</a>, restart, <a href="#failover">failover</a></td><td>Chaos Monkey; Chaos Mesh PodChaos <code>pod-kill</code>; Litmus <code>pod-delete</code>; Gremlin Shutdown, Process Killer; FIS <code>aws:ec2:terminate-instances</code>, <code>aws:rds:failover-db-cluster</code>; <code>docker kill</code></td></tr>
  <tr><td><strong>Resource exhaustion</strong></td><td>CPU hog neighbour, memory leak, full disk</td><td>limits, <a href="#autoscaling">autoscaling</a>, <a href="#backpressure">backpressure</a>, alerting</td><td>Chaos Mesh StressChaos; Litmus <code>pod-cpu-hog</code>, <code>disk-fill</code>; Gremlin CPU, Memory, Disk; FIS <code>aws:eks:pod-cpu-stress</code></td></tr>
  <tr><td><strong>Network partition / loss</strong></td><td>dropped route, firewall change, AZ link loss</td><td>quorum, <a href="#leader-election">leader election</a>, split-brain handling (<a href="#network-partitions">partitions</a>)</td><td>Toxiproxy <code>timeout</code> (blackhole), <code>reset_peer</code>; Chaos Mesh NetworkChaos partition; Litmus <code>pod-network-partition</code>; Gremlin Blackhole, Packet Loss; FIS <code>aws:network:disrupt-connectivity</code></td></tr>
  <tr><td><strong>Dependency outage</strong></td><td>database, cache, third-party API or DNS gone</td><td>graceful degradation, <a href="#circuit-breakers">circuit breakers</a>, cached fallbacks</td><td>Toxiproxy <code>down</code> (disable the proxy); Chaos Mesh DNSChaos; Litmus <code>pod-dns-error</code>; Gremlin DNS</td></tr>
  <tr><td><strong>Clock</strong></td><td>NTP failure, <a href="#clock-skew">clock skew</a>, leap events</td><td>token expiry, leases, ordering by timestamp</td><td>Chaos Mesh TimeChaos; Gremlin Time Travel (hosts only); inject a clock interface in Go code</td></tr>
</table>
<p><strong>Toxiproxy</strong> (Shopify) is a TCP proxy with an HTTP API and a Go client, ideal for tests and CI. <strong>Chaos Mesh</strong> and <strong>LitmusChaos</strong> are open-source, Kubernetes-native tools driven by custom resources; both are CNCF incubating projects (since Feb and Jan 2022). <strong>Gremlin</strong> is a commercial platform with an agent for hosts, containers and Kubernetes. <strong>AWS Fault Injection Service (FIS)</strong> runs experiment templates of actions, targets and stop conditions against AWS resources.</p>

<h3>Blast radius and stop conditions</h3>
<p><strong>Blast radius</strong> is how much of the system (and how many users) an experiment can hurt if the hypothesis is wrong. You grow it in steps, and every step must pass before the next one runs. A <strong>stop condition</strong> is an automatic abort: a threshold on the same steady-state metrics, checked continuously, that removes the fault the moment users start to suffer. Make it looser than your SLO (a small dip is expected) but far tighter than "customers complained". AWS FIS, for example, wires stop conditions to CloudWatch alarms; a stopped experiment cannot be resumed.</p>
<figure class="diagram">
<svg viewBox="0 0 780 320" role="img" aria-label="Blast radius grows in five steps: local test with Toxiproxy, staging, one production instance or one percent of traffic, one availability zone or cell, and a region evacuation game day. Each promotion needs the hypothesis to hold; a stop condition breach aborts back to the last safe step.">
  <defs><marker id="arr-chaos-2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <path class="line" d="M20 270 H760"/>
  <rect class="box ok" x="20" y="225" width="135" height="45" rx="6"/>
  <text x="87" y="244" text-anchor="middle" class="title">1. local / CI</text>
  <text x="87" y="260" text-anchor="middle" class="small">Toxiproxy, in tests</text>
  <rect class="box ok" x="170" y="190" width="135" height="80" rx="6"/>
  <text x="237" y="212" text-anchor="middle" class="title">2. staging</text>
  <text x="237" y="228" text-anchor="middle" class="small">real infra, fake users</text>
  <rect class="box accent" x="320" y="150" width="135" height="120" rx="6"/>
  <text x="387" y="172" text-anchor="middle" class="title">3. prod canary</text>
  <text x="387" y="188" text-anchor="middle" class="small">1 instance or 1%</text>
  <text x="387" y="202" text-anchor="middle" class="small">of traffic</text>
  <rect class="box accent" x="470" y="105" width="135" height="165" rx="6"/>
  <text x="537" y="127" text-anchor="middle" class="title">4. one AZ / cell</text>
  <text x="537" y="143" text-anchor="middle" class="small">a share of all users</text>
  <rect class="box bad" x="620" y="55" width="140" height="215" rx="6"/>
  <text x="690" y="77" text-anchor="middle" class="title">5. region</text>
  <text x="690" y="93" text-anchor="middle" class="small">evacuation, as a</text>
  <text x="690" y="107" text-anchor="middle" class="small">planned game day</text>
  <path class="line ok" d="M100 215 Q140 170 190 182" marker-end="url(#arr-chaos-2)"/>
  <path class="line ok" d="M250 180 Q290 130 340 142" marker-end="url(#arr-chaos-2)"/>
  <path class="line ok" d="M400 140 Q440 85 490 97" marker-end="url(#arr-chaos-2)"/>
  <path class="line ok" d="M550 95 Q590 38 640 47" marker-end="url(#arr-chaos-2)"/>
  <text x="250" y="110" text-anchor="middle" class="small">promote only if the hypothesis held</text>
  <text x="537" y="218" text-anchor="middle" class="small">breach: abort,</text>
  <text x="537" y="234" text-anchor="middle" class="small">back to step 3</text>
  <path class="line bad dashed" d="M595 252 H458" marker-end="url(#arr-chaos-2)"/>
  <text x="390" y="292" text-anchor="middle" class="small">users at risk if the hypothesis is wrong grow from left to right</text>
  <text x="390" y="310" text-anchor="middle" class="small">every step runs the same hypothesis with the same stop conditions</text>
</svg>
<figcaption>Expanding the blast radius. Each step needs a stop condition, an owner who can pull it, and a rollback that is faster than the damage.</figcaption>
</figure>

<h3>Game days</h3>
<p>A <strong>game day</strong> is a scheduled, people-in-the-room chaos experiment, usually for big faults that are hard to automate: "the primary database dies", "we lose one AZ", "evacuate region A". Beyond the software, it tests the humans and the process: do the <a href="#alerts">alerts</a> fire and reach the right <a href="#on-call">on-call</a> engineer, are the runbooks correct, can people find the dashboards, does the <a href="#disaster-recovery">disaster recovery</a> plan meet its RTO? Name an owner, someone with authority to abort, and a scribe for the timeline. Announce it, agree the stop conditions in advance, and write it up like a blameless <a href="#postmortems">postmortem</a>.</p>

<h2>Example</h2>
<p>A Go price service calls a pricing API. Between them sits <strong>Toxiproxy</strong>, a TCP proxy in Docker that can add faults ("toxics") on command. The experiment drives 8 concurrent users at the service, checks steady state once per second, and injects two faults in turn: <strong>+600 ms latency</strong>, then a <strong>cut</strong> (a blackhole: data stops and the connection never closes). We run it against two versions of the service: a <em>naive</em> one (default <code>http.Client</code>: no timeout, no fallback) and a <em>hardened</em> one (150 ms budget, then the last good price, marked degraded).</p>
<figure class="diagram">
<svg viewBox="0 0 780 190" role="img" aria-label="Experiment setup: the Go experiment sends load to the price service, which calls the pricing API through Toxiproxy in Docker. The experiment adds and removes toxics through the Toxiproxy API and checks steady state every second.">
  <defs><marker id="arr-chaos-3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box accent" x="20" y="60" width="160" height="70" rx="8"/>
  <text x="100" y="84" text-anchor="middle" class="title">Go experiment</text>
  <text x="100" y="102" text-anchor="middle" class="small">8 users, 1 s windows</text>
  <text x="100" y="117" text-anchor="middle" class="small">stop condition check</text>
  <rect class="box" x="230" y="60" width="160" height="70" rx="8"/>
  <text x="310" y="84" text-anchor="middle" class="title">price service</text>
  <text x="310" y="102" text-anchor="middle" class="small">naive, or 150 ms</text>
  <text x="310" y="117" text-anchor="middle" class="small">timeout + fallback</text>
  <rect class="box bad" x="440" y="60" width="150" height="70" rx="8"/>
  <text x="515" y="84" text-anchor="middle" class="title">Toxiproxy</text>
  <text x="515" y="102" text-anchor="middle" class="small">Docker, port 26000</text>
  <text x="515" y="117" text-anchor="middle" class="small">toxics: latency, cut</text>
  <rect class="box" x="640" y="60" width="120" height="70" rx="8"/>
  <text x="700" y="84" text-anchor="middle" class="title">pricing API</text>
  <text x="700" y="102" text-anchor="middle" class="small">~5 ms per call</text>
  <path class="line" d="M180 95 H228" marker-end="url(#arr-chaos-3)"/>
  <text x="204" y="86" text-anchor="middle" class="small">GET</text>
  <path class="line" d="M390 95 H438" marker-end="url(#arr-chaos-3)"/>
  <path class="line" d="M590 95 H638" marker-end="url(#arr-chaos-3)"/>
  <path class="line dashed" d="M100 60 V30 H515 V58" marker-end="url(#arr-chaos-3)"/>
  <text x="310" y="22" text-anchor="middle" class="small">add / remove toxics (HTTP API, port 18474)</text>
  <text x="390" y="165" text-anchor="middle" class="small">steady state: at least 99% answers 200 and p99 below 300 ms; stop: over 5% errors or p99 over 500 ms in any window</text>
</svg>
<figcaption>Only the proxy hop is faulty, so the experiment tests the service's behaviour, not the network of the laptop.</figcaption>
</figure>
<p>The service. <code>http.Client.Timeout</code> is the per-call budget; the default client has none, so the naive version waits as long as the dependency does.</p>
<pre><code>// PriceService serves GET /price by calling a dependency (the pricing API).
type PriceService struct {
	DepURL   string
	Client   *http.Client // its Timeout is the per-call budget
	Fallback bool         // serve the last good price when the dependency fails
	last     atomic.Int64 // last good price (cents)
}

func (s *PriceService) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	price, err := s.fetch(r)
	if err == nil {
		s.last.Store(price)
		json.NewEncoder(w).Encode(map[string]any{"price": price})
		return
	}
	if s.Fallback &amp;&amp; s.last.Load() &gt; 0 {
		// Degraded, not down: a slightly stale price beats an error page.
		json.NewEncoder(w).Encode(map[string]any{"price": s.last.Load(), "degraded": true})
		return
	}
	http.Error(w, "pricing unavailable", http.StatusBadGateway)
}

// hardened: 150 ms budget per call + fallback. naive: no timeout, no fallback.
func hardened(dep string) *PriceService {
	return &amp;PriceService{DepURL: dep, Client: &amp;http.Client{Timeout: 150 * time.Millisecond}, Fallback: true}
}

func naive(dep string) *PriceService {
	return &amp;PriceService{DepURL: dep, Client: &amp;http.Client{}}
}</code></pre>
<p>The experiment: steady-state thresholds, the faults, and a loop that checks the stop condition after every window. The <code>defer</code> removes the toxics even when the run aborts, so a failed experiment never leaves the fault behind. Not shown: <code>fetch</code> (one GET plus JSON decode), <code>clearToxics</code>, <code>measure</code> (one second of load, then the p99), and <code>main</code>, which starts the pricing API, creates the proxy with <code>tp.CreateProxy("pricing", "0.0.0.0:26000", "host.docker.internal:&lt;port&gt;")</code>, and runs the experiment against each version.</p>
<pre><code>// Steady state (the hypothesis): &gt;= 99% of requests answer 200, p99 &lt; 300 ms.
// Stop condition (abort): any 1 s window with &gt; 5% errors or p99 &gt; 500 ms.
const (
	sloSuccess = 0.99
	sloP99     = 300 * time.Millisecond
	stopErrors = 0.05
	stopP99    = 500 * time.Millisecond
)

// window holds one second of measurements.
type window struct {
	n, errs, degraded int
	p99               time.Duration
}

// A fault is one experiment step: add toxics to the proxy (nil = baseline).
type fault struct {
	name   string
	inject func(p *toxiproxy.Proxy) error
}

var faults = []fault{
	{"baseline (no fault)", nil},
	{"latency +600ms", func(p *toxiproxy.Proxy) error {
		_, err := p.AddToxic("slow", "latency", "downstream", 1.0,
			toxiproxy.Attributes{"latency": 600})
		return err
	}},
	{"cut (blackhole)", func(p *toxiproxy.Proxy) error {
		// timeout=0: data stops and the connection is never closed,
		// like a dropped route or a dead host behind a firewall.
		_, err := p.AddToxic("cut", "timeout", "downstream", 1.0,
			toxiproxy.Attributes{"timeout": 0})
		return err
	}},
}

// Experiment runs each fault for 3 windows, checks the stop condition after
// every window and the hypothesis after every step. Faults are always removed.
func Experiment(svcURL string, proxy *toxiproxy.Proxy) {
	defer clearToxics(proxy) // even on abort or panic
	for _, f := range faults {
		if f.inject != nil {
			if err := f.inject(proxy); err != nil {
				fmt.Println("inject failed, aborting:", err)
				return
			}
		}
		fmt.Printf("  step: %s&#92;n", f.name)
		held := true
		for range 3 {
			w := measure(svcURL)
			fmt.Printf("    %v&#92;n", w)
			if w.okRate() &lt; 1-stopErrors || w.p99 &gt; stopP99 {
				fmt.Println("  STOP CONDITION hit: aborting, removing faults")
				return
			}
			held = held &amp;&amp; w.okRate() &gt;= sloSuccess &amp;&amp; w.p99 &lt; sloP99
		}
		fmt.Printf("    hypothesis held: %v&#92;n", held)
		clearToxics(proxy)
	}
}</code></pre>
<p>Running it (Toxiproxy started first; one laptop run, output as printed):</p>
<pre><code># Toxiproxy in Docker: API on 18474, the proxied port on 26000
$ docker run -d --name swe-dr-c-toxiproxy --label swe-concepts=dr-c &#92;
    -p 127.0.0.1:18474:8474 -p 127.0.0.1:26000:26000 ghcr.io/shopify/toxiproxy:2.13.0
$ curl -s localhost:18474/version
{"version": "2.13.0"}

$ go vet ./... &amp;&amp; go run .
experiment: naive (no timeout, no fallback)
  step: baseline (no fault)
    1307 req  ok 100.0%  degraded   0.0%  p99   10ms
    1336 req  ok 100.0%  degraded   0.0%  p99    8ms
    1327 req  ok 100.0%  degraded   0.0%  p99    9ms
    hypothesis held: true
  step: latency +600ms
      16 req  ok 100.0%  degraded   0.0%  p99  611ms
  STOP CONDITION hit: aborting, removing faults
experiment: hardened (150ms timeout + fallback)
  step: baseline (no fault)
    1318 req  ok 100.0%  degraded   0.0%  p99    9ms
    1330 req  ok 100.0%  degraded   0.0%  p99    8ms
    1316 req  ok 100.0%  degraded   0.0%  p99    9ms
    hypothesis held: true
  step: latency +600ms
      56 req  ok 100.0%  degraded 100.0%  p99  153ms
      56 req  ok 100.0%  degraded 100.0%  p99  154ms
      56 req  ok 100.0%  degraded 100.0%  p99  154ms
    hypothesis held: true
  step: cut (blackhole)
      56 req  ok 100.0%  degraded 100.0%  p99  152ms
      56 req  ok 100.0%  degraded 100.0%  p99  155ms
      56 req  ok 100.0%  degraded 100.0%  p99  153ms
    hypothesis held: true</code></pre>
<pre><code># after the run: the deferred cleanup removed every toxic and the proxy
$ curl -s localhost:18474/proxies
{}</code></pre>
<p>What the run shows:</p>
<ul>
  <li><strong>Naive service: the stop condition did its job.</strong> With +600 ms on the dependency, the first window had a p99 of 611 ms, above the 500 ms abort line. The experiment removed the fault and never ran the cut. Without a timeout, the cut would have hung every request until the users' 2 s limit. Finding: add a timeout and a fallback, then rerun.</li>
  <li><strong>Hardened service: the hypothesis held</strong> for both faults: 100% answers, p99 about 150 ms, all of them served from the fallback.</li>
  <li><strong>Read past "held".</strong> Throughput fell from about 1,300 to 56 requests per second, because each of the 8 users now waits the full 150 ms budget (8 / 0.15 s is about 53). A <a href="#circuit-breakers">circuit breaker</a> would skip the dead dependency and answer at once. And every answer was degraded: the SLO counted a stale price as success. Whether that is acceptable for an hour is a business decision the experiment surfaced.</li>
</ul>
<p><strong>Real-world scenario (hypothetical).</strong> A checkout service calls a fraud-scoring API with a 2 s timeout and 3 retries. A game day adds 1.5 s of latency to that API for 5% of checkout pods. Hypothesis: checkout success stays above 99.5%. Within two minutes success on those pods drops to 97% and the stop condition aborts: each slow call holds a goroutine and a pooled connection for up to 8 s (4 attempts × 2 s), the pool of 50 connections fills, and requests that never touch fraud scoring start queueing too. The fix: a 300 ms budget, one retry, a breaker, and "approve, review later" for small orders. The rerun holds at 99.8% and joins the weekly automated suite.</p>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>Chaos without observability.</strong> If you cannot see steady state per second, you cannot tell whether the fault hurt anyone, and you cannot abort in time. Get <a href="#slis">SLIs</a>, dashboards and alerts first; chaos engineering is a consumer of <a href="#observability">observability</a>, not a substitute.</li>
  <li><strong>Starting in production with no abort.</strong> Begin in tests and staging, then a canary in production with an automatic stop condition, a named person who can pull it, and a fault that is removed by default (time-limited) rather than by someone remembering.</li>
  <li><strong>Experiments that only confirm what you know.</strong> Killing one stateless pod behind a load balancer every day proves little after the first week. Target the parts you are unsure about: the database failover, the cache going cold, the slow (not dead) dependency, two faults at once.</li>
  <li><strong>Forgetting to clean up faults.</strong> A latency toxic, an iptables rule or a CPU hog left behind after a crashed script becomes a real incident. Put removal in a <code>defer</code> or a finally block, give every fault a duration, and check for leftovers at the end of the run.</li>
  <li><strong>Treating "held" as the end.</strong> The example passed its SLO while throughput fell 95% and every answer was stale. Read all the metrics, not only the one in the hypothesis.</li>
</ul>

<div class="callout warn"><strong>The abort path is part of the experiment.</strong> Test that your stop condition fires and that fault removal works (for example on a deliberately weak build, as the naive run above did) before you rely on them in production.</div>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Chaos engineering is the scientific method for resilience: steady state, hypothesis, real-world fault, look for a difference.</li>
  <li>Measure user-facing metrics, and treat both outcomes as results: evidence of resilience, or a weakness found cheaply.</li>
  <li>Grow the blast radius in steps, each guarded by an automatic stop condition and a fault that cleans itself up.</li>
  <li>Automate experiments that passed, and use game days to test the people, alerts and runbooks too.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#timeouts">Timeouts</a> · <a href="#circuit-breakers">Circuit Breakers</a> · <a href="#failover">Failover</a> · <a href="#slos">SLOs</a> · <a href="#production-incidents">Production Incidents</a> · <a href="#real-world-resilience-playbook">Real-World Resilience Playbook</a></p>
`;
CONTENT["real-world-dr-playbook"] = `
<p class="tldr"><strong>TL;DR</strong>: A real DR setup is five practices stacked so that each failure has exactly one planned answer. Backups with point-in-time recovery cover bad data. In-region failover covers a dead database server. A warm standby region covers a dead region. Global routing moves users between regions. Chaos game days prove all of it works before you need it. Think of a hospital: daily records kept off-site (backups), a second surgeon in the room (failover), a second hospital across town with the lights on (warm standby), ambulance dispatch that knows which one is open (routing), and fire drills (game days). Each one is useless if the others are missing, and none of them counts until it has been drilled.</p>

<h2>The problem it solves</h2>
<p>The five pages before this one each cover one practice: <a href="#backups">Backups</a>, <a href="#failover">Failover</a>, <a href="#disaster-recovery">Disaster Recovery</a>, <a href="#multi-region-deployment">Multi-Region Deployment</a> and <a href="#chaos-engineering">Chaos Engineering</a>. Each is easy to do halfway. Teams get hurt at the seams:</p>
<ul>
  <li>Replication is perfect, so someone's <code>DELETE</code> without a <code>WHERE</code> reaches every replica in milliseconds. There is no point-in-time backup to go back to.</li>
  <li>Failover works, but the old primary comes back after a reboot and accepts writes too. Now there are two primaries with different data.</li>
  <li>The standby region exists, but its database password lives in a secrets store in the failed region, and CI can't deploy because CI also runs there.</li>
  <li>The runbook says "flip DNS", but the person who knows how left last year, and the DNS change needs the console of the broken region.</li>
  <li>Everyone agrees "we have DR". Nobody can say how much data would be lost, or how long it would take.</li>
</ul>
<p>This page puts all five together for one service: a hypothetical <strong>orders API</strong> on Postgres. It sets targets, maps each failure to its mechanism, walks through a regional outage, and runs a real failover drill on two local Postgres containers that measures RTO and RPO.</p>

<h2>How it works: the architecture</h2>
<figure class="diagram">
<svg viewBox="0 0 780 480" role="img" aria-label="Users reach global routing, which sends all traffic to region A and none to region B. Region A has a load balancer, twelve app pods, a Postgres primary and an in-region standby. Region B has a load balancer, two app pods and an async cross-region replica. Backups go to a vault in a separate account. Game days test everything.">
  <defs><marker id="arr-rwdr-1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="arrowhead" d="M0,0 L10,5 L0,10z"/></marker></defs>
  <rect class="box" x="310" y="14" width="160" height="40" rx="8"/>
  <text x="390" y="39" text-anchor="middle" class="title">Users</text>
  <path class="line" d="M390 54 V78" marker-end="url(#arr-rwdr-1)"/>
  <rect class="box accent" x="230" y="80" width="320" height="50" rx="8"/>
  <text x="390" y="101" text-anchor="middle" class="title">Global routing</text>
  <text x="390" y="119" text-anchor="middle" class="small">DNS failover records + health checks, manual switch</text>
  <path class="line" d="M260 130 V193" marker-end="url(#arr-rwdr-1)"/>
  <text x="268" y="152" class="small">100%</text>
  <path class="line dashed" d="M520 130 V193" marker-end="url(#arr-rwdr-1)"/>
  <text x="528" y="152" class="small">0% until failover</text>
  <rect class="box muted" x="20" y="162" width="360" height="236" rx="12"/>
  <text x="34" y="182" class="title">Region A: active</text>
  <rect class="box muted" x="400" y="162" width="360" height="236" rx="12"/>
  <text x="414" y="182" class="title">Region B: warm standby</text>
  <rect class="box" x="170" y="195" width="180" height="40" rx="8"/>
  <text x="260" y="220" text-anchor="middle">Load balancer</text>
  <rect class="box" x="430" y="195" width="180" height="40" rx="8"/>
  <text x="520" y="220" text-anchor="middle">Load balancer</text>
  <path class="line" d="M260 235 V253" marker-end="url(#arr-rwdr-1)"/>
  <path class="line" d="M520 235 V253" marker-end="url(#arr-rwdr-1)"/>
  <rect class="box ok" x="150" y="255" width="220" height="46" rx="8"/>
  <text x="260" y="275" text-anchor="middle" class="title">orders API × 12 pods</text>
  <text x="260" y="292" text-anchor="middle" class="small">spread over 3 zones</text>
  <rect class="box" x="410" y="255" width="220" height="46" rx="8"/>
  <text x="520" y="275" text-anchor="middle" class="title">orders API × 2 pods</text>
  <text x="520" y="292" text-anchor="middle" class="small">scale to 12 on failover</text>
  <path class="line" d="M290 301 V323" marker-end="url(#arr-rwdr-1)"/>
  <path class="line dashed" d="M560 301 V323" marker-end="url(#arr-rwdr-1)"/>
  <text x="568" y="316" class="small">reads only</text>
  <rect class="box" x="36" y="325" width="150" height="56" rx="8"/>
  <text x="111" y="348" text-anchor="middle" class="title">PG standby</text>
  <text x="111" y="366" text-anchor="middle" class="small">zone 2, Patroni</text>
  <rect class="box accent" x="214" y="325" width="150" height="56" rx="8"/>
  <text x="289" y="348" text-anchor="middle" class="title">PG primary</text>
  <text x="289" y="366" text-anchor="middle" class="small">zone 1, Patroni</text>
  <path class="line" d="M214 353 H188" marker-end="url(#arr-rwdr-1)"/>
  <rect class="box" x="450" y="325" width="220" height="56" rx="8"/>
  <text x="560" y="348" text-anchor="middle" class="title">PG replica (async)</text>
  <text x="560" y="366" text-anchor="middle" class="small">alert if lag &gt; 30 s</text>
  <path class="line accent dashed" d="M364 353 H448" marker-end="url(#arr-rwdr-1)"/>
  <text x="406" y="345" text-anchor="middle" class="small">WAL</text>
  <path class="line" d="M289 381 V418" marker-end="url(#arr-rwdr-1)"/>
  <rect class="box ok" x="20" y="420" width="480" height="50" rx="8"/>
  <text x="260" y="441" text-anchor="middle" class="title">Backup vault: separate account, object lock</text>
  <text x="260" y="459" text-anchor="middle" class="small">nightly base backup + continuous WAL archive, copied to region B</text>
  <rect class="box bad" x="520" y="420" width="240" height="50" rx="8"/>
  <text x="640" y="441" text-anchor="middle" class="title">Game days</text>
  <text x="640" y="459" text-anchor="middle" class="small">kill primary, evacuate A, restore</text>
</svg>
<figcaption>One service, five layers of protection. In-region, Patroni fails the primary over to the zone-2 standby. Across regions, an async replica keeps region B a few seconds behind. Backups live in a different account, so neither a bad <code>DELETE</code> nor stolen production credentials can destroy them. Pod counts are illustrative.</figcaption>
</figure>

<h3>The layers, from most to least frequent</h3>
<ol>
  <li><strong>Inside a region: instance and zone failures.</strong> Kubernetes restarts pods and the load balancer drops unhealthy ones (<a href="#health-checks">Health Checks</a>). For the database, Patroni holds a leader lock in a consensus store (etcd, Consul, ZooKeeper or Kubernetes). A primary that can't renew the lock stops Postgres, and a watchdog resets the machine if Patroni itself hangs. That is fencing. Then a standby is promoted (<a href="#failover">Failover</a>, <a href="#leader-election">Leader Election</a>).</li>
  <li><strong>Bad data: bugs, bad migrations, human error, ransomware.</strong> Replication copies mistakes, so only backups help here. A base backup plus the WAL archive lets you restore to the second before the mistake (<a href="#backups">Backups</a>). Backups go to another account with object lock, so the credentials that run production can't delete them.</li>
  <li><strong>A whole region.</strong> Region B runs the full stack at small scale: app, load balancer, a replica that is seconds behind. Recovery is <em>fence A → promote B → scale B → move traffic</em> (<a href="#disaster-recovery">Disaster Recovery</a>).</li>
  <li><strong>Routing.</strong> DNS failover records with health checks, or an anycast front door, decide which region users reach (<a href="#multi-region-deployment">Multi-Region Deployment</a>, <a href="#dns">DNS</a>). The AWS DR whitepaper advises using data-plane actions to fail over, such as health checks used as on/off switches, and not control-plane actions like editing records in a console, which may be impaired during the same event.</li>
  <li><strong>Proof.</strong> Every mechanism above gets a scheduled game day with a hypothesis, an abort condition and a measured result (<a href="#chaos-engineering">Chaos Engineering</a>).</li>
</ol>

<h3>Set targets per tier, then pick the strategy</h3>
<p>Not every service needs a hot second region. Write down RPO (how much data you may lose) and RTO (how long you may be down) per tier, with the business. Then choose the cheapest strategy that meets them. The four strategy names come from the AWS whitepaper <em>Disaster Recovery of Workloads on AWS</em>. The tiers, targets and services below are a hypothetical example.</p>
<table>
  <tr><th>Tier</th><th>Example service</th><th>RPO</th><th>RTO</th><th>Strategy</th><th>Relative cost</th></tr>
  <tr><td>0: money moves</td><td>Checkout, payments</td><td>~0 to seconds</td><td>Minutes</td><td>In-region HA + multi-site active/active, or a hot standby sized for full load</td><td>Highest: a second full stack, plus conflict handling</td></tr>
  <tr><td>1: core product</td><td><strong>orders API</strong> (this page)</td><td>&lt; 1 min</td><td>&lt; 1 h</td><td>In-region HA + <strong>warm standby</strong> region + PITR backups</td><td>High: a small always-on copy, cross-region data transfer</td></tr>
  <tr><td>2: internal tools</td><td>Admin panel, support tooling</td><td>Minutes (WAL archive)</td><td>Hours</td><td><strong>Pilot light</strong>: data replicated, app not running until needed</td><td>Medium: database replica only</td></tr>
  <tr><td>3: rebuildable</td><td>Analytics, search index</td><td>24 h</td><td>1–2 days</td><td><strong>Backup &amp; restore</strong> into a new region from IaC</td><td>Low: storage for copies</td></tr>
</table>
<p>All tiers keep point-in-time backups, even tier 0. Active/active protects against losing a region, not against a bad <code>UPDATE</code> that reaches every region.</p>

<h3>Failure → mechanism → page</h3>
<table>
  <tr><th>Failure</th><th>What handles it</th><th>Typical recovery</th><th>Read</th></tr>
  <tr><td>Pod or VM crashes</td><td>Restart, readiness probe, load balancer health check</td><td>Seconds, no data loss</td><td><a href="#liveness-readiness-probes">Probes</a>, <a href="#load-balancing">Load Balancing</a></td></tr>
  <tr><td>DB primary or its zone dies</td><td>Patroni (or managed Multi-AZ): fence, promote, clients reconnect</td><td>Seconds to a minute; RPO = replica lag (0 if sync)</td><td><a href="#failover">Failover</a></td></tr>
  <tr><td>Old primary comes back</td><td>Fencing: leader lock, watchdog, rejoin as a replica after <code>pg_rewind</code></td><td>Must be prevented, not recovered</td><td><a href="#network-partitions">Network Partitions</a></td></tr>
  <tr><td>Bad deploy deletes or corrupts rows</td><td>Point-in-time restore to a side database, copy the good rows back</td><td>Hours; RPO near zero for the damaged rows</td><td><a href="#backups">Backups</a></td></tr>
  <tr><td>Compromised account or ransomware</td><td>Immutable backups in a separate account</td><td>Hours to days</td><td><a href="#backups">Backups</a>, <a href="#iam">IAM</a></td></tr>
  <tr><td>Whole region down</td><td>Warm standby: fence A, promote B, scale B, switch routing</td><td>Tens of minutes; RPO = cross-region lag</td><td><a href="#disaster-recovery">Disaster Recovery</a></td></tr>
  <tr><td>Cross-region replication falls behind</td><td>Lag alert before it exceeds the RPO</td><td>Fix the link; your RPO is broken until then</td><td><a href="#alerts">Alerts</a></td></tr>
  <tr><td>Slow or flaky dependency</td><td>Timeouts, circuit breakers, proven in chaos experiments</td><td>Degraded, not down</td><td><a href="#chaos-engineering">Chaos Engineering</a>, <a href="#circuit-breakers">Circuit Breakers</a></td></tr>
</table>

<h3>A regional outage, minute by minute</h3>
<p>A <strong>hypothetical</strong> walkthrough for the orders API: target RPO &lt; 1 min, RTO &lt; 1 h. It shows where the time actually goes.</p>
<figure class="diagram">
<svg viewBox="0 0 780 330" role="img" aria-label="Timeline of a hypothetical regional evacuation over 35 minutes. Detection takes 2 minutes, the decision 18 minutes, execution 13 minutes. Nine numbered events are listed below the axis.">
  <rect class="box accent" x="60" y="32" width="23" height="28" rx="4"/>
  <text x="60" y="24" class="small">detect 2 min</text>
  <rect class="box bad" x="83" y="32" width="204" height="28" rx="4"/>
  <text x="185" y="51" text-anchor="middle">decide: 18 min</text>
  <rect class="box ok" x="287" y="32" width="147" height="28" rx="4"/>
  <text x="360" y="51" text-anchor="middle">execute: 13 min</text>
  <rect class="box muted" x="434" y="32" width="306" height="28" rx="4"/>
  <text x="587" y="51" text-anchor="middle" class="small">serving from B; failback is a separate, planned event</text>
  <path class="line" d="M60 130 H740"/>
  <path class="line" d="M60 125 V135 M173 125 V135 M287 125 V135 M400 125 V135 M513 125 V135 M627 125 V135 M740 125 V135"/>
  <text x="60" y="150" text-anchor="middle" class="small">0</text>
  <text x="173" y="150" text-anchor="middle" class="small">10 min</text>
  <text x="287" y="150" text-anchor="middle" class="small">20</text>
  <text x="400" y="150" text-anchor="middle" class="small">30</text>
  <text x="513" y="150" text-anchor="middle" class="small">40</text>
  <text x="627" y="150" text-anchor="middle" class="small">50</text>
  <text x="746" y="150" text-anchor="end" class="small">60 = RTO target</text>
  <path class="line" d="M60 108 V130 M83 86 V130 M128 108 V130 M287 108 V130 M298 86 V130 M321 108 V130 M343 86 V130 M377 108 V130 M434 86 V130"/>
  <circle class="box accent" cx="60" cy="99" r="9"/><text x="60" y="103" text-anchor="middle" class="small">1</text>
  <circle class="box accent" cx="83" cy="77" r="9"/><text x="83" y="81" text-anchor="middle" class="small">2</text>
  <circle class="box accent" cx="128" cy="99" r="9"/><text x="128" y="103" text-anchor="middle" class="small">3</text>
  <circle class="box bad" cx="287" cy="99" r="9"/><text x="287" y="103" text-anchor="middle" class="small">4</text>
  <circle class="box ok" cx="298" cy="77" r="9"/><text x="298" y="81" text-anchor="middle" class="small">5</text>
  <circle class="box ok" cx="321" cy="99" r="9"/><text x="321" y="103" text-anchor="middle" class="small">6</text>
  <circle class="box ok" cx="343" cy="77" r="9"/><text x="343" y="81" text-anchor="middle" class="small">7</text>
  <circle class="box ok" cx="377" cy="99" r="9"/><text x="377" y="103" text-anchor="middle" class="small">8</text>
  <circle class="box ok" cx="434" cy="77" r="9"/><text x="434" y="81" text-anchor="middle" class="small">9</text>
  <text x="40" y="184">1 · 0:00  Region A error rate climbs</text>
  <text x="40" y="206">2 · 0:02  SLO burn-rate alert pages on-call</text>
  <text x="40" y="228">3 · 0:06  Incident declared, cause unknown</text>
  <text x="40" y="250">4 · 0:20  Pre-agreed rule met → evacuate A</text>
  <text x="40" y="272">5 · 0:21  Fence A: routing off, DB writes off</text>
  <text x="410" y="184">6 · 0:23  Promote B replica (lag was 4 s)</text>
  <text x="410" y="206">7 · 0:25  Scale B app from 2 to 12 pods</text>
  <text x="410" y="228">8 · 0:28  Routing → B (DNS TTL 60 s)</text>
  <text x="410" y="250">9 · 0:33  Error rate normal: RTO 33 min</text>
  <text x="410" y="272" class="small">RPO: 4 s of orders missing in B</text>
  <text x="390" y="310" text-anchor="middle" class="small">The rule in step 4: "region-wide errors, no recovery within 15 minutes → evacuate" was agreed in advance, so nobody debates it at 3 a.m.</text>
</svg>
<figcaption>Hypothetical numbers. The machines took 13 minutes; the humans took 18 to decide. Pre-agreed decision rules, a one-command runbook and a pre-scaled standby shrink RTO more than faster hardware. The 4 s of orders that never reached B are reconciled from region A's disks once it is back, which is a manual, audited job.</figcaption>
</figure>
<p>Two details decide whether this goes well. First, <strong>fence before you promote</strong> (step 5 before 6). If region A comes back half-alive and still takes writes, you have split brain across regions. Second, <strong>failback</strong> is its own project: rebuild A as a replica of B, wait for it to catch up, then move back in a quiet window, or simply stay in B. Never just "switch back" to the old primary.</p>

<h3>The game-day calendar</h3>
<ul>
  <li><strong>Weekly, automated:</strong> restore last night's backup plus WAL into a scratch database; compare row counts and checksums; alert on failure (<a href="#backups">Backups</a>).</li>
  <li><strong>Monthly, staging then production:</strong> kill the database primary under load; measure RTO and lost writes (the drill below).</li>
  <li><strong>Quarterly:</strong> evacuate region A for real, at low traffic, using only the runbook. Time each step, and write down every step that needed someone's memory.</li>
  <li><strong>After every architecture change:</strong> re-run the drill the change could break. Each game day ends with fixes, owners and an updated runbook (<a href="#postmortems">Postmortems</a>).</li>
</ul>

<h2>Example</h2>
<p>The monthly drill, run for real on a laptop. Two <code>postgres:17-alpine</code> containers: <code>pg1</code> is the primary, and <code>pg2</code> is an async streaming replica cloned with <code>pg_basebackup</code>. A Go load generator writes orders. A small Go controller detects the dead primary, fences it, and promotes the replica with <code>pg_promote()</code>. Then the drill reports RTO and RPO as the app saw them. All code is in one module, using <code>pgx/v5</code>, and passes <code>go vet</code>.</p>

<h3>1. The cluster</h3>
<p>The drill builds its own cluster through the Docker CLI. Every container and the network carry a label, so cleanup is exact:</p>
<pre><code>// setup builds primary pg1 and a streaming replica pg2 cloned with pg_basebackup.
func setup(ctx context.Context) {
	cleanup()
	docker("network", "create", "--label", label, net)
	docker("run", "-d", "--name", pg1, "--label", label, "--network", net,
		"-p", "127.0.0.1:56432:5432", "-e", "POSTGRES_PASSWORD=example-db-password",
		image, "-c", "cluster_name=pg1")
	waitReady(ctx, primaryDSN)
	docker("exec", pg1, "sh", "-c",
		&#96;echo "host replication all all scram-sha-256" &gt;&gt; "$PGDATA/pg_hba.conf"&#96;)
	sql(ctx, primaryDSN, "SELECT pg_reload_conf()")
	sql(ctx, primaryDSN, "CREATE TABLE orders (id bigint PRIMARY KEY, created_at timestamptz DEFAULT now())")
	docker("run", "-d", "--name", pg2, "--label", label, "--network", net,
		"-p", "127.0.0.1:56433:5432", "-e", "PGPASSWORD=example-db-password",
		"--user", "postgres", "--entrypoint", "sh", image, "-c",
		"pg_basebackup -h "+pg1+" -U postgres -D $PGDATA -R -X stream &amp;&amp; "+
			"chmod 700 $PGDATA &amp;&amp; exec postgres -c cluster_name=pg2")
	waitReady(ctx, replicaDSN)
}</code></pre>

<h3>2. The app: multi-host DSN and idempotent retries</h3>
<p>The app needs no failover code. Its connection string lists both nodes, and <code>target_session_attrs=read-write</code> tells pgx to skip any node that is in recovery (a standby). A write that fails is retried with the same id, so a commit that reached the dying primary just before the crash can't be inserted twice (<a href="#idempotency">Idempotency</a>, <a href="#retries">Retries</a>):</p>
<pre><code>// The app lists both nodes; pgx tries them in order and keeps the first
// one that accepts writes. No DNS change, no config push.
const appDSN = "postgres://postgres:example-db-password@127.0.0.1:56432,127.0.0.1:56433/postgres" +
	"?target_session_attrs=read-write&amp;connect_timeout=1&amp;pool_max_conns=4"

// recorder is what the app saw: which order ids the database acknowledged,
// and when writes failed.
type recorder struct {
	mu        sync.Mutex
	ackedAt   []time.Time // ackedAt[i] = when order id i+1 was acknowledged
	failures  int
	firstFail time.Time
	recovered time.Time // first successful write after the first failure
}

// writeOrders is the load generator: one order every 10 ms, ids 1, 2, 3, …
// A failed insert is retried with the SAME id; ON CONFLICT makes that safe
// even if the dead primary committed it before the connection broke.
func writeOrders(ctx context.Context, pool *pgxpool.Pool, rec *recorder) {
	for id := int64(1); ctx.Err() == nil; {
		c, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
		_, err := pool.Exec(c, &#96;INSERT INTO orders (id) VALUES ($1) ON CONFLICT (id) DO NOTHING&#96;, id)
		cancel()
		now := time.Now()
		rec.mu.Lock()
		if err != nil {
			rec.failures++
			if rec.firstFail.IsZero() {
				rec.firstFail = now
			}
		} else {
			rec.ackedAt = append(rec.ackedAt, now)
			if !rec.firstFail.IsZero() &amp;&amp; rec.recovered.IsZero() {
				rec.recovered = now
			}
			id++
		}
		rec.mu.Unlock()
		if err != nil {
			time.Sleep(100 * time.Millisecond) // back off a little, then retry
			continue
		}
		time.Sleep(10 * time.Millisecond)
	}
}</code></pre>

<h3>3. The controller: detect, decide, fence, promote</h3>
<p>Three failed probes in a row count as "dead". One missed probe does not, which avoids failing over on a blip. <code>pg_promote()</code> waits up to <code>wait_seconds</code> for the promotion to finish and returns true on success:</p>
<pre><code>const (
	primaryDSN = "postgres://postgres:example-db-password@127.0.0.1:56432/postgres?connect_timeout=1"
	replicaDSN = "postgres://postgres:example-db-password@127.0.0.1:56433/postgres?connect_timeout=1"

	probeEvery    = 500 * time.Millisecond
	probeTimeout  = 300 * time.Millisecond
	failThreshold = 3 // one lost probe is noise; three in a row is an outage
)

// failover is a toy failover controller: detect, decide, fence, promote.
// Redirection needs no step here: the app's multi-host DSN finds the new
// primary on its own once it accepts writes.
func failover(ctx context.Context, fence func() error) (detected, promoted time.Time, err error) {
	fails := 0
	for fails &lt; failThreshold {
		time.Sleep(probeEvery)
		if probe(ctx, primaryDSN) != nil {
			fails++
		} else {
			fails = 0
		}
	}
	detected = time.Now()

	// Fence before promoting: the old primary must never accept writes again.
	if fence != nil {
		if err = fence(); err != nil {
			return detected, promoted, err
		}
	}

	conn, err := pgx.Connect(ctx, replicaDSN)
	if err != nil {
		return detected, promoted, err
	}
	defer conn.Close(ctx)
	promoted = time.Now()
	var ok bool
	err = conn.QueryRow(ctx, "SELECT pg_promote(wait =&gt; true, wait_seconds =&gt; 10)").Scan(&amp;ok)
	return detected, promoted, err
}</code></pre>

<h3>4. Measuring RPO: what the app was promised vs what survived</h3>
<p>Every order id the database acknowledged is recorded. After failover, any acknowledged id missing on the new primary is a lost write:</p>
<pre><code>// report compares what the app was told (acked ids) with what survived on pg2.
func report(ctx context.Context, r result) {
	rec := r.rec
	fmt.Printf("t=+%.1fs  app: first write succeeds on the new primary&#92;n", since(r.kill, rec.recovered))
	conn, err := pgx.Connect(ctx, replicaDSN)
	if err != nil {
		log.Fatal(err)
	}
	defer conn.Close(ctx)
	rows, err := conn.Query(ctx, &#96;SELECT g FROM generate_series(1, $1::bigint) g
		EXCEPT SELECT id FROM orders ORDER BY 1&#96;, len(rec.ackedAt))
	if err != nil {
		log.Fatal(err)
	}
	lost, err := pgx.CollectRows(rows, pgx.RowTo[int64])
	if err != nil {
		log.Fatal(err)
	}
	rpo := 0.0
	if len(lost) &gt; 0 {
		rpo = since(rec.ackedAt[lost[0]-1], r.kill)
	}
	fmt.Printf("RTO %.1fs (detect %.1fs, fence+promote+reconnect %.1fs) | failed writes %d, retried&#92;n",
		since(r.kill, rec.recovered), since(r.kill, r.detected), since(r.detected, rec.recovered),
		rec.failures)
	fmt.Printf("RPO %d of %d acknowledged orders lost (%.1fs of writes)&#92;n", len(lost), len(rec.ackedAt), rpo)
}</code></pre>

<h3>5. The run</h3>
<p>Drill 1 kills the primary while the replica is healthy, without fencing, and then restarts the old primary. Drill 2 first breaks replication for 2 seconds (as if the link between regions dropped), then kills the primary, fencing it before the promotion. Output from one laptop run; timings vary by a few hundred milliseconds between runs:</p>
<pre><code>$ go run .

== Drill 1: healthy replica, no fencing ==
t=+0.0s  pg1 killed
t=+1.6s  controller: 3 failed probes, pg1 declared dead
t=+1.6s  controller: SELECT pg_promote() on pg2
t=+1.7s  app: first write succeeds on the new primary
RTO 1.7s (detect 1.6s, fence+promote+reconnect 0.0s) | failed writes 15, retried
RPO 0 of 346 acknowledged orders lost (0.0s of writes)
pg1 restarted: new app instance connected to pg1 (in recovery: false), insert OK
  127.0.0.1:56432: accepts writes=true, orders=264, has order 1000000=true
  127.0.0.1:56433: accepts writes=true, orders=346, has order 1000000=false

== Drill 2: replica fell behind, fence then promote ==
replication to pg2 cut; primary keeps acknowledging writes
t=+0.0s  pg1 killed
t=+1.7s  controller: 3 failed probes, pg1 declared dead
t=+1.7s  controller: pg1 fenced (container removed)
t=+1.7s  controller: SELECT pg_promote() on pg2
t=+1.8s  app: first write succeeds on the new primary
RTO 1.8s (detect 1.7s, fence+promote+reconnect 0.2s) | failed writes 16, retried
RPO 174 of 526 acknowledged orders lost (2.0s of writes)</code></pre>
<p>What it shows:</p>
<ul>
  <li><strong>RTO 1.7 s is a lab number.</strong> It is almost all detection (3 probes × 500 ms). Promotion and reconnection took about 0.1 s. In production, probes run every few seconds and need several failures, Patroni waits for its leader lock to expire, and DNS or proxy changes add more. The total is usually far above 2 s, so measure your own.</li>
  <li><strong>RPO 0 needs a replica that is keeping up.</strong> In drill 1 the async replica had every acknowledged order. In drill 2 the primary kept saying "committed" for 2 seconds while nothing reached the replica: <strong>174 acknowledged orders were lost</strong> after a clean, fast failover. Async RPO equals replica lag at the moment of failure, so alert on lag well before it reaches your RPO, or use synchronous replication for that tier.</li>
  <li><strong>No fencing means split brain.</strong> After drill 1, <code>pg1</code> restarted as a primary (it had never been told otherwise). A freshly started app instance tried the hosts in order, found <code>pg1</code> writable, and wrote order 1000000 there. Both nodes now accept writes and their data has diverged: 264 vs 346 orders, and neither has the other's new rows. In drill 2, the controller removed <code>pg1</code> first, so this could not happen. In a real cluster, fencing means a leader lock with a watchdog (Patroni), or STONITH (power off the old node). The old primary rejoins only as a replica, after <code>pg_rewind</code> or a fresh clone.</li>
  <li><strong>Failed writes were retried, not lost.</strong> About 15 inserts failed during each failover. All were retried with the same id, so none was duplicated and none silently dropped. Without the idempotent retry, those 15 would have become errors for users.</li>
</ul>
<p>A <strong>hypothetical</strong> scale-up: at 300 orders per second, the 2-second gap from drill 2 would be about 600 lost orders, each one a customer who was told "order placed". That is the case for a lag alert at a few seconds, not minutes.</p>

<div class="callout warn"><strong>Replication is not a backup.</strong> Every mechanism in the drill copies the primary's state as fast as it can, including a bad <code>DELETE</code> or a dropped table. Only point-in-time backups, stored where production credentials can't delete them, take you back to before the mistake.</div>

<h2>Trade-offs &amp; pitfalls</h2>
<ul>
  <li><strong>DR that shares a single point of failure.</strong> The standby region is useless if login, secrets, encryption keys, the container registry, CI/CD or the DNS change all depend on the failed region. List every dependency of the recovery steps themselves, and run a game day with region A cut off to find the ones you missed.</li>
  <li><strong>Untested restores.</strong> A backup job that reports success proves only that a file was written. Restore it on a schedule, verify the data, and time it. That time is your real RTO for bad-data incidents (<a href="#backups">Backups</a>).</li>
  <li><strong>Unfenced old primaries.</strong> As drill 1 shows, a restarted primary happily accepts writes, and clients with a host list will find it. Fence first, promote second, and only bring the old node back as a replica.</li>
  <li><strong>Async lag nobody watches.</strong> Replication can quietly fall minutes behind, and your RPO falls with it. Alert on lag against the RPO, and treat a broken link as an incident.</li>
  <li><strong>Stale runbooks.</strong> Runbooks rot with every infrastructure change. Run them on game days, fix them in the same week, and automate each step until "failover" is one reviewed command with a human pressing the button.</li>
  <li><strong>Failback forgotten.</strong> After an evacuation you run in one region with no standby. Plan the rebuild of the old region as a replica, the catch-up and the move back (or the decision to stay). Until then, the next failure has no answer.</li>
  <li><strong>Automatic regional failover on a flaky signal.</strong> Failover always costs some data and some downtime, so a false alarm hurts. The AWS whitepaper notes that manual initiation is often used, with every step automated. Keep automatic failover in-region, where it is cheap and well tested.</li>
</ul>

<div class="callout tip"><strong>Key takeaways</strong>
<ul>
  <li>Map every failure to one mechanism: failover for dead servers, PITR backups for bad data, a standby region for a dead region, routing to move users, and game days to prove it.</li>
  <li>Set RPO and RTO per tier with the business, then pick the cheapest strategy that meets them: backup &amp; restore, pilot light, warm standby or active/active.</li>
  <li>Async RPO is the replica lag at the moment of failure, and fencing is not optional. The drill lost 174 acknowledged writes to a lag of 2 seconds, and produced split brain without fencing.</li>
  <li>Measure RTO and RPO in drills. Decision time and missing dependencies usually dominate, not the database.</li>
</ul></div>

<p><strong>Related:</strong> <a href="#backups">Backups</a> · <a href="#failover">Failover</a> · <a href="#disaster-recovery">Disaster Recovery</a> · <a href="#multi-region-deployment">Multi-Region Deployment</a> · <a href="#chaos-engineering">Chaos Engineering</a> · <a href="#real-world-resilience-playbook">Real-World Resilience Playbook</a></p>
`;

