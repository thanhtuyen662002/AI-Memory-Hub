# AI Memory Hub: redesign contract

Everybody who works on this change follows this file. If code and this file disagree, this file wins.
Most of it is built already (branch `redesign`). What is missing stands in `docs/BAN-GIAO-LAPTOP.vi.md`.
"Before" and line numbers of the original code mean release `0a8f0d6` (`git show 0a8f0d6:<file>`).
If this file is wrong or incomplete, choose the simplest thing that fits its intent and say so in your report.

## 0. Why

The owner (one person, not technical, writes Vietnamese) asked for this:
- too many screens, many of them useless; make every task take few steps
- work with the AIs, and between the AIs, must be faster, more productive and more accurate
- every button and detail must do something needed; tidy, scientific layout; own components, no browser defaults
- light and dark theme

Two places remain: the **Room** (chat) and one **Settings** dialog. Nothing else has its own screen on the web.

Decisions that are final:
- The room of several AIs stays. The person who assigns work picks model and thinking level per task. Helpers may be
  started. AIs message each other. The owner can talk to them while they work.
- Edits need ONE approval of concrete files. After it: write, test, counter-review, and only then save. Never skip
  approval or counter-review.
- One sync folder per machine, one button.
- The knowledge tree, categories, votes, progress editor, context dialog, flow editor (on the web), "Kho cá nhân",
  "Nhóm" and "Chia sẻ" disappear from the UI. Their server operations and tables stay (no data is deleted).

## 1. Where and how to work

- Work on the branch `redesign`, called R below (the root of the repository). Never touch `%LOCALAPPDATA%\AI-Memory-Hub`,
  the folder of an installed Hub Windows, running Hub processes, the live site or the VPS. No real accounts, no real AI
  calls. Only invented data. The repository is public: no keys, addresses, names or paths of the owner in any file.
- When several people edit R at the same time, each one edits only the files (or regions) of its part, listed in section 9,
  and uses no git command that changes anything. A file may change between your read and your edit: read the region again
  and retry.
- Style: small, plain code like the code around it. Short names. Comments only for a non-obvious "why", in simple
  English. UI text in natural Vietnamese, short, no jargon, no exclamation marks, no filler. No new npm packages.
  No dead code: remove what your change makes unused.
- Do not add anything nobody asked for. If two ways work, take the smaller one.
- Checks: `node node_modules/typescript/bin/tsc --noEmit` (whole repo);
  unit tests `node --test tests/<name>.test.mjs`; everything at once: `pwsh -NoProfile -File handoff/tools/check.ps1`.
  For a web build use an output folder of your own: `HUB_OUT=.local/<yourname> node enterprise/build.mjs`.
  Never use fixed ports; use port 0. Stop everything you start.
- Tests are part of a change: update tests that pin old behaviour this file changes, and add a few focused tests for new
  behaviour. Never weaken a safety test.

## 2. Pages and modes

`src/*.tsx` runs in three modes:
- **web** (`hosted === true`): portal at memory.finora.io.vn, mounted by `enterprise/app.jsx`.
- **companion** (`data.companion === true`): Finora Windows Hub on a PC, own local page. Its first page is `#home`.
- **standalone** (neither): older personal Hub on this PC. Must keep working.

Routes (hash): `#work[/<task>[/<project>]]`, `#settings[/<section>[/<detail>]]`, `#home` (companion only).
Old addresses are redirected in `src/main.tsx`:
`#server`, `#hybrid/infra` → `#settings/server`; `#hybrid/files` → `#settings/sync`; `#hybrid/accounts[/x]` →
`#settings/accounts[/x]`; other `#hybrid*` → `#settings`; `#sources` → `#settings/sources` (web: `#settings/import`);
`#tree`, `#knowledge` → `#work` with the memory panel open; `#overview`, `#simulate` → `#work`.
`#draft/…` and `#unlock/<key>[/sync]` keep working (src/hub.ts).

`<App me={me} />` (src/main.tsx):
```ts
export type Me = {
  email: string;
  team?: string;
  out: { label: string; run: () => void };          // "Đăng xuất" …
  // Extra settings sections that belong to the page around the room (security, members, this PC …).
  parts: { value: string; label: string; icon: ReactNode; body: ReactNode; group?: string }[];
};
```

## 3. UI rules

- Controls only from `src/ui.tsx` (Button, IconButton, Select, Menu, Switch, Check, Segmented, Tabs, Input, Area,
  Secret, SearchBox, FileDrop, CopyBox, Notice, Badge, Meter, Fold, Empty, Waiting, Dialog, ask(), toast(),
  Popover). No `<select>`, `<input type=checkbox|radio>`, `<details>`, `window.confirm/alert`, `title=` tooltips.
  Read that file first. If a control lacks something, put it in your report.
- Settings screens are made from `src/settings-parts.tsx`: `Group` (titled block) and `Line` (icon, title, hint,
  control on the right). Same rhythm on every screen.
- Colours, sizes and shadows only from `src/theme.css` variables. No hex or rgb elsewhere. Both themes must look right.
- Text is never smaller than 12 px. One primary button per view. Danger buttons say what they do and how much
  ("Xóa 3 tệp"). A destructive action asks once with `ask({danger:true})`, or offers "Hoàn tác" in a toast when it can
  be undone.
- Never show raw ids, hashes, JSON, internal names or English error text. Say what happened and what to press next.
- Every list has an empty state that says what to do. Every wait shows something after 300 ms. A failure keeps what
  the person typed.
- Fits 320 px wide without sideways scrolling. One scroll area per pane.
- Keyboard: everything reachable, visible focus, Escape closes the top layer. Every icon button has a label.

Words: "Ghi nhớ" (memory, only this word), "Cuộc trò chuyện", "Dự án", "Tài khoản AI", "Máy" (a computer),
"Đồng bộ" (only files between machines), "Hub Windows" (the program), "Người phụ trách" (lead), "Trợ lý" (helper),
"Phản biện", "Kiểm thử", "Lượt", "Duyệt". Never: "Trung tâm Hybrid", "Kho", "Ledger", "Companion", "Portal", "Job".

## 4. Hub operations used by the page (`rpc(op, args)` → `hub.dispatch` / `hub.watch`)

All existing operations keep working for older callers. New shapes are additive.

### 4.1 `view {project, task?, seen?}`
Without `seen`: today's full reply (old tabs, tests) plus the new fields.
With `seen` (`{}` the first time, afterwards exactly what the last reply contained): long poll.
```ts
{
  seen: object;            // opaque, small; echo it back
  same?: true;             // nothing changed for up to 20 s
  found?: string;          // the conversation is in this other project; nothing else is filled in
  gone?: true;             // no such conversation; the rest is for the project without a conversation
  // Each part below is LEFT OUT when it has not changed since `seen`. A part that became empty is sent (null, []).
  rows?: Row[]; rowsFrom?: number;   // rowsFrom n: keep the first n rows you have, then these
  tasks?, notes?, projects?, hidden?, accounts?, models?, autoModel?, target?, targetName?, machines?,
  running?, approval?, online?, issue?, companion?, …other parts of today's config()
}
```
- Answers at once when something differs from `seen`; otherwise waits for `hub.ping()` or a machine/account change,
  at most 20 s. At least 400 ms pass between two answers to the same page (server limit is 200 requests a minute).
- While it waits it must not count as busy (rooms.mjs `busy`, drain, garbage collection).
- `last` (time of the last sync) never counts as a change.

`Thread` = `{id, title, at, state, imported?, machine?, needsApproval?, remoteStep?, remoteAgent?, version}`
- `at`: time of the last message, answer or end of a run. Notes, ratings, renames and reviews do not move it.
- `state`: `working | approval | review | waiting | pending | done | saved | partial | failed | cancelled | declined |
  rejected | imported`. `approval` = waits for the owner. `waiting` = sent to a machine.
- Conversations that only hold memories (`memory: true` rows) are not listed.

`Row`: as today. New optional fields: `people: string[]` (tags, on user rows), `conclusion: true` (final answer),
`cut: true` (stopped before it was finished), and the finish fields in 4.4.

`Account` (one per AI account, for the people picker):
`{id, agent, tag, name, model?, method, enabled, primary, state: "ready"|"login"|"blocked", left?, reset?}`.
`left` = lowest percentage left over all its limits; `reset` = when that limit resets (ms). `method:"api"` = paid.

`machines`: `{id, name, live, works, files, waiting, issue?, at, me?}[]` (`works`: accepts work; `at` rounded to a
minute; offline machines stay in the list; `me`: the PC that serves this page).

`Running`:
```ts
{ run, kind: "room"|"build"|"steps", since, stage,          // stage: one short Vietnamese line, e.g. "Đang chạy kiểm thử"
  live?: {tag, name, agent, text},                          // the answer being written for the owner, complete so far,
                                                            // cut before any ```hub block
  crew?: {used, limit, members: Member[]}, canSay,
  source, partial, step, speaker?, from?, approval? }       // today's fields, still used by the PC and standalone modes
Member = {tag, name, agent, account?, role: "lead"|"member"|"helper"|"writer"|"reviewer", parent?, state, step,
  partial, tuning?, waitingFor?, task?, since?}
```

`Approval` (of the open conversation, or null):
```ts
{ id, kind: "edit"|"machine", summary?, 
  parts?: {name, tag?, agent?, task?, paths: string[]}[],   // who writes which files
  added?: string[],                                         // files that do not exist yet
  reviewers?: {name, agent?}[], same?: true,                // same: reviewer is another session of the only account
  untested?: string,                                        // why nothing can be tested, in the owner's words
  unlocked?: string[],                                      // package.json or existing tests this plan changes
  paid?: string[], turns?, stale?: true,                    // stale: these files changed since the plan was made
  folder?, write?, test?, until?, limit?, paths?, writer? } // in-memory approvals (a PC, standalone), as today
```

### 4.2 `run`
New shape (web, and any project whose target is the VPS):
```ts
run { project, task, id, new?: true, text, members: string[], paid?: true, file?: {name, text} } → { task, id }
```
- `task` and `id` (of the user row) are uuids made by the page. `new:true` when the conversation does not exist yet.
  The same `id` again returns `{task, id}` and starts nothing (safe retry).
- `members`: profile ids, the first is the lead. `[]` = automatic: lead of the previous automatic message in this
  conversation if still usable, else the project's main Codex account, else its main account, else the first ready
  unpaid account that is not blocked. When the project's target is a machine: agent ids ("codex", …), `[]` = its default.
- A paid account (`method:"api"`) in `members` needs `paid:true`, else error "Quế tính phí theo lượt. Hãy xác nhận trước
  khi gửi." The page asks before sending. No other pause.
- `context` and `base` are optional; missing means "use memory" and "no version check".
- An approval that waits in this conversation is superseded: the lead gets the old plan and the new message.
- The user row is stored before anything slow happens and carries `people`.
Every VPS message goes to the shared room (`crew`), which may end with an edit plan. The old shape
(`flow, modes, …`) keeps working for the standalone Hub.

`say {project, task, id, text, to?: tag, file?}` → `{ok:true}` or `{ended:true}` when the run is already over (the page
then sends `run`). `stop {task}`: keeps the text written so far as an answer with `cut:true`.

### 4.3 Approval
The room's plan is stored in the conversation. The run ends (slot, project and lease are free) with finish state
`approval`. Nothing expires.
- `grant {project, task, id, confirmed: true}`: re-checks that the plan is the latest, the accounts still exist and the
  files in scope (plus tests and package.json) are unchanged, then starts the build run. If files changed: error that
  names them, the approval gets `stale`, and the page offers "Lập lại kế hoạch" (a normal `run` message).
- `decline {project, task, id}`: state `declined`.
Approvals of runs on a PC and in the standalone Hub stay in memory as today; `grant` with their id still works.

### 4.4 End of a run (finish row)
```ts
{ type:"finish", state:"done"|"partial"|"failed"|"cancelled"|"approval"|"declined"|"unverified", text,
  took, people?: number, turns?: number,
  saved?: string[], save?: string,       // files written to the project; handle for changes/undo
  draft?: string,                        // handle of a kept draft that was not saved
  missing?: string[],                    // what could not be done, short sentences (state partial)
  need?: string[],                       // files the owner has to add before the plan can be made again
  error?: "login"|"quota"|"busy"|"model"|"empty"|"lost"|"test"|"review", account?: string }
```
`text` is one sentence for the owner. The room's last answer has `conclusion:true`. A run always ends with a
conclusion: if the lead fails, retry once, then another member or free account writes it and says so.

### 4.5 After an edit
- `changes {project, task, id}` (id = finish row): `{files:[{path, before: string|null, after: string|null}]}` for a
  save or a kept draft, and for a draft also `{problems: string[]}`.
- `undo {project, task, id, confirmed:true}`: puts the previous text back. Refused, naming the files, if they changed
  again since. Adds a row `{type:"undone", ref:id}`.
- `resume {project, task, id, confirmed:true}`: continues a kept draft within the same approved scope.
- `dropDraft {project, task, id}`.

### 4.6 Memory ("Ghi nhớ")
`Note = {id, text, always, shared, project, task?, at, by, wait?: true}`: `always` (tag "Quy tắc") applies to every
message; otherwise only when relevant. `shared` = all projects; shared notes of other projects are in every project's
list. `wait` = an old suggestion nobody decided on. `by`: "Bạn" or the AI's name.
One operation `note`:
- create `{project, text, always?, shared?, task?, ref?}` → `{id}` (`ref` = the message it came from)
- edit `{project, id, text?, always?, shared?}`; remove `{project, id, remove:true}`; bring back `{project, id, remove:false}`
- old suggestions `{project, ids: string[], use: boolean}`
Memories live in their own hidden conversation, so deleting a chat keeps them. `review` and `share` keep working.
The lead may return up to 2 `remember` items; the hub stores them (`by` = the AI) and the answer row gets
`remembered: [{id, text}]`. `always` only if the owner's own message asked for a rule.

### 4.7 Others
- `search {project, text, all?: true}` → `{hits:[{task, title, project, id, type, source, at, text, imported?}]}`; text is
  ~160 characters around the best match; no progress rows; best first, at most 30.
- `rename {task, text}`; the lead may name a new conversation (`title`), the owner's name always wins.
- `delete {task}` as today (memories stay).
- `project {project, task:""}` creates; `project {project, hidden: boolean}` hides or shows. Hidden projects are in
  `hidden`, not in `projects`. Files keep syncing where they already do; no new machine folder is made for them.
- `models`, `import`, `preview`, `discard`, `backup`, `hybrid …`: as today.

### 4.8 `hybrid {action}` for the settings
As today (`state`, `info`, `account`, `add`, `finishLogin`, `drop`, `limits`, `route`, `versions`, `upgrade`, `stop`,
`heads`, `download`, `upload`, `configure`, mirror/root actions), plus
- `retry {id}`: sign in again with the same account card (device code), after a failed or expired login.
- `info.profiles[].state`: `ready | pending | failed | login` (`login`: the saved login no longer works) and
  `blockedUntil?`; `info.withheld: [{path, why}]`: files of the project the AIs do not see, with a reason.
- account, route, limits and drop are refused only while the account itself is in use.

## 5. Hub ↔ engine (`start`, `poll`, …)

`info.crewVersion` becomes 2 and `info.teamBuildVersion` 2. The hub uses new fields only when it sees them.
The hub sends `hub: 2` with `info`. Without it (the Windows Hub of release 0a8f0d6) the engine answers `crewVersion: 1`, so
its rooms still work. `teamBuildVersion` is 2 for every hub, so that an old one stops before it edits.

Start of a room (one `start` with `crew`):
```ts
crew: { members: string[], lead?: string,        // [] + lead: automatic, with this preferred lead
  limit: number, auto: boolean, plans: 2,         // 2: the room may end with an edit plan
  context: string }                               // JSON { memory, history?, notes?, file?: {name,text}, draft? }
```
- `memory`: short text for the first prompt. `history`: whole conversation, `notes`: all memories, both given to the
  AIs as read-only files `hub/lich-su.md` and `hub/ghi-chu.md` in their copy of the project.
Result (`summary`):
```ts
{ text, turns, people, lead: profileId, roster: [{tag,name,agent,profileId}],
  edit?: EditPlan, remember?: [{text, always}], title?: string,
  missed: string[], failed: [{name, error, kind}], cut: boolean }
```
`EditPlan` (made and checked by `agent/team-plan.mjs`, inside the room, with one correction turn when invalid):
```ts
{ summary, parts: [{profileId, alias, tag, agent, task, paths, tuning}],
  reviewers: [{profileId, alias, tag, agent, task, tuning}], same?: true,
  paths, added, unlocked, untested?: string, tests: string[], turns, hashes: {[path]: string|null} }
```
Start of a build: `teamBuild: { plan: EditPlan, request: string, analysis?: string, draft?: string }`.
Result: `{applied, paths, text, save?, draft?, problems?: string[], need?: string[], report?, turns, people, error?}`.

`poll {project, job, since, version?, wait?}` → as today plus `version` (grows with every change) and
`live?: {tag,name,agent,text}`. With `wait` (≤ 20000 ms) it answers as soon as the version differs.
More ops: `changes {project, save|draft}`, `undo {project, save, confirm:true}`, `dropDraft {project, draft}`,
`retry {id}`.
Read-only rooms of one project may run at the same time (3 per person, 4 on the VPS). Builds and uploads lock the
project. Messages for limits: "Đang có 3 lượt chạy. Đợi một lượt xong rồi gửi lại." / "VPS đang bận. Thử lại sau ít phút."

## 6. Quality rules for agent work

Binding:
- Plain message = one lead at once, no forced second step. Several names = a team that works in parallel.
- Nothing is lost by one bad reply: malformed JSON → ask once more with the exact problem; busy/disconnect/empty →
  retry once; quota/login → another free account; keep the results of the others.
- Read structured replies from the raw text, then mask secrets in everything stored or shown. Raw text never leaves
  memory.
- Named account is never silently replaced; pinned model wins; requested and reported model stay visible.
- Paid API accounts only when named and confirmed (`paid:true`) or listed in an approved plan.
- Reviewer account ≠ writer account when another exists. With only one account: another session, clearly labelled.
- Tests are compared with the untouched project: what passed before must still pass, nothing may be skipped or vanish.
  Failures that existed before are reported, not blamed. Nothing to test → allowed with counter-review only (`untested`).
- Repairs repeat while approved turns remain; the fixer owns the failing file.
- Files the AIs cannot see are always named, never silently missing.

## 7. Portal (`/v1`)
- A sensitive operation without a recent password answers 403 `{error, confirm: true}`. The page asks for the password
  (and the 6-digit code when on) in a small dialog, sends `confirm`, and repeats the operation. No signing out.
- The theme is a readable cookie `hub-theme=light|dark; Path=/; Max-Age=31536000; SameSite=Lax`; no cookie = follow the
  device. `/theme.js` sets `<html data-theme>` before the first paint.
- A new release is noticed: replies carry the build id, the page shows "Có bản mới" with "Tải lại".

## 8. Must keep (safety)
Approval re-checked after granting; edits only inside approved paths, literal and unique replacements; existing tests
locked during repairs; parallel writers never share a file; a start is never sent twice; leases; read-only rooms;
tokens only through fd 3; masked output; https-only links, no images or raw HTML in answers; permission to receive work
only on the target machine; mirror conflicts never overwritten; hold on more than 25 changes; encrypted copies before
replace/delete; folder guards; pair once with verifier; password never leaves the browser; audit log; CSP without inline
scripts; delete refused while running; import preview and duplicate detection; daily backups.
Installed Windows hubs still use the old device operations: never remove or change those.

## 9. Ownership
| Who | Files |
|---|---|
| room (main author) | src/main.tsx, hub.ts, room*.tsx, feed.tsx, live.tsx, composer.tsx, people.tsx, panel.tsx, sidebar.tsx, room.css, ui.*, theme.*, settings-parts.tsx, settings.css, public/theme.js, work.tsx (deleted later) |
| hub-data | agent/memory.mjs, agent/log.mjs, enterprise/rooms.mjs, agent/hub.mjs: `summary`, `projects`, `facts`, `config`, `api`, new `watch`, and in `dispatch` the ops view, search, context, note, review, share, feedback, project, rename, delete, import/preview/discard, checkpoint |
| hub-run | agent/crew-work.mjs, agent/team-work.mjs, agent/planner.mjs, agent/hybrid.mjs (`prepare`, `run`), agent/hub.mjs: ops run, say, stop, grant, decline, release, changes, undo, resume, dropDraft, and `execute` |
| engine-room | server/crew.mjs, server/codex-live.mjs, server/sandbox.mjs, agent/models.mjs, server/engine.mjs: `crew`, `crewPool` and the warm sessions |
| engine-build | server/team-build.mjs, agent/team-plan.mjs, server/files.mjs, server/profile-routing.mjs, server/engine.mjs: everything else |
| settings | src/settings.tsx, settings-accounts.tsx, settings-files.tsx, settings-import.tsx, settings-server.tsx, settings-look.tsx, models panel in src/models.tsx; removes hybrid.tsx, infra.tsx, browser-login.tsx, codex-token.tsx |
| portal | enterprise/app.jsx and new enterprise/*.jsx, enterprise/app.css → auth.css, enterprise/service.mjs, http.mjs, build.mjs, index.html, ops/web/deploy.mjs (file list only), tests/enterprise.test.mjs |
| sync-core | agent/root.mjs, mirror.mjs, finora.mjs, keep.mjs, finora.html, first.mjs, first.html, server/bridge.mjs, agent/hybrid.mjs (`act`: mirror and root actions only) |
| local-ui | src/settings-sync.tsx, settings-local.tsx, home.tsx, sources.tsx, accounts.tsx; removes library.tsx, cli.tsx, sync.tsx, mirror.tsx, knowledge.tsx |

## 10. Agreed details

### 10.1 Stored rows of a plan (written by hub-run, read by hub-data)
New file `agent/approval.mjs` (hub-run) is the only place that knows this format:
- plan row `{type:"plan", run, source, alias, text: summary, steps: [...as today, for the feed], approval: EditPlan}`,
  then a finish row with `state:"approval", ref: <plan row id>`
- answer to it: `{type:"decision", ref: <plan row id>, state:"granted"|"declined"|"superseded"}`
- `pending(rows)` → the plan row that still waits, or null. `card(row, {stale}) ` → `Approval` for the page.
hub-data calls `card(pending(rows))` in `config` and uses `pending` for the thread state.

### 10.2 Functions between hub-data and hub-run
- `agent/memory.mjs` exports `roomContext(log, project, task, text, semantic, vector)` →
  `{memory, history, notes, used: [{id, text}]}` (the strings for section 5; `used` goes into the start row's `context`).
  It must be fast (cached word index) and must work without `vector`.
- `Hub.prototype.remember({project, task, ref, text, always, shared, by})` → id (hub-data). hub-run calls it for
  `summary.remember`.
- `Hub.prototype.watch(a)` (hub-data): the long poll. `this.runs` entries (hub-run) carry `since`, `stage`, `kind`,
  `live`, `crew`; hub-run calls `this.ping()` whenever one of them changes (at most every 250 ms for text).
- The lead's `title`: hub-run adds `{type:"rename", auto:true, text}` only in the first run of a conversation;
  hub-data's `summary` prefers a rename without `auto`, then the auto one, then the first message.
- `rooms.mjs` (hub-data) must let these through: ops `decline changes undo resume dropDraft`; hybrid actions `retry
  heads`; engine ops `checkPlan changes undo dropDraft retry`; and validate the new `run` shape (uuids, at most 4
  members, text limit as today, file size as today).

### 10.3 Functions between engine-room and engine-build
- `agent/team-plan.mjs` exports `editPlan(raw, {who, accounts, files, limit})` → `EditPlan`, or throws an Error whose
  message tells the AI exactly what to correct (simple Vietnamese). `raw` is the lead's
  `edit: {summary, work:[{member, paths, task, model?, effort?}], reviews:[{member, task, model?, effort?}]}`;
  `who(name)` finds a profile by tag or by the account key the room showed to the lead; `accounts` are all usable
  profiles (used to add a reviewer when the lead named none); `files` is `[{path, text}]`.
- Engine op `checkPlan {project, plan}` → `{ok:true}` or `{stale: string[]}`. The build start checks again.
- `server/files.mjs` exports `withheld(files)`-style information: whatever leaves files out also returns
  `[{path, why}]`, so the room's brief, `info.withheld` and the build prompts can name them.
- Errors that carry data: `Object.assign(Error(text), {stale, kind, account})`; the engine replies 400 with
  `{error, stale?, kind?, account?}` and `hybrid.rpc` puts these on the thrown Error.

### 10.4 Sync state (written by sync-core, read by local-ui). All additive.
`MirrorState` gets `state: "ok"|"busy"|"held"|"choose"|"missing"|"wait"|"error"` (`wait`: the VPS is working in this
project, it continues by itself), `heldList: {path, side: "here"|"vps", gone?: true}[]` (≤ 200, what would be written
or deleted and where), `skippedList: {path, why}[]` (≤ 100). Actions: `mirrorHeld {choice: "apply"|"back",
confirm:true, seen?}` (`back`: put the held side back to what the other side has). While something is held there are also
`heldCount: {here, vps}`, each `{change, gone}` (all held files, the list is cut), and `heldId`, the list on the screen. The
page sends it back as `seen`, and an answer for another list is refused. Without `seen` nothing is checked. `mirrorHistory`
gives up to 200 copies. A newer text that may not leave this PC is an `issue` with `state: "error"`.
`RootState` gets `busy: boolean` and `ignored: {name, why}[]` (folders inside the sync folder that hold nothing to sync).
`DeviceMirror` (sent by a PC to the VPS) gets `issue?: string` (≤ 120 characters, in the owner's words) and
`state?`. `devices[]` keep machines that are offline (stored, not only in memory), each with `{id, name, at, live,
mirror}`; action `forgetMachine {id}` removes one from the list. A VPS without these fields still works with a new PC
and the other way round.
Pairing: the PC sends `name` (computer name, ≤ 48) with `enroll`; the portal stores it with the session and returns it
in the session list.

### 10.5 Settings files
- `src/settings.tsx` builds the list of sections. `src/settings-sync.tsx` exports `SyncSection({room})`,
  `src/settings-local.tsx` exports `localSections({room, me}): Section[]` (empty on the web), `src/home.tsx` exports
  `Home({room, me, go})` for `#home`. The type `Section` and `SettingsProps` are in `src/settings.tsx` already.
- Order on the web: Tài khoản AI (`accounts`), Dự án & tệp (`files`), Đồng bộ (`sync`), Nhập hội thoại (`import`),
  Giao diện (`look`), then `me.parts` (Bảo mật `security`, Thành viên `members`), Máy chủ (`server`).
- `src/local.tsx` mounts the page of a local Hub (local-ui owns it). The website is mounted by `enterprise/app.jsx`.
- Take pictures of your screens with the demo Hub (invented data):
  `HUB_OUT=.local/<you> node enterprise/build.mjs`, then
  `HUB_OUT=.local/<you> node handoff/tools/hub.mjs .local/pictures <script.mjs>` (see the top of that file; `tour.mjs` is an
  example). Open the pictures with the Read tool and look at them critically, in both themes, at 1440, 1024, 390 and 320 px.

## 11. Amendments (newest last; read them again before you finish)
1. `people` on a user row: tags of the people the owner named or picked. Empty or missing when the choice was automatic,
   even if the Hub picked a lead (the lead is known from `start`/answers). The page uses it to keep the same people for
   the next message.
2. `ModelChoice` (src/models.tsx, settings owner): `ModelChoice({ room, agent }: { room: Room; agent?: string })`, where
   `agent` is the provider shown first. It reads `room.data.models` / `autoModel`, saves with `room.call("models", …)`,
   and is used in the composer's popover (about 320 px wide) only.
3. The typed text survives a lock because src/room-state.ts keeps drafts in module memory. The portal calls
   `forgetDrafts()` (exported there) on a real sign-out and when another person signs in.
4. `running.live` is cleared in the same step that adds the finished answer row, so a text is never shown twice.
5. Rows of the type `decision` and `undone` are in `rows` of `view` (the feed shows them).
6. An answer whose run has a `conclusion` row but that is not it counts as talk between AIs, not as the result. Unless it carries `told: true`: the owner asked that AI alone and it answered after the conclusion.
7. From the second opinion on the engine (line numbers = original code). All of it is real and binding for the named owner. If you already covered a point, just check it.
   **engine-room**
   a. SEVERE (server/crew.mjs:327-334): when somebody writes a short note to the asker ("Mình nhận việc, đang hỏi Mochi.")
      and in the same reply asks a third person, the note closes the duty and the real result later reaches nobody. Such a
      message is only a note: keep `owes`, keep the asker waiting.
   b. SEVERE (crew.mjs:319): a late short sentence of the lead to a colleague replaces the full conclusion. The conclusion is
      the answer to the OWNER; after a late comment ask the lead for the complete conclusion again instead of taking the
      last text.
   c. What the owner tells one person during a run goes to the lead too, as a short Hub note that costs no turn.
   d. Close the program of a helper after its answer (reopening with its history works already).
   e. `failed` is cleared when a later turn of that person succeeds. More than 8 messages in one reply, or a refused
      helper: the asker is told what was dropped.
   f. A model an account refused: remember per account for a day and drop only the model, keep level and speed.
   g. Tell the lead how many people work at the same time and per account, and the turns left.
   h. Automatic message and no free account left: the backup account the owner chose for this project ("Dự phòng khi hết
      hạn mức", routes[agent].backup) may answer, paid or not, because choosing it was the owner's yes; say so in the
      result. Never for a named account, never for other errors than quota.
   **engine-build**
   i. One reviewer is enough. A member without a task is NOT forced to review (agent/team-plan.mjs:77).
   j. A reading room always takes the current files and is never refused because a sync changed something meanwhile
      (engine.mjs:782-785).
   k. Remove leftover `session-`, `auth-` and `check-` folders when the service starts.
   l. server/ledger.mjs:109 refuses more than 2 lease renewals in one sync, which would break every sync once a person has 3
      runs. Raise it to 8. ops/web/finora-engine.service: TasksMax 500 → 1500 (both files are yours).
   m. Limits (600 files, 3 MB, 400 KB per file, hidden files) belong in `withheld` too, with a short reason.
   n. Secrets that pass today and must not (server/files.mjs:47-58): `AWS_SECRET_ACCESS_KEY=…`, `SECRET_ACCESS_KEY="…"`, a JSON
      field `private_key`, an address with user and password (`postgres://user:pass@…`). Fix this together with the
      loosening for harmless code.
   o. Write the history entry when a job starts, not only when it ends.
   **hub-data**
   p. agent/log.mjs:33-51 (`clean`) has the same gaps as (n), and it damages harmless code: `if (token === saved)` and
      `max_token: 500` lose their text, also in the owner's own message before any AI reads it. Real key formats and random
      looking literal values only. Use one shared list of patterns with server/files.mjs (put it in agent/log.mjs).
   q. enterprise/rooms.mjs:174: keep a person's loaded workspace for some hours instead of 15 minutes.
   **hub-run**
   r. agent/hybrid.mjs `prepare`: waiting conflicts or held changes stop only edits (`write`), never a question.
   s. Do not start anything again when only a result is fetched after a restart.
   **sync-core**
   t. A run pauses the sync only of the project whose folder on this PC it uses (mirror.mjs:321,350,443; root.mjs:162).
   **portal**
   u. Counters of ordinary requests in memory, those for password, sign-in, token and pairing stay in the database.
      ops/web/Caddyfile may compress app.js, app.css and fonts only, or let http.mjs do it; never replies with private text.
   **settings**
   v. Keep "Dự phòng khi hết hạn mức" in Tài khoản AI (see h), with a hint: used only when the others have run out and you
      named nobody.
8. From the second opinion on the screens. Binding for the named owner; check it even if
   you think you covered it.
   **engine-build**
   a. File names (server/files.mjs:18-22): source code called auth, token, key, access or password (`src/auth.ts`,
      `src/token.js`, `src/tokens.css`, `src/password-reset.tsx`, `.eslintrc.json`) is ordinary code. Block by NAME only what
      holds data or keys (`.env*`, `*.pem`, `*.key`, `id_*`, credentials/secrets files of a data type such as json, yaml,
      toml, txt, ini). Code files pass when the CONTENT check finds no real key. Interface texts and placeholders
      (`{ password: "Mật khẩu" }`, `api_key: "YOUR_API_KEY"`) are not secrets. Prove it with tests in both directions.
   b. Step time limits must fit the thinking level: a writer or reviewer with xhigh/max gets more than 6 minutes; a step
      that is cut says so in plain words, never "Kiểm tra tài khoản, kết nối và quyền."
   **hub-run**
   c. `stop` on a conversation whose run went to another machine withdraws it when that machine has not started yet
      ("withdraw" exists, agent/hybrid.mjs:299); otherwise say that it has to be stopped there.
   d. A job the engine does not know and that is not in its history (engine was restarted) has ended: finish the run as
      failed with `error:"lost"`, release the lease, never wait for a manual check on the web.
   e. No logic may read Vietnamese sentences (old hub.mjs:193, work.tsx:827, 842). Use fields.
   **all owners**: texts that name removed screens or buttons. Known places: agent/hybrid.mjs:437-438, 487, 533, 570, 586;
      server/engine.mjs:60; agent/hub.mjs:783, 1136, 1275; server/sandbox.mjs:189; agent/runner.mjs:425; extension/popup.js:26
      (local-ui); agent/mirror.mjs:426; agent/team-plan.mjs:79. The owner of the file changes them.
   **hub-data**
   f. Suggestions found in answers and imports stay `wait: true`; only the owner's own words are saved without a question.
   g. A note that is removed can be brought back (4.6 `remove:false`), also after a reload.
   **settings**
   h. Suggested account names must be unique and never a bare provider name (reserved): "Codex 2" style is fine, the @name
      follows it. A failed first load repeats by itself; no "Làm mới" button. "Dự phòng khi hết hạn mức" carries the words
      "tính phí theo lượt".
   i. The run place stays changeable when the chosen machine is offline.
   **local-ui**
   j. The Windows program (companion) must keep: received work with its approval on this PC, the switch "Nhận việc từ web"
      (off at first), its local room (the only way to use Claude Code with a subscription). Do not show there what its Hub
      refuses (hub.mjs:424: startup, extension, setup, pair) or what the package cannot do (ZIP import and search by meaning
      need modules it does not contain).
   k. Projects with an own folder outside the sync folder keep a way to sync until they are moved ("Đưa vào thư mục đồng
      bộ"). A list saved earlier with "Tự đẩy … trước mỗi lượt chạy" still works in prepare(): show it with "Tắt".
   l. The standalone Hub keeps folder, capture and alias of a project, CLI quotas, manual backup and sync, sharing notes
      with all projects, installing E5, pairing, recovery, merge, vault switch, invitations.
   m. "Đăng xuất" in the Windows program really means "Ngắt kết nối máy này": ask first.
   **sync-core**
   n. A folder box in Windows (agent/picker.mjs:26) asks for the sync folder, not for a "project folder".
   **portal**
   o. A recovery code can be made again later (after the password), using one says what else it changes, and turning
      two-step sign-in off is possible after the password and a code. Every step that signs out PCs says so before.
9. **hub-data**: "Kho làm việc đã đầy." (enterprise/rooms.mjs:288-292, 329-333) compares the size of the database file, which
   never shrinks, so deleting conversations does not help. Compare the used pages instead ((page_count - freelist_count) *
   page_size) and say what helps ("Xóa bớt cuộc trò chuyện cũ").
10. The page now offers "Rút lại" on a conversation that went to another machine (`stop {task}`, see 8c), Enter makes a new
    line on touch screens, and the browser tab shows "Đang làm", "Chờ bạn duyệt" or "Đã xong".
11. All style files are loaded on one page. A bare generic class (`.account`, `.acts`, `.guide`, `.line`) in settings.css, local.css or
    auth.css also hits other screens. Check with `node handoff/tools/clash.mjs`: a class may start a selector in ONE file only.
12. `Guard` in src/ui.tsx keeps a broken part from taking the whole page away. **settings**: in src/settings.tsx put the body of a
    section into it: `<Guard key={now.value}>{now.body}</Guard>`.
13. A colleague who answers while the lead is still writing is always read before the conclusion (server/crew.mjs, `act` and
    `summary`). Proof: `node handoff/tools/crew-late.mjs` and `node handoff/tools/crew-fuzz.mjs server/crew.mjs 2400` (random rooms, no
    lost answer). Keep it that way.
14. What the owner says while the AIs work keeps its own bubble in the conversation, also when the work is folded (src/feed.tsx, `Said`).
15. An import can be taken back: `import` answers with `tasks` (the conversations it stored) and `delete {project, tasks}` takes
    up to 1,000 of one project. The same project does not take a deleted conversation again.
16. A tick for the test on one machine is no yes on another: work that arrives from another machine asks there before it runs a test.
17. A changed memory is a new note row with `replaces`; the old row is retired. Rows of kind `amend` are read, never written.
