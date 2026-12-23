# Private file space

## Set size limits from the purpose, not a silent default

- Ask or state the expected largest file before the first build when the purpose is sending the assistant files, instead of shipping a small per-file cap the user has to discover and reject.

- Build chunked upload with progress, per-chunk retry and resume when large files are in scope, and reassemble in order on download.

- Test above the first cap with a real upload, download and content integrity check, and report the largest size actually tested apart from the limit the interface displays.

- Label a displayed limit as the configured limit unless platform documentation or a full-size test proves it is the platform maximum, and never promise the maximum before that proof exists.

- Keep container disk figures apart from the space storage. A `df` result for the home directory does not measure the artifact backend, so show measured usage for the space itself and say the total quota is unpublished when no source states it.

- Never copy another space's measured capacity as this space's capacity, and never fill the storage to find the ceiling without the user agreeing to that test.

## Prove the access model before calling it private

- Enumerate who can reach the data before using words like private or only you and me: the owner, a verified non-owner, a caller with no viewer identity, and anyone holding a public link.

- Test each reachable caller class against listing, download, upload, modification and permanent deletion, because rejecting a verified non-owner does not prove a no-viewer caller is rejected.

- Surface the tradeoff when the assistant reads files through a no-viewer local channel. Strict owner-only checks can lock the assistant out of the files the user sent for it to read, so let the user choose between assistant-readable, strict owner-only, a self-hosted store, or an encrypted vault the user unlocks.

- State plainly that an interactive space with no public link is still not an end-to-end encrypted vault, and keep passwords, keys and identity documents out of it until the access model the user chose supports them.

- Warn that deleting the artifact permanently removes its data, and keep a separate backup route for files that must survive it.

## Make upload work on the surface the user actually uses

- Cover each entry surface separately: desktop drag and drop, paste and click to select, the mobile app, and an embedded webview inside a messaging app.

- Put a real file input over the upload area with a label, rather than a button that programmatically clicks a hidden input, because embedded webviews can silently block the programmatic trigger.

- Treat an instant cancel with no picker shown as a possible host block, not as the user cancelling. Retry once with a single file and no accept or capture restriction, then say plainly that the host window is blocking the picker if it repeats.

- Give a working fallback in the same message, such as uploading from the app Library or sending the file in chat for the assistant to file away, so the user is not left waiting on a page fix that cannot bypass the host.

- Claim an embedded webview upload fix only after a test on the user's device in that webview. A sandbox or mobile-width probe proves the page logic, not the host, so label that gap at delivery and ask the user to try that exact spot.

## Decode stored text by detection, not assumption

- Auto-detect encoding everywhere stored text is shown or read — browser preview as well as the assistant's paged-text action. Try strict UTF-8 (handling BOM) first and fall back to GB18030, which covers GBK/GB2312.

- Never hard-decode previews as UTF-8. Legacy GBK novels and documents render as mojibake even though the stored file is intact, and the user will read that as corruption.

- Prove it with a GBK-encoded text file in preview before delivery, and confirm existing stored files preview correctly without re-upload.

## Upgrade without endangering stored files

- Keep sandbox test files out of the user's data, and verify the user's existing files by listing, size and download or integrity check after every upgrade.

- Add trash with restore and purge, multi-file archive download, copy and an integrity scan when the user asks for a fuller drive, and test each flow end to end in the sandbox before reporting it.

- Adapt a reference example the user shares to this space's measured facts. Borrow the feature list and the pitfalls, not its capacity figure or its security conclusion.

- Report unresolved audit findings in plain language at delivery, including an untested size limit or an access critique, because a successful build status is not proof the user problem is fixed.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.

## Alternatives for better results

- Use a storage account the user already has when the files must reach named people, be edited together, or outgrow the space's measured usage.

- Self-host the file store on the user's own server with login and HTTPS when only the user and the assistant may reach it and the platform access model cannot prove that.

- Use an encrypted vault the user unlocks when even the assistant should not read the files between sessions.

## Collaborator access must match the internal guard

- A platform share grant (use/edit) is useless if the space's internal
  guard only admits the owner: collaborators open an empty, erroring
  drive. Keep the two consistent — the in-space permission switch
  (full read/write, read-only, off; default full, persisted) decides
  what collaborators may do, and unrelated callers stay rejected.
- Reject with 403 and the real reason, and show that reason in the UI.
  Never disguise a permission refusal as a network error; users will
  retry forever and report the drive as broken.
- Verify with a collaborator identity after every access change:
  list, trash, storage, upload and download under full access;
  writes refused with a clear 403 under read-only.

## Drive completeness checklist

- Navigation: my files, recent, starred, trash, storage; filename-only
  search; sort by name (default, folders first), time and size with
  the choice remembered; list/grid toggle remembered.
- Rename selects the stem by default, warns on extension change, and
  reports name conflicts instead of silently overwriting. Moving a
  folder into itself or its subtree is rejected; batch operations
  report per-item success and failure.
- Trash restore auto-renames on conflict ("name (restored).ext") and
  says so; purge of items older than 30 days is a manual action,
  never automatic. Star and last-opened metadata survive trash/restore,
  with defaults for files stored before those fields existed.
- Storage page shows measured usage, usage by type, largest files and
  duplicate cleanup (keep newest/oldest, through trash).
- After any upload-code change, retest all three paths: single file,
  multi-file, and a batch containing duplicates.
