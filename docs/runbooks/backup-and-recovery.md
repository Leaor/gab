# Backup and recovery

How the database is backed up, how to check a backup, and how to recover.

**Status.** The scripts run end to end in CI on every change, two ways: against stock PostgreSQL,
and against the real Supabase Postgres image with Supabase Auth's schema, where the dump and the
recovery run as the non-superuser `postgres` role that a hosted project provides. They have not yet
run against a hosted Supabase project, because none exists, and the upload to object storage has
never run. Update this paragraph after the first production backup and restore drill.

## What is backed up

`scripts/backup/backup.sh` produces one encrypted archive containing:

| File               | Contents                                                                       |
| ------------------ | ------------------------------------------------------------------------------ |
| `app.dump`         | Schema and data of the `public`, `authz` and `private` schemas.                |
| `auth.dump`        | Rows of the sign-in tables: users, identities, MFA factors, SSO configuration. |
| `auth-schema.dump` | The definition of Supabase's `auth` schema as it was when the backup was made. |
| `manifest.json`    | When, from where, PostgreSQL version, row counts per table and file checksums. |

Not included:

- Sessions and refresh tokens. After a recovery everyone signs in again.
- Files in Supabase Storage (photos and logos). Storage backup is a separate task; until then, keep
  original photos outside the platform as well.

Before the archive is encrypted, the dumps are restored into an empty scratch database and the row
counts are compared with the source. A backup that does not restore fails the job.

The PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) must be the same major version as the
server they talk to, and a backup restores into the major version it came from or a newer one,
never an older one. The scripts check both and stop with a message that names the version to
install. `bash scripts/ci/install-postgres-client.sh 17` installs the tools on Debian or Ubuntu.

## Encryption and keys

Archives are encrypted with [age](https://age-encryption.org) to the partners' **public** keys.
Either partner's **private** key can decrypt.

- Each partner generates their own key pair on their own computer: `age-keygen -o dbn-backup.key`
- The private key file is kept offline: in a password manager and as a printed copy somewhere safe.
- Only the public key (the line starting `age1…`) is shared and configured.
- The private key is never uploaded to GitHub, Vercel, Supabase, chat or this repository.

If a partner's private key is lost, the other partner's still works: generate a new pair, update
`BACKUP_AGE_RECIPIENTS`, and new backups use it. If a private key may have been exposed, do the
same and delete the old archives after confirming the new ones restore.

**If both private keys are lost, the backups cannot be read by anyone.**

## Schedule and retention

- Nightly, by `.github/workflows/db-backup.yml`, once `BACKUPS_ENABLED` is `true`.
- Uploaded to the R2 bucket. Suggested lifecycle rule: keep 30 daily and 12 monthly archives.
- A failed run fails the workflow. GitHub emails the person who last changed the schedule; both
  partners should also watch the repository's Actions notifications.

## Checking a backup (no changes made)

```bash
AGE_IDENTITY_FILE=/path/to/dbn-backup.key bash scripts/backup/restore.sh <archive.tar.age> --inspect
```

Prints the manifest: date, source, table counts.

## Restore drill (quarterly, each partner)

Needs a local PostgreSQL, or any disposable server you can create databases on.

```bash
pnpm db:local:start
```

```bash
AGE_IDENTITY_FILE=/path/to/dbn-backup.key bash scripts/backup/restore.sh <archive.tar.age> --scratch postgresql://postgres:postgres@127.0.0.1:5432/postgres
```

The script restores into a new scratch database, compares row counts with the manifest, and removes
the scratch database. Nothing that already exists is touched. Record the date of the drill in the
setup checklist.

The local server must be the same PostgreSQL major version as the project the archive came from
(17 at the time of writing), and so must the client tools on your PATH. The script checks this
before it changes anything.

The script refuses to restore to a server that is not local unless `DBN_ALLOW_NONLOCAL_RESTORE=1`
is set. That is deliberate.

## Recovering production

Recovery is "schema from the repository, rows from the backup". A replacement project gets the
migrations first, which create everything including the triggers on the sign-in tables, and then
the backed-up rows are loaded over the rows the migrations seeded. `scripts/backup/drill.sh`
rehearses exactly this on every change.

Restoring is destructive. Two partners decide together, and one of them runs it.

1. **Stop the damage.** Pause automation (`select public.set_automation_paused(true, 'incident')`).
   If the cause is a bad deployment, roll the deployment back first; you may not need a restore.
2. **Recover into a new project, never over the damaged one.** The damaged project stays available
   for investigation, and nothing is lost if the recovery goes wrong.
3. **Pick the archive.** Inspect it (`--inspect`). Note its date (everything after it will be
   lost) and its `last_migration`: the newest migration production had applied.
4. **Prepare the new project.** Create it in the same region and apply the authentication settings
   from the setup checklist. Then apply the migrations **up to `last_migration` and no further**:
   check out a commit whose newest file in `supabase/migrations` is that one, and run
   `supabase db push`. Do not create any user accounts.
5. **Load the data.** With the new project's direct connection string (the `postgres` role):

   ```bash
   AGE_IDENTITY_FILE=/path/to/dbn-backup.key DBN_RESTORE_REPLACES_DATA=yes DBN_ALLOW_NONLOCAL_RESTORE=1 bash scripts/backup/restore.sh <archive.tar.age> --data-into '<connection string of the NEW project>'
   ```

   The script refuses to run if the target is on a different migration, is missing tables or
   already has user accounts. It loads everything in one transaction, so it either completes or
   changes nothing, and it finishes by comparing every table's row count with the manifest.

6. **Bring the schema up to date.** Check out `main` and run `supabase db push` again to apply any
   migrations newer than the archive.
7. **Verify.** Sign in as each partner. Passwords are restored. If an authenticator code is
   refused, an owner removes that factor in the Supabase dashboard and the person enrols again.
   Open a business, a lead and an estimate.
8. **Switch over.** Point the apps' environment variables at the new project and redeploy.
   Generate a new intake token. Update the GitHub secrets (`DATABASE_URL`, `BACKUP_DATABASE_URL`).
9. **Afterwards.** Re-enter anything created after the backup from other records (email
   notifications contain every lead since). Write up what happened in `DECISIONS.md`. Rotate any
   credential that may have been involved.

What has and has not been rehearsed: steps 4 to 6 run in CI against the Supabase Postgres image.
They have not been run against a hosted project, where the connection goes through Supabase's
network and the authentication service is live. Do one rehearsal on a spare project (setup
checklist 6.5) before it is ever needed, and correct this page with whatever differs.

## Managed backups

When production moves to Supabase's paid plan it gains managed daily backups, and point-in-time
recovery as an add-on. These supplement this procedure; they do not replace it. Our own archives
are the copy we control and have tested.
