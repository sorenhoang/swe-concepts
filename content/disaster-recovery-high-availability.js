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
