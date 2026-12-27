# Backup and recovery

**Daily backup:** in GitHub, Settings > Secrets and variables > Actions, add `SUPABASE_DB_URL` (database connection string, session pooler) and `BACKUP_PASSPHRASE` (long; store it safely). Run the `backup` workflow once and download the artifact to check it. A green run without the secrets means nothing was backed up.

**Not included:** uploaded bill and product images. Download these separately from Storage.

**Restore (practise on a new, empty project first):**
1. `gpg -d backup.tar.gz.gpg | tar -xz`
2. `psql "$NEW_DB_URL" -f out/schema.sql`
3. `psql "$NEW_DB_URL" -c "set session_replication_role = replica" -f out/data.sql`
4. Compare bill count, stock total and supplier dues with the old system. Check that logins work and recreate the `bills` storage bucket, its access rules and the new-user trigger (migrations 0002 and 0004).

The in-app JSON export is a readable copy, not a restore file.
