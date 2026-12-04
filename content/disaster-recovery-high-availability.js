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

