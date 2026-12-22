# Brief: adversarial review of the redesigned Hub

Working copy R: the root of the repository on branch `redesign`. Before = `git show 0a8f0d6:<file>`.
Read `contract.md` (same folder as this brief) completely first: it says what was wanted (0-7), what must not be lost (8), and
the agreed details (10, 11). Section 1 says how to work. You change nothing in R. Experiments go to
`.local/review/<your name>/` (ignored by git) as small scripts that import from R, with invented data only. No real accounts, no VPS, no live site.

You look for real defects in one area. The change is large and was written by several people at the same time, so look hardest at:
- places where two parts meet (a field one side writes and the other reads under another name, an operation that is not let
  through, a state nobody handles, an error whose data gets lost);
- what happens when something goes wrong: slow network, two tabs, double click, reload in the middle, restart of a service,
  empty data, very long data, an account that logs out, a file that changes meanwhile;
- data that was stored by the released version, and Windows programs of the released version talking to the new server;
- protections that existed before (contract 8) and are weaker now.

- **Never start a real AI.** The computer you work on may have Codex or Antigravity installed and signed in with real accounts,
  and a Hub that runs locally (companion, personal Hub, or work sent to a machine from the web) starts exactly those programs.
  Every script of yours that creates a Hub, a connector or a runner imports
  `handoff/tools/guard.mjs` first (it lets only git, node --test and the picture browser start, and only 127.0.0.1 be
  reached). The tests in the repository use their own fakes; check that before you
  run a new combination. Never open the live site, the VPS, or files of the owner outside of R.

Rules for a finding:
- Prove it: trace the exact path with file:line, or better, run a small script and give its output. "Could be" is not a finding.
- Say who notices it and how: concrete input or steps → wrong result.
- No style, naming or taste, no "consider". Missing tests only when the untested behaviour is dangerous.
- Severity: `blocker` (data loss, secret leaves, approval skipped, page or service does not work), `major` (a function is broken or
  misleading for a normal user), `minor` (wrong in a rare case or cosmetic but visible).
- Give the smallest correct fix, as a short description or code.
- Check the obvious things too: every button of your area does what it says, every text is true.
Do not stop at the first findings. When you think you are done, go through your files once more from the end to the start.

# Areas of the adversarial review

Read `review-brief.md` first, then only your own section here. "Start with" lists questions, not limits.

## room-ui
src/{live,feed,people,composer,sidebar,panel,room-dialogs,room-local,room,panes,main,ui}.tsx, room-state.ts, hub.ts, theme.ts, public/theme.js, tests/ui.mjs.
Start with: does a message ever get lost or sent twice (slow answer, reload, two tabs, error, project switched while sending)? Does the live text jump,
double or vanish when the row arrives? Can an approval be pressed for something else than what is shown? Does the long poll stop when hidden, resume
when shown, survive sign-out and sign-in, a server restart, a change of project? Are the states of the header, the composer and the list always true?
Input methods for Vietnamese (Enter while composing), keyboard only, screen reader names, focus after closing, drafts per conversation.

## settings-ui
src/settings.tsx, settings-{accounts,connect,files,upload,import,look,server,parts}.tsx, vps.ts, account-words.ts, file-rules.ts, export-files.ts, zip.ts, models.tsx,
sign-in.ts, windows.ts, enterprise/{app,api,login,members,security}.jsx.
Start with: every request against the server side (names, fields, errors); races between polling and an own change; leaving in the middle of a sign-in, upload
or import; keys and tokens on the screen or in memory longer than needed; large folders and large exports; two-step set-up, recovery, lock and unlock; members.

## local-ui
src/{home,accounts,sources,settings-local,settings-sync,local}.tsx, sync-words.ts, this-pc.ts, agent/{gate,web,open,start,finora,first,browser-login,keep}.mjs and their html files.
Start with: the start page never says "in sync" when it is not; a wrong folder, a missing drive, no network, a locked session; approvals for work that comes from
the web; both Hub kinds (companion and personal) with their own functions; the protections of the local page (origin, token, other programs on this PC).

## hub-data
agent/{log,memory,words,tree,semantic,watch}.mjs, agent/hub.mjs (view, watch, config, summary, search, note, rename, delete, project, import), enterprise/rooms.mjs.
Start with: does the page always get every change exactly once, also after a restart of the service or a cursor from the future; does search find what is there and only in
allowed projects; are notes kept when a conversation is deleted; are rules only created from the owner's own words; does a prompt ever contain another
project's private notes; are stored rows of the released version shown correctly; memory use with 5,000 messages and 300 conversations; do keys get masked everywhere.

## hub-run
agent/{crew-work,team-work,vps-run,approval,planner,hybrid,connector,ledger}.mjs, agent/hub.mjs (run, say, stop, grant, decline, release, changes, undo, resume, dropDraft, execute, recover).
Start with: exactly one run per message, also after a lost answer, a restart of the Hub or of the engine at every point; an approval that is pressed twice, late, for an older
plan, after the files changed, from another device; stop at every point; follow-up while a plan waits; a paid account is never used without a clear yes; every run ends with a
finish row and frees the room; two devices in one conversation; the released Windows program sending its old kind of run.

## engine-room
server/{crew,codex-live,sandbox}.mjs, agent/models.mjs, server/engine.mjs (crew, pool, warm sessions).
Start with: can the room hang, loop, or spend more turns than its limit; does every message reach its receiver exactly once; does the user always get a conclusion or a clear
error; a lead that runs out of quota; helpers of a failed member; a turn that is steered at the last moment; broken or hostile replies (blocks in blocks, huge JSON, instructions
in files); warm sessions: wrong project, wrong account, old files, memory, number of processes; model and thinking choice stays with who may choose.

## engine-build
server/{team-build,draft,saves,files,profile-routing}.mjs, agent/team-plan.mjs, server/engine.mjs (everything but the room).
Start with: is it possible that a file is saved that was not in the approved plan, not tested, not reviewed by somebody else, or differs from what was reviewed; edits
that apply to the wrong place; test results that are misread (crash, no tests, timeout, skipped, renamed tests, output that imitates a report); baseline failures; undo after a
later change; a draft that goes on after the project changed; limits and cleaning of temporary folders; the file filter: real keys that pass, normal code that is held back.

## security
Everything that protects: enterprise/{service,http,crypto,rooms}.mjs, server/{sandbox,browser-login,codex-token,link,bridge,files}.mjs, agent/{log,gate,member,browser-login}.mjs, ops/web/*.
Start with: one account reading or changing data of another; an operation reachable without the right role, session, project right or repeated password; keys and passwords in
logs, prompts, answers, errors, files, backups; text of an AI or a file that becomes a link, HTML, a command or an approval; CSP and headers; limits against flooding (also
the long poll); what a program on the same PC can do with the local ports; sandbox rights of AI processes; session ends really end everything.

## sync
agent/{mirror,root,finora,keep,peers,member,network}.mjs, server/{bridge,ledger,saves}.mjs, enterprise/rooms.mjs (machines), src/settings-sync.tsx texts.
Start with: is there any order of events in which a file or a version is lost without a copy: two PCs and the website editing, deleting, renaming, only the case of a name changed;
crash between two steps; a clock that is wrong; a disk that is full, read-only, removed; a file that is locked; 600 files; a folder that is emptied; an old Windows program next to a new one.
Write a random test with invented files and at least two machines and run it for several thousand steps.

## compat
Released version = 0a8f0d6. Three mixes really exist: new website with old Windows programs (until each PC is updated), new code with stored data of the old one, and going back
to the old release after some days. Check each: rows, plans, notes, settings, drafts, saves, sessions, cookies, addresses with #; old programs calling operations that were removed or changed;
`ops/web/*` (list of files, checks, services, idle check, going back), `ops/Package-Windows.ps1` (starts from the package only: every import resolves), `package.json` scripts,
files that nobody uses any more, README and scripts that point to them.

## ux
Be the owner: not a programmer, works in Vietnamese, uses PC, laptop and phone. Look at every screen with the demo Hub, both themes, 1440, 1024, 390. Count the steps for: ask something; let two AIs work together; approve an
edit and see what changed; undo it; keep a rule; find an old answer; add a ChatGPT account; add a file; set up sync on a new PC; see why sync waits; invite a member; change the theme.
Report: every element without use, everything that is there twice, texts that are unclear, wrong, English, too long or against contract section 3, layout that is not tidy (alignment, spacing, sizes that
differ without reason, cut text), states without a way out, buttons that look alike but do different things. Judge the wording like a Vietnamese editor. Give the exact better text.

## speed
Measure, do not guess: requests and bytes per minute of an idle page, a page with AIs at work, a hidden page; time from send to own message, to the first live text, from the last word to the
answer and to a free room; AI calls and prompt size per typical message, compared with 0a8f0d6 (a second clone and `handoff/tools/speed.mjs`); memory and CPU of the web service with 20 pages waiting; a room with 5,000 messages;
start of the website (bytes, first paint); database growth. Then find waste: work done twice, prompts that repeat, turns that could be saved, places where agents wait for each other without need.
