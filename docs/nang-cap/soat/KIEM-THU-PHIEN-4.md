# Kiểm thử phiên 4 · Windows · 24/12/2026

Codex chạy trên bản sao tạm bằng git archive, với chương trình giả. Các tệp trong vùng thử là dữ liệu bịa. L1 có [bảng đo riêng](../KET-QUA-DO.vi.md). L5 hết thời gian đăng nhập, chưa dùng tài khoản thật. Đã ẩn đường dẫn riêng trong nhật ký.

Ở 5920572, R29 R33 hết giờ khi chạy song song và gói máy chủ thiếu một tệp. Đã sửa danh sách đóng gói. Ở f1ebcc7, dùng tối đa 4 tệp kiểm thử đồng thời. Không đổi thời hạn chờ. Đã lược hội thoại giả trong thông báo lỗi talk. Tệp đánh dấu tiện ích đăng nhập trong lượt bổ sung không phải chương trình thực thi.

## L1 · Đối chứng giao thức với chương trình giả

~~~text
>>> node --test --test-concurrency=4 tests/*.test.mjs
✔ L1 · a new version suffix is accepted, but only an explicit isolation echo counts (206.7316ms)
~~~

## L2 và L3 · Trước khi chạy toàn bộ

~~~text
node --test tests/draft-launch.test.mjs tests/draft-tools.test.mjs tests/desk.test.mjs tests/team*.test.mjs tests/codex-live.test.mjs
✔ One thread takes every turn and counts each one by itself (73.025ms)
✔ What one turn runs on is not left to the next one (6.1025ms)
✔ Codex is told what it runs on, once until that changes (1.5035ms)
✔ Requests for more rights are declined, whatever they ask for (19.3389ms)
✔ What the provider reports decides what happens next (3.5463ms)
✔ Time that runs out brings what was written so far (217.0318ms)
✔ Remarks between two steps are no answer, and keys stay hidden from the page (156.1955ms)
✔ What is left of the account comes with the answers (1.3644ms)
✔ a message on the PC is answered there, with the memory of the account, and the laptop has it all (1321.6965ms)
✔ Codex opens its session in the copy of the project, and only reads there (1214.6637ms)
(node:5704) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (7400.1155ms)
✔ a file that somebody changes meanwhile, or that the AIs may not see, is never replaced (3043.2434ms)
✔ a program that broke off, a place that changed and a PC without its folder are told in words (1781.539ms)
✔ three accounts of Codex sign in through the browser of the PC, each with a home of its own (8155.6538ms)
✔ the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in (2168.2237ms)
✔ every further Antigravity keeps its Google account in its own home, or is not taken at all (3327.2334ms)
✔ a program gets a home of its own and ends with all it started (853.2054ms)
✔ the tests of a draft stay in their own folder (508.8319ms)
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (7248.5283ms)
(node:30648) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub (23026.7032ms)
✔ L2 · regions stay local and stale plans, hidden and ambiguous roots fail (11.2541ms)
✔ L2 · no file or secret outside approved text, no implicit test or package edits (8.8362ms)
✔ L2 · reject change 501 and independently reject saving a draft over 500 (9.3286ms)
✔ L2 · reject deleted originals and a concurrent change during save (0.958ms)
(node:16252) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Three parts are written side by side, compared with the untouched copy, reviewed and saved (656.1449ms)
✔ The owner of a broken file repairs it with the exact failure, and thinks harder the second time (1032.9687ms)
✔ Tests that stay red end the build with a kept draft and an untouched project (1261.099ms)
✔ A test run that was killed counts nothing and saves nothing (1067.4095ms)
✔ Files are ended with their last test only after a run that was cut off (1616.1163ms)
✔ While an old test is broken a repair leaves old test files alone, and one that is gone is named (6566.331ms)
✔ Tests may not be skipped, dropped or edited outside the plan (3018.9527ms)
✔ What failed before is reported, not blamed, and may be repaired (1955.8933ms)
✔ Without tests a counter-review is enough, and the result says so (241.6657ms)
✔ One unusable reply is asked again with the exact problem, the others keep their work (1662.5443ms)
✔ No change of a reply gets lost, however it is split (917.2864ms)
✔ Nobody writes a neighbour's file or one outside the plan (784.8849ms)
✔ Only a clear yes of a reviewer saves (2684.1561ms)
✔ An objection is told to every reviewer until it is settled, also when a draft goes on (2544.4248ms)
✔ Remarks that block nothing travel with the answer (215.018ms)
✔ A stop saves nothing and keeps the draft (218.7079ms)
✔ A part that was still being written at a stop is written when the draft goes on (399.4508ms)
✔ A project that changed during the build is never overwritten (193.3038ms)
✔ A plan that was changed after the approval never starts (385.0952ms)
✔ The largest plan a lead may propose is one the engine accepts (244.7051ms)
✔ An account that ran out hands its work to another one, and a reviewer never checks its own (650.4906ms)
✔ Trouble on the way is tried once more, a refused model falls back to the usual one (1202.4732ms)
✔ Antigravity gets the files, then the light model when it says nothing, then somebody else looks (825.7457ms)
✔ A few lines of notes are reviewed at a medium level, everything else as planned (1195.6647ms)
✔ A seat keeps its Codex session, and a refused model is not asked for again (2937.3804ms)
✔ Everybody knows what the project holds and hides, and who has no folder gets the files (159.2426ms)
✔ The words of the AI are read as written, and shown masked (175.6812ms)
✔ A message during the review is answered before anything is saved (476.0175ms)
✔ A message sent while the draft is being written pays for its own round (2319.1347ms)
✔ What the owner said during a build stays with its draft (1198.4898ms)
✔ A kept draft goes on after a restart, and a saved edit can be taken back (1409.4381ms)
✔ Drafts and saves are few, sealed and can be thrown away (1127.0658ms)
✔ Edit plan · a proposal becomes one concrete scope with an independent reviewer (11.0149ms)
✔ Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session (2.976ms)
✔ Edit plan · one error lists everything to correct, by position and in plain words (2.8506ms)
✔ Edit plan · says before the approval when nothing can be tested (1.6182ms)
✔ Edit plan · a new test lacks what the tests of the project lack (1.7483ms)
✔ Edit plan · a plan for thousands of files is refused at once (19.5698ms)
✔ Edit plan · only what the code really imports can be missing (42.8785ms)
✔ Edit plan · an account with a new name keeps its seat under that name (1.777ms)
✔ Edit plan · changes in scope, tests or package.json make it stale, other files do not (1.7207ms)
✔ Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks (6.1646ms)
✔ Icons survive input, old tags and multi-codepoint emoji without polluting tasks (0.7483ms)
✔ A PC plans with the same advice about models as a room on the VPS (0.5015ms)
ℹ tests 68
ℹ suites 0
ℹ pass 68
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 41616.8464

node --test tests/draft-tools.test.mjs tests/permissions.test.mjs
✔ L2 · regions stay local and stale plans, hidden and ambiguous roots fail (11.2666ms)
✔ L2 · no file or secret outside approved text, no implicit test or package edits (8.3935ms)
✔ L2 · reject change 501 and independently reject saving a draft over 500 (9.6375ms)
✔ L2 · reject deleted originals and a concurrent change during save (0.5349ms)
✔ L3 · arbitrary commands stay locked independent of requested level, tool name or RPC parameters (1.6671ms)
✔ R28 · preserve plain language on the way to the UI (4.8293ms)
✔ A2 · every ceiling and flag fails closed for unverified tools (8.3601ms)
✔ A2 · password, second factor, single use, tamper, scope, replay and expiration (1.5596ms)
✔ A2 · fake Hub ignores foreign, modified and replayed wake messages (0.5041ms)
✔ A2 · no new draft writes, CLI tools or project scripts before isolation (7.0555ms)
✔ N17 · one launch policy covers both Windows paths and the VPS (1.3076ms)
ℹ tests 11
ℹ suites 0
ℹ pass 11
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 336.2461
~~~

## L4 · Lượt đầu và sau khi đổi cách tạo trang cho axe

~~~text
node tests/draft-ui.mjs
Error: Please use browser.newContext()
exit 1
node tests/draft-ui.mjs
(node:14140) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS · L4 real Windows approval, review, diff, save, undo, discard
exit 0
~~~

## L5 · Chủ dự án chưa đăng nhập

~~~text
node ops/check-draft-login.mjs --owner-login
L5 · Đã mở đăng nhập, chưa hỏi AI.
L5 · Chờ thử thật · đã dọn nhà tạm true
~~~

## 5920572 · Trích các bài hỏng và kiểm tra riêng sau sửa

~~~text
>>> node --test tests/*.test.mjs
✖ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (32343.974ms)
ℹ Error: Test "R29 R33 · question reaches a file beyond sync, and stop interrupts scanning" at tests\desk.test.mjs:359:1 generated asynchronous activity after the test ended. This activity created the error "Error: database is not open" and would have caused the test to fail, but instead triggered an unhandledRejection event.
✖ The personal server gets every file that server/ needs (75.8774ms)
ℹ tests 707
ℹ suites 2
ℹ pass 704
ℹ fail 2
ℹ cancelled 0
ℹ skipped 1
ℹ todo 0
ℹ duration_ms 150528.715
✖ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (32343.974ms)
  AssertionError [ERR_ASSERTION]: Waited too long: the end of the run
✖ The personal server gets every file that server/ needs (75.8774ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  +   'agent/draft-tools.mjs'
exit 1
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3798.1449
node --test --test-concurrency=1 --test-name-pattern="R29 R33|personal server gets" tests/desk.test.mjs tests/ops.test.mjs
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (8720.4266ms)
✔ The personal server gets every file that server/ needs (10.5593ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 9226.2713
~~~

## S10 · Dòng trạng thái kiểm thử trước và sau sửa

~~~text
node --test --test-reporter=tap tests/draft-launch.test.mjs
not ok 1 - L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub
  expected:
    0: false
    1: true
  actual:
    0: true
    1: true
# pass 0
# fail 1
node --test --test-reporter=tap tests/draft-launch.test.mjs
TAP version 13
# (node:43332) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub
ok 1 - L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub
  ---
  duration_ms: 26030.2349
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 26265.1481
~~~

## f1ebcc7 · Dựng và chạy lại toàn bộ

~~~text
>>> npx tsc --noEmit

exit 0
>>> npx vite build
vite v8.4.4 building client environment for production...
transforming...
✓ 2540 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                              0.60 kB │ gzip:   0.34 kB
dist/assets/antigravity-color-DgAQAdn3.svg                   7.63 kB │ gzip:   1.74 kB
dist/assets/inter-vietnamese-wght-normal-DhWuCktV.woff2     10.30 kB
dist/assets/inter-greek-ext-wght-normal-B3KD7d9_.woff2      11.33 kB
dist/assets/inter-cyrillic-wght-normal-2agz58b6.woff2       18.78 kB
dist/assets/inter-greek-wght-normal-Cya7PFu9.woff2          18.90 kB
dist/assets/inter-cyrillic-ext-wght-normal-msQlbvh4.woff2   25.98 kB
dist/assets/inter-latin-wght-normal-B-_oQOMI.woff2          48.36 kB
dist/assets/inter-latin-ext-wght-normal-D1UEuuI2.woff2      85.16 kB
dist/assets/index-e6tI4tib.css                              50.39 kB │ gzip:  11.83 kB
dist/assets/index-CXiXzsjI.js                              684.80 kB │ gzip: 217.22 kB

[plugin builtin:vite-reporter]
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/context.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/context.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

✓ built in 454ms

exit 0
>>> node enterprise/build.mjs

exit 0
>>> node --test --test-concurrency=4 tests/*.test.mjs
✔ R21 · local revocation counter independent of a replayed connector; old profiles locked (697.1532ms)
✔ R22 · authenticate listener before sending anything, including install identity (0.7724ms)
✔ R23 · a missing operation cannot start a Windows program (593.653ms)
✔ R24 · selecting the companion keeps raw destination separate from the room protocol (713.6154ms)
✔ R25 · native radios and tooltip-only descriptions are not allowed (3.9345ms)
✔ R26 · no privilege request by CLI, peers or generated responses (734.7237ms)
✔ R21 · missing counter may never be reused as initial version (750.7982ms)
✔ R21 · invalid counter may not start a fresh sequence without a profile (654.439ms)
✔ R23 · missing scope is denied (0.5078ms)
✔ R25 · rights survive restart for both mirror and machine projects (2.8184ms)
✔ R24 · hosted preflight and retry must not bypass destination (1.1552ms)
✔ Unicode tags, reserved handles, exact profile assignments and automatic delegation (8.0778ms)
✔ Account settings stay scoped to user and project, name is global and no credential is published (208.5566ms)
✔ Quota snapshot includes all enabled profiles, caps background calls and separates model limits (19.7702ms)
✔ owner bootstrap, one-time invitations, member key recovery, isolation and immediate revocation (2982.3097ms)
✔ expired, cancelled and wrong tickets rejected, challenge replay and throttling (847.4335ms)
✔ web gate validates browser & origin, invalidates sessions, requires login after restart (1411.6277ms)
✔ B4 · interrupted, duplicate and forged parts, scope, reservation, delete (258.8457ms)
✔ B4 · 10 files, 50 MB, 500 MB reserved separately, wrong full hash and secrets (327.6093ms)
✔ B4 · local room stores references only, duplicate send runs once, erasure cascades (1319.4726ms)
✔ R44 · 50 MB in ten files fits web request rate and worker ships (23.8843ms)
✔ R46 · vault and Windows names blocked; unverified parts stay off disk (52.2057ms)
✔ R47 · rolled-back message releases the reservation for a different retry (83.7082ms)
✔ R48 · retry a lost response once, clean up on permanent network loss (252.706ms)
✔ R45 · Windows upload reaches VPS room when selected (794.6079ms)
✔ R47 · concurrent bind to two messages never frees a stored attachment (77.9089ms)
✔ R48 · plan on another machine explicitly says it lacks attached data (1.9338ms)
✔ R49 · reject final part after lost upload state (38.6975ms)
✔ R51 · link synchronized files without reading their encrypted text (80.646ms)
✔ R52 · concurrent conversions are bounded before reading documents (126.7165ms)
✔ R45 · Windows hosted files reserve only server space, with request headroom (657.3032ms)
✔ R53 · resolve on the VPS reserves the conversation, next turn can recall it (711.7479ms)
✔ N15 · rejecting a final part preserves the first error and removes the upload (42.253ms)
✔ N15 · a failed resolution cannot reserve even the first complete file (86.7333ms)
✔ N15 · Windows to VPS releases the reservation before a new conversation retries (708.9069ms)
✔ N15 · a rejected 50 MB batch releases all files, stale rollback cannot undo a retry (148.8091ms)
✔ Windows inline text retains name and content checks before being added to chat (768.6501ms)
✔ R171 · program code and project settings may be sent by themselves, as in 5f450c8 (1.3932ms)
✔ Codex callback is single-use, private and bound to one actor, session and pending CLI (111.0249ms)
✔ revocation between code exchange and commit prevents a saved profile (456.5077ms)
✔ never relay redirect secrets or send a callback off loopback (3.1897ms)
✔ B2 · local names, long paths, withheld material, links, snapshot and refresh (460.3321ms)
✔ B2 · same project on two machines has separate local and sync lists (1479.8108ms)
✔ R30 · code directories and project markers (0.5375ms)
✔ R31 · rebuild broken db, withhold collisions and very large files, reject change during open (81.3358ms)
✔ R32 R33 · simultaneous inventory requests and null sync hashes (852.6933ms)
✔ R33 · Windows exclusive file lock affects one file only (407.9731ms)
✔ R31 · damaged entries and changed encryption key rebuild from the source (62.5554ms)
✔ R29 R34 · exclusions first, next page uses the snapshot, cancel queue immediately (1042.4994ms)
✔ R33 · frontend and server agree on project filenames (0.746ms)
✔ R33 · 12,001 withheld entries before a readable file (185.8821ms)
✔ R29 R34 · missing page and a hidden secret after hundreds of exclusions (3051.5232ms)
✔ R31 · SQLite overflow page damage after index traversal repairs the snapshot (102.9822ms)
✔ R35 · no contradiction when only local files exist (0.4184ms)
✔ remaining quota uses provider units and excludes unreported limits (3.5821ms)
✔ usage totals use actual counts and never count Codex cache twice (0.495ms)
✔ installation denies arbitrary executables and switching during a turn (0.844ms)
✔ One thread takes every turn and counts each one by itself (74.251ms)
✔ What one turn runs on is not left to the next one (9.3102ms)
✔ Codex is told what it runs on, once until that changes (2.7263ms)
✔ Requests for more rights are declined, whatever they ask for (6.7663ms)
✔ What the provider reports decides what happens next (4.0264ms)
✔ Time that runs out brings what was written so far (209.5933ms)
✔ Remarks between two steps are no answer, and keys stay hidden from the page (155.652ms)
✔ What is left of the account comes with the answers (1.0742ms)
✔ Codex personal token never published, encrypted on disk, isolated and rotated without route changes (119.4646ms)
✔ Codex token verification cannot commit across sessions, during jobs, after deletion or twice (76.9639ms)
✔ Codex token rejects confused credential types, aliases and raw errors, redacts logs and file uploads (22.8785ms)
✔ revoked tokens do not trigger paid fallback or overwrite a replacement's status (76.3975ms)
✔ Web rechecks Finora session after verification and cancels pending save on logout (456.8695ms)
✔ allowlisted Windows snapshot (1.4654ms)
✔ rejects secrets, paths, chats, unknown keys and invalid status (1.3261ms)
✔ reject malformed timestamps or missing sources (0.1464ms)
✔ A simple question costs one turn and calls nobody (12.3966ms)
✔ The assigner picks a model per task and helpers work side by side (31.6316ms)
✔ Everybody the user names starts at once with the request, and the lead concludes (25.9359ms)
✔ Who comes after the others waits for their results (3528.684ms)
✔ Peers question each other directly and only the asker is answered (77.9478ms)
✔ Two people waiting for each other, or endless questions, still end inside the limit (326.2781ms)
✔ Helpers are capped, cannot call helpers, and nobody is called without a turn to answer (140.5803ms)
✔ A request the Hub cannot use is explained, and asked again only once (109.523ms)
✔ An account outside the room answers as a helper (47.1761ms)
✔ A short word to the asker is a note, and the real answer still arrives (62.3813ms)
✔ What stands beside a message reaches the one who waits, too (124.3152ms)
✔ An answer that comes after its asker had to go on is read by the lead (530.2339ms)
✔ A second question from the same person leaves the first task open (310.2379ms)
✔ What the lead says after its conclusion never takes its place (187.9701ms)
✔ The user can speak to the lead or a helper while they work, and the lead hears both (62.019ms)
✔ A message Codex could not take in time is kept for the next turn (47.2137ms)
✔ What the user says into a turn that breaks is still read (311.8655ms)
✔ A room that has ended opens no further program (114.0677ms)
✔ Whoever starts anew for each turn still knows whom it asked what (42.3785ms)
✔ The program of a helper ends with its answer, and its history opens it again (78.1759ms)
✔ One bad moment is cured once: waiting, a nudge or a new session (172.7339ms)
✔ An account that refuses a model keeps level and speed, and is remembered (77.3616ms)
✔ A helper moves to another free account once, never to a paid one (171.0817ms)
✔ Helpers that change their account wait until there is room with the new one (94.7088ms)
✔ A named person who could not answer is reported, unless they work again later (154.2848ms)
✔ When the lead cannot go on, somebody else concludes and says so (293.3466ms)
✔ What others found for somebody who had to stop goes to the one who waits (554.2897ms)
✔ A paid account answers in place of others only as the chosen backup, and only for quota (62.7206ms)
✔ When nobody can conclude, the finished parts still reach the user (47.6947ms)
✔ A part that went out as a message counts for who comes later, a new lead and the user (221.1228ms)
✔ The last turn always brings a conclusion (236.0304ms)
✔ Every request to the Hub is found and hidden, wherever it stands (3.3082ms)
✔ JSON somebody asked for stays in the answer (12.1386ms)
✔ Odd values in a request cost nobody the answer (93.473ms)
✔ An answer full of broken requests keeps the engine from nobody (95.3472ms)
✔ Several answers in one turn keep every text and request (1.12ms)
✔ The room ends with an edit plan the user can approve, corrected once when needed (91.9304ms)
✔ An edit waits for the others, comes only from the lead, and goes when the user objects (110.8546ms)
✔ A wish that comes while the plan is written is part of the plan, also with few turns left (220.323ms)
✔ A plan for thousands of files is refused at once, and nobody reads a list of all mistakes (138.7792ms)
✔ The lead may keep two things and name the conversation, a rule only on the user's word (78.4375ms)
✔ Names and words with separate accents count like the usual ones (94.1554ms)
✔ A secret in an answer never reaches the feed, the result or another AI (45.9831ms)
✔ The answer being written is shown whole, and never next to the finished one (47.7556ms)
✔ Stop ends every session at once and keeps what was written (47.0824ms)
✔ Without automatic choice nobody is offered a model (46.5095ms)
✔ Only known models and levels survive, and a pinned model stays (1.1433ms)
✔ A message to a member is delivered even when the lead is on the last turn (78.789ms)
✔ A message to somebody whose turn never comes is reported (14.9736ms)
✔ A process that ended between turns is replaced and told the history (1.9391ms)
✔ Repairing CLI helpers waits for an upgrade and never undoes it (28.298ms)
✔ Whoever answers while the lead still writes is read before the conclusion (247.7732ms)
✔ C5 · two tabs race, omit invalidates both checks and review (989.3582ms)
✔ C5 · repair cannot change prior tests; extra confirmation including package (944.8982ms)
✔ C5 · two simulated hosts compete on the same snapshot (1143.0014ms)
✔ R65 · prevent empty or self review, confirm tooling and test changes (492.0215ms)
✔ R66 · discard after failure releases lease (410.3975ms)
✔ R66 · omit last then continue includes next edit (752.0353ms)
✔ R69 · reject before start or omit a whole move (600.4549ms)
▶ N12 · dispatch through the Windows launcher to each managed executable
  ✔ codex (783.7239ms)
  ✔ antigravity (739.8593ms)
  ✔ claudecode (645.6434ms)
✔ N12 · dispatch through the Windows launcher to each managed executable (3584.1073ms)
✔ R172 · Antigravity gets a small project in its first question, also with a .gitignore and a picture (1267.2107ms)
✔ a message on the PC is answered there, with the memory of the account, and the laptop has it all (1722.6925ms)
✔ Codex opens its session in the copy of the project, and only reads there (1604.536ms)
(node:28400) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (7695.8121ms)
✔ a file that somebody changes meanwhile, or that the AIs may not see, is never replaced (3430.8081ms)
✔ a program that broke off, a place that changed and a PC without its folder are told in words (1887.0678ms)
✔ three accounts of Codex sign in through the browser of the PC, each with a home of its own (6581.1172ms)
✔ the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in (4436.9522ms)
✔ every further Antigravity keeps its Google account in its own home, or is not taken at all (6351.459ms)
✔ a program gets a home of its own and ends with all it started (804.2539ms)
✔ the tests of a draft stay in their own folder (346.1086ms)
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (9414.187ms)
✔ direct SSH verifies both independent pins before authentication and rejects changed metadata (112.0224ms)
✔ explicit owner bootstrap and isolated vault over real Windows OpenSSH, no admin secret saved (1162.3725ms)
✔ direct primary pairing rejects wrong password and expired grant, syncs same key, binds once, revokes (2531.9188ms)
✔ lost response after SSH grant removes own key and pending invitation, keeps owner (709.3102ms)
✔ recovery binds the host and ciphertext, rejects stale updates, replaces and removes only after verification (13828.8902ms)
✔ password recovery via OpenSSH uses the owner ledger, automatically syncs both ways and can be revoked (18618.7535ms)
✔ laptop to primary via real OpenSSH: two ten-character passwords, source revoke, replay, two-way sync (8425.0657ms)
✔ B3 · workbook order, shared strings, slide, document page break and CSV (433.4218ms)
✔ B3 · compressed streams across twenty text pages (96.7706ms)
✔ B3 · reject forged extensions, corrupt, encrypted, macro, expansion, secrets and cancellation (604.2958ms)
✔ B3 · only a fake vision adapter accepts a verified image envelope (203.5443ms)
✔ B3 · extract a named document in a local room, no modification (1051.843ms)
✔ R36 · mixed documents, NFC and explicit page selection on long text (1853.6664ms)
✔ R37 R39 · reject disguised structures, XML expansion and locked files with reasons (511.5904ms)
✔ R37 · correctly ordered UTF-16 page content and empty cover (76.9649ms)
✔ R38 · fake image transport strips descriptive metadata (71.6732ms)
✔ R39 · a real high-ratio deflate stream is refused before expansion (124.8398ms)
✔ R39 · GIF image descriptor and trailer (52.9841ms)
✔ R37 · active content and compound filters stay out (241.7469ms)
✔ R41 · two blank pages, absolute slide target and presentation order (158.8758ms)
✔ R42 · byte arrays are accepted by the fake adapter (91.4347ms)
✔ R37 R43 · embedded file denied, unrelated picture filter accepted (163.8433ms)
✔ N14 · a PDF printed by Edge has readable text or an accurate format warning (2366.2218ms)
▶ N14 · print settings and chart data do not replace Office text
  ✔ giá.xlsx (168.2549ms)
  ✔ quán.docx (115.9982ms)
  ✔ bài.pptx (107.8664ms)
✔ N14 · print settings and chart data do not replace Office text (394.5191ms)
(node:29284) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub (31135.4917ms)
✔ L2 · regions stay local and stale plans, hidden and ambiguous roots fail (23.9712ms)
✔ L2 · no file or secret outside approved text, no implicit test or package edits (19.2702ms)
✔ L2 · reject change 501 and independently reject saving a draft over 500 (25.8522ms)
✔ L2 · reject deleted originals and a concurrent change during save (2.0237ms)
✔ L3 · arbitrary commands stay locked independent of requested level, tool name or RPC parameters (6.9762ms)
(node:27136) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ A broken reply of a writer or a reviewer keeps the engine from nobody (133.0388ms)
✔ A broken reply is explained, but never with a part of a key (1.206ms)
✔ A .js file may hold JSX where the project already writes it that way (60.8701ms)
✔ A test that breaks among many old failures still comes with its reason (437.3415ms)
✔ A run that was cut off never counts as one in which nothing broke (1.1358ms)
✔ One test that fails inside groups is one failure, and only tests are missed (689.5992ms)
✔ A new test file has to hold a test, unless the project tests with plain scripts (729.596ms)
✔ a key that is refused, and a maker that does not answer, are told apart (14.154ms)
✔ Reading runs share a project, up to three per person and four on the VPS (392.1038ms)
✔ An edit has the project for itself, reading goes on beside it (189.8989ms)
✔ A page that waits hears of a change at once, and of nothing in time (490.098ms)
(node:23300) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Results are found again by their id, per conversation and after a restart (536.3494ms)
✔ A run that was cut by a restart says so, and names the draft it left (173.5685ms)
✔ Leftover work folders go when the service starts, accounts and data stay (22.4878ms)
✔ Every file the AIs cannot see is named, with the reason (110.3339ms)
✔ Two files whose names differ only in capitals never part ways (168.4728ms)
✔ An account is guarded only while it works itself (165.5211ms)
✔ An account that got a new name after the plan is guarded as well (135.863ms)
✔ A new main account keeps the backup the owner chose (96.2277ms)
✔ The people picker says who can work and how much is left (35.2184ms)
✔ A login that expired is shown on its card, and the same card signs in again (604.6998ms)
✔ Late news about an old login never touches the new one (37.4297ms)
✔ Files change only through an approved plan (67.7942ms)
✔ invitation activated once, MFA replay, roles, encrypted versions, isolation, revocation (9248.2836ms)
✔ a remembered device reopens while it is used and ends after 30 idle days, sign-out, revocation or a new password (8155.4174ms)
✔ the password is given again in place, with a code when two-step is on (10147.3237ms)
✔ one answer can go to thousands of suggestions, other operations stay small (101.1947ms)
✔ public boundary requires exact host, origin and JSON and excludes Windows APIs (697.2547ms)
✔ browser adapter gemini · explicit opt-in, dedup and stop on navigation (12.7597ms)
✔ browser adapter openai · explicit opt-in, dedup and stop on navigation (3.6533ms)
✔ browser adapter claude · explicit opt-in, dedup and stop on navigation (3.4164ms)
✔ site-wide opt-in reattaches after SPA navigation without replaying stale DOM (17.5494ms)
✔ a loaded-anew extension watches again where the owner had chosen it, and nowhere else (51.4586ms)
✔ a draft that goes on works and ends in its own request, not in the newest one (76.9559ms)
✔ a message to the AIs at work and its file belong to the request they work on (0.7681ms)
✔ an old draft can go on twice, be dropped, or its plan be approved late (0.9817ms)
✔ rows of older versions and of runs on a PC stay with the message above them (0.4487ms)
✔ the names of new tasks and the sentence after them are kept apart (8.1268ms)
✔ an answer from another app is headed by that app (4.1265ms)
✔ a long list shows its first part, and the open conversation all the same (22.0804ms)
✔ the line at the bottom tells a lost connection apart from what the owner can change (0.7642ms)
✔ the state of the sync comes before the name, and only PCs with files in sync count (0.4166ms)
✔ a name typed as it is written, or without its marks, calls that AI and no other (3.1577ms)
✔ the list after @ finds names without marks and by the name of the program (0.7356ms)
✔ choosing another AI at work replaces the name and keeps the text (0.5543ms)
✔ a table saved by Excel or an old program is read, a picture is not (0.8754ms)
✔ a time that is not of today names its day (1.9243ms)
✔ a request sent again stands there once, with its newest try (2.0577ms)
✔ a run that nobody could take says what to do, and only at the newest request (8.1961ms)
✔ a plan the owner refused, a dropped draft and an edit without changes end in their own words (1.7558ms)
✔ files outside the plan lead to a new plan, not back to the same draft (2.5523ms)
✔ who did not answer is named above a plan that waits (1.1034ms)
✔ what another app asks for is a request of its own (0.9756ms)
✔ the bookmark shows what is kept, and a note that is gone is not named any more (8.264ms)
✔ model, time and tokens wait behind a button, unless another model answered (7.6161ms)
✔ the details say where the time of an answer went (4.2961ms)
✔ a long note shows its first lines without the signs of Markdown (0.3579ms)
✔ the one who waits names the others as the same block shows them (1.054ms)
✔ the AIs at work say who writes, and how many turns are left when it gets close (4.7956ms)
✔ a file is shown only when its text makes the same file again (0.333ms)
✔ a name that stands in the text is not said again below it (0.71ms)
✔ Project files · real keys and passwords stay out (7.1183ms)
✔ Project files · ordinary source code goes in (1.4809ms)
✔ Project files · names that belong to code pass, places for keys do not (1.4673ms)
✔ Project files · everything left out is named with its reason (25.8415ms)
✔ Project files · many pictures never hide a file that somebody has to know of (251.4976ms)
✔ Project files · nothing outside the folder gets in, and each text is read once (13.8255ms)
✔ Project files · a project stored under older rules stays whole, the AIs get the rest (5.176ms)
✔ Project files · an undo that failed halfway is done by the next press (1.134ms)
✔ a PC connects after a failed try, and one wrong refusal does not end it (13528.2488ms)
✔ a new package unpacked over the old one takes over, the same one only shows the page (10774.0835ms)
✔ a folder with a picture stays in sync, and the AIs hear its name (718.4777ms)
✔ what a page leaves out of an upload reaches the AIs as well (866.7115ms)
✔ a file saved while the AIs edit waits and goes up afterwards (983.5658ms)
✔ one lost answer of the AI service is not a refusal (1015.2955ms)
✔ a message on its way to another machine is taken back from the page (1024.3744ms)
✔ a full storage still lets a PC delete, and tells it what helps (2168.6937ms)
✔ signing out ends the session that waited for the next message, and nothing waits for that (6356.6748ms)
✔ an update waits for no run, and the next service writes its end, once (1554.5437ms)
✔ a PC started a run and went away: the web takes it over, and an update in between loses nothing (2049.9258ms)
✔ an update waits for the moments in which something would be lost or done twice (4119.9244ms)
✔ an update does not wait for an AI service that is gone, and the message says so (1456.8682ms)
✔ a PC that waits for news holds up no update, and asks the next service (1282.6504ms)
✔ the guide names only what is on the screens (191.5491ms)
✔ each topic says something, once, and leads to a section that exists (2.2292ms)
✔ two Windows profiles run real Node Test in both directions only after approval at each end (14253.4933ms)
✔ lost publish, lost poll and redelivery after receiver restart never dispatch a second time (2117.1145ms)
✔ revocation stops pending write approval, survives offline and prevents stale folder grants (1410.1939ms)
✔ withdrawal during sync prevents dispatch, completed replies do not consume pending slots (348.405ms)
✔ a message for another machine keeps its id, goes once and can be taken back before it starts (2143.3363ms)
✔ a machine asks the program it has when nobody was named, and only the named one otherwise (2063.9021ms)
✔ a message that was taken back never runs, and one that began is never called taken back (4903.7832ms)
✔ without a network nothing is called taken back, and a later try asks the machine (4774.6118ms)
✔ the service restarts and forgets a message that began, so the machine is asked (2131.9ms)
✔ taken back too late, a new conversation is stopped on the other machine (2183.4725ms)
✔ a message the other machine refused can be sent again (2159.574ms)
✔ a program from before this version keeps its refusal, so the message gets another name (2099.8263ms)
✔ auto push is restricted to selected files and stale downloads cannot write after unbind (581.2113ms)
✔ lost VPS start reply never resends, a restarted connector discovers the result from history (441.5163ms)
✔ a disconnected sender can recover the VPS sequence after engine restart, scoped to owner and project (363.7611ms)
✔ R56 C6 · 60 edits verified byte for byte locally and on peer, single use (30045.3654ms)
✔ C6 · move a folder, case only, undo on both devices (33887.8406ms)
✔ C6 · deletion limit, concurrent change, locked target and quota (4853.735ms)
✔ C6 · 20 encrypted checkpoints and stale undo (16526.6259ms)
✔ C6 · name swap, new draft after review and modified peer block replay (1159.6566ms)
✔ R61 · undo twice steps back twice (1960.9476ms)
✔ R61 · partial write fails at fifth file (2451.6384ms)
✔ R62 · local-only csv cannot enter a synchronized pair (193.6494ms)
✔ R63 · public ticket cannot grant permission (209.7212ms)
✔ R64 · recovery cannot release a running transaction, earlier drift unrelated to undo (2116.3981ms)
✔ R63 · duplicate content is not evidence of a rename (0.3222ms)
✔ ARM workspaces and AI profiles scoped by user and project, no keys returned, stale upload fails (111.8814ms)
✔ quota failover is user-selected, excludes pooled subscriptions and does not retry unrelated errors (1.6494ms)
✔ restricted file sync rejects secrets, escaping, links, stale writes and preserves originals (36.7488ms)
✔ paired Windows device gets the same vault and owner scope with a separate non-admin credential (1071.5027ms)
✔ remote device handoff is private, project-scoped and publishes the chat before acknowledging (926.3403ms)
✔ a comparison names the files it leaves out, and why (202.5535ms)
✔ team note only readable by sender and named recipient (49.8933ms)
✔ local consent, split bytes, restart, redaction, pause and dedup with hook (230.2437ms)
✔ new mode starts at last byte and never backfills a baseline export (132.3486ms)
✔ Claude top-level and Antigravity full transcript only, no metadata, system, tool or reasoning (121.4419ms)
✔ large journal with oversized tool row, archive move and erased task (509.5479ms)
✔ topic path survives updates, cross-project retrieval requires approval and sharing and can be revoked (126.9559ms)
✔ browser imports are gated by source and project, pause takes effect immediately (129.3278ms)
✔ browser text reconciles with exports while preserving repeated replies (53.6398ms)
✔ a kept device outlives 12 hours and stays while it is used (5672.912ms)
✔ connecting a machine needs its own Hub, one use and the owner (1408.4439ms)
✔ the list of sessions names every machine (821.2944ms)
✔ a kept device ends at once when revoked, signed out or after a new password (412.1262ms)
✔ the session on disk is encrypted by Windows, and the start-up entry outlives it (5961.7056ms)
✔ real key formats are hidden wherever they stand (5.1298ms)
✔ values next to a telling name are hidden, the name stays (3.9399ms)
✔ no password that a person or a program makes up stays readable (37.3345ms)
✔ code and sentences about passwords stay as they are (3.9059ms)
✔ a text made to be slow is still read quickly (478.5942ms)
✔ the small pages use the colours and sizes of the Hub (3.9556ms)
✔ the page after the sign-in with ChatGPT has them too (37.9243ms)
✔ they only use values that exist, and follow the choice made in the Hub (3.587ms)
✔ the owner's own words are kept at once, everything else waits for him (121.7214ms)
✔ one operation writes, changes, removes and brings back a memory, also after a restart (128.4214ms)
✔ what was taken out stays at hand and comes back as it was (224.8264ms)
✔ a note that was written again meanwhile does not come back as a second one (88.9196ms)
✔ a deleted conversation keeps what was remembered in it, once (111.5167ms)
✔ what an AI wants to keep must be new, and is a rule only when the owner set one (90.1359ms)
✔ a room is told all rules, what fits, other conversations, and this one from the end (215.3937ms)
✔ a long question brings what it is about, not every talk with the same usual words (85.6973ms)
✔ a conversation moves up for what was said, and is called what the owner calls it (96.8903ms)
✔ search finds the place, not the start, and leaves hidden projects out (102.9705ms)
✔ a project is hidden, shown again, and exists once (82.1471ms)
✔ an export that comes again under another account name brings nothing twice (97.5443ms)
✔ the search by meaning comes back after a failure (86.2212ms)
✔ a plain wish is kept in the owner's words, and nothing else becomes a rule (28.6613ms)
✔ words of somebody else wait for the owner, and let no AI set a rule (99.8516ms)
✔ what is to be avoided says so, wherever it is shown (133.1843ms)
✔ a changed fact is kept, and the AIs know which one is newer (154.0408ms)
✔ a memory differs by an accent, a minus or a percent sign, not by capitals or a full stop (103.0554ms)
✔ the same old suggestion from several conversations is kept once (75.4136ms)
✔ a changed memory reaches the released version, in rows it understands (124.9869ms)
✔ a heading in an old answer or a memory is no rule for a helper (95.2184ms)
✔ search finds what stands there, while it is typed and without accents, the best first (131.1284ms)
✔ the search by meaning knows a memory by its words of now (83.4716ms)
✔ merge preview, encrypted backups, references, conflicts, deletion, deduplication and privacy (413.6356ms)
✔ merge rejects stale previews, expiry, logout, queued laptop edits and failed local writes (358.1339ms)
✔ post-commit network loss recovers by encrypted id after restart without duplicate delivery (335.519ms)
✔ merge counts repeated import occurrences and matches only the same thread, project and alias (0.8427ms)
✔ merge keeps edited memories and decisions, and a plan from there cannot be approved here (1.1581ms)
✔ a memory changed on one side arrives changed, one changed on both sides stays in both wordings (528.9871ms)
✔ a concurrent VPS deletion wins over a merge without permanently blocking the queue (434.5589ms)
✔ the page hears by a fixed value which data the switch opens (306.9055ms)
✔ nothing the Windows program says calls the data a kho (65.5263ms)
✔ only one preview runs at a time; invalidated session cannot resume a merge (341.6206ms)
✔ Sync writes only when one side changed (2.0156ms)
✔ PC and laptop exchange edits both ways through the VPS (396.5698ms)
✔ Edits on both machines never overwrite each other (297.4675ms)
✔ An older copy stays on offer after many newer ones (263.8548ms)
✔ First use never guesses between two different files (91.0626ms)
✔ What was saved a moment before a message reaches the AIs, and an old state waits for nothing (415.1146ms)
✔ Deleting a file asks first and never deletes from a disk (211.187ms)
✔ Lost connections and lost replies settle without a duplicate or a conflict (130.8438ms)
✔ New files, secrets, half-saved files and mass changes wait for consent (484.2518ms)
✔ A question about many files names the deletions first and counts all of them (1085.2254ms)
✔ An answer about many files is only for the list on the screen (762.0719ms)
✔ A folder with too many files to look at is not called equal (920.6027ms)
✔ Sync stops for a changed folder, a locked session and a local run (232.9054ms)
✔ Other devices see counts, never paths (3.6774ms)
✔ The list knows which release each machine runs, also after a restart (21.0412ms)
✔ Machines with wrong clocks keep the lease, the order and a way to reconcile (320.981ms)
✔ A VPS result survives a dropped connection, and a stop counts once the VPS has heard it (10099.7419ms)
✔ A choice waits its turn, and a changed list or a new run cancels it (278.9108ms)
✔ A late release cannot unlock a newer run (64.3898ms)
✔ Stopping right after the VPS saved reports the saved result (3049.9904ms)
✔ The personal server gets every file that server/ needs (48.7287ms)
✔ The website has a stand-in for everything it leaves out of the Hub (6.2739ms)
✔ The first set-up knows the website by the title it has (31.3462ms)
✔ An update of the website waits for the AIs only when their own program changes (13759.0668ms)
✔ encrypted pairing, wrong passphrase, independent replica, local and server clean restore (1380.3929ms)
✔ Who needs the work of the one before waits for it (93.2735ms)
✔ Who has a task of their own starts at once (45.0904ms)
✔ The words for work on what another one makes never run out, so whoever names no own task waits (10.4109ms)
✔ The same work for something else, or a thing of one's own, needs nobody (5.8218ms)
✔ A long message is read in no time (114.0362ms)
✔ R28 · preserve plain language on the way to the UI (4.949ms)
✔ A2 · every ceiling and flag fails closed for unverified tools (7.0294ms)
✔ A2 · password, second factor, single use, tamper, scope, replay and expiration (2.4221ms)
✔ A2 · fake Hub ignores foreign, modified and replayed wake messages (0.5563ms)
✔ A2 · no new draft writes, CLI tools or project scripts before isolation (5.945ms)
✔ N17 · one launch policy covers both Windows paths and the VPS (1.8542ms)
✔ L1 · a new version suffix is accepted, but only an explicit isolation echo counts (206.7316ms)
✔ N1 · unfiltered and filtered pairs with two synthetic canaries (123.7841ms)
✔ N2 · cmd read/write and independent Get-Content, bad controls give no verdict (89.9337ms)
✔ N3 · strict experimental API and named offline profile only (102.2107ms)
✔ N4 · updateRequired survives a server that hangs after EOF (2250.7511ms)
✔ N5 · stderr help, missing flags and RPC number without text (1148.8052ms)
✔ N6 · original invalid controls cannot claim isolation (9.6316ms)
✔ N7 · laptop by default, PC explicit (239.6458ms)
✔ R13 · skip TEMP and home for alternate probe, no false location (404.8778ms)
✔ R14 · keep access denied, crypto, timeout and successful decrypt on error (236.7988ms)
✔ R15 · exec labels stay on exec and real mode preserves missing flags (153.8242ms)
✔ R16 · exit after last RPC false (1189.5296ms)
✔ R16 · exit after last RPC true (1046.9903ms)
✔ R17 · bad raw pair, reject obsolete machine flag (309.7943ms)
✔ R18 · interrupted alternate preserves the leak already observed and cleans up (7.1558ms)
✔ both sandbox modes use the RPC and withhold an isolation verdict (125.7937ms)
✔ leaked canaries are visible, a reported write without a file is not proof (343.3471ms)
✔ not configured and update required never execute a command (187.2758ms)
✔ fake CLI · bad (98.1319ms)
✔ fake CLI · timeout (112.4199ms)
✔ fake CLI · missing (4.7476ms)
✔ fake CLI · old (106.7573ms)
✔ fake CLI · private (52.9692ms)
✔ fake CLI · refused (145.8157ms)
✔ fake account events never publish contents or mistake an empty answer for success (404.7458ms)
✔ real process transport with only a fake Node CLI, bad JSON and a hung program (11906.1249ms)
✔ the sample MCP only returns the nonce for the one known tool (1550.1381ms)
✔ R01 · a nonce in stderr survives a nonzero exit (146.7859ms)
✔ R02 · no controls when the sandbox is disabled (99.6926ms)
✔ R03 · distinguish launch failure from CLI exit 125 (1959.4345ms)
✔ R04 · no later discovery or launches after abort (27.0905ms)
✔ R05 · inspect agy flags without secrets, keep unknown distinct from unavailable (320.0172ms)
✔ R06 · event variants, a command marker and invalid Codex text (257.0096ms)
✔ R07 · concurrent probes, no shared case or path, no echoed CLI argument (413.8376ms)
✔ R07 · Windows job terminates an inherited grandchild on cancellation (1732.3684ms)
✔ R08 · approval RPC rejected and recorded, complete JSON-RPC envelope (2.1683ms)
✔ R09 · manual checks do not inherit a failed turn's error (306.384ms)
✔ R10 · inbox Windows PowerShell 5.1 handles Vietnamese TEMP without pwsh (1530.8503ms)
✔ R11 · nested SocketException, no network (425.9017ms)
✔ R12 · failed models call does not overwrite evidence from the turn (141.5644ms)
✔ C4 · five offline sample projects, clean baselines, old vs new failures (22.8764ms)
✔ C4 · monorepo, missing tools, occupied port and encrypted owner preferences (74.0831ms)
✔ C4 · fake installation denies redirects, hooks, offline and edited locks (2.9464ms)
✔ R89 · multiline simulated lockfiles, block fake tools reading bait or remote sources (0.7479ms)
✔ R90 R91 · stable skips and NFC JSON, draft discovery, hung fixture cancellation (3.3715ms)
✔ R91 R92 · uppercase name, duplicates, flaky and nested packages (62.678ms)
✔ R93 · removing a manifest cannot disable older checks (2.5861ms)
✔ R90 R91 · damaged preferences and private cancellation (69.9431ms)
✔ B1 · three unnamed deep files, two fake readers, paged results and forbidden paths (15563.4865ms)
✔ B1 · isolation status is never proof of S2 (0.3159ms)
✔ R70 · isolation modes and fake MCP tool requests (1.3081ms)
✔ R71 · short, folded and decomposed query survives unreadable and over-budget files (0.5241ms)
✔ R75 · NFD text and priority of specific terms (1.279ms)
✔ R76 · string id, notifications, scoped history status (0.3228ms)
✔ sealed recovery file uses 0600, detects conflicts, preserves old copy on failed replace, rejects symlinks (65.4011ms)
✔ C2 · fake approval, split secret filtered before every event, same-turn repair (68.1638ms)
✔ C2 · no input, network, DNS, escapes, forks or killing host, 100 MB (11.2218ms)
✔ C2 · 10 minute timeout, named servers, individual stop, shutdown (1.484ms)
✔ R78 R79 · controls, malformed events, canceled approval, bounded tail (28.9132ms)
✔ R77 R81 · fake repair loop in a physical C1 draft, shutdown and encrypted ledger (3092.3232ms)
✔ R82 R83 · Windows lines, formatting characters, explicit rejection and older databases (173.2709ms)
Windows ZIP bytes 622403
✔ the file to open says in Vietnamese what is missing, and starts the Hub from any folder (2785.5227ms)
✔ the older launcher finds its Hub from the top and from the folder ops (2389.622ms)
✔ the Windows package has one file to open, no secrets, and all that its programs load (10260.9315ms)
✔ explicit ordered assignments and single lead are separate; email never routes (10.6317ms)
✔ planner rejects invalid tools and write escalation, explicit approval required (6.5424ms)
✔ desktop consent gate, repeated samples, no ambiguous role or draft capture (123.6934ms)
✔ provider archive imports only recognized conversations, no files extracted, idempotent (226.5105ms)
﹣ real quantized E5 · multilingual search, approved-only memory and encrypted index cleanup (0.5263ms) # SKIP
✔ Engine room streams events, takes messages and leaves paid accounts out (70.788ms)
✔ Engine room refuses forged members, limits and rights, and stops cleanly (73.5336ms)
✔ Each account signs in with its own credential inside a room (60.8623ms)
✔ Without a name the Hub picks the lead in a fixed order and never a paid one (19.6885ms)
✔ The backup account answers only when quota ends the others in the middle of a run (189.806ms)
✔ Conversation, memories and a long file lie next to the project, and nothing hidden is silent (103.9331ms)
✔ An attached file is there for every helper, and once for those who cannot open the folder (271.8066ms)
✔ Only tests that can run on the VPS are named (6.6164ms)
✔ The Hub released before still gets its room, with its notes and its way to poll (98.3261ms)
✔ A secret in an answer never reaches a reply, the history or a file (102.1371ms)
✔ A model an account refused is left out for a day, its level stays (210.4458ms)
✔ The second try of Antigravity keeps a chosen model, and the page names the one that works (110.886ms)
✔ Antigravity is told to run no command, and finds the files of a small project in the message (405.3413ms)
✔ A follow-up goes on in the open session and holds only what is new (207.672ms)
✔ What no longer holds ends the open session or is told again, and what is new does not (946.9473ms)
✔ An open session never serves another conversation, person, login or state of the files (637.2439ms)
✔ A sign-out ends the idle session, not a room or a build at work (461.8423ms)
✔ A blocked person's room and build end at once, wherever they were started (223.3409ms)
✔ At most three sessions stay, each for ten minutes, and a stopped one never (490.8058ms)
✔ A kept session that no longer works is replaced without a word to the user (183.4883ms)
✔ What the user says to a program that then ends is in the question to the next one (65.4584ms)
✔ What Codex says about its limits is kept, and an empty account is not asked (113.1828ms)
✔ Only provider-specific model options can reach the runtime (3.3174ms)
✔ Web Hub runs a room of AIs, isolates users, syncs Windows and revokes sessions (6090.0908ms)
✔ A loaded workspace stays for hours, and with many people the longest idle one makes room (4665.336ms)
✔ one folder and one press keep every project equal on both machines (1923.4093ms)
✔ a folder named like a hidden project brings that project back, and no second one (4000.5419ms)
✔ deletions travel with a copy kept, and an emptied folder waits (3745.9584ms)
✔ a file that is saved while its deletion arrives is not lost (1341.0171ms)
✔ a Hub that dies while it deletes does not delete the file again when it is back (1458.623ms)
✔ a file and a folder of the same name change places on every machine (1606.4976ms)
✔ a lost folder or drive never deletes anything (1495.3061ms)
✔ only an empty or known folder is accepted, and own folders stay untouched (3325.072ms)
✔ a name keeps its upper and lower case on the VPS and on every machine, and the content arrives (1334.6933ms)
✔ a file that comes back has the name it had on the VPS (2008.322ms)
✔ off and on, stop and start, and a new pairing keep what is known (1568.711ms)
✔ a damaged settings file is set aside, and the Hub opens and asks for the folder (2023.1119ms)
✔ a project that could not be saved on this machine is tried again (1019.8378ms)
✔ choosing the same folder again repairs it, and nothing moves in a foreign one (928.5536ms)
✔ a large change shows its files and direction, and can be applied or taken back (2211.8296ms)
✔ the question about an emptied folder stays open until it is answered (1425.0805ms)
✔ a run on the VPS is waiting, a read-only file names itself, and the others go on (1566.5044ms)
✔ the button says done only when it is done (2865.0513ms)
✔ a newer text that may not leave this PC is no equal file, and the AIs hear of it (1394.4608ms)
✔ a file with a problem is named before many pictures (1809.2827ms)
✔ too many requests in one minute are not told as a lost connection (1125.3211ms)
✔ what stays out is listed with its reason, and a lost project can leave this machine (1571.7035ms)
✔ names the VPS did not take are no failed sync, and follow later (1157.5318ms)
✔ machines stay in the list after a restart, tell their trouble and can be removed (1811.6925ms)
✔ one account counts once, by its key or by its name (3.7434ms)
✔ the VPS, the PC and the laptop name what the others have, and no sign-in leaves a machine (1450.4943ms)
✔ without a network or with an older VPS the accounts of the PC work as ever (971.9617ms)
✔ an approval on a machine that lags behind finds the plan answered already (1902.6983ms)
✔ “Không làm” and “Bỏ bản nháp” do not deny what another machine does or has saved (3081.6056ms)
✔ a Hub that closed right after storing a message says so when it opens again (872.3825ms)
✔ a word into the run counts once, although the first reply was lost (908.9557ms)
✔ a word into the run survives a short gap in the network (3426.1647ms)
✔ “Không làm” between the last look and the lease still counts (437.009ms)
✔ “Dừng” on two machines at once leaves nothing to compare (2459.0373ms)
✔ a draft that was dropped meanwhile gets no buttons back (773.3623ms)
✔ a draft keeps its buttons when going on is refused late (1014.509ms)
✔ “Dừng” on another machine also stops what the VPS does not have yet (1295.7448ms)
✔ “Dừng” finds the run of a program from before this version (1285.1308ms)
✔ the PC went to sleep: the web Hub brings the answer, and nothing is told twice (2293.1527ms)
✔ a run the VPS does not know yet stays with the PC that went silent (1409.0477ms)
✔ what works on a PC is never ended by the web, however long that PC is silent (1298.1194ms)
✔ the list says truly who holds a conversation (1265.8858ms)
✔ words for what is wrong: no network, a file, an account that is signed out (530.136ms)
✔ the approval says who of those asked did not finish (698.4031ms)
(node:41932) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ what writers and reviewers know
  ✔ rules, the first request and the file that came with it (1226.7992ms)
  ✔ a word whose reply was lost reaches the real room once (282.3016ms)
✔ what writers and reviewers know (1227.2019ms)
✔ the test that was ticked runs, whoever is named (6626.5893ms)
✔ a test ordered on another machine asks on this one first (1020.1137ms)
✔ when nobody is named, only the programs of this PC are asked (5141.02ms)
✔ a planned edit asks first, then repairs what the test finds, as ticked (2234.8616ms)
(node:45560) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ a PC and the website share the work on the VPS
  ✔ the PC sends, the website approves, and the PC takes it back (3107.764ms)
  ✔ three runs of the PC count for the website too, and all of them stop (3448.1768ms)
✔ a PC and the website share the work on the VPS (7457.6476ms)
✔ a message is stored at once with its people, and the same id starts nothing again (233.4282ms)
✔ nobody named: the main account leads, goes on leading, and a paid one never joins unasked (1411.5936ms)
✔ live text and stage reach the page, a stop keeps what was written (680.9078ms)
✔ a word into the run arrives once, with its file, and says when it came too late (395.0047ms)
✔ a wish said into the run is kept once and shown under the answer (401.582ms)
✔ an approval survives a restart, and one press starts one build (988.2183ms)
✔ files changed since the plan: nothing starts, and a new message takes the plan with it (1045.3457ms)
✔ a declined plan can never be granted (468.1541ms)
✔ a plan that needs a paid account says so before the approval (720.5625ms)
✔ a draft that was not saved can go on, be read and be dropped (819.9102ms)
✔ a build that needs a file outside the plan names it for the page (723.2544ms)
✔ an edit that finds nothing to change is done, and says why (702.2484ms)
✔ one of the team failed: the result of the others counts, and the rest is named (210.6843ms)
✔ what the lead wants to keep is kept, and only the first message names the conversation (756.0473ms)
✔ a run with hundreds of steps and a lost connection still ends, started once (2250.2922ms)
✔ the web service restarted: the next one fetches the result and starts nothing (1084.9006ms)
✔ a message right after a restart meets the run that still goes on (469.0315ms)
✔ another device started it: this page stops it on the VPS, and its own Hub writes the end (1285.1563ms)
✔ three runs at once, one in each conversation (255.0998ms)
✔ a project changes its place while another one is busy, and a plan that waits stays on the VPS (781.8504ms)
(node:41964) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ with the real VPS
  ✔ two people agree on a plan, the approved edit is tested, reviewed, saved and taken back (2711.776ms)
  ✔ a late remark makes the lead conclude again (1804.1639ms)
  ✔ a stop in the middle of an answer keeps it (1911.1425ms)
  ✔ one of two runs out of quota, the other one concludes (1634.571ms)
  ✔ the web service restarts during an edit, and the next one tells the rest (2422.9828ms)
  ✔ it restarts itself during an edit, and its draft goes on (4060.1352ms)
✔ with the real VPS (4676.5472ms)
✔ a VPS from before this version still answers (1054.2123ms)
✔ Claude and Antigravity write their answer live, without the request to the Hub (1449.8373ms)
✔ A key in an answer is hidden from the page and stays in memory only (325.8506ms)
✔ A room keeps a half answer, a draft never does (45.0116ms)
CLI notice antigravity ended without an answer.
CLI notice antigravity ended without an answer. W: connection pool is empty, retry after timeout
✔ Every failure gets the class that says what helps (173.6803ms)
✔ Gemini answers as it writes, and a broken connection keeps what came (908.1289ms)
✔ A test run says which test failed where, and lists every test for a comparison (360.4594ms)
✔ A run that was cut off has no result, whatever its tests print (448.7738ms)
✔ Tests that wait for each other are all seen (472.2214ms)
✔ A test that leaves something open or never ends costs the others nothing (738.4739ms)
✔ N16 · Dockerfile suffixes never extend into a subfolder (5.1874ms)
✔ the page and the VPS agree on every file name (3.2422ms)
✔ the page learns whether a folder knows this Hub and when the last copy was made (38.2898ms)
✔ unsuitable files are named with the reason and never stop the others (64.0422ms)
✔ an upload tells what is new, what changes and what stays (14.4601ms)
✔ a downloaded project opens again with every name and letter (16.9531ms)
✔ an archive of a chat service is read with the limits of agent/archive.mjs (59.9796ms)
✔ what the page sends gives the same messages and ids as the whole export (8.2035ms)
✔ a large export goes in small parts and loses nothing (181.9618ms)
✔ copied pages, Markdown and plain lists are recognised (4.4198ms)
✔ Google's own export carries its answers as web text, the oldest first (0.9603ms)
✔ session files of the command line programs are read like on the PC (4.3473ms)
✔ an account tells what it can do now and what helps (14.0801ms)
✔ limits always say what is left (1.3358ms)
✔ a new account gets a free name that is not the name of an AI (0.3571ms)
✔ the main account and the backup on the screen are the ones the engine uses (34.9051ms)
✔ a talk in the project folder on the PC is read by the AIs opened on the laptop (1616.1449ms)
✔ a talk stays in the project it began in, and one that was under way stays where it was (1127.1232ms)
✔ it leaves with the folder, the project or the connection, and never takes what others wrote (1541.7928ms)
share EISDIR
✔ a file it cannot read, a drive that is away and a lost mark stop nothing and forget nothing (1363.4976ms)
✔ our part goes in and out of a file without changing one sign of the rest (0.5613ms)
✔ times are said the way people say them (15.9921ms)
✔ one sentence tells the state of this PC, the most urgent one first (2.1562ms)
✔ a large change is told as what it is, and where nothing has happened yet (1.2049ms)
✔ two versions of a text mark only the lines that differ (6.0432ms)
✔ a missing folder is one decision and hides what else waited there (0.1942ms)
✔ while the PC is offline, no project is told to be broken (0.2522ms)
✔ a project that is off or outside says so (0.104ms)
✔ another machine tells what is wrong there, also when it is off (0.5668ms)
✔ a machine with an old Hub is named, and nothing is said without knowing (0.3896ms)
✔ the button waits until every machine that is on has looked again (0.4683ms)
(node:46256) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Three parts are written side by side, compared with the untouched copy, reviewed and saved (1001.7618ms)
✔ The owner of a broken file repairs it with the exact failure, and thinks harder the second time (1767.837ms)
✔ Tests that stay red end the build with a kept draft and an untouched project (1745.8701ms)
✔ A test run that was killed counts nothing and saves nothing (1117.7318ms)
✔ Files are ended with their last test only after a run that was cut off (1308.7388ms)
✔ While an old test is broken a repair leaves old test files alone, and one that is gone is named (5317.8238ms)
✔ Tests may not be skipped, dropped or edited outside the plan (1583.918ms)
✔ What failed before is reported, not blamed, and may be repaired (1160.7505ms)
✔ Without tests a counter-review is enough, and the result says so (186.9843ms)
✔ One unusable reply is asked again with the exact problem, the others keep their work (942.0511ms)
✔ No change of a reply gets lost, however it is split (707.5998ms)
✔ Nobody writes a neighbour's file or one outside the plan (526.4585ms)
✔ Only a clear yes of a reviewer saves (1819.6077ms)
✔ An objection is told to every reviewer until it is settled, also when a draft goes on (3129.5101ms)
✔ Remarks that block nothing travel with the answer (511.3787ms)
✔ A stop saves nothing and keeps the draft (455.1786ms)
✔ A part that was still being written at a stop is written when the draft goes on (640.1035ms)
✔ A project that changed during the build is never overwritten (362.7202ms)
✔ A plan that was changed after the approval never starts (545.9305ms)
✔ The largest plan a lead may propose is one the engine accepts (473.4879ms)
✔ An account that ran out hands its work to another one, and a reviewer never checks its own (1625.8779ms)
✔ Trouble on the way is tried once more, a refused model falls back to the usual one (2053.3941ms)
✔ Antigravity gets the files, then the light model when it says nothing, then somebody else looks (850.9426ms)
✔ A few lines of notes are reviewed at a medium level, everything else as planned (1421.8028ms)
✔ A seat keeps its Codex session, and a refused model is not asked for again (2966.1402ms)
✔ Everybody knows what the project holds and hides, and who has no folder gets the files (221.6608ms)
✔ The words of the AI are read as written, and shown masked (172.1276ms)
✔ A message during the review is answered before anything is saved (373.9787ms)
✔ A message sent while the draft is being written pays for its own round (1906.6359ms)
✔ What the owner said during a build stays with its draft (1089.3037ms)
✔ A kept draft goes on after a restart, and a saved edit can be taken back (1169.9678ms)
✔ Drafts and saves are few, sealed and can be thrown away (1015.3337ms)
✔ Edit plan · a proposal becomes one concrete scope with an independent reviewer (16.9785ms)
✔ Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session (5.7397ms)
✔ Edit plan · one error lists everything to correct, by position and in plain words (4.9939ms)
✔ Edit plan · says before the approval when nothing can be tested (2.4407ms)
✔ Edit plan · a new test lacks what the tests of the project lack (3.6227ms)
✔ Edit plan · a plan for thousands of files is refused at once (21.6987ms)
✔ Edit plan · only what the code really imports can be missing (68.8912ms)
✔ Edit plan · an account with a new name keeps its seat under that name (0.9541ms)
✔ Edit plan · changes in scope, tests or package.json make it stale, other files do not (0.9368ms)
✔ Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks (7.3541ms)
✔ Icons survive input, old tags and multi-codepoint emoji without polluting tasks (0.9798ms)
✔ A PC plans with the same advice about models as a room on the VPS (0.7354ms)
✔ colours come from the theme only (14.82ms)
✔ every colour exists in both themes and every variable is defined (3.7412ms)
✔ no control of the browser shows through (7.1775ms)
✔ only a package signed with the key of the installed one is genuine (14.6774ms)
✔ it takes the new release when nobody works, and keeps what is not its own (528.5061ms)
update The new Hub did not take over
update 1
✔ a new Hub that does not come, does not load or is not signed leaves the old one as it was (1605.4143ms)
✔ a folder with the source, an older release and no network change nothing (37.8845ms)
✔ a line that breaks is tried again soon, then less often, and the owner sees why (516.547ms)
✔ an answer that falls silent in the middle is given up, a slow one is not (909.3717ms)
✔ somebody who begins to work at the last moment is not disturbed, and it comes a minute later (950.6896ms)
✔ a file that another program holds is no reason to give the release up (5641.0964ms)
✔ a new Hub that takes over and then breaks is replaced by the old one (4509.9146ms)
✔ R165 · dropped part on the website (454.8839ms)
✔ R165 · dropped part on Windows to VPS (1000.7766ms)
✔ a page gets everything once, then silence, then only the news (1446.7921ms)
✔ nothing internal travels, and a changed old row sends all rows (536.2127ms)
✔ removed memories travel only when the list of them changes (2859.0278ms)
✔ another project, a conversation of another project, a deleted one (1345.4587ms)
✔ one page that looks through many conversations gets its news without a delay (574.7341ms)
✔ two pages at once, answers keep their distance, streaming text arrives (6705.0902ms)
✔ accounts and machines come from the VPS and wake the page when they change (2213.8015ms)
✔ what a PC still has to send goes back to zero on the page (1125.5428ms)
✔ a lock or a shutdown ends the waiting at once, without news (750.0722ms)
✔ R85 R87 · C1–C6 simulated turnover, clean checks, one removal, save and undo on two trees (2424.2732ms)
✔ R85 · resume by id after quota with handoff, no unused writers in receipt (1034.6448ms)
✔ R84 · do not expose account metadata to a provider (669.877ms)
✔ C3 · each ordered pair can write, review and save once on a sample (7446.9765ms)
✔ C3 · quota handoff on same working copy and independent review (1753.0421ms)
✔ C3 · single account, different session, severe findings and stale review (2262.4349ms)
✔ R84 R86 · avoid paid fallback, hidden control characters, same identity and canceled checks (762.7134ms)
✔ R85 R87 · reject stays actionable, re-review omission and keep audit (1501.2594ms)
✔ R88 · keep severity on card, suppress errors with secrets (567.6508ms)
✔ T02 lost ACK and restart after 37 events · exact 100 (1084.0023ms)
✔ T03 + T04 · two devices, different aliases, same checkpoint version (582.4863ms)
✔ every change in a Git folder gets another mark, and the Hub goes on meanwhile (9495.8568ms)
✔ T05 exit 0, denied, no tests or stale revision never verifies (0.8804ms)
✔ a program that is not on this PC is named, with the place to install it (4.0347ms)
✔ status text explains a CLI notice and never shows a raw step type (0.4333ms)
✔ T06 + T07 + T08 · isolated evidence and rejected knowledge (158.017ms)
✔ T09 restore stale encrypted backup and offline changes after deletion (327.6697ms)
✔ a conversation deleted on two machines at once leaves its memories once, and no empty conversation (269.5166ms)
✔ T10 first claim wins, stale lease requires explicit release (204.5077ms)
✔ Remote runs stay visible across devices, heartbeat cannot revive a stale lock (199.8351ms)
✔ T11 import branches, edits, missing files, duplicate text, multiple providers (115.4246ms)
✔ T12 · 20 curated Vietnamese queries with distractors and no diacritics (1.2504ms)
✔ authenticated encryption rejects wrong key and metadata mutation (88.4209ms)
✔ paused captures cannot block subsequent sessions (0.487ms)
✔ Cần tránh is proposed once and stays out of automatic memory until accepted (109.7906ms)
✔ replaying a deletion after a lost reply acknowledges the original sequence (100.9415ms)
✔ C1 · 60 physical edits, original kept, restart, active and old cleanup (4912.9554ms)
✔ C1 · merge isolated writers and block conflicts, stale source, over 500 (278.7878ms)
✔ C1 · reject links, permission changes, forbidden names, quota and altered baseline (155.5202ms)
✔ C1 · serialize on low space and recheck a delegated merge (637.9944ms)
✔ R54 · sequential overlap cannot overwrite another writer (165.1152ms)
✔ R54 · one writer case change and distinct merged folder (158.636ms)
✔ R55 R56 · source secrets excluded, CSV kept and readonly additions refused (159.3177ms)
✔ R57 · folded scope, directories, glob segments (0.6458ms)
✔ R58 · draft construction failure leaves neither temporary nor job (85.2138ms)
✔ R54 R58 R60 · stalled sequential writer survives restart and false merge (524.9859ms)
✔ R60 · case conflict and direct edits (205.9039ms)
✔ R55 · prune lease and actual size (144.6307ms)
ℹ tests 707
ℹ suites 2
ℹ pass 706
ℹ fail 0
ℹ cancelled 0
ℹ skipped 1
ℹ todo 0
ℹ duration_ms 205451.4381

exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
PASS · ZIP launches the Hub, writes and tests sixty files with a fake Codex, saves and undoes

exit 0
>>> node tests/draft-ui.mjs
(node:3972) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS · L4 real Windows approval, review, diff, save, undo, discard

exit 0
>>> node tests/finora-windows-ui.mjs upgrade
PASS · stay: back after a power cut without a page, taken over by a newer package, ended from the web, asked again
PASS · 5f450c8 → current · stay
PASS · update: a signed package from the website takes over by itself, the open page goes on
PASS · 5f450c8 → current · update
PASS · stay: back after a power cut without a page, taken over by a newer package, ended from the web, asked again
PASS · 2f42c62 → current · stay
PASS · update: a signed package from the website takes over by itself, the open page goes on
PASS · 2f42c62 → current · update

exit 0
>>> node tests/local.mjs
ok · door · 4.2 s
ok · owner · 16.7 s
PASS · browser · 17.3 s
warning: in the working copy of 'gia.mjs', LF will be replaced by CRLF the next time Git touches it
ok · swift · 4.4 s
warning: in the working copy of 'gia.mjs', LF will be replaced by CRLF the next time Git touches it
ok · work · 9.7 s
ok · talk · 14.6 s
ok · plans · 10.8 s
ok · apps · 9.6 s
ok · reads · 9.4 s
PASS · studio · 24.4 s
ok · file · 16.2 s
ok · copies · 18.2 s
ok · key · 20.2 s
ok · first · 6.1 s
ok · tools · 10.9 s
ok · sources · 9.1 s
PASS · library · 30.0 s
ok · room · 13.0 s
ok · settings 2 · 14.0 s
ok · settings 1 · 14.2 s
PASS · responsive · 14.7 s
ok · undo · 4.0 s
ok · pages · 10.9 s
ok · work · 11.7 s
ok · accounts · 20.1 s
ok · files · 39.9 s
PASS · hybrid-ui · 40.4 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · invite · 12.1 s
ok · guest · 12.6 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · work · 16.9 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · consent · 13.4 s
PASS · peers-ui · 26.4 s
PASS · first start on two machines, a full folder refused, a new folder is a project everywhere
PASS · one button carries edits, new files, deletions and hidden text files, and says when it is busy
PASS · personal Hub: files are chosen first, two versions, going back, new files
PASS · personal Hub: a deletion asks twice, off while offline, the other machine in the list
PASS · two versions, a choice for an older text refused, same name in another letter case asked and kept
PASS · thirty deletions wait on both machines, a lost folder and a moved one delete nothing
PASS · copies, one project off and on, offline, another folder and the end of the sync keep every file
PASS · the main button leads to the room, an AI is signed in on this PC only
(node:39528) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS · a plan approved on the PC changes the folder there and on the laptop
PASS · the laptop has the conversation, and names the PC that can undo it
PASS · one switch gives the shared memory to the AI programs, and takes it away again
PASS · a second Antigravity signs in beside the one Windows keeps
PASS · local inventory, both themes and widths
PASS · multi-file picker and removal by keyboard
PASS · merge of a laptop: wrong password, preview, cancel, a cut line, confirmed once, both versions and encrypted copies kept
PASS · data of a laptop: refused until the other side is complete, the draft and the session kept, asked before it closes

exit 0
>>> node tests/web-layout.mjs
PASS portal · 13 screens, 104 looks, 22 controls pressed · 35.9 s
PASS server · 6 screens, 40 looks, 28 controls pressed · 18.8 s
PASS security · 23 screens, 184 looks, 69 controls pressed · 70.6 s
PASS sync · 23 screens, 180 looks, 52 controls pressed · 55.6 s
PASS ask · 12 screens, 96 looks, 41 controls pressed · 41.3 s
PASS elsewhere · 21 screens, 168 looks, 58 controls pressed · 59.4 s
PASS write · 23 screens, 184 looks, 65 controls pressed · 65.0 s
PASS accounts · 23 screens, 184 looks, 82 controls pressed · 72.0 s
PASS trouble · 27 screens, 216 looks, 92 controls pressed · 70.0 s
PASS chatgpt · 15 screens, 120 looks, 50 controls pressed · 54.2 s
PASS google · 14 screens, 112 looks, 50 controls pressed · 52.3 s
PASS projects · 21 screens, 168 looks, 67 controls pressed · 65.5 s
  settings files > Chọn thư mục src: axe color-contrast .danger > span (1440 light)
FAIL files · 20 screens, 160 looks, 69 controls pressed · 68.1 s
PASS room · 23 screens, 184 looks, 73 controls pressed · 63.2 s
PASS rail · 18 screens, 142 looks, 70 controls pressed · 73.1 s
PASS notes · 10 screens, 80 looks, 33 controls pressed · 46.0 s

exit 1
>>> node tests/finora-windows-ui.mjs connect
PASS · connect: a full folder refused, one yes on the web, one folder, a new project, typing wins, a damaged package named

exit 0
>>> node tests/finora-windows-ui.mjs update
PASS · update: a signed package from the website takes over by itself, the open page goes on

exit 0
>>> node tests/finora-windows-ui.mjs stay
PASS · stay: back after a power cut without a page, taken over by a newer package, ended from the web, asked again

exit 0
>>> node tests/destination-ui.mjs
ok · tabs · 1.4 s
PASS · destination-ui · 1.7 s

exit 0
>>> node tests/account-ui.mjs
SKIP helper · this build has no Finora-Codex.exe
PASS helper · 5.1 s
PASS google · 7.4 s
PASS again · 9.7 s
PASS secrets · 13.4 s
PASS code · 14.9 s
PASS models · 14.9 s
PASS gaps · 16.1 s
PASS manage · 17.6 s

exit 0
>>> node tests/panes-ui.mjs
PASS small · 5.5 s
PASS wide · 5.7 s

exit 0
>>> node tests/crew-ui.mjs
(node:37572) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS spared · 8.0 s
PASS aside · 10.1 s
PASS swift · 11.1 s
FAIL talk
AssertionError [ERR_ASSERTION]: The input did not match the regular expression /Người dùng vừa nhắn riêng @Mây: nhớ tính cả chi phí/. Input:
[Đã lược nội dung hội thoại giả và ngăn xếp lỗi]

exit 1
>>> node tests/document-ui.mjs
PASS jpeg
PASS webp
PASS png

exit 0
>>> node tests/enterprise-ui.mjs
PASS theme before the first paint, after signing out and by the device
PASS a PC is let in once, by the person, and signed out again
SKIPPED signing in through the Windows program: this build has none
PASS tokens, the Windows program and one uploaded file
PASS activation, second step, password asked again, recovery
PASS invitations, sessions on two devices, a new password, closed and opened access

exit 0
>>> node tests/memory-ui.mjs
PASS Edge · nhập hội thoại
PASS Edge · ghi nhớ ở hai cửa sổ
PASS Edge · gợi ý và điều AI ghi nhớ

exit 0
>>> node tests/pages-ui.mjs
PASS small pages: connect, failed step, reload, ended, VPS folder, recovery, file, both themes, 3 widths, axe

exit 0
>>> node tests/popup-ui.mjs
PASS extension window: guidance, form, saving, stop, changed project and one conversation, light and dark

exit 0
>>> node tests/remember-ui.mjs
PASS reload, new tab, same place, words kept, only a sealed copy on the device
PASS locked after half an hour, back in the same place, nothing for the next person
PASS a new release is offered and taken without signing in, a restart is waited for
PASS no lock while AIs work, a question before unsent words are lost, a reload forgets
PASS ended from another device, signing out leaves nothing behind

exit 0
>>> node tests/theme-transition-ui.mjs
✔ N9 · the color sampled on both schemes is the final color (1207.9727ms)
✔ R19/R20 · matchMedia, replacement, restore on failure and a deadline (1596.9672ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2810.2486

exit 0
>>> node tests/decision-ui.mjs
PASS 1 files both themes, keyboard and axe
PASS 60 files both themes, keyboard and axe
PASS 500 files both themes, keyboard and axe

exit 0
Mock helper · file marker only, no binary or real sign-in
>>> node enterprise/build.mjs

exit 0
>>> node tests/account-ui.mjs
PASS again · 6.3 s
PASS google · 7.7 s
PASS helper · 7.9 s
PASS secrets · 9.6 s
PASS models · 10.4 s
PASS code · 12.1 s
PASS manage · 13.1 s
PASS gaps · 14.3 s

exit 0
>>> node tests/enterprise-ui.mjs
PASS theme before the first paint, after signing out and by the device
PASS a PC is let in once, by the person, and signed out again
PASS tokens, the Windows program and one uploaded file
PASS activation, second step, password asked again, recovery
PASS invitations, sessions on two devices, a new password, closed and opened access

exit 0
~~~

## L4 · Rê chuột trên nút Bỏ bản nháp trước và sau sửa

~~~text
node tests/draft-ui.mjs
AssertionError [ERR_ASSERTION]: light [["Fix any of the following:\n  Element has insufficient color contrast of 4.33 (foreground color: #b0281f, background color: #efc8c5, font size: 10.5pt (14px), font weight: normal). Expected contrast ratio of 4.5:1"]]
exit 1
node tests/draft-ui.mjs
(node:43668) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS · L4 real Windows approval, review, diff, save, undo, discard
~~~

## bacc4c3 · Kiểm tra lại cả hai lỗi giao diện và đóng gói

~~~text
>>> npx tsc --noEmit

exit 0
>>> npx vite build
vite v8.4.4 building client environment for production...
transforming...
✓ 2540 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                              0.60 kB │ gzip:   0.34 kB
dist/assets/antigravity-color-DgAQAdn3.svg                   7.63 kB │ gzip:   1.74 kB
dist/assets/inter-vietnamese-wght-normal-DhWuCktV.woff2     10.30 kB
dist/assets/inter-greek-ext-wght-normal-B3KD7d9_.woff2      11.33 kB
dist/assets/inter-cyrillic-wght-normal-2agz58b6.woff2       18.78 kB
dist/assets/inter-greek-wght-normal-Cya7PFu9.woff2          18.90 kB
dist/assets/inter-cyrillic-ext-wght-normal-msQlbvh4.woff2   25.98 kB
dist/assets/inter-latin-wght-normal-B-_oQOMI.woff2          48.36 kB
dist/assets/inter-latin-ext-wght-normal-D1UEuuI2.woff2      85.16 kB
dist/assets/index-UPMDVden.css                              50.39 kB │ gzip:  11.83 kB
dist/assets/index-Cc4nnZO4.js                              684.80 kB │ gzip: 217.22 kB

[plugin builtin:vite-reporter]
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/context.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/context.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

✓ built in 398ms

exit 0
>>> node enterprise/build.mjs

exit 0
>>> node tests/crew-ui.mjs talk
PASS talk · 7.3 s

exit 0
>>> node tests/crew-ui.mjs
(node:41592) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS spared · 8.2 s
PASS aside · 10.1 s
PASS swift · 12.0 s
PASS draft · 14.1 s
PASS files · 13.9 s
PASS helpers · 16.0 s
PASS talk · 17.2 s
PASS edit · 18.7 s
PASS away · 19.2 s
PASS memory · 20.4 s
PASS trouble · 24.0 s
PASS find · 25.0 s

exit 0
>>> node tests/crew-ui.mjs talk
PASS talk · 8.3 s

exit 0
>>> node tests/draft-ui.mjs
(node:2168) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS · L4 real Windows approval, review, diff, save, undo, discard

exit 0
>>> node tests/web-layout.mjs
PASS portal · 13 screens, 104 looks, 22 controls pressed · 36.8 s
PASS server · 6 screens, 40 looks, 28 controls pressed · 19.1 s
PASS security · 23 screens, 184 looks, 68 controls pressed · 73.4 s
PASS ask · 12 screens, 96 looks, 41 controls pressed · 42.5 s
PASS sync · 23 screens, 180 looks, 52 controls pressed · 55.9 s
PASS elsewhere · 21 screens, 168 looks, 58 controls pressed · 62.1 s
PASS write · 23 screens, 184 looks, 65 controls pressed · 66.7 s
PASS accounts · 23 screens, 184 looks, 82 controls pressed · 68.6 s
PASS trouble · 27 screens, 216 looks, 92 controls pressed · 72.4 s
PASS chatgpt · 15 screens, 120 looks, 50 controls pressed · 56.2 s
PASS google · 14 screens, 112 looks, 50 controls pressed · 60.4 s
PASS files · 20 screens, 160 looks, 69 controls pressed · 67.9 s
PASS projects · 21 screens, 168 looks, 67 controls pressed · 68.8 s
PASS rail · 18 screens, 142 looks, 70 controls pressed · 74.6 s
PASS room · 23 screens, 184 looks, 73 controls pressed · 64.7 s
PASS notes · 10 screens, 80 looks, 33 controls pressed · 44.9 s

exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
PASS · ZIP launches the Hub, writes and tests sixty files with a fake Codex, saves and undoes

exit 0
~~~

## L2 · Đóng Hub khi đang viết, chờ đúng dòng kết thúc sau khi mở lại

~~~text
node --test --test-reporter=tap tests/draft-launch.test.mjs
not ok 2 - L2 · closing the Hub during the first write keeps the draft for the next start
  error: 'Bản nháp đang chờ bạn duyệt phạm vi sửa.'
# fail 1
node --test --test-reporter=tap --test-name-pattern="closing the Hub" tests/draft-launch.test.mjs
TAP version 13
# (node:41236) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: L2 · closing the Hub during the first write keeps the draft for the next start
ok 1 - L2 · closing the Hub during the first write keeps the draft for the next start
  ---
  duration_ms: 7974.0682
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 8275.6347
~~~

## 5ecca2c · Dựng, kiểm thử Node và ZIP Windows có thêm bài đóng Hub

~~~text
>>> npx tsc --noEmit

exit 0
>>> npx vite build
vite v8.4.4 building client environment for production...
transforming...
✓ 2540 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                              0.60 kB │ gzip:   0.34 kB
dist/assets/antigravity-color-DgAQAdn3.svg                   7.63 kB │ gzip:   1.74 kB
dist/assets/inter-vietnamese-wght-normal-DhWuCktV.woff2     10.30 kB
dist/assets/inter-greek-ext-wght-normal-B3KD7d9_.woff2      11.33 kB
dist/assets/inter-cyrillic-wght-normal-2agz58b6.woff2       18.78 kB
dist/assets/inter-greek-wght-normal-Cya7PFu9.woff2          18.90 kB
dist/assets/inter-cyrillic-ext-wght-normal-msQlbvh4.woff2   25.98 kB
dist/assets/inter-latin-wght-normal-B-_oQOMI.woff2          48.36 kB
dist/assets/inter-latin-ext-wght-normal-D1UEuuI2.woff2      85.16 kB
dist/assets/index-UPMDVden.css                              50.39 kB │ gzip:  11.83 kB
dist/assets/index-Cc4nnZO4.js                              684.80 kB │ gzip: 217.22 kB

[plugin builtin:vite-reporter]
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/context.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/context.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

✓ built in 390ms

exit 0
>>> node enterprise/build.mjs

exit 0
>>> node --test --test-concurrency=4 tests/*.test.mjs
✔ R21 · local revocation counter independent of a replayed connector; old profiles locked (605.5532ms)
✔ R22 · authenticate listener before sending anything, including install identity (0.8906ms)
✔ R23 · a missing operation cannot start a Windows program (553.9311ms)
✔ R24 · selecting the companion keeps raw destination separate from the room protocol (580.9703ms)
✔ R25 · native radios and tooltip-only descriptions are not allowed (2.1096ms)
✔ R26 · no privilege request by CLI, peers or generated responses (567.4446ms)
✔ R21 · missing counter may never be reused as initial version (560.8881ms)
✔ R21 · invalid counter may not start a fresh sequence without a profile (543.1358ms)
✔ R23 · missing scope is denied (0.5888ms)
✔ R25 · rights survive restart for both mirror and machine projects (1.6908ms)
✔ R24 · hosted preflight and retry must not bypass destination (0.6922ms)
✔ Unicode tags, reserved handles, exact profile assignments and automatic delegation (9.568ms)
✔ Account settings stay scoped to user and project, name is global and no credential is published (167.5643ms)
✔ Quota snapshot includes all enabled profiles, caps background calls and separates model limits (16.1809ms)
✔ owner bootstrap, one-time invitations, member key recovery, isolation and immediate revocation (2691.642ms)
✔ expired, cancelled and wrong tickets rejected, challenge replay and throttling (702.8947ms)
✔ web gate validates browser & origin, invalidates sessions, requires login after restart (1201.4708ms)
✔ B4 · interrupted, duplicate and forged parts, scope, reservation, delete (223.5832ms)
✔ B4 · 10 files, 50 MB, 500 MB reserved separately, wrong full hash and secrets (246.1446ms)
✔ B4 · local room stores references only, duplicate send runs once, erasure cascades (1155.6975ms)
✔ R44 · 50 MB in ten files fits web request rate and worker ships (42.2837ms)
✔ R46 · vault and Windows names blocked; unverified parts stay off disk (45.5497ms)
✔ R47 · rolled-back message releases the reservation for a different retry (67.4877ms)
✔ R48 · retry a lost response once, clean up on permanent network loss (209.5218ms)
✔ R45 · Windows upload reaches VPS room when selected (594.4589ms)
✔ R47 · concurrent bind to two messages never frees a stored attachment (63.8531ms)
✔ R48 · plan on another machine explicitly says it lacks attached data (2.2449ms)
✔ R49 · reject final part after lost upload state (30.1903ms)
✔ R51 · link synchronized files without reading their encrypted text (49.2026ms)
✔ R52 · concurrent conversions are bounded before reading documents (83.3827ms)
✔ R45 · Windows hosted files reserve only server space, with request headroom (582.8434ms)
✔ R53 · resolve on the VPS reserves the conversation, next turn can recall it (575.5304ms)
✔ N15 · rejecting a final part preserves the first error and removes the upload (33.4583ms)
✔ N15 · a failed resolution cannot reserve even the first complete file (63.8408ms)
✔ N15 · Windows to VPS releases the reservation before a new conversation retries (610.2226ms)
✔ N15 · a rejected 50 MB batch releases all files, stale rollback cannot undo a retry (128.7134ms)
✔ Windows inline text retains name and content checks before being added to chat (572.8719ms)
✔ R171 · program code and project settings may be sent by themselves, as in 5f450c8 (0.7483ms)
✔ Codex callback is single-use, private and bound to one actor, session and pending CLI (65.0906ms)
✔ revocation between code exchange and commit prevents a saved profile (341.6916ms)
✔ never relay redirect secrets or send a callback off loopback (2.818ms)
✔ B2 · local names, long paths, withheld material, links, snapshot and refresh (354.3171ms)
✔ B2 · same project on two machines has separate local and sync lists (1062.6125ms)
✔ R30 · code directories and project markers (0.4915ms)
✔ R31 · rebuild broken db, withhold collisions and very large files, reject change during open (54.9166ms)
✔ R32 R33 · simultaneous inventory requests and null sync hashes (749.7874ms)
✔ R33 · Windows exclusive file lock affects one file only (634.4535ms)
✔ R31 · damaged entries and changed encryption key rebuild from the source (48.1843ms)
✔ R29 R34 · exclusions first, next page uses the snapshot, cancel queue immediately (946.6479ms)
✔ R33 · frontend and server agree on project filenames (0.8658ms)
✔ R33 · 12,001 withheld entries before a readable file (138.3616ms)
✔ R29 R34 · missing page and a hidden secret after hundreds of exclusions (1917.3686ms)
✔ R31 · SQLite overflow page damage after index traversal repairs the snapshot (90.0139ms)
✔ R35 · no contradiction when only local files exist (0.3753ms)
✔ remaining quota uses provider units and excludes unreported limits (1.5235ms)
✔ usage totals use actual counts and never count Codex cache twice (0.1696ms)
✔ installation denies arbitrary executables and switching during a turn (0.3123ms)
✔ One thread takes every turn and counts each one by itself (65.6219ms)
✔ What one turn runs on is not left to the next one (4.3468ms)
✔ Codex is told what it runs on, once until that changes (1.197ms)
✔ Requests for more rights are declined, whatever they ask for (7.3515ms)
✔ What the provider reports decides what happens next (2.0935ms)
✔ Time that runs out brings what was written so far (215.7147ms)
✔ Remarks between two steps are no answer, and keys stay hidden from the page (156.4139ms)
✔ What is left of the account comes with the answers (0.9795ms)
✔ Codex personal token never published, encrypted on disk, isolated and rotated without route changes (93.6914ms)
✔ Codex token verification cannot commit across sessions, during jobs, after deletion or twice (71.9416ms)
✔ Codex token rejects confused credential types, aliases and raw errors, redacts logs and file uploads (18.2366ms)
✔ revoked tokens do not trigger paid fallback or overwrite a replacement's status (54.2161ms)
✔ Web rechecks Finora session after verification and cancels pending save on logout (428.9764ms)
✔ allowlisted Windows snapshot (2.4548ms)
✔ rejects secrets, paths, chats, unknown keys and invalid status (1.8474ms)
✔ reject malformed timestamps or missing sources (0.2982ms)
✔ A simple question costs one turn and calls nobody (14.3583ms)
✔ The assigner picks a model per task and helpers work side by side (49.6377ms)
✔ Everybody the user names starts at once with the request, and the lead concludes (31.5839ms)
✔ Who comes after the others waits for their results (3573.4473ms)
✔ Peers question each other directly and only the asker is answered (77.1761ms)
✔ Two people waiting for each other, or endless questions, still end inside the limit (328.6951ms)
✔ Helpers are capped, cannot call helpers, and nobody is called without a turn to answer (140.9611ms)
✔ A request the Hub cannot use is explained, and asked again only once (107.9836ms)
✔ An account outside the room answers as a helper (46.9551ms)
✔ A short word to the asker is a note, and the real answer still arrives (77.5531ms)
✔ What stands beside a message reaches the one who waits, too (110.196ms)
✔ An answer that comes after its asker had to go on is read by the lead (533.7811ms)
✔ A second question from the same person leaves the first task open (295.4622ms)
✔ What the lead says after its conclusion never takes its place (187.8108ms)
✔ The user can speak to the lead or a helper while they work, and the lead hears both (62.5282ms)
✔ A message Codex could not take in time is kept for the next turn (46.3552ms)
✔ What the user says into a turn that breaks is still read (328.3367ms)
✔ A room that has ended opens no further program (129.1288ms)
✔ Whoever starts anew for each turn still knows whom it asked what (44.6683ms)
✔ The program of a helper ends with its answer, and its history opens it again (78.2835ms)
✔ One bad moment is cured once: waiting, a nudge or a new session (172.3322ms)
✔ An account that refuses a model keeps level and speed, and is remembered (78.1041ms)
✔ A helper moves to another free account once, never to a paid one (156.7343ms)
✔ Helpers that change their account wait until there is room with the new one (92.9353ms)
✔ A named person who could not answer is reported, unless they work again later (155.6353ms)
✔ When the lead cannot go on, somebody else concludes and says so (358.265ms)
✔ What others found for somebody who had to stop goes to the one who waits (529.8029ms)
✔ A paid account answers in place of others only as the chosen backup, and only for quota (62.535ms)
✔ When nobody can conclude, the finished parts still reach the user (47.3159ms)
✔ A part that went out as a message counts for who comes later, a new lead and the user (217.7133ms)
✔ The last turn always brings a conclusion (233.6725ms)
✔ Every request to the Hub is found and hidden, wherever it stands (1.5068ms)
✔ JSON somebody asked for stays in the answer (14.7227ms)
✔ Odd values in a request cost nobody the answer (77.8841ms)
✔ An answer full of broken requests keeps the engine from nobody (107.8797ms)
✔ Several answers in one turn keep every text and request (0.9741ms)
✔ The room ends with an edit plan the user can approve, corrected once when needed (94.3836ms)
✔ An edit waits for the others, comes only from the lead, and goes when the user objects (110.8872ms)
✔ A wish that comes while the plan is written is part of the plan, also with few turns left (217.9596ms)
✔ A plan for thousands of files is refused at once, and nobody reads a list of all mistakes (126.8879ms)
✔ The lead may keep two things and name the conversation, a rule only on the user's word (78.2027ms)
✔ Names and words with separate accents count like the usual ones (93.6548ms)
✔ A secret in an answer never reaches the feed, the result or another AI (46.4836ms)
✔ The answer being written is shown whole, and never next to the finished one (46.0673ms)
✔ Stop ends every session at once and keeps what was written (47.4081ms)
✔ Without automatic choice nobody is offered a model (46.8922ms)
✔ Only known models and levels survive, and a pinned model stays (0.5581ms)
✔ A message to a member is delivered even when the lead is on the last turn (75.9292ms)
✔ A message to somebody whose turn never comes is reported (15.6895ms)
✔ A process that ended between turns is replaced and told the history (0.7597ms)
✔ Repairing CLI helpers waits for an upgrade and never undoes it (20.9254ms)
✔ Whoever answers while the lead still writes is read before the conclusion (259.1438ms)
✔ C5 · two tabs race, omit invalidates both checks and review (514.1471ms)
✔ C5 · repair cannot change prior tests; extra confirmation including package (499.4468ms)
✔ C5 · two simulated hosts compete on the same snapshot (834.763ms)
✔ R65 · prevent empty or self review, confirm tooling and test changes (351.287ms)
✔ R66 · discard after failure releases lease (201.1373ms)
✔ R66 · omit last then continue includes next edit (363.9533ms)
✔ R69 · reject before start or omit a whole move (343.6049ms)
▶ N12 · dispatch through the Windows launcher to each managed executable
  ✔ codex (630.5973ms)
  ✔ antigravity (450.2896ms)
  ✔ claudecode (350.6602ms)
✔ N12 · dispatch through the Windows launcher to each managed executable (2338.829ms)
✔ R172 · Antigravity gets a small project in its first question, also with a .gitignore and a picture (1023.135ms)
✔ a message on the PC is answered there, with the memory of the account, and the laptop has it all (1234.0776ms)
✔ Codex opens its session in the copy of the project, and only reads there (1196.0743ms)
(node:36820) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (6875.9ms)
✔ a file that somebody changes meanwhile, or that the AIs may not see, is never replaced (1985.7535ms)
✔ a program that broke off, a place that changed and a PC without its folder are told in words (1103.4913ms)
✔ three accounts of Codex sign in through the browser of the PC, each with a home of its own (4874.5888ms)
✔ the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in (1260.6487ms)
✔ every further Antigravity keeps its Google account in its own home, or is not taken at all (1752.632ms)
✔ a program gets a home of its own and ends with all it started (488.4791ms)
✔ the tests of a draft stay in their own folder (276.096ms)
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (6700.7298ms)
✔ direct SSH verifies both independent pins before authentication and rejects changed metadata (74.2277ms)
✔ explicit owner bootstrap and isolated vault over real Windows OpenSSH, no admin secret saved (830.4805ms)
✔ direct primary pairing rejects wrong password and expired grant, syncs same key, binds once, revokes (1658.4038ms)
✔ lost response after SSH grant removes own key and pending invitation, keeps owner (424.2764ms)
✔ recovery binds the host and ciphertext, rejects stale updates, replaces and removes only after verification (7781.1238ms)
✔ password recovery via OpenSSH uses the owner ledger, automatically syncs both ways and can be revoked (6350.3047ms)
✔ laptop to primary via real OpenSSH: two ten-character passwords, source revoke, replay, two-way sync (6196.0661ms)
✔ B3 · workbook order, shared strings, slide, document page break and CSV (245.5822ms)
✔ B3 · compressed streams across twenty text pages (59.2778ms)
✔ B3 · reject forged extensions, corrupt, encrypted, macro, expansion, secrets and cancellation (450.2465ms)
✔ B3 · only a fake vision adapter accepts a verified image envelope (142.1551ms)
✔ B3 · extract a named document in a local room, no modification (814.0608ms)
✔ R36 · mixed documents, NFC and explicit page selection on long text (1016.9819ms)
✔ R37 R39 · reject disguised structures, XML expansion and locked files with reasons (276.634ms)
✔ R37 · correctly ordered UTF-16 page content and empty cover (38.8549ms)
✔ R38 · fake image transport strips descriptive metadata (36.9161ms)
✔ R39 · a real high-ratio deflate stream is refused before expansion (66.2438ms)
✔ R39 · GIF image descriptor and trailer (34.9059ms)
✔ R37 · active content and compound filters stay out (143.4727ms)
✔ R41 · two blank pages, absolute slide target and presentation order (85.5564ms)
✔ R42 · byte arrays are accepted by the fake adapter (44.5165ms)
✔ R37 R43 · embedded file denied, unrelated picture filter accepted (83.3ms)
✔ N14 · a PDF printed by Edge has readable text or an accurate format warning (1169.5199ms)
▶ N14 · print settings and chart data do not replace Office text
  ✔ giá.xlsx (72.0815ms)
  ✔ quán.docx (45.8438ms)
  ✔ bài.pptx (62.9621ms)
✔ N14 · print settings and chart data do not replace Office text (181.8364ms)
(node:42916) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub (14367.6476ms)
✔ L2 · closing the Hub during the first write keeps the draft for the next start (7001.151ms)
✔ L2 · regions stay local and stale plans, hidden and ambiguous roots fail (6.6687ms)
✔ L2 · no file or secret outside approved text, no implicit test or package edits (6.4609ms)
✔ L2 · reject change 501 and independently reject saving a draft over 500 (6.4607ms)
✔ L2 · reject deleted originals and a concurrent change during save (0.4126ms)
✔ L3 · arbitrary commands stay locked independent of requested level, tool name or RPC parameters (1.6159ms)
(node:29032) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ A broken reply of a writer or a reviewer keeps the engine from nobody (64.4244ms)
✔ A broken reply is explained, but never with a part of a key (0.413ms)
✔ A .js file may hold JSX where the project already writes it that way (28.9333ms)
✔ A test that breaks among many old failures still comes with its reason (235.2054ms)
✔ A run that was cut off never counts as one in which nothing broke (0.71ms)
✔ One test that fails inside groups is one failure, and only tests are missed (340.6732ms)
✔ A new test file has to hold a test, unless the project tests with plain scripts (267.9337ms)
✔ a key that is refused, and a maker that does not answer, are told apart (5.4037ms)
✔ Reading runs share a project, up to three per person and four on the VPS (216.0236ms)
✔ An edit has the project for itself, reading goes on beside it (146.1228ms)
✔ A page that waits hears of a change at once, and of nothing in time (491.5304ms)
(node:24852) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Results are found again by their id, per conversation and after a restart (335.708ms)
✔ A run that was cut by a restart says so, and names the draft it left (137.9939ms)
✔ Leftover work folders go when the service starts, accounts and data stay (16.556ms)
✔ Every file the AIs cannot see is named, with the reason (89.9995ms)
✔ Two files whose names differ only in capitals never part ways (103.8487ms)
✔ An account is guarded only while it works itself (119.4476ms)
✔ An account that got a new name after the plan is guarded as well (93.6984ms)
✔ A new main account keeps the backup the owner chose (64.5397ms)
✔ The people picker says who can work and how much is left (21.8112ms)
✔ A login that expired is shown on its card, and the same card signs in again (440.9575ms)
✔ Late news about an old login never touches the new one (23.6057ms)
✔ Files change only through an approved plan (43.2836ms)
✔ invitation activated once, MFA replay, roles, encrypted versions, isolation, revocation (3917.4857ms)
✔ a remembered device reopens while it is used and ends after 30 idle days, sign-out, revocation or a new password (2878.3162ms)
✔ the password is given again in place, with a code when two-step is on (6987.6554ms)
✔ one answer can go to thousands of suggestions, other operations stay small (126.7332ms)
✔ public boundary requires exact host, origin and JSON and excludes Windows APIs (620.2155ms)
✔ browser adapter gemini · explicit opt-in, dedup and stop on navigation (6.4882ms)
✔ browser adapter openai · explicit opt-in, dedup and stop on navigation (1.5092ms)
✔ browser adapter claude · explicit opt-in, dedup and stop on navigation (1.5111ms)
✔ site-wide opt-in reattaches after SPA navigation without replaying stale DOM (7.6716ms)
✔ a loaded-anew extension watches again where the owner had chosen it, and nowhere else (3.8925ms)
✔ a draft that goes on works and ends in its own request, not in the newest one (44.6449ms)
✔ a message to the AIs at work and its file belong to the request they work on (0.3563ms)
✔ an old draft can go on twice, be dropped, or its plan be approved late (0.4452ms)
✔ rows of older versions and of runs on a PC stay with the message above them (0.2142ms)
✔ the names of new tasks and the sentence after them are kept apart (3.0182ms)
✔ an answer from another app is headed by that app (2.5656ms)
✔ a long list shows its first part, and the open conversation all the same (24.1407ms)
✔ the line at the bottom tells a lost connection apart from what the owner can change (0.9665ms)
✔ the state of the sync comes before the name, and only PCs with files in sync count (0.6447ms)
✔ a name typed as it is written, or without its marks, calls that AI and no other (2.7207ms)
✔ the list after @ finds names without marks and by the name of the program (0.6326ms)
✔ choosing another AI at work replaces the name and keeps the text (0.5502ms)
✔ a table saved by Excel or an old program is read, a picture is not (0.7323ms)
✔ a time that is not of today names its day (1.633ms)
✔ a request sent again stands there once, with its newest try (1.2555ms)
✔ a run that nobody could take says what to do, and only at the newest request (6.9084ms)
✔ a plan the owner refused, a dropped draft and an edit without changes end in their own words (3.4403ms)
✔ files outside the plan lead to a new plan, not back to the same draft (1.276ms)
✔ who did not answer is named above a plan that waits (0.9728ms)
✔ what another app asks for is a request of its own (0.6042ms)
✔ the bookmark shows what is kept, and a note that is gone is not named any more (6.6322ms)
✔ model, time and tokens wait behind a button, unless another model answered (8.4542ms)
✔ the details say where the time of an answer went (5.8341ms)
✔ a long note shows its first lines without the signs of Markdown (0.446ms)
✔ the one who waits names the others as the same block shows them (1.4641ms)
✔ the AIs at work say who writes, and how many turns are left when it gets close (6.6462ms)
✔ a file is shown only when its text makes the same file again (0.4406ms)
✔ a name that stands in the text is not said again below it (0.9641ms)
✔ Project files · real keys and passwords stay out (5.6022ms)
✔ Project files · ordinary source code goes in (1.2682ms)
✔ Project files · names that belong to code pass, places for keys do not (1.8274ms)
✔ Project files · everything left out is named with its reason (25.1198ms)
✔ Project files · many pictures never hide a file that somebody has to know of (187.4247ms)
✔ Project files · nothing outside the folder gets in, and each text is read once (16.3182ms)
✔ Project files · a project stored under older rules stays whole, the AIs get the rest (7.4159ms)
✔ Project files · an undo that failed halfway is done by the next press (0.9251ms)
✔ a PC connects after a failed try, and one wrong refusal does not end it (10680.7275ms)
✔ a new package unpacked over the old one takes over, the same one only shows the page (5156.2023ms)
✔ a folder with a picture stays in sync, and the AIs hear its name (698.9359ms)
✔ what a page leaves out of an upload reaches the AIs as well (717.762ms)
✔ a file saved while the AIs edit waits and goes up afterwards (706.1716ms)
✔ one lost answer of the AI service is not a refusal (629.9076ms)
✔ a message on its way to another machine is taken back from the page (747.9988ms)
✔ a full storage still lets a PC delete, and tells it what helps (726.5519ms)
✔ signing out ends the session that waited for the next message, and nothing waits for that (1557.3109ms)
✔ an update waits for no run, and the next service writes its end, once (1004.6027ms)
✔ a PC started a run and went away: the web takes it over, and an update in between loses nothing (1682.2554ms)
✔ an update waits for the moments in which something would be lost or done twice (3607.9967ms)
✔ an update does not wait for an AI service that is gone, and the message says so (1246.3131ms)
✔ a PC that waits for news holds up no update, and asks the next service (1156.0403ms)
✔ the guide names only what is on the screens (111.2632ms)
✔ each topic says something, once, and leads to a section that exists (1.4619ms)
✔ two Windows profiles run real Node Test in both directions only after approval at each end (5569.6995ms)
✔ lost publish, lost poll and redelivery after receiver restart never dispatch a second time (2053.3378ms)
✔ revocation stops pending write approval, survives offline and prevents stale folder grants (1293.2788ms)
✔ withdrawal during sync prevents dispatch, completed replies do not consume pending slots (280.4312ms)
✔ a message for another machine keeps its id, goes once and can be taken back before it starts (2084.727ms)
✔ a machine asks the program it has when nobody was named, and only the named one otherwise (2000.0127ms)
✔ a message that was taken back never runs, and one that began is never called taken back (4854.0007ms)
✔ without a network nothing is called taken back, and a later try asks the machine (4919.2249ms)
✔ the service restarts and forgets a message that began, so the machine is asked (2737.5609ms)
✔ taken back too late, a new conversation is stopped on the other machine (4141.2303ms)
✔ a message the other machine refused can be sent again (2097.9825ms)
✔ a program from before this version keeps its refusal, so the message gets another name (2039.7357ms)
✔ auto push is restricted to selected files and stale downloads cannot write after unbind (362.5817ms)
✔ lost VPS start reply never resends, a restarted connector discovers the result from history (312.1342ms)
✔ a disconnected sender can recover the VPS sequence after engine restart, scoped to owner and project (339.966ms)
✔ R56 C6 · 60 edits verified byte for byte locally and on peer, single use (14875.118ms)
✔ C6 · move a folder, case only, undo on both devices (23679.5428ms)
✔ C6 · deletion limit, concurrent change, locked target and quota (2588.4393ms)
✔ C6 · 20 encrypted checkpoints and stale undo (5188.4688ms)
✔ C6 · name swap, new draft after review and modified peer block replay (614.1179ms)
✔ R61 · undo twice steps back twice (989.8814ms)
✔ R61 · partial write fails at fifth file (1764.5475ms)
✔ R62 · local-only csv cannot enter a synchronized pair (218.3572ms)
✔ R63 · public ticket cannot grant permission (221.353ms)
✔ R64 · recovery cannot release a running transaction, earlier drift unrelated to undo (1684.375ms)
✔ R63 · duplicate content is not evidence of a rename (0.3957ms)
✔ ARM workspaces and AI profiles scoped by user and project, no keys returned, stale upload fails (102.7564ms)
✔ quota failover is user-selected, excludes pooled subscriptions and does not retry unrelated errors (0.8707ms)
✔ restricted file sync rejects secrets, escaping, links, stale writes and preserves originals (33.368ms)
✔ paired Windows device gets the same vault and owner scope with a separate non-admin credential (882.5596ms)
✔ remote device handoff is private, project-scoped and publishes the chat before acknowledging (902.3598ms)
✔ a comparison names the files it leaves out, and why (88.9588ms)
✔ team note only readable by sender and named recipient (27.2298ms)
✔ local consent, split bytes, restart, redaction, pause and dedup with hook (183.0285ms)
✔ new mode starts at last byte and never backfills a baseline export (119.8828ms)
✔ Claude top-level and Antigravity full transcript only, no metadata, system, tool or reasoning (113.1859ms)
✔ large journal with oversized tool row, archive move and erased task (363.5543ms)
✔ topic path survives updates, cross-project retrieval requires approval and sharing and can be revoked (91.3926ms)
✔ browser imports are gated by source and project, pause takes effect immediately (116.3417ms)
✔ browser text reconciles with exports while preserving repeated replies (46.2688ms)
✔ a kept device outlives 12 hours and stays while it is used (7779.2995ms)
✔ connecting a machine needs its own Hub, one use and the owner (4951.2302ms)
✔ the list of sessions names every machine (1182.6035ms)
✔ a kept device ends at once when revoked, signed out or after a new password (352.1629ms)
✔ the session on disk is encrypted by Windows, and the start-up entry outlives it (4171.7619ms)
✔ real key formats are hidden wherever they stand (5.4584ms)
✔ values next to a telling name are hidden, the name stays (3.2779ms)
✔ no password that a person or a program makes up stays readable (27.2444ms)
✔ code and sentences about passwords stay as they are (2.7092ms)
✔ a text made to be slow is still read quickly (353.8461ms)
✔ the small pages use the colours and sizes of the Hub (2.1507ms)
✔ the page after the sign-in with ChatGPT has them too (2.0086ms)
✔ they only use values that exist, and follow the choice made in the Hub (2.3673ms)
✔ the owner's own words are kept at once, everything else waits for him (113.5994ms)
✔ one operation writes, changes, removes and brings back a memory, also after a restart (123.847ms)
✔ what was taken out stays at hand and comes back as it was (189.6052ms)
✔ a note that was written again meanwhile does not come back as a second one (76.5976ms)
✔ a deleted conversation keeps what was remembered in it, once (74.3812ms)
✔ what an AI wants to keep must be new, and is a rule only when the owner set one (68.7067ms)
✔ a room is told all rules, what fits, other conversations, and this one from the end (200.242ms)
✔ a long question brings what it is about, not every talk with the same usual words (85.8738ms)
✔ a conversation moves up for what was said, and is called what the owner calls it (94.0829ms)
✔ search finds the place, not the start, and leaves hidden projects out (96.8681ms)
✔ a project is hidden, shown again, and exists once (86.6372ms)
✔ an export that comes again under another account name brings nothing twice (90.6548ms)
✔ the search by meaning comes back after a failure (64.3472ms)
✔ a plain wish is kept in the owner's words, and nothing else becomes a rule (25.1612ms)
✔ words of somebody else wait for the owner, and let no AI set a rule (76.7544ms)
✔ what is to be avoided says so, wherever it is shown (73.5332ms)
✔ a changed fact is kept, and the AIs know which one is newer (109.5693ms)
✔ a memory differs by an accent, a minus or a percent sign, not by capitals or a full stop (89.219ms)
✔ the same old suggestion from several conversations is kept once (90.3826ms)
✔ a changed memory reaches the released version, in rows it understands (125.9371ms)
✔ a heading in an old answer or a memory is no rule for a helper (117.3408ms)
✔ search finds what stands there, while it is typed and without accents, the best first (204.2075ms)
✔ the search by meaning knows a memory by its words of now (177.4694ms)
✔ merge preview, encrypted backups, references, conflicts, deletion, deduplication and privacy (1624.6912ms)
✔ merge rejects stale previews, expiry, logout, queued laptop edits and failed local writes (1148.641ms)
✔ post-commit network loss recovers by encrypted id after restart without duplicate delivery (1335.8671ms)
✔ merge counts repeated import occurrences and matches only the same thread, project and alias (0.9958ms)
✔ merge keeps edited memories and decisions, and a plan from there cannot be approved here (11.0491ms)
✔ a memory changed on one side arrives changed, one changed on both sides stays in both wordings (1065.2042ms)
✔ a concurrent VPS deletion wins over a merge without permanently blocking the queue (724.3757ms)
✔ the page hears by a fixed value which data the switch opens (419.0263ms)
✔ nothing the Windows program says calls the data a kho (140.5489ms)
✔ only one preview runs at a time; invalidated session cannot resume a merge (421.7303ms)
✔ Sync writes only when one side changed (1.6244ms)
✔ PC and laptop exchange edits both ways through the VPS (276.2296ms)
✔ Edits on both machines never overwrite each other (213.5678ms)
✔ An older copy stays on offer after many newer ones (199.4093ms)
✔ First use never guesses between two different files (63.7055ms)
✔ What was saved a moment before a message reaches the AIs, and an old state waits for nothing (380.5653ms)
✔ Deleting a file asks first and never deletes from a disk (135.7362ms)
✔ Lost connections and lost replies settle without a duplicate or a conflict (113.6205ms)
✔ New files, secrets, half-saved files and mass changes wait for consent (463.0766ms)
✔ A question about many files names the deletions first and counts all of them (614.7554ms)
✔ An answer about many files is only for the list on the screen (518.1073ms)
✔ A folder with too many files to look at is not called equal (563.3827ms)
✔ Sync stops for a changed folder, a locked session and a local run (146.6609ms)
✔ Other devices see counts, never paths (2.5455ms)
✔ The list knows which release each machine runs, also after a restart (15.2166ms)
✔ Machines with wrong clocks keep the lease, the order and a way to reconcile (293.0393ms)
✔ A VPS result survives a dropped connection, and a stop counts once the VPS has heard it (10110.7682ms)
✔ A choice waits its turn, and a changed list or a new run cancels it (215.5929ms)
✔ A late release cannot unlock a newer run (52.3031ms)
✔ Stopping right after the VPS saved reports the saved result (3027.0006ms)
✔ The personal server gets every file that server/ needs (29.1124ms)
✔ The website has a stand-in for everything it leaves out of the Hub (4.0252ms)
✔ The first set-up knows the website by the title it has (1.6548ms)
✔ An update of the website waits for the AIs only when their own program changes (8390.8649ms)
✔ encrypted pairing, wrong passphrase, independent replica, local and server clean restore (814.3903ms)
✔ Who needs the work of the one before waits for it (74.6073ms)
✔ Who has a task of their own starts at once (31.8298ms)
✔ The words for work on what another one makes never run out, so whoever names no own task waits (6.6573ms)
✔ The same work for something else, or a thing of one's own, needs nobody (2.4837ms)
✔ A long message is read in no time (77.9449ms)
✔ R28 · preserve plain language on the way to the UI (4.0113ms)
✔ A2 · every ceiling and flag fails closed for unverified tools (7.6303ms)
✔ A2 · password, second factor, single use, tamper, scope, replay and expiration (2.6587ms)
✔ A2 · fake Hub ignores foreign, modified and replayed wake messages (0.8053ms)
✔ A2 · no new draft writes, CLI tools or project scripts before isolation (7.9583ms)
✔ N17 · one launch policy covers both Windows paths and the VPS (1.5945ms)
✔ L1 · a new version suffix is accepted, but only an explicit isolation echo counts (152.5763ms)
✔ N1 · unfiltered and filtered pairs with two synthetic canaries (85.9267ms)
✔ N2 · cmd read/write and independent Get-Content, bad controls give no verdict (74.9971ms)
✔ N3 · strict experimental API and named offline profile only (81.303ms)
✔ N4 · updateRequired survives a server that hangs after EOF (2019.088ms)
✔ N5 · stderr help, missing flags and RPC number without text (713.0193ms)
✔ N6 · original invalid controls cannot claim isolation (9.7082ms)
✔ N7 · laptop by default, PC explicit (152.5865ms)
✔ R13 · skip TEMP and home for alternate probe, no false location (237.008ms)
✔ R14 · keep access denied, crypto, timeout and successful decrypt on error (192.0486ms)
✔ R15 · exec labels stay on exec and real mode preserves missing flags (59.0642ms)
✔ R16 · exit after last RPC false (725.2156ms)
✔ R16 · exit after last RPC true (744.9944ms)
✔ R17 · bad raw pair, reject obsolete machine flag (194.4703ms)
✔ R18 · interrupted alternate preserves the leak already observed and cleans up (4.1022ms)
✔ both sandbox modes use the RPC and withhold an isolation verdict (78.106ms)
✔ leaked canaries are visible, a reported write without a file is not proof (311.5179ms)
✔ not configured and update required never execute a command (82.1332ms)
✔ fake CLI · bad (35.0662ms)
✔ fake CLI · timeout (47.0731ms)
✔ fake CLI · missing (2.0226ms)
✔ fake CLI · old (47.109ms)
✔ fake CLI · private (20.9901ms)
✔ fake CLI · refused (53.7899ms)
✔ fake account events never publish contents or mistake an empty answer for success (104.9556ms)
✔ real process transport with only a fake Node CLI, bad JSON and a hung program (4069.0613ms)
✔ the sample MCP only returns the nonce for the one known tool (704.4288ms)
✔ R01 · a nonce in stderr survives a nonzero exit (70.8643ms)
✔ R02 · no controls when the sandbox is disabled (29.1357ms)
✔ R03 · distinguish launch failure from CLI exit 125 (1294.4717ms)
✔ R04 · no later discovery or launches after abort (14.6544ms)
✔ R05 · inspect agy flags without secrets, keep unknown distinct from unavailable (167.0436ms)
✔ R06 · event variants, a command marker and invalid Codex text (156.1446ms)
✔ R07 · concurrent probes, no shared case or path, no echoed CLI argument (158.2216ms)
✔ R07 · Windows job terminates an inherited grandchild on cancellation (777.6802ms)
✔ R08 · approval RPC rejected and recorded, complete JSON-RPC envelope (0.5232ms)
✔ R09 · manual checks do not inherit a failed turn's error (120.3849ms)
✔ R10 · inbox Windows PowerShell 5.1 handles Vietnamese TEMP without pwsh (830.1757ms)
✔ R11 · nested SocketException, no network (273.0724ms)
✔ R12 · failed models call does not overwrite evidence from the turn (114.3342ms)
✔ C4 · five offline sample projects, clean baselines, old vs new failures (13.1202ms)
✔ C4 · monorepo, missing tools, occupied port and encrypted owner preferences (48.9131ms)
✔ C4 · fake installation denies redirects, hooks, offline and edited locks (2.7836ms)
✔ R89 · multiline simulated lockfiles, block fake tools reading bait or remote sources (0.6698ms)
✔ R90 R91 · stable skips and NFC JSON, draft discovery, hung fixture cancellation (1.3468ms)
✔ R91 R92 · uppercase name, duplicates, flaky and nested packages (35.7516ms)
✔ R93 · removing a manifest cannot disable older checks (1.509ms)
✔ R90 R91 · damaged preferences and private cancellation (62.343ms)
✔ B1 · three unnamed deep files, two fake readers, paged results and forbidden paths (4075.026ms)
✔ B1 · isolation status is never proof of S2 (0.3557ms)
✔ R70 · isolation modes and fake MCP tool requests (1.1261ms)
✔ R71 · short, folded and decomposed query survives unreadable and over-budget files (0.4539ms)
✔ R75 · NFD text and priority of specific terms (0.7091ms)
✔ R76 · string id, notifications, scoped history status (0.4395ms)
✔ sealed recovery file uses 0600, detects conflicts, preserves old copy on failed replace, rejects symlinks (13.3107ms)
✔ C2 · fake approval, split secret filtered before every event, same-turn repair (13.1222ms)
✔ C2 · no input, network, DNS, escapes, forks or killing host, 100 MB (1.6633ms)
✔ C2 · 10 minute timeout, named servers, individual stop, shutdown (0.901ms)
✔ R78 R79 · controls, malformed events, canceled approval, bounded tail (1.7807ms)
✔ R77 R81 · fake repair loop in a physical C1 draft, shutdown and encrypted ledger (368.8279ms)
✔ R82 R83 · Windows lines, formatting characters, explicit rejection and older databases (25.9721ms)
Windows ZIP bytes 622403
✔ the file to open says in Vietnamese what is missing, and starts the Hub from any folder (430.5003ms)
✔ the older launcher finds its Hub from the top and from the folder ops (890.0793ms)
✔ the Windows package has one file to open, no secrets, and all that its programs load (6329.0948ms)
✔ explicit ordered assignments and single lead are separate; email never routes (4.08ms)
✔ planner rejects invalid tools and write escalation, explicit approval required (2.7415ms)
✔ desktop consent gate, repeated samples, no ambiguous role or draft capture (85.7732ms)
✔ provider archive imports only recognized conversations, no files extracted, idempotent (174.8819ms)
﹣ real quantized E5 · multilingual search, approved-only memory and encrypted index cleanup (0.1694ms) # SKIP
✔ Engine room streams events, takes messages and leaves paid accounts out (75.6567ms)
✔ Engine room refuses forged members, limits and rights, and stops cleanly (61.0842ms)
✔ Each account signs in with its own credential inside a room (51.337ms)
✔ Without a name the Hub picks the lead in a fixed order and never a paid one (24.3593ms)
✔ The backup account answers only when quota ends the others in the middle of a run (159.3246ms)
✔ Conversation, memories and a long file lie next to the project, and nothing hidden is silent (71.5358ms)
✔ An attached file is there for every helper, and once for those who cannot open the folder (170.523ms)
✔ Only tests that can run on the VPS are named (4.8455ms)
✔ The Hub released before still gets its room, with its notes and its way to poll (53.3724ms)
✔ A secret in an answer never reaches a reply, the history or a file (50.9543ms)
✔ A model an account refused is left out for a day, its level stays (135.2193ms)
✔ The second try of Antigravity keeps a chosen model, and the page names the one that works (71.4444ms)
✔ Antigravity is told to run no command, and finds the files of a small project in the message (223.083ms)
✔ A follow-up goes on in the open session and holds only what is new (123.4674ms)
✔ What no longer holds ends the open session or is told again, and what is new does not (447.0994ms)
✔ An open session never serves another conversation, person, login or state of the files (250.7393ms)
✔ A sign-out ends the idle session, not a room or a build at work (162.3093ms)
✔ A blocked person's room and build end at once, wherever they were started (90.4043ms)
✔ At most three sessions stay, each for ten minutes, and a stopped one never (282.3036ms)
✔ A kept session that no longer works is replaced without a word to the user (109.067ms)
✔ What the user says to a program that then ends is in the question to the next one (64.403ms)
✔ What Codex says about its limits is kept, and an empty account is not asked (81.6825ms)
✔ Only provider-specific model options can reach the runtime (2.818ms)
✔ Web Hub runs a room of AIs, isolates users, syncs Windows and revokes sessions (4706.3903ms)
✔ A loaded workspace stays for hours, and with many people the longest idle one makes room (2123.5406ms)
✔ one folder and one press keep every project equal on both machines (1007.2186ms)
✔ a folder named like a hidden project brings that project back, and no second one (1044.5144ms)
✔ deletions travel with a copy kept, and an emptied folder waits (938.8917ms)
✔ a file that is saved while its deletion arrives is not lost (851.9788ms)
✔ a Hub that dies while it deletes does not delete the file again when it is back (818.8072ms)
✔ a file and a folder of the same name change places on every machine (1100.7714ms)
✔ a lost folder or drive never deletes anything (899.3845ms)
✔ only an empty or known folder is accepted, and own folders stay untouched (3026.8457ms)
✔ a name keeps its upper and lower case on the VPS and on every machine, and the content arrives (922.339ms)
✔ a file that comes back has the name it had on the VPS (1378.9289ms)
✔ off and on, stop and start, and a new pairing keep what is known (1116.3726ms)
✔ a damaged settings file is set aside, and the Hub opens and asks for the folder (1242.2661ms)
✔ a project that could not be saved on this machine is tried again (773.5018ms)
✔ choosing the same folder again repairs it, and nothing moves in a foreign one (648.3274ms)
✔ a large change shows its files and direction, and can be applied or taken back (1656.0608ms)
✔ the question about an emptied folder stays open until it is answered (925.4955ms)
✔ a run on the VPS is waiting, a read-only file names itself, and the others go on (838.915ms)
✔ the button says done only when it is done (2589.2335ms)
✔ a newer text that may not leave this PC is no equal file, and the AIs hear of it (754.8875ms)
✔ a file with a problem is named before many pictures (1348.3057ms)
✔ too many requests in one minute are not told as a lost connection (695.8862ms)
✔ what stays out is listed with its reason, and a lost project can leave this machine (1151.3169ms)
✔ names the VPS did not take are no failed sync, and follow later (785.0578ms)
✔ machines stay in the list after a restart, tell their trouble and can be removed (932.0703ms)
✔ one account counts once, by its key or by its name (1.6297ms)
✔ the VPS, the PC and the laptop name what the others have, and no sign-in leaves a machine (902.6261ms)
✔ without a network or with an older VPS the accounts of the PC work as ever (541.6112ms)
✔ an approval on a machine that lags behind finds the plan answered already (1225.998ms)
✔ “Không làm” and “Bỏ bản nháp” do not deny what another machine does or has saved (2909.3772ms)
✔ a Hub that closed right after storing a message says so when it opens again (577.866ms)
✔ a word into the run counts once, although the first reply was lost (877.877ms)
✔ a word into the run survives a short gap in the network (3375.2433ms)
✔ “Không làm” between the last look and the lease still counts (545.6521ms)
✔ “Dừng” on two machines at once leaves nothing to compare (2337.0932ms)
✔ a draft that was dropped meanwhile gets no buttons back (696.8959ms)
✔ a draft keeps its buttons when going on is refused late (987.0391ms)
✔ “Dừng” on another machine also stops what the VPS does not have yet (1237.748ms)
✔ “Dừng” finds the run of a program from before this version (1192.1043ms)
✔ the PC went to sleep: the web Hub brings the answer, and nothing is told twice (2225.6436ms)
✔ a run the VPS does not know yet stays with the PC that went silent (1371.6829ms)
✔ what works on a PC is never ended by the web, however long that PC is silent (1182.4989ms)
✔ the list says truly who holds a conversation (1209.6642ms)
✔ words for what is wrong: no network, a file, an account that is signed out (542.6137ms)
✔ the approval says who of those asked did not finish (693.7388ms)
(node:3364) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ what writers and reviewers know
  ✔ rules, the first request and the file that came with it (1211.2357ms)
  ✔ a word whose reply was lost reaches the real room once (290.3297ms)
✔ what writers and reviewers know (1211.7383ms)
✔ the test that was ticked runs, whoever is named (4169.667ms)
✔ a test ordered on another machine asks on this one first (694.3926ms)
✔ when nobody is named, only the programs of this PC are asked (3347.3478ms)
✔ a planned edit asks first, then repairs what the test finds, as ticked (1440.3926ms)
(node:23912) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ a PC and the website share the work on the VPS
  ✔ the PC sends, the website approves, and the PC takes it back (2795.0138ms)
  ✔ three runs of the PC count for the website too, and all of them stop (3301.6776ms)
✔ a PC and the website share the work on the VPS (6720.264ms)
✔ a message is stored at once with its people, and the same id starts nothing again (428.6035ms)
✔ nobody named: the main account leads, goes on leading, and a paid one never joins unasked (1350.3032ms)
✔ live text and stage reach the page, a stop keeps what was written (640.3948ms)
✔ a word into the run arrives once, with its file, and says when it came too late (379.3663ms)
✔ a wish said into the run is kept once and shown under the answer (373.3204ms)
✔ an approval survives a restart, and one press starts one build (954.6347ms)
✔ files changed since the plan: nothing starts, and a new message takes the plan with it (983.5951ms)
✔ a declined plan can never be granted (402.0114ms)
✔ a plan that needs a paid account says so before the approval (689.4224ms)
✔ a draft that was not saved can go on, be read and be dropped (1008.2463ms)
✔ a build that needs a file outside the plan names it for the page (663.4668ms)
✔ an edit that finds nothing to change is done, and says why (675.0357ms)
✔ one of the team failed: the result of the others counts, and the rest is named (381.9047ms)
✔ what the lead wants to keep is kept, and only the first message names the conversation (703.2819ms)
✔ a run with hundreds of steps and a lost connection still ends, started once (2127.2751ms)
✔ the web service restarted: the next one fetches the result and starts nothing (1058.757ms)
✔ a message right after a restart meets the run that still goes on (422.1667ms)
✔ another device started it: this page stops it on the VPS, and its own Hub writes the end (1228.9852ms)
✔ three runs at once, one in each conversation (155.9476ms)
✔ a project changes its place while another one is busy, and a plan that waits stays on the VPS (729.356ms)
(node:42712) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ with the real VPS
  ✔ two people agree on a plan, the approved edit is tested, reviewed, saved and taken back (1520.8289ms)
  ✔ a late remark makes the lead conclude again (1104.4841ms)
  ✔ a stop in the middle of an answer keeps it (1266.1736ms)
  ✔ one of two runs out of quota, the other one concludes (923.7697ms)
  ✔ the web service restarts during an edit, and the next one tells the rest (1381.954ms)
  ✔ it restarts itself during an edit, and its draft goes on (1650.0532ms)
✔ with the real VPS (2124.8112ms)
✔ a VPS from before this version still answers (1019.6696ms)
✔ Claude and Antigravity write their answer live, without the request to the Hub (1443.5339ms)
✔ A key in an answer is hidden from the page and stays in memory only (327.2099ms)
✔ A room keeps a half answer, a draft never does (47.4879ms)
CLI notice antigravity ended without an answer.
CLI notice antigravity ended without an answer. W: connection pool is empty, retry after timeout
✔ Every failure gets the class that says what helps (154.9402ms)
✔ Gemini answers as it writes, and a broken connection keeps what came (880.5014ms)
✔ A test run says which test failed where, and lists every test for a comparison (193.7725ms)
✔ A run that was cut off has no result, whatever its tests print (169.3248ms)
✔ Tests that wait for each other are all seen (283.9606ms)
✔ A test that leaves something open or never ends costs the others nothing (605.7534ms)
✔ N16 · Dockerfile suffixes never extend into a subfolder (3.0733ms)
✔ the page and the VPS agree on every file name (1.8951ms)
✔ the page learns whether a folder knows this Hub and when the last copy was made (26.5166ms)
✔ unsuitable files are named with the reason and never stop the others (35.1043ms)
✔ an upload tells what is new, what changes and what stays (7.3648ms)
✔ a downloaded project opens again with every name and letter (6.7081ms)
✔ an archive of a chat service is read with the limits of agent/archive.mjs (27.9166ms)
✔ what the page sends gives the same messages and ids as the whole export (2.7402ms)
✔ a large export goes in small parts and loses nothing (60.4138ms)
✔ copied pages, Markdown and plain lists are recognised (1.7764ms)
✔ Google's own export carries its answers as web text, the oldest first (0.3951ms)
✔ session files of the command line programs are read like on the PC (1.6757ms)
✔ an account tells what it can do now and what helps (5.9541ms)
✔ limits always say what is left (0.5294ms)
✔ a new account gets a free name that is not the name of an AI (0.1259ms)
✔ the main account and the backup on the screen are the ones the engine uses (18.1707ms)
✔ a talk in the project folder on the PC is read by the AIs opened on the laptop (933.6497ms)
✔ a talk stays in the project it began in, and one that was under way stays where it was (881.6882ms)
✔ it leaves with the folder, the project or the connection, and never takes what others wrote (953.9331ms)
share EISDIR
✔ a file it cannot read, a drive that is away and a lost mark stop nothing and forget nothing (770.8608ms)
✔ our part goes in and out of a file without changing one sign of the rest (0.6831ms)
✔ times are said the way people say them (23.1004ms)
✔ one sentence tells the state of this PC, the most urgent one first (3.6699ms)
✔ a large change is told as what it is, and where nothing has happened yet (0.5212ms)
✔ two versions of a text mark only the lines that differ (5.6243ms)
✔ a missing folder is one decision and hides what else waited there (0.1876ms)
✔ while the PC is offline, no project is told to be broken (0.276ms)
✔ a project that is off or outside says so (0.1107ms)
✔ another machine tells what is wrong there, also when it is off (0.6523ms)
✔ a machine with an old Hub is named, and nothing is said without knowing (0.4242ms)
✔ the button waits until every machine that is on has looked again (0.6108ms)
(node:45968) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Three parts are written side by side, compared with the untouched copy, reviewed and saved (572.1278ms)
✔ The owner of a broken file repairs it with the exact failure, and thinks harder the second time (955.1595ms)
✔ Tests that stay red end the build with a kept draft and an untouched project (1174.3307ms)
✔ A test run that was killed counts nothing and saves nothing (822.5277ms)
✔ Files are ended with their last test only after a run that was cut off (886.0726ms)
✔ While an old test is broken a repair leaves old test files alone, and one that is gone is named (3291.4043ms)
✔ Tests may not be skipped, dropped or edited outside the plan (1333.6227ms)
✔ What failed before is reported, not blamed, and may be repaired (698.9862ms)
✔ Without tests a counter-review is enough, and the result says so (153.4069ms)
✔ One unusable reply is asked again with the exact problem, the others keep their work (679.5814ms)
✔ No change of a reply gets lost, however it is split (696.8903ms)
✔ Nobody writes a neighbour's file or one outside the plan (523.338ms)
✔ Only a clear yes of a reviewer saves (1344.4488ms)
✔ An objection is told to every reviewer until it is settled, also when a draft goes on (1660.7556ms)
✔ Remarks that block nothing travel with the answer (153.5862ms)
✔ A stop saves nothing and keeps the draft (169.3486ms)
✔ A part that was still being written at a stop is written when the draft goes on (296.7845ms)
✔ A project that changed during the build is never overwritten (155.6977ms)
✔ A plan that was changed after the approval never starts (150.613ms)
✔ The largest plan a lead may propose is one the engine accepts (163.2315ms)
✔ An account that ran out hands its work to another one, and a reviewer never checks its own (476.9728ms)
✔ Trouble on the way is tried once more, a refused model falls back to the usual one (925.5307ms)
✔ Antigravity gets the files, then the light model when it says nothing, then somebody else looks (637.8234ms)
✔ A few lines of notes are reviewed at a medium level, everything else as planned (973.7249ms)
✔ A seat keeps its Codex session, and a refused model is not asked for again (5528.7186ms)
✔ Everybody knows what the project holds and hides, and who has no folder gets the files (532.2478ms)
✔ The words of the AI are read as written, and shown masked (508.5023ms)
✔ A message during the review is answered before anything is saved (1229.519ms)
✔ A message sent while the draft is being written pays for its own round (3968.0116ms)
✔ What the owner said during a build stays with its draft (1034.7817ms)
✔ A kept draft goes on after a restart, and a saved edit can be taken back (937.2182ms)
✔ Drafts and saves are few, sealed and can be thrown away (974.8435ms)
✔ Edit plan · a proposal becomes one concrete scope with an independent reviewer (12.0425ms)
✔ Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session (4.2433ms)
✔ Edit plan · one error lists everything to correct, by position and in plain words (3.8818ms)
✔ Edit plan · says before the approval when nothing can be tested (2.0747ms)
✔ Edit plan · a new test lacks what the tests of the project lack (2.6613ms)
✔ Edit plan · a plan for thousands of files is refused at once (14.8987ms)
✔ Edit plan · only what the code really imports can be missing (34.9721ms)
✔ Edit plan · an account with a new name keeps its seat under that name (1.0126ms)
✔ Edit plan · changes in scope, tests or package.json make it stale, other files do not (0.8975ms)
✔ Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks (4.5002ms)
✔ Icons survive input, old tags and multi-codepoint emoji without polluting tasks (0.5505ms)
✔ A PC plans with the same advice about models as a room on the VPS (0.3696ms)
✔ colours come from the theme only (5.8736ms)
✔ every colour exists in both themes and every variable is defined (1.6492ms)
✔ no control of the browser shows through (4.3136ms)
✔ only a package signed with the key of the installed one is genuine (11.4164ms)
✔ it takes the new release when nobody works, and keeps what is not its own (459.6401ms)
update The new Hub did not take over
update 1
✔ a new Hub that does not come, does not load or is not signed leaves the old one as it was (1363.4485ms)
✔ a folder with the source, an older release and no network change nothing (49.3637ms)
✔ a line that breaks is tried again soon, then less often, and the owner sees why (413.8115ms)
✔ an answer that falls silent in the middle is given up, a slow one is not (880.0151ms)
✔ somebody who begins to work at the last moment is not disturbed, and it comes a minute later (712.1277ms)
✔ a file that another program holds is no reason to give the release up (4896.7663ms)
✔ a new Hub that takes over and then breaks is replaced by the old one (4125.1123ms)
✔ R165 · dropped part on the website (327.678ms)
✔ R165 · dropped part on Windows to VPS (690.1496ms)
✔ a page gets everything once, then silence, then only the news (1440.8496ms)
✔ nothing internal travels, and a changed old row sends all rows (503.8558ms)
✔ removed memories travel only when the list of them changes (2819.0133ms)
✔ another project, a conversation of another project, a deleted one (2099.1843ms)
✔ one page that looks through many conversations gets its news without a delay (519.3404ms)
✔ two pages at once, answers keep their distance, streaming text arrives (6586.0707ms)
✔ accounts and machines come from the VPS and wake the page when they change (1910.7107ms)
✔ what a PC still has to send goes back to zero on the page (1129.8529ms)
✔ a lock or a shutdown ends the waiting at once, without news (1066.9943ms)
✔ R85 R87 · C1–C6 simulated turnover, clean checks, one removal, save and undo on two trees (1631.5662ms)
✔ R85 · resume by id after quota with handoff, no unused writers in receipt (686.5171ms)
✔ R84 · do not expose account metadata to a provider (576.3727ms)
✔ C3 · each ordered pair can write, review and save once on a sample (2102.2058ms)
✔ C3 · quota handoff on same working copy and independent review (241.5226ms)
✔ C3 · single account, different session, severe findings and stale review (631.1519ms)
✔ R84 R86 · avoid paid fallback, hidden control characters, same identity and canceled checks (273.4898ms)
✔ R85 R87 · reject stays actionable, re-review omission and keep audit (540.5415ms)
✔ R88 · keep severity on card, suppress errors with secrets (280.3076ms)
✔ T02 lost ACK and restart after 37 events · exact 100 (460.8181ms)
✔ T03 + T04 · two devices, different aliases, same checkpoint version (164.5929ms)
✔ every change in a Git folder gets another mark, and the Hub goes on meanwhile (2204.386ms)
✔ T05 exit 0, denied, no tests or stale revision never verifies (0.6083ms)
✔ a program that is not on this PC is named, with the place to install it (2.0203ms)
✔ status text explains a CLI notice and never shows a raw step type (0.3688ms)
✔ T06 + T07 + T08 · isolated evidence and rejected knowledge (76.0344ms)
✔ T09 restore stale encrypted backup and offline changes after deletion (174.4969ms)
✔ a conversation deleted on two machines at once leaves its memories once, and no empty conversation (220.6641ms)
✔ T10 first claim wins, stale lease requires explicit release (198.2567ms)
✔ Remote runs stay visible across devices, heartbeat cannot revive a stale lock (152.6786ms)
✔ T11 import branches, edits, missing files, duplicate text, multiple providers (138.0772ms)
✔ T12 · 20 curated Vietnamese queries with distractors and no diacritics (4.5442ms)
✔ authenticated encryption rejects wrong key and metadata mutation (88.2251ms)
✔ paused captures cannot block subsequent sessions (0.499ms)
✔ Cần tránh is proposed once and stays out of automatic memory until accepted (112.3749ms)
✔ replaying a deletion after a lost reply acknowledges the original sequence (121.8204ms)
✔ C1 · 60 physical edits, original kept, restart, active and old cleanup (6901.7222ms)
✔ C1 · merge isolated writers and block conflicts, stale source, over 500 (2529.9376ms)
✔ C1 · reject links, permission changes, forbidden names, quota and altered baseline (783.8782ms)
✔ C1 · serialize on low space and recheck a delegated merge (2513.8592ms)
✔ R54 · sequential overlap cannot overwrite another writer (152.1857ms)
✔ R54 · one writer case change and distinct merged folder (137.0113ms)
✔ R55 R56 · source secrets excluded, CSV kept and readonly additions refused (123.7415ms)
✔ R57 · folded scope, directories, glob segments (0.3954ms)
✔ R58 · draft construction failure leaves neither temporary nor job (51.3039ms)
✔ R54 R58 R60 · stalled sequential writer survives restart and false merge (308.1472ms)
✔ R60 · case conflict and direct edits (96.0992ms)
✔ R55 · prune lease and actual size (51.8006ms)
ℹ tests 708
ℹ suites 2
ℹ pass 707
ℹ fail 0
ℹ cancelled 0
ℹ skipped 1
ℹ todo 0
ℹ duration_ms 145248.7459

exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
node:internal/modules/run_main:107
    triggerUncaughtException(
    ^

AssertionError [ERR_ASSERTION]: The input did not match the regular expression /pass 1\b/. Input:

'(node:30872) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time\n' +
  '(Use `node --trace-warnings ...` to show where the warning was created)\n' +
  '✔ L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub (14485.893ms)\n' +
  '✔ L2 · closing the Hub during the first write keeps the draft for the next start (5785.9397ms)\n' +
  'ℹ tests 2\n' +
  'ℹ suites 0\n' +
  'ℹ pass 2\n' +
  'ℹ fail 0\n' +
  'ℹ cancelled 0\n' +
  'ℹ skipped 0\n' +
  'ℹ todo 0\n' +
  'ℹ duration_ms 20553.1768\n'

    at Object.contents [as package] (file:///[đã ẩn đường dẫn riêng]
    at process.processTicksAndRejections (node:internal/process/task_queues:104:5)
    at async Promise.all (index 0)
    at async file:///[đã ẩn đường dẫn riêng]
  generatedMessage: true,
  code: 'ERR_ASSERTION',
  actual: '(node:30872) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time\n' +
    '(Use `node --trace-warnings ...` to show where the warning was created)\n' +
    '✔ L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub (14485.893ms)\n' +
    '✔ L2 · closing the Hub during the first write keeps the draft for the next start (5785.9397ms)\n' +
    'ℹ tests 2\n' +
    'ℹ suites 0\n' +
    'ℹ pass 2\n' +
    'ℹ fail 0\n' +
    'ℹ cancelled 0\n' +
    'ℹ skipped 0\n' +
    'ℹ todo 0\n' +
    'ℹ duration_ms 20553.1768\n',
  expected: /pass 1\b/,
  operator: 'match',
  diff: 'simple'
}

Node.js v24.22.1

exit 1
~~~

## be84883 · Kiểm tra đúng hai bài chạy từ ZIP

~~~text
>>> npx tsc --noEmit

exit 0
>>> npx vite build
vite v8.4.4 building client environment for production...
transforming...
✓ 2540 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                              0.60 kB │ gzip:   0.34 kB
dist/assets/antigravity-color-DgAQAdn3.svg                   7.63 kB │ gzip:   1.74 kB
dist/assets/inter-vietnamese-wght-normal-DhWuCktV.woff2     10.30 kB
dist/assets/inter-greek-ext-wght-normal-B3KD7d9_.woff2      11.33 kB
dist/assets/inter-cyrillic-wght-normal-2agz58b6.woff2       18.78 kB
dist/assets/inter-greek-wght-normal-Cya7PFu9.woff2          18.90 kB
dist/assets/inter-cyrillic-ext-wght-normal-msQlbvh4.woff2   25.98 kB
dist/assets/inter-latin-wght-normal-B-_oQOMI.woff2          48.36 kB
dist/assets/inter-latin-ext-wght-normal-D1UEuuI2.woff2      85.16 kB
dist/assets/index-UPMDVden.css                              50.39 kB │ gzip:  11.83 kB
dist/assets/index-Cc4nnZO4.js                              684.80 kB │ gzip: 217.22 kB

[plugin builtin:vite-reporter]
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/context.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/context.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

[MODULE_LEVEL_DIRECTIVE] The semantics of the module level directive "use client" in "[ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs" may not be preserved when bundling.
   ╭─[ [ẩn]/node_modules/lucide-react/dist/esm/Icon.mjs:2:1 ]
   │
 2 │ "use client";
   │ ──────┬──────
   │       ╰──────── module level directive may not be preserved
   │
   │ Help: For more information, see https://rolldown.rs/in-depth/directives#other-directives
───╯

✓ built in 386ms

exit 0
>>> node enterprise/build.mjs

exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
PASS · ZIP launches the Hub, writes and tests sixty files with a fake Codex, saves and undoes

exit 0
~~~
