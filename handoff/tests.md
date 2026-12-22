# Brief: screen tests and guides for the redesigned Hub

Read `contract.md` (same folder) completely first. Section 1 (where and how to work) applies to you too, with these changes:

- Several people work at the same time in the same working copy R (the root of the repository). You own only the files your task names.
- You test the product as the owner uses it: through the screen. When the product is wrong, that is the point of your work:
  * small and clear (a wrong text, a missing label, a broken reference, an obvious slip in one place): fix it in the product
    file, keep the fix minimal, list it in your report under `fixed`. Read the region again right before you edit, because
    somebody else may have changed it.
  * anything larger, unclear, or that changes how something works: do not fix it. Report it under `bugs` with file:line, how to
    see it, what is expected, and your proposed fix. Do not bend a test so that it passes over a real defect; leave the test
    as it should be and say that it fails because of bug X.
- Never weaken a check of safety, privacy or data. If an old test checks something that has no screen any more, check the same
  protection at the server or Hub level instead of deleting it, and say so.
- Prefer roles, labels and visible text over class names. Never wait a fixed time where you can wait for a state.
  Each file must finish in under 60 seconds and be able to run while the others run. No fixed ports: the local suites take
  the port from `HUB_PORT` (tests/local.mjs passes it on). Use the port your task gives you.
- Own controls instead of browser ones: a select is a button that opens a listbox or menu. Use the shared helper
  `tests/ui.mjs` (it exists; read it; add to it only if several files need the same thing, and keep what is there).
- Texts on the screen are Vietnamese. Compare what the screen shows with contract section 3 (words that must not appear).
- Screens must work in both themes: `hub-theme` cookie or `colorScheme` of the browser context.
- Environment for every command: `HUB_SHOTS` = an existing folder of your own, for example `.local/shots/<your name>`.
  Start `finora-windows-ui.mjs` from PowerShell, not from Git Bash.
- Look at the pictures you take (Read tool), in light and dark, at a wide and a narrow size. Report what looks wrong
  (alignment, cut text, double borders, empty areas, two primary buttons, unclear wording) even when the test passes.
- **Never start a real AI.** The computer you work on may have Codex or Antigravity installed and signed in with real accounts,
  and a Hub that runs locally (companion, personal Hub, or work sent to a machine from the web) starts exactly those programs.
  Every script of yours that creates a Hub, a connector or a runner imports
  `handoff/tools/guard.mjs` first (it lets only git, node --test and the picture browser start, and only 127.0.0.1 be
  reached). The tests in the repository use their own fakes; check that before you
  run a new combination. Never open the live site, the VPS, or files of the owner outside of R.
- Before you finish, run your files three times in a row. All three must pass, or say exactly what is unstable.

Report: `{summary, tests:[{file, state, seconds, checks}], fixed:[{file, what, why}], bugs:[{file, line, severity, what, how, fix}],
looks:[{screen, what, fix}], removed:[{check, reason, coveredBy}]}`.

# Tasks

Build commands (from the root of the repository):
- website: `HUB_OUT=.local/<your name> node enterprise/build.mjs`, and run a web suite with the same `HUB_OUT`
- local Hub: `node handoff/tools/build-local.mjs` (safe while others use `dist`), then `HUB_PORT=<your port> node tests/local.mjs <suite>`
Never build into `.local/enterprise` while others work. The real screens can be looked at with a demo Hub: `handoff/tools/hub.mjs` with
`seed.mjs` and `brain.mjs` (read their heads). What changed on purpose is in `contract.md`. The old screens are gone;
`git show 0a8f0d6:<file>` shows what a test used to check.

## web-login · tests/enterprise-ui.mjs, tests/remember-ui.mjs
Everything before and around the room: first activation, invitation of a member, sign-in, wrong password (the text helps), wrong or
used code, two-step set-up, sign-in with a code, recovery code, "remember on this device" and reload without sign-in, lock when idle
without "remember" and coming back to the same conversation, end of a session from another device, changed password, list of
devices, members (invite, resend, close access, back again), request of a Windows Hub to be let in (`#connect=`), new release notice, theme
before and after sign-in without a flash. Password never leaves the browser: keep the checks that watch the requests.

## web-room · tests/crew-ui.mjs, tests/account-ui.mjs, tests/panes-ui.mjs
The working room with invented AIs (the engine runner is replaced, as before; adapt it to the new prompts and answer formats).
crew-ui: send, live text, answer; named people; talking to the lead, a member and a helper while they work; helpers; a plan card → decline,
approve once → run, tests, counter-review, result card → changes, undo; a draft that goes on; stop; an account without quota or
sign-in gives the right words and the right button; follow-up goes to the last lead; reload in the middle loses nothing; two tabs; memory
(keep, change, delete, always or when it fits, suggestions); search; rename; delete; other project; drafts kept.
account-ui: connect with a code (ChatGPT), with the Google code, with a key, with a token; rename; off for this project; main account;
reserve; model and thinking; remove. panes-ui: width and folding of both side panels, also by keyboard, kept after reload.

## web-layout · tests/web-layout.mjs
Every screen and dialog of the website, light and dark, at 1440, 1024, 768, 390 and 320 wide and at 844×390: nothing wider than the window, no cut or
overlapping text, no two primary buttons side by side, axe without findings, focus visible and returned after closing, Esc closes, whole
way by keyboard. No native select, checkbox, radio, date or confirm box anywhere (check it in the page, not in the source).
Crawl every visible control once and prove that it does something (dialog, menu, change, request). Report each one that does not.

## local-1 · tests/browser.mjs, tests/studio.mjs, tests/responsive.mjs · HUB_PORT 47911
The personal Hub on Windows (standalone): first start, account, room with local flow, work with approval on this PC, capture settings, dark theme,
sizes. studio.mjs: whatever screen of its old list still exists keeps its check; what is gone moves to a Hub-level check or is reported.

## local-2 · tests/library.mjs, tests/hybrid-ui.mjs, tests/peers-ui.mjs · HUB_PORT 47921
Import, sources, tools on this PC, backup and laptop pairing; accounts and files of the VPS seen from a PC; people, encrypted invitations,
private and shared data between machines. The protections of invitations and personal data are checked as strictly as before.

## sync · tests/mirror-ui.mjs, tests/merge-ui.mjs, tests/switch-ui.mjs, tests/finora-windows-ui.mjs · HUB_PORT 47931
One sync folder and one button; states (first time, in sync, working, needs a choice, offline, folder gone, large change); choosing between two
versions; history and going back; merging a personal Hub; changing vaults; the Windows Hub: sign-in through the browser, start page, session end.
Run finora-windows-ui from PowerShell.

## docs · docs/*.vi.md, docs/AI-Memory-Hub.vi.html, README.md
Readers: the owner and members, not programmers. Vietnamese, plain, short. Every label in the guides must exist on the screen exactly like that (check in
the source or with the demo Hub), every step must work. Remove everything about screens that no longer exist.
- `docs/FINORA-WEB.vi.md`: Bắt đầu; Làm việc với AI; Duyệt, kết quả, hoàn tác; Ghi nhớ; Dự án và tệp; Đồng bộ với máy tính; Tài khoản AI; Bảo mật; Thành viên;
  Phạm vi và bảo mật (what the server sees, what is encrypted, what AIs see); Vận hành (deploy, rollback, backup) as it is now.
- `docs/HUONG-DAN.vi.md`: part 1 the website in five minutes; part 2 sync with Hub Windows; part 3 the personal Hub on Windows, condensed.
- `README.md`, `docs/ARCHITECTURE.vi.md`: bring in line with the code (modules, data flow, limits, protections), no history.
- `docs/CODEX-HANDOFF.vi.md`, `docs/NGHIEM-THU.vi.md`: only correct statements that are no longer true and add one short section "Thiết kế lại giao diện và luồng
  làm việc" with what changed and which decisions were taken (contract 0, 10, 11). Leave the release records alone; the main author adds the new one.
- `docs/AI-Memory-Hub.vi.html`: read what it is for. Bring it in line, or say in your report why it should go.
Keep the security statements exact: check each one in the code before you write it.
