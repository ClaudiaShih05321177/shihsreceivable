# Windows deployment rules

- Boot and update web launches use npm.cmd in a NoProfile, NonInteractive PowerShell process with process-scoped ExecutionPolicy Bypass; database bootstrap uses npx.cmd --yes and stops on failure. Why: unattended startup must not wait for shell/package confirmation or change machine-wide policy.

- Both Compose scheduled updates and manual web updates must call update-local-database.bat before rebuilding/starting web; fail closed on errors. Why: new code must not run against missing columns.
- Keep the reviewed, idempotent local upgrade list in update-local-database.ps1; run it atomically with schema reload, never replay all Cloud migrations. Why: local databases already contain production rows and separate migration history.
- Install the Compose prerequisite into the host's existing update.bat with a backup; preserve its commands, task action and .env. Why: the host's Compose setup is not stored in this repository.
- Run test-update.py with real PowerShell and mocked Docker for deployment changes. Why: Linux preview cannot execute Windows scheduled tasks or reach the company host.
- Remote update reports success only when host HEAD equals origin after the host task finishes; the checker is piped over SSH from the caller's copy. Why: an old host script once reported 'complete' while still on the old version.
- Upgrade SQL files run by update-local-database.ps1 must be pure ASCII (write Chinese literals as U&'\XXXX'; in PL/pgSQL use RAISE EXCEPTION '%', U&'...'); the script also reads UTF-8 and sets PGCLIENTENCODING. Why: Windows PowerShell 5.1 turned '結案' into '???' and aborted a host update.
