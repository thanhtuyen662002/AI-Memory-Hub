# L6 · Phiên 4 · Kiểm thử 24–25/12/2026 · 8ddee37

Soát chung cả phiên, đối chiếu cả hai câu hỏi bắt buộc. Đây là lần soát cả phiên duy nhất. Vòng 58 và 59 chỉ soát L2 L3 L4. Giữ nguyên khóa mức 2 theo L1. Chưa có đăng nhập ở L5, 0/12 lượt. Bản thử tách riêng bằng git archive, thư viện đã có trên máy, không cài thêm. Dưới đây là phản hồi các điểm đã nêu và kết quả thật bằng chương trình giả.

R174 nhận. testInputs tách khỏi vùng ghi, hiện trên thẻ và kiểm lại trước khi chạy. Thêm bài phẳng và tách thư mục. Chương trình giả qua ZIP cần hai bài đạt, bài thứ hai ở tests/ dùng package.json cấp gốc. Công cụ không được cấp thêm đường dẫn.

R175 nhận. Khóa hai hàm binding và hai Agent, nạp HTTP sau khi chặn transport, thử thuộc tính bị khóa trong tiến trình Node biệt lập. Đây là lớp JS cho bộ thử cố định. Không cấp lệnh AI, không kết luận tương đương cách ly hệ điều hành.

R176 nhận. Hộp thay đổi tự báo lỗi và khóa nút khi đợi. Bài thử sửa tệp gốc rồi bấm Lưu ngay trong hộp thoại và kiểm tra không ghi đè.

R177 nhận. Dùng chung turn để xử lý lỗi và chuyển tài khoản hoặc model. Bài giả kiểm tra quota, login, model, 30 phút, JSON, tài khoản dự phòng.

R178–R181 ghi Để sau theo phân loại vòng 58. Mức 2 khóa, L5 Chờ thử thật.

## Trích các lỗi trước khi sửa

~~~text
node --test --test-reporter=tap tests/draft-tools.test.mjs
not ok 6 - R174 · flat and split projects declare test inputs separately from editable files
    + 'Dự án chưa có bài kiểm thử Node'
    - undefined
not ok 7 - R175 · Node preload locks native access and cached connection functions before loading project code
    AssertionError [ERR_ASSERTION]: binding
    + [Function: binding]
    - [Function: denied]
not ok 8 - R177 · writer handles quota
    + undefined
    - 'quota'
not ok 9 - R177 · writer handles login
    + undefined
    - 'login'
not ok 10 - R177 · writer handles model
not ok 11 - R177 · writer handles timeout
    'Chưa lưu. 8 phút.'
not ok 12 - R177 · writer handles fallback
not ok 13 - R177 · writer handles spare
# pass 5
# fail 8
node tests/draft-ui.mjs
  - waiting for getByRole('dialog').last().getByText(/Tệp gốc đã đổi/) to be visible
    "  - waiting for getByRole('dialog').last().getByText(/Tệp gốc đã đổi/) to be visible"
  name: 'TimeoutError'
exit 1
~~~

## Sau khi sửa · da77017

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
dist/assets/index-BPqMwo2M.js                              685.21 kB │ gzip: 217.33 kB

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

✓ built in 423ms

exit 0
>>> node enterprise/build.mjs

exit 0
>>> node --test --test-concurrency=4 tests/draft-tools.test.mjs tests/draft-launch.test.mjs tests/team*.test.mjs tests/desk.test.mjs tests/codex-live.test.mjs
✔ One thread takes every turn and counts each one by itself (59.8234ms)
✔ What one turn runs on is not left to the next one (4.435ms)
✔ Codex is told what it runs on, once until that changes (1.2381ms)
✔ Requests for more rights are declined, whatever they ask for (8.3419ms)
✔ What the provider reports decides what happens next (3.4204ms)
✔ Time that runs out brings what was written so far (214.4924ms)
✔ Remarks between two steps are no answer, and keys stay hidden from the page (158.0731ms)
✔ What is left of the account comes with the answers (1.602ms)
✔ a message on the PC is answered there, with the memory of the account, and the laptop has it all (1348.5902ms)
✔ Codex opens its session in the copy of the project, and only reads there (1269.2213ms)
(node:42172) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (7049.289ms)
✔ a file that somebody changes meanwhile, or that the AIs may not see, is never replaced (1971.1051ms)
✔ a program that broke off, a place that changed and a PC without its folder are told in words (1243.6591ms)
✔ three accounts of Codex sign in through the browser of the PC, each with a home of its own (4951.1812ms)
✔ the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in (1233.9125ms)
✔ every further Antigravity keeps its Google account in its own home, or is not taken at all (2018.5622ms)
✔ a program gets a home of its own and ends with all it started (476.5467ms)
✔ the tests of a draft stay in their own folder (284.3595ms)
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (5717.7394ms)
(node:36376) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub (15639.9702ms)
✔ L2 · closing the Hub during the first write keeps the draft for the next start (7054.6946ms)
✔ L2 · regions stay local and stale plans, hidden and ambiguous roots fail (7.2319ms)
✔ L2 · no file or secret outside approved text, no implicit test or package edits (6.315ms)
✔ L2 · reject change 501 and independently reject saving a draft over 500 (6.7033ms)
✔ L2 · reject deleted originals and a concurrent change during save (0.5276ms)
✔ L3 · arbitrary commands stay locked independent of requested level, tool name or RPC parameters (1.9799ms)
✔ R174 · flat and split projects declare test inputs separately from editable files (1.9498ms)
✔ R175 · Node preload locks native access and cached connection functions before loading project code (162.6535ms)
✔ R177 · writer handles quota (14.9909ms)
✔ R177 · writer handles login (5.3364ms)
✔ R177 · writer handles model (5.6625ms)
✔ R177 · writer handles timeout (156.6406ms)
✔ R177 · writer handles fallback (6.7798ms)
✔ R177 · writer handles spare (11.4402ms)
(node:32184) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Three parts are written side by side, compared with the untouched copy, reviewed and saved (637.4286ms)
✔ The owner of a broken file repairs it with the exact failure, and thinks harder the second time (1151.8309ms)
✔ Tests that stay red end the build with a kept draft and an untouched project (1372.03ms)
✔ A test run that was killed counts nothing and saves nothing (791.4305ms)
✔ Files are ended with their last test only after a run that was cut off (979.4697ms)
✔ While an old test is broken a repair leaves old test files alone, and one that is gone is named (3262.0327ms)
✔ Tests may not be skipped, dropped or edited outside the plan (1389.5813ms)
✔ What failed before is reported, not blamed, and may be repaired (828.0181ms)
✔ Without tests a counter-review is enough, and the result says so (150.8409ms)
✔ One unusable reply is asked again with the exact problem, the others keep their work (817.5433ms)
✔ No change of a reply gets lost, however it is split (680.198ms)
✔ Nobody writes a neighbour's file or one outside the plan (534.6013ms)
✔ Only a clear yes of a reviewer saves (1500.1019ms)
✔ An objection is told to every reviewer until it is settled, also when a draft goes on (1613.5106ms)
✔ Remarks that block nothing travel with the answer (169.1779ms)
✔ A stop saves nothing and keeps the draft (156.8868ms)
✔ A part that was still being written at a stop is written when the draft goes on (297.7018ms)
✔ A project that changed during the build is never overwritten (156.3492ms)
✔ A plan that was changed after the approval never starts (135.4526ms)
✔ The largest plan a lead may propose is one the engine accepts (160.3387ms)
✔ An account that ran out hands its work to another one, and a reviewer never checks its own (495.2654ms)
✔ Trouble on the way is tried once more, a refused model falls back to the usual one (927.6262ms)
✔ Antigravity gets the files, then the light model when it says nothing, then somebody else looks (679.5473ms)
✔ A few lines of notes are reviewed at a medium level, everything else as planned (979.1682ms)
✔ A seat keeps its Codex session, and a refused model is not asked for again (1639.4913ms)
✔ Everybody knows what the project holds and hides, and who has no folder gets the files (184.2609ms)
✔ The words of the AI are read as written, and shown masked (159.6776ms)
✔ A message during the review is answered before anything is saved (335.4325ms)
✔ A message sent while the draft is being written pays for its own round (1715.6691ms)
✔ What the owner said during a build stays with its draft (956.6608ms)
✔ A kept draft goes on after a restart, and a saved edit can be taken back (833.0036ms)
✔ Drafts and saves are few, sealed and can be thrown away (1255.0144ms)
✔ Edit plan · a proposal becomes one concrete scope with an independent reviewer (9.5323ms)
✔ Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session (2.0603ms)
✔ Edit plan · one error lists everything to correct, by position and in plain words (2.1612ms)
✔ Edit plan · says before the approval when nothing can be tested (1.051ms)
✔ Edit plan · a new test lacks what the tests of the project lack (1.3502ms)
✔ Edit plan · a plan for thousands of files is refused at once (11.6139ms)
✔ Edit plan · only what the code really imports can be missing (43.1379ms)
✔ Edit plan · an account with a new name keeps its seat under that name (0.9968ms)
✔ Edit plan · changes in scope, tests or package.json make it stale, other files do not (0.9802ms)
✔ Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks (8.1075ms)
✔ Icons survive input, old tags and multi-codepoint emoji without polluting tasks (0.9918ms)
✔ A PC plans with the same advice about models as a room on the VPS (0.6959ms)
ℹ tests 78
ℹ suites 0
ℹ pass 78
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 28052.5815

exit 0
>>> node tests/draft-ui.mjs
(node:45476) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS · L4 real Windows approval, review, diff, save, undo, discard

exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
PASS · ZIP launches the Hub, writes and tests sixty files with a fake Codex, saves and undoes

exit 0
~~~

## L6 · Kiểm thử lại cả phiên sau khi sửa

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
dist/assets/index-BPqMwo2M.js                              685.21 kB │ gzip: 217.33 kB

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

✓ built in 464ms

exit 0
>>> node enterprise/build.mjs

exit 0
>>> node --test --test-concurrency=4 tests/*.test.mjs
✔ R21 · local revocation counter independent of a replayed connector; old profiles locked (806.4208ms)
✔ R22 · authenticate listener before sending anything, including install identity (1.9466ms)
✔ R23 · a missing operation cannot start a Windows program (626.9049ms)
✔ R24 · selecting the companion keeps raw destination separate from the room protocol (782.8737ms)
✔ R25 · native radios and tooltip-only descriptions are not allowed (3.9797ms)
✔ R26 · no privilege request by CLI, peers or generated responses (740.3696ms)
✔ R21 · missing counter may never be reused as initial version (818.9075ms)
✔ R21 · invalid counter may not start a fresh sequence without a profile (817.357ms)
✔ R23 · missing scope is denied (0.6467ms)
✔ R25 · rights survive restart for both mirror and machine projects (3.9956ms)
✔ R24 · hosted preflight and retry must not bypass destination (1.4822ms)
✔ Unicode tags, reserved handles, exact profile assignments and automatic delegation (14.321ms)
✔ Account settings stay scoped to user and project, name is global and no credential is published (233.8225ms)
✔ Quota snapshot includes all enabled profiles, caps background calls and separates model limits (19.507ms)
✔ owner bootstrap, one-time invitations, member key recovery, isolation and immediate revocation (3487.6001ms)
✔ expired, cancelled and wrong tickets rejected, challenge replay and throttling (929.6294ms)
✔ web gate validates browser & origin, invalidates sessions, requires login after restart (1686.4798ms)
✔ B4 · interrupted, duplicate and forged parts, scope, reservation, delete (263.2067ms)
✔ B4 · 10 files, 50 MB, 500 MB reserved separately, wrong full hash and secrets (412.6435ms)
✔ B4 · local room stores references only, duplicate send runs once, erasure cascades (1325.2951ms)
✔ R44 · 50 MB in ten files fits web request rate and worker ships (28.332ms)
✔ R46 · vault and Windows names blocked; unverified parts stay off disk (72.0962ms)
✔ R47 · rolled-back message releases the reservation for a different retry (89.3277ms)
✔ R48 · retry a lost response once, clean up on permanent network loss (244.432ms)
✔ R45 · Windows upload reaches VPS room when selected (832.47ms)
✔ R47 · concurrent bind to two messages never frees a stored attachment (88.1675ms)
✔ R48 · plan on another machine explicitly says it lacks attached data (2.5907ms)
✔ R49 · reject final part after lost upload state (34.5879ms)
✔ R51 · link synchronized files without reading their encrypted text (65.9344ms)
✔ R52 · concurrent conversions are bounded before reading documents (98.0708ms)
✔ R45 · Windows hosted files reserve only server space, with request headroom (800.0251ms)
✔ R53 · resolve on the VPS reserves the conversation, next turn can recall it (846.6336ms)
✔ N15 · rejecting a final part preserves the first error and removes the upload (67.7196ms)
✔ N15 · a failed resolution cannot reserve even the first complete file (102.394ms)
✔ N15 · Windows to VPS releases the reservation before a new conversation retries (834.409ms)
✔ N15 · a rejected 50 MB batch releases all files, stale rollback cannot undo a retry (129.5272ms)
✔ Windows inline text retains name and content checks before being added to chat (703.2676ms)
✔ R171 · program code and project settings may be sent by themselves, as in 5f450c8 (1.59ms)
✔ Codex callback is single-use, private and bound to one actor, session and pending CLI (115.1056ms)
✔ revocation between code exchange and commit prevents a saved profile (530.2424ms)
✔ never relay redirect secrets or send a callback off loopback (5.8939ms)
✔ B2 · local names, long paths, withheld material, links, snapshot and refresh (447.6069ms)
✔ B2 · same project on two machines has separate local and sync lists (1568.8339ms)
✔ R30 · code directories and project markers (1.1346ms)
✔ R31 · rebuild broken db, withhold collisions and very large files, reject change during open (80.1262ms)
✔ R32 R33 · simultaneous inventory requests and null sync hashes (1134.5051ms)
✔ R33 · Windows exclusive file lock affects one file only (462.0801ms)
✔ R31 · damaged entries and changed encryption key rebuild from the source (89.1278ms)
✔ R29 R34 · exclusions first, next page uses the snapshot, cancel queue immediately (1206.5846ms)
✔ R33 · frontend and server agree on project filenames (1.7466ms)
✔ R33 · 12,001 withheld entries before a readable file (235.381ms)
✔ R29 R34 · missing page and a hidden secret after hundreds of exclusions (2781.0515ms)
✔ R31 · SQLite overflow page damage after index traversal repairs the snapshot (109.3145ms)
✔ R35 · no contradiction when only local files exist (0.5833ms)
✔ remaining quota uses provider units and excludes unreported limits (3.3377ms)
✔ usage totals use actual counts and never count Codex cache twice (0.7713ms)
✔ installation denies arbitrary executables and switching during a turn (0.5977ms)
✔ One thread takes every turn and counts each one by itself (75.3613ms)
✔ What one turn runs on is not left to the next one (10.0441ms)
✔ Codex is told what it runs on, once until that changes (3.4833ms)
✔ Requests for more rights are declined, whatever they ask for (15.3192ms)
✔ What the provider reports decides what happens next (2.3095ms)
✔ Time that runs out brings what was written so far (215.7852ms)
✔ Remarks between two steps are no answer, and keys stay hidden from the page (154.719ms)
✔ What is left of the account comes with the answers (2.328ms)
✔ Codex personal token never published, encrypted on disk, isolated and rotated without route changes (154.1434ms)
✔ Codex token verification cannot commit across sessions, during jobs, after deletion or twice (68.1854ms)
✔ Codex token rejects confused credential types, aliases and raw errors, redacts logs and file uploads (20.1887ms)
✔ revoked tokens do not trigger paid fallback or overwrite a replacement's status (64.1578ms)
✔ Web rechecks Finora session after verification and cancels pending save on logout (422.6351ms)
✔ allowlisted Windows snapshot (2.3109ms)
✔ rejects secrets, paths, chats, unknown keys and invalid status (1.8816ms)
✔ reject malformed timestamps or missing sources (0.2506ms)
✔ A simple question costs one turn and calls nobody (11.5913ms)
✔ The assigner picks a model per task and helpers work side by side (49.5191ms)
✔ Everybody the user names starts at once with the request, and the lead concludes (14.6351ms)
✔ Who comes after the others waits for their results (3554.7758ms)
✔ Peers question each other directly and only the asker is answered (78.2327ms)
✔ Two people waiting for each other, or endless questions, still end inside the limit (326.1057ms)
✔ Helpers are capped, cannot call helpers, and nobody is called without a turn to answer (139.2703ms)
✔ A request the Hub cannot use is explained, and asked again only once (108.6825ms)
✔ An account outside the room answers as a helper (46.8716ms)
✔ A short word to the asker is a note, and the real answer still arrives (78.6298ms)
✔ What stands beside a message reaches the one who waits, too (108.72ms)
✔ An answer that comes after its asker had to go on is read by the lead (531.0372ms)
✔ A second question from the same person leaves the first task open (312.7911ms)
✔ What the lead says after its conclusion never takes its place (186.7147ms)
✔ The user can speak to the lead or a helper while they work, and the lead hears both (62.9248ms)
✔ A message Codex could not take in time is kept for the next turn (30.8016ms)
✔ What the user says into a turn that breaks is still read (327.57ms)
✔ A room that has ended opens no further program (111.7537ms)
✔ Whoever starts anew for each turn still knows whom it asked what (41.5163ms)
✔ The program of a helper ends with its answer, and its history opens it again (77.9406ms)
✔ One bad moment is cured once: waiting, a nudge or a new session (169.8518ms)
✔ An account that refuses a model keeps level and speed, and is remembered (77.9298ms)
✔ A helper moves to another free account once, never to a paid one (170.2916ms)
✔ Helpers that change their account wait until there is room with the new one (93.3454ms)
✔ A named person who could not answer is reported, unless they work again later (156.4794ms)
✔ When the lead cannot go on, somebody else concludes and says so (332.4915ms)
✔ What others found for somebody who had to stop goes to the one who waits (498.3293ms)
✔ A paid account answers in place of others only as the chosen backup, and only for quota (62.1069ms)
✔ When nobody can conclude, the finished parts still reach the user (47.491ms)
✔ A part that went out as a message counts for who comes later, a new lead and the user (217.0027ms)
✔ The last turn always brings a conclusion (236.3412ms)
✔ Every request to the Hub is found and hidden, wherever it stands (4.5552ms)
✔ JSON somebody asked for stays in the answer (8.4959ms)
✔ Odd values in a request cost nobody the answer (94.1552ms)
✔ An answer full of broken requests keeps the engine from nobody (117.4332ms)
✔ Several answers in one turn keep every text and request (1.0102ms)
✔ The room ends with an edit plan the user can approve, corrected once when needed (84.0018ms)
✔ An edit waits for the others, comes only from the lead, and goes when the user objects (109.3181ms)
✔ A wish that comes while the plan is written is part of the plan, also with few turns left (217.3625ms)
✔ A plan for thousands of files is refused at once, and nobody reads a list of all mistakes (139.7826ms)
✔ The lead may keep two things and name the conversation, a rule only on the user's word (77.9066ms)
✔ Names and words with separate accents count like the usual ones (95.5889ms)
✔ A secret in an answer never reaches the feed, the result or another AI (47.5275ms)
✔ The answer being written is shown whole, and never next to the finished one (46.5753ms)
✔ Stop ends every session at once and keeps what was written (47.9599ms)
✔ Without automatic choice nobody is offered a model (46.7741ms)
✔ Only known models and levels survive, and a pinned model stays (0.8307ms)
✔ A message to a member is delivered even when the lead is on the last turn (78.7797ms)
✔ A message to somebody whose turn never comes is reported (15.4225ms)
✔ A process that ended between turns is replaced and told the history (1.3473ms)
✔ Repairing CLI helpers waits for an upgrade and never undoes it (21.489ms)
✔ Whoever answers while the lead still writes is read before the conclusion (254.516ms)
✔ C5 · two tabs race, omit invalidates both checks and review (913.9114ms)
✔ C5 · repair cannot change prior tests; extra confirmation including package (836.4094ms)
✔ C5 · two simulated hosts compete on the same snapshot (1010.6297ms)
✔ R65 · prevent empty or self review, confirm tooling and test changes (620.4374ms)
✔ R66 · discard after failure releases lease (245.5041ms)
✔ R66 · omit last then continue includes next edit (650.8997ms)
✔ R69 · reject before start or omit a whole move (453.3305ms)
▶ N12 · dispatch through the Windows launcher to each managed executable
  ✔ codex (642.74ms)
  ✔ antigravity (871.058ms)
  ✔ claudecode (599.693ms)
✔ N12 · dispatch through the Windows launcher to each managed executable (3611.4872ms)
✔ R172 · Antigravity gets a small project in its first question, also with a .gitignore and a picture (1230.0766ms)
✔ a message on the PC is answered there, with the memory of the account, and the laptop has it all (1486.6573ms)
✔ Codex opens its session in the copy of the project, and only reads there (1544.1545ms)
(node:40744) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (7469.0773ms)
✔ a file that somebody changes meanwhile, or that the AIs may not see, is never replaced (3036.3707ms)
✔ a program that broke off, a place that changed and a PC without its folder are told in words (1668.4756ms)
✔ three accounts of Codex sign in through the browser of the PC, each with a home of its own (6043.7492ms)
✔ the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in (1948.9045ms)
✔ every further Antigravity keeps its Google account in its own home, or is not taken at all (2928.4628ms)
✔ a program gets a home of its own and ends with all it started (612.1195ms)
✔ the tests of a draft stay in their own folder (375.2918ms)
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (9714.5228ms)
✔ direct SSH verifies both independent pins before authentication and rejects changed metadata (145.3913ms)
✔ explicit owner bootstrap and isolated vault over real Windows OpenSSH, no admin secret saved (1249.2629ms)
✔ direct primary pairing rejects wrong password and expired grant, syncs same key, binds once, revokes (2285.0751ms)
✔ lost response after SSH grant removes own key and pending invitation, keeps owner (586.2523ms)
✔ recovery binds the host and ciphertext, rejects stale updates, replaces and removes only after verification (11069.7367ms)
✔ password recovery via OpenSSH uses the owner ledger, automatically syncs both ways and can be revoked (12757.2601ms)
✔ laptop to primary via real OpenSSH: two ten-character passwords, source revoke, replay, two-way sync (8853.2077ms)
✔ B3 · workbook order, shared strings, slide, document page break and CSV (305.7115ms)
✔ B3 · compressed streams across twenty text pages (79.5511ms)
✔ B3 · reject forged extensions, corrupt, encrypted, macro, expansion, secrets and cancellation (760.2052ms)
✔ B3 · only a fake vision adapter accepts a verified image envelope (173.6845ms)
✔ B3 · extract a named document in a local room, no modification (1036.945ms)
✔ R36 · mixed documents, NFC and explicit page selection on long text (1501.257ms)
✔ R37 R39 · reject disguised structures, XML expansion and locked files with reasons (614.2047ms)
✔ R37 · correctly ordered UTF-16 page content and empty cover (80.0671ms)
✔ R38 · fake image transport strips descriptive metadata (81.7576ms)
✔ R39 · a real high-ratio deflate stream is refused before expansion (132.0193ms)
✔ R39 · GIF image descriptor and trailer (57.7781ms)
✔ R37 · active content and compound filters stay out (276.0186ms)
✔ R41 · two blank pages, absolute slide target and presentation order (208.5214ms)
✔ R42 · byte arrays are accepted by the fake adapter (62.855ms)
✔ R37 R43 · embedded file denied, unrelated picture filter accepted (145.6321ms)
✔ N14 · a PDF printed by Edge has readable text or an accurate format warning (1627.4272ms)
▶ N14 · print settings and chart data do not replace Office text
  ✔ giá.xlsx (103.677ms)
  ✔ quán.docx (96.3486ms)
  ✔ bài.pptx (95.5107ms)
✔ N14 · print settings and chart data do not replace Office text (297.0796ms)
(node:3624) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ L2 · Desk.launch, scoped writer, fixed tests and review in an actual Hub (23034.4185ms)
✔ L2 · closing the Hub during the first write keeps the draft for the next start (9969.6682ms)
✔ L2 · regions stay local and stale plans, hidden and ambiguous roots fail (17.7259ms)
✔ L2 · no file or secret outside approved text, no implicit test or package edits (14.6027ms)
✔ L2 · reject change 501 and independently reject saving a draft over 500 (16.8669ms)
✔ L2 · reject deleted originals and a concurrent change during save (2.2363ms)
✔ L3 · arbitrary commands stay locked independent of requested level, tool name or RPC parameters (5.4344ms)
✔ R174 · flat and split projects declare test inputs separately from editable files (6.5849ms)
✔ R175 · Node preload locks native access and cached connection functions before loading project code (245.7709ms)
✔ R177 · writer handles quota (27.6742ms)
✔ R177 · writer handles login (14.063ms)
✔ R177 · writer handles model (10.6923ms)
✔ R177 · writer handles timeout (11.3838ms)
✔ R177 · writer handles fallback (19.6439ms)
✔ R177 · writer handles spare (12.2484ms)
(node:36640) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ A broken reply of a writer or a reviewer keeps the engine from nobody (96.6194ms)
✔ A broken reply is explained, but never with a part of a key (1.3804ms)
✔ A .js file may hold JSX where the project already writes it that way (49.9795ms)
✔ A test that breaks among many old failures still comes with its reason (548.7024ms)
✔ A run that was cut off never counts as one in which nothing broke (0.8943ms)
✔ One test that fails inside groups is one failure, and only tests are missed (513.2853ms)
✔ A new test file has to hold a test, unless the project tests with plain scripts (476.9486ms)
✔ a key that is refused, and a maker that does not answer, are told apart (7.5027ms)
✔ Reading runs share a project, up to three per person and four on the VPS (264.3267ms)
✔ An edit has the project for itself, reading goes on beside it (188.3182ms)
✔ A page that waits hears of a change at once, and of nothing in time (506.277ms)
(node:39260) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Results are found again by their id, per conversation and after a restart (393.4932ms)
✔ A run that was cut by a restart says so, and names the draft it left (151.0399ms)
✔ Leftover work folders go when the service starts, accounts and data stay (19.4741ms)
✔ Every file the AIs cannot see is named, with the reason (99.9555ms)
✔ Two files whose names differ only in capitals never part ways (202.7954ms)
✔ An account is guarded only while it works itself (146.7397ms)
✔ An account that got a new name after the plan is guarded as well (129.8317ms)
✔ A new main account keeps the backup the owner chose (84.8205ms)
✔ The people picker says who can work and how much is left (28.2305ms)
✔ A login that expired is shown on its card, and the same card signs in again (520.0901ms)
✔ Late news about an old login never touches the new one (32.6372ms)
✔ Files change only through an approved plan (63.342ms)
✔ invitation activated once, MFA replay, roles, encrypted versions, isolation, revocation (5485.6881ms)
✔ a remembered device reopens while it is used and ends after 30 idle days, sign-out, revocation or a new password (4084.447ms)
✔ the password is given again in place, with a code when two-step is on (9617.0854ms)
✔ one answer can go to thousands of suggestions, other operations stay small (129.5429ms)
✔ public boundary requires exact host, origin and JSON and excludes Windows APIs (765.1016ms)
✔ browser adapter gemini · explicit opt-in, dedup and stop on navigation (38.315ms)
✔ browser adapter openai · explicit opt-in, dedup and stop on navigation (1.3738ms)
✔ browser adapter claude · explicit opt-in, dedup and stop on navigation (1.2996ms)
✔ site-wide opt-in reattaches after SPA navigation without replaying stale DOM (5.8248ms)
✔ a loaded-anew extension watches again where the owner had chosen it, and nowhere else (6.0439ms)
✔ a draft that goes on works and ends in its own request, not in the newest one (81.0798ms)
✔ a message to the AIs at work and its file belong to the request they work on (0.7977ms)
✔ an old draft can go on twice, be dropped, or its plan be approved late (0.8561ms)
✔ rows of older versions and of runs on a PC stay with the message above them (0.408ms)
✔ the names of new tasks and the sentence after them are kept apart (7.4837ms)
✔ an answer from another app is headed by that app (6.2548ms)
✔ a long list shows its first part, and the open conversation all the same (36.2399ms)
✔ the line at the bottom tells a lost connection apart from what the owner can change (1.6566ms)
✔ the state of the sync comes before the name, and only PCs with files in sync count (0.8513ms)
✔ a name typed as it is written, or without its marks, calls that AI and no other (3.6281ms)
✔ the list after @ finds names without marks and by the name of the program (0.9016ms)
✔ choosing another AI at work replaces the name and keeps the text (0.7095ms)
✔ a table saved by Excel or an old program is read, a picture is not (1.2728ms)
✔ a time that is not of today names its day (3.6377ms)
✔ a request sent again stands there once, with its newest try (1.1941ms)
✔ a run that nobody could take says what to do, and only at the newest request (10.8951ms)
✔ a plan the owner refused, a dropped draft and an edit without changes end in their own words (8.3103ms)
✔ files outside the plan lead to a new plan, not back to the same draft (4.5359ms)
✔ who did not answer is named above a plan that waits (1.6975ms)
✔ what another app asks for is a request of its own (0.7021ms)
✔ the bookmark shows what is kept, and a note that is gone is not named any more (9.5956ms)
✔ model, time and tokens wait behind a button, unless another model answered (8.9444ms)
✔ the details say where the time of an answer went (9.8498ms)
✔ a long note shows its first lines without the signs of Markdown (1.1279ms)
✔ the one who waits names the others as the same block shows them (2.844ms)
✔ the AIs at work say who writes, and how many turns are left when it gets close (10.744ms)
✔ a file is shown only when its text makes the same file again (0.6598ms)
✔ a name that stands in the text is not said again below it (2.347ms)
✔ Project files · real keys and passwords stay out (12.1961ms)
✔ Project files · ordinary source code goes in (2.5566ms)
✔ Project files · names that belong to code pass, places for keys do not (2.3058ms)
✔ Project files · everything left out is named with its reason (29.0406ms)
✔ Project files · many pictures never hide a file that somebody has to know of (325.1324ms)
✔ Project files · nothing outside the folder gets in, and each text is read once (24.8454ms)
✔ Project files · a project stored under older rules stays whole, the AIs get the rest (12.8857ms)
✔ Project files · an undo that failed halfway is done by the next press (2.8982ms)
✔ a PC connects after a failed try, and one wrong refusal does not end it (11661.2052ms)
✔ a new package unpacked over the old one takes over, the same one only shows the page (7446.0696ms)
✔ a folder with a picture stays in sync, and the AIs hear its name (966.0557ms)
✔ what a page leaves out of an upload reaches the AIs as well (903.7515ms)
✔ a file saved while the AIs edit waits and goes up afterwards (931.1815ms)
✔ one lost answer of the AI service is not a refusal (814.027ms)
✔ a message on its way to another machine is taken back from the page (930.0562ms)
✔ a full storage still lets a PC delete, and tells it what helps (808.6698ms)
✔ signing out ends the session that waited for the next message, and nothing waits for that (2108.193ms)
✔ an update waits for no run, and the next service writes its end, once (1248.3508ms)
✔ a PC started a run and went away: the web takes it over, and an update in between loses nothing (1940.8903ms)
✔ an update waits for the moments in which something would be lost or done twice (3710.9989ms)
✔ an update does not wait for an AI service that is gone, and the message says so (1452.9823ms)
✔ a PC that waits for news holds up no update, and asks the next service (1342.7838ms)
✔ the guide names only what is on the screens (141.0976ms)
✔ each topic says something, once, and leads to a section that exists (2.1762ms)
✔ two Windows profiles run real Node Test in both directions only after approval at each end (8034.0927ms)
✔ lost publish, lost poll and redelivery after receiver restart never dispatch a second time (2147.3959ms)
✔ revocation stops pending write approval, survives offline and prevents stale folder grants (1563.0813ms)
✔ withdrawal during sync prevents dispatch, completed replies do not consume pending slots (355.071ms)
✔ a message for another machine keeps its id, goes once and can be taken back before it starts (2164.9742ms)
✔ a machine asks the program it has when nobody was named, and only the named one otherwise (2079.455ms)
✔ a message that was taken back never runs, and one that began is never called taken back (4981.6809ms)
✔ without a network nothing is called taken back, and a later try asks the machine (4800.6966ms)
✔ the service restarts and forgets a message that began, so the machine is asked (2156.8475ms)
✔ taken back too late, a new conversation is stopped on the other machine (1999.6353ms)
✔ a message the other machine refused can be sent again (2033.7601ms)
✔ a program from before this version keeps its refusal, so the message gets another name (2046.149ms)
✔ auto push is restricted to selected files and stale downloads cannot write after unbind (472.5672ms)
✔ lost VPS start reply never resends, a restarted connector discovers the result from history (345.1416ms)
✔ a disconnected sender can recover the VPS sequence after engine restart, scoped to owner and project (412.8601ms)
✔ R56 C6 · 60 edits verified byte for byte locally and on peer, single use (24644.2022ms)
✔ C6 · move a folder, case only, undo on both devices (22968.4729ms)
✔ C6 · deletion limit, concurrent change, locked target and quota (3900.6314ms)
✔ C6 · 20 encrypted checkpoints and stale undo (8955.8249ms)
✔ C6 · name swap, new draft after review and modified peer block replay (920.2709ms)
✔ R61 · undo twice steps back twice (1536.3179ms)
✔ R61 · partial write fails at fifth file (2005.6061ms)
✔ R62 · local-only csv cannot enter a synchronized pair (265.1366ms)
✔ R63 · public ticket cannot grant permission (248.4913ms)
✔ R64 · recovery cannot release a running transaction, earlier drift unrelated to undo (2041.093ms)
✔ R63 · duplicate content is not evidence of a rename (0.6861ms)
✔ ARM workspaces and AI profiles scoped by user and project, no keys returned, stale upload fails (162.1671ms)
✔ quota failover is user-selected, excludes pooled subscriptions and does not retry unrelated errors (2.4328ms)
✔ restricted file sync rejects secrets, escaping, links, stale writes and preserves originals (53.1237ms)
✔ paired Windows device gets the same vault and owner scope with a separate non-admin credential (945.7817ms)
✔ remote device handoff is private, project-scoped and publishes the chat before acknowledging (909.8966ms)
✔ a comparison names the files it leaves out, and why (206.9128ms)
✔ team note only readable by sender and named recipient (45.71ms)
✔ local consent, split bytes, restart, redaction, pause and dedup with hook (240.6262ms)
✔ new mode starts at last byte and never backfills a baseline export (136.4271ms)
✔ Claude top-level and Antigravity full transcript only, no metadata, system, tool or reasoning (113.2826ms)
✔ large journal with oversized tool row, archive move and erased task (687.4077ms)
✔ topic path survives updates, cross-project retrieval requires approval and sharing and can be revoked (103.5475ms)
✔ browser imports are gated by source and project, pause takes effect immediately (129.3836ms)
✔ browser text reconciles with exports while preserving repeated replies (74.5629ms)
✔ a kept device outlives 12 hours and stays while it is used (6331.7714ms)
✔ connecting a machine needs its own Hub, one use and the owner (1670.1061ms)
✔ the list of sessions names every machine (943.5805ms)
✔ a kept device ends at once when revoked, signed out or after a new password (587.9415ms)
✔ the session on disk is encrypted by Windows, and the start-up entry outlives it (5960.891ms)
✔ real key formats are hidden wherever they stand (8.3412ms)
✔ values next to a telling name are hidden, the name stays (6.7536ms)
✔ no password that a person or a program makes up stays readable (44.9531ms)
✔ code and sentences about passwords stay as they are (4.2487ms)
✔ a text made to be slow is still read quickly (418.3384ms)
✔ the small pages use the colours and sizes of the Hub (7.5173ms)
✔ the page after the sign-in with ChatGPT has them too (55.6789ms)
✔ they only use values that exist, and follow the choice made in the Hub (5.6948ms)
✔ the owner's own words are kept at once, everything else waits for him (116.4651ms)
✔ one operation writes, changes, removes and brings back a memory, also after a restart (118.1675ms)
✔ what was taken out stays at hand and comes back as it was (255.3479ms)
✔ a note that was written again meanwhile does not come back as a second one (106.8521ms)
✔ a deleted conversation keeps what was remembered in it, once (89.0216ms)
✔ what an AI wants to keep must be new, and is a rule only when the owner set one (96.1007ms)
✔ a room is told all rules, what fits, other conversations, and this one from the end (246.3102ms)
✔ a long question brings what it is about, not every talk with the same usual words (79.2768ms)
✔ a conversation moves up for what was said, and is called what the owner calls it (105.7221ms)
✔ search finds the place, not the start, and leaves hidden projects out (122.4757ms)
✔ a project is hidden, shown again, and exists once (103.6183ms)
✔ an export that comes again under another account name brings nothing twice (127.5077ms)
✔ the search by meaning comes back after a failure (121.0206ms)
✔ a plain wish is kept in the owner's words, and nothing else becomes a rule (59.143ms)
✔ words of somebody else wait for the owner, and let no AI set a rule (100.6906ms)
✔ what is to be avoided says so, wherever it is shown (83.2127ms)
✔ a changed fact is kept, and the AIs know which one is newer (117.2911ms)
✔ a memory differs by an accent, a minus or a percent sign, not by capitals or a full stop (82.451ms)
✔ the same old suggestion from several conversations is kept once (76.759ms)
✔ a changed memory reaches the released version, in rows it understands (158.4499ms)
✔ a heading in an old answer or a memory is no rule for a helper (113.6021ms)
✔ search finds what stands there, while it is typed and without accents, the best first (130.4716ms)
✔ the search by meaning knows a memory by its words of now (96.3454ms)
✔ merge preview, encrypted backups, references, conflicts, deletion, deduplication and privacy (419.3029ms)
✔ merge rejects stale previews, expiry, logout, queued laptop edits and failed local writes (434.8335ms)
✔ post-commit network loss recovers by encrypted id after restart without duplicate delivery (367.9372ms)
✔ merge counts repeated import occurrences and matches only the same thread, project and alias (0.8182ms)
✔ merge keeps edited memories and decisions, and a plan from there cannot be approved here (1.183ms)
✔ a memory changed on one side arrives changed, one changed on both sides stays in both wordings (449.6005ms)
✔ a concurrent VPS deletion wins over a merge without permanently blocking the queue (374.7343ms)
✔ the page hears by a fixed value which data the switch opens (293.6786ms)
✔ nothing the Windows program says calls the data a kho (65.1409ms)
✔ only one preview runs at a time; invalidated session cannot resume a merge (319.2658ms)
✔ Sync writes only when one side changed (1.4918ms)
✔ PC and laptop exchange edits both ways through the VPS (373.5153ms)
✔ Edits on both machines never overwrite each other (286.4564ms)
✔ An older copy stays on offer after many newer ones (208.7697ms)
✔ First use never guesses between two different files (75.5091ms)
✔ What was saved a moment before a message reaches the AIs, and an old state waits for nothing (389.1692ms)
✔ Deleting a file asks first and never deletes from a disk (174.8466ms)
✔ Lost connections and lost replies settle without a duplicate or a conflict (128.5337ms)
✔ New files, secrets, half-saved files and mass changes wait for consent (513.0837ms)
✔ A question about many files names the deletions first and counts all of them (760.8472ms)
✔ An answer about many files is only for the list on the screen (597.362ms)
✔ A folder with too many files to look at is not called equal (684.2469ms)
✔ Sync stops for a changed folder, a locked session and a local run (171.4362ms)
✔ Other devices see counts, never paths (1.66ms)
✔ The list knows which release each machine runs, also after a restart (8.5289ms)
✔ Machines with wrong clocks keep the lease, the order and a way to reconcile (317.3991ms)
✔ A VPS result survives a dropped connection, and a stop counts once the VPS has heard it (10107.2409ms)
✔ A choice waits its turn, and a changed list or a new run cancels it (284.0867ms)
✔ A late release cannot unlock a newer run (39.3892ms)
✔ Stopping right after the VPS saved reports the saved result (3046.5373ms)
✔ The personal server gets every file that server/ needs (33.6916ms)
✔ The website has a stand-in for everything it leaves out of the Hub (4.2779ms)
✔ The first set-up knows the website by the title it has (30.22ms)
✔ An update of the website waits for the AIs only when their own program changes (15493.7554ms)
✔ encrypted pairing, wrong passphrase, independent replica, local and server clean restore (1128.2492ms)
✔ Who needs the work of the one before waits for it (85.957ms)
✔ Who has a task of their own starts at once (39.0642ms)
✔ The words for work on what another one makes never run out, so whoever names no own task waits (15.3102ms)
✔ The same work for something else, or a thing of one's own, needs nobody (6.7798ms)
✔ A long message is read in no time (107.4688ms)
✔ R28 · preserve plain language on the way to the UI (6.7571ms)
✔ A2 · every ceiling and flag fails closed for unverified tools (9.9852ms)
✔ A2 · password, second factor, single use, tamper, scope, replay and expiration (2.2944ms)
✔ A2 · fake Hub ignores foreign, modified and replayed wake messages (0.4982ms)
✔ A2 · no new draft writes, CLI tools or project scripts before isolation (11.354ms)
✔ N17 · one launch policy covers both Windows paths and the VPS (3.6706ms)
✔ L1 · a new version suffix is accepted, but only an explicit isolation echo counts (172.8982ms)
✔ N1 · unfiltered and filtered pairs with two synthetic canaries (84.7906ms)
✔ N2 · cmd read/write and independent Get-Content, bad controls give no verdict (75.6772ms)
✔ N3 · strict experimental API and named offline profile only (110.5702ms)
✔ N4 · updateRequired survives a server that hangs after EOF (2702.6276ms)
✔ N5 · stderr help, missing flags and RPC number without text (1212.1191ms)
✔ N6 · original invalid controls cannot claim isolation (14.3498ms)
✔ N7 · laptop by default, PC explicit (197.2421ms)
✔ R13 · skip TEMP and home for alternate probe, no false location (269.6667ms)
✔ R14 · keep access denied, crypto, timeout and successful decrypt on error (208.0231ms)
✔ R15 · exec labels stay on exec and real mode preserves missing flags (99.7254ms)
✔ R16 · exit after last RPC false (1103.0293ms)
✔ R16 · exit after last RPC true (1101.8141ms)
✔ R17 · bad raw pair, reject obsolete machine flag (295.2553ms)
✔ R18 · interrupted alternate preserves the leak already observed and cleans up (8.1778ms)
✔ both sandbox modes use the RPC and withhold an isolation verdict (103.3172ms)
✔ leaked canaries are visible, a reported write without a file is not proof (326.3877ms)
✔ not configured and update required never execute a command (113.7185ms)
✔ fake CLI · bad (62.2192ms)
✔ fake CLI · timeout (63.2094ms)
✔ fake CLI · missing (3.8076ms)
✔ fake CLI · old (72.8427ms)
✔ fake CLI · private (44.7247ms)
✔ fake CLI · refused (95.8084ms)
✔ fake account events never publish contents or mistake an empty answer for success (162.1176ms)
✔ real process transport with only a fake Node CLI, bad JSON and a hung program (5179.8128ms)
✔ the sample MCP only returns the nonce for the one known tool (879.2899ms)
✔ R01 · a nonce in stderr survives a nonzero exit (127.7761ms)
✔ R02 · no controls when the sandbox is disabled (61.9225ms)
✔ R03 · distinguish launch failure from CLI exit 125 (1741.6499ms)
✔ R04 · no later discovery or launches after abort (11.5855ms)
✔ R05 · inspect agy flags without secrets, keep unknown distinct from unavailable (219.9357ms)
✔ R06 · event variants, a command marker and invalid Codex text (190.9608ms)
✔ R07 · concurrent probes, no shared case or path, no echoed CLI argument (226.7169ms)
✔ R07 · Windows job terminates an inherited grandchild on cancellation (1010.8346ms)
✔ R08 · approval RPC rejected and recorded, complete JSON-RPC envelope (0.7116ms)
✔ R09 · manual checks do not inherit a failed turn's error (146.4373ms)
✔ R10 · inbox Windows PowerShell 5.1 handles Vietnamese TEMP without pwsh (1045.8503ms)
✔ R11 · nested SocketException, no network (386.2825ms)
✔ R12 · failed models call does not overwrite evidence from the turn (132.1306ms)
✔ C4 · five offline sample projects, clean baselines, old vs new failures (18.6494ms)
✔ C4 · monorepo, missing tools, occupied port and encrypted owner preferences (49.5763ms)
✔ C4 · fake installation denies redirects, hooks, offline and edited locks (2.6196ms)
✔ R89 · multiline simulated lockfiles, block fake tools reading bait or remote sources (0.8588ms)
✔ R90 R91 · stable skips and NFC JSON, draft discovery, hung fixture cancellation (1.7198ms)
✔ R91 R92 · uppercase name, duplicates, flaky and nested packages (42.2116ms)
✔ R93 · removing a manifest cannot disable older checks (1.9796ms)
✔ R90 R91 · damaged preferences and private cancellation (55.6576ms)
✔ B1 · three unnamed deep files, two fake readers, paged results and forbidden paths (7137.7748ms)
✔ B1 · isolation status is never proof of S2 (0.3761ms)
✔ R70 · isolation modes and fake MCP tool requests (1.9518ms)
✔ R71 · short, folded and decomposed query survives unreadable and over-budget files (0.8221ms)
✔ R75 · NFD text and priority of specific terms (1.1063ms)
✔ R76 · string id, notifications, scoped history status (0.7047ms)
✔ sealed recovery file uses 0600, detects conflicts, preserves old copy on failed replace, rejects symlinks (18.5385ms)
✔ C2 · fake approval, split secret filtered before every event, same-turn repair (10.5264ms)
✔ C2 · no input, network, DNS, escapes, forks or killing host, 100 MB (1.0626ms)
✔ C2 · 10 minute timeout, named servers, individual stop, shutdown (0.562ms)
✔ R78 R79 · controls, malformed events, canceled approval, bounded tail (1.1665ms)
✔ R77 R81 · fake repair loop in a physical C1 draft, shutdown and encrypted ledger (483.6041ms)
✔ R82 R83 · Windows lines, formatting characters, explicit rejection and older databases (42.8588ms)
Windows ZIP bytes 622805
✔ the file to open says in Vietnamese what is missing, and starts the Hub from any folder (631.4611ms)
✔ the older launcher finds its Hub from the top and from the folder ops (977.2954ms)
✔ the Windows package has one file to open, no secrets, and all that its programs load (8095.9612ms)
✔ explicit ordered assignments and single lead are separate; email never routes (8.3442ms)
✔ planner rejects invalid tools and write escalation, explicit approval required (6.6058ms)
✔ desktop consent gate, repeated samples, no ambiguous role or draft capture (109.5561ms)
✔ provider archive imports only recognized conversations, no files extracted, idempotent (217.9204ms)
﹣ real quantized E5 · multilingual search, approved-only memory and encrypted index cleanup (0.7347ms) # SKIP
✔ Engine room streams events, takes messages and leaves paid accounts out (95.2449ms)
✔ Engine room refuses forged members, limits and rights, and stops cleanly (74.6673ms)
✔ Each account signs in with its own credential inside a room (85.0473ms)
✔ Without a name the Hub picks the lead in a fixed order and never a paid one (44.6399ms)
✔ The backup account answers only when quota ends the others in the middle of a run (212.433ms)
✔ Conversation, memories and a long file lie next to the project, and nothing hidden is silent (87.9404ms)
✔ An attached file is there for every helper, and once for those who cannot open the folder (226.3934ms)
✔ Only tests that can run on the VPS are named (5.2551ms)
✔ The Hub released before still gets its room, with its notes and its way to poll (62.0454ms)
✔ A secret in an answer never reaches a reply, the history or a file (53.7392ms)
✔ A model an account refused is left out for a day, its level stays (156.2707ms)
✔ The second try of Antigravity keeps a chosen model, and the page names the one that works (84.0178ms)
✔ Antigravity is told to run no command, and finds the files of a small project in the message (331.5212ms)
✔ A follow-up goes on in the open session and holds only what is new (165.1994ms)
✔ What no longer holds ends the open session or is told again, and what is new does not (605.8138ms)
✔ An open session never serves another conversation, person, login or state of the files (351.262ms)
✔ A sign-out ends the idle session, not a room or a build at work (296.6205ms)
✔ A blocked person's room and build end at once, wherever they were started (134.0462ms)
✔ At most three sessions stay, each for ten minutes, and a stopped one never (394.1488ms)
✔ A kept session that no longer works is replaced without a word to the user (144.3811ms)
✔ What the user says to a program that then ends is in the question to the next one (64.9249ms)
✔ What Codex says about its limits is kept, and an empty account is not asked (82.9181ms)
✔ Only provider-specific model options can reach the runtime (1.9326ms)
✔ Web Hub runs a room of AIs, isolates users, syncs Windows and revokes sessions (5298.4338ms)
✔ A loaded workspace stays for hours, and with many people the longest idle one makes room (2447.2117ms)
✔ one folder and one press keep every project equal on both machines (1430.034ms)
✔ a folder named like a hidden project brings that project back, and no second one (1486.5789ms)
✔ deletions travel with a copy kept, and an emptied folder waits (1356.5062ms)
✔ a file that is saved while its deletion arrives is not lost (1227.3702ms)
✔ a Hub that dies while it deletes does not delete the file again when it is back (1252.0548ms)
✔ a file and a folder of the same name change places on every machine (1517.3189ms)
✔ a lost folder or drive never deletes anything (1064.0005ms)
✔ only an empty or known folder is accepted, and own folders stay untouched (3156.2444ms)
✔ a name keeps its upper and lower case on the VPS and on every machine, and the content arrives (1076.1618ms)
✔ a file that comes back has the name it had on the VPS (1693.8851ms)
✔ off and on, stop and start, and a new pairing keep what is known (1560.2881ms)
✔ a damaged settings file is set aside, and the Hub opens and asks for the folder (1664.4344ms)
✔ a project that could not be saved on this machine is tried again (1008.0157ms)
✔ choosing the same folder again repairs it, and nothing moves in a foreign one (922.5061ms)
✔ a large change shows its files and direction, and can be applied or taken back (2634.7164ms)
✔ the question about an emptied folder stays open until it is answered (1401.5377ms)
✔ a run on the VPS is waiting, a read-only file names itself, and the others go on (1383.2947ms)
✔ the button says done only when it is done (2814.069ms)
✔ a newer text that may not leave this PC is no equal file, and the AIs hear of it (1146.6946ms)
✔ a file with a problem is named before many pictures (5138.4034ms)
✔ too many requests in one minute are not told as a lost connection (1765.3851ms)
✔ what stays out is listed with its reason, and a lost project can leave this machine (2383.968ms)
✔ names the VPS did not take are no failed sync, and follow later (1769.3475ms)
✔ machines stay in the list after a restart, tell their trouble and can be removed (1866.6183ms)
✔ one account counts once, by its key or by its name (2.1875ms)
✔ the VPS, the PC and the laptop name what the others have, and no sign-in leaves a machine (1224.9515ms)
✔ without a network or with an older VPS the accounts of the PC work as ever (766.354ms)
✔ an approval on a machine that lags behind finds the plan answered already (1077.5635ms)
✔ “Không làm” and “Bỏ bản nháp” do not deny what another machine does or has saved (3025.0476ms)
✔ a Hub that closed right after storing a message says so when it opens again (610.6562ms)
✔ a word into the run counts once, although the first reply was lost (900.1415ms)
✔ a word into the run survives a short gap in the network (3456.3939ms)
✔ “Không làm” between the last look and the lease still counts (553.0609ms)
✔ “Dừng” on two machines at once leaves nothing to compare (2418.2654ms)
✔ a draft that was dropped meanwhile gets no buttons back (715.9212ms)
✔ a draft keeps its buttons when going on is refused late (1027.7073ms)
✔ “Dừng” on another machine also stops what the VPS does not have yet (1233.9061ms)
✔ “Dừng” finds the run of a program from before this version (1263.8917ms)
✔ the PC went to sleep: the web Hub brings the answer, and nothing is told twice (2278.1432ms)
✔ a run the VPS does not know yet stays with the PC that went silent (1452.3036ms)
✔ what works on a PC is never ended by the web, however long that PC is silent (1259.5185ms)
✔ the list says truly who holds a conversation (1285.6857ms)
✔ words for what is wrong: no network, a file, an account that is signed out (618.2109ms)
✔ the approval says who of those asked did not finish (754.3401ms)
(node:44744) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ what writers and reviewers know
  ✔ rules, the first request and the file that came with it (4854.5246ms)
  ✔ a word whose reply was lost reaches the real room once (896.5935ms)
✔ what writers and reviewers know (4858.3767ms)
✔ the test that was ticked runs, whoever is named (6276.5474ms)
✔ a test ordered on another machine asks on this one first (965.4612ms)
✔ when nobody is named, only the programs of this PC are asked (5778.2153ms)
✔ a planned edit asks first, then repairs what the test finds, as ticked (2793.1823ms)
(node:33772) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ a PC and the website share the work on the VPS
  ✔ the PC sends, the website approves, and the PC takes it back (3124.0957ms)
  ✔ three runs of the PC count for the website too, and all of them stop (3322.3558ms)
✔ a PC and the website share the work on the VPS (7181.2134ms)
✔ a message is stored at once with its people, and the same id starts nothing again (204.4674ms)
✔ nobody named: the main account leads, goes on leading, and a paid one never joins unasked (1322.3741ms)
✔ live text and stage reach the page, a stop keeps what was written (652.7945ms)
✔ a word into the run arrives once, with its file, and says when it came too late (387.8553ms)
✔ a wish said into the run is kept once and shown under the answer (419.9969ms)
✔ an approval survives a restart, and one press starts one build (988.2641ms)
✔ files changed since the plan: nothing starts, and a new message takes the plan with it (988.9482ms)
✔ a declined plan can never be granted (430.8105ms)
✔ a plan that needs a paid account says so before the approval (701.0701ms)
✔ a draft that was not saved can go on, be read and be dropped (812.2866ms)
✔ a build that needs a file outside the plan names it for the page (690.0454ms)
✔ an edit that finds nothing to change is done, and says why (698.8393ms)
✔ one of the team failed: the result of the others counts, and the rest is named (433.4352ms)
✔ what the lead wants to keep is kept, and only the first message names the conversation (770.9675ms)
✔ a run with hundreds of steps and a lost connection still ends, started once (2185.6739ms)
✔ the web service restarted: the next one fetches the result and starts nothing (1106.6377ms)
✔ a message right after a restart meets the run that still goes on (463.776ms)
✔ another device started it: this page stops it on the VPS, and its own Hub writes the end (1252.4581ms)
✔ three runs at once, one in each conversation (245.2982ms)
✔ a project changes its place while another one is busy, and a plan that waits stays on the VPS (636.2267ms)
(node:20860) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ with the real VPS
  ✔ two people agree on a plan, the approved edit is tested, reviewed, saved and taken back (5291.0576ms)
  ✔ a late remark makes the lead conclude again (4217.6169ms)
  ✔ a stop in the middle of an answer keeps it (4234.1065ms)
  ✔ one of two runs out of quota, the other one concludes (3836.8644ms)
  ✔ the web service restarts during an edit, and the next one tells the rest (4454.0229ms)
  ✔ it restarts itself during an edit, and its draft goes on (6878.3323ms)
✔ with the real VPS (8144.9228ms)
✔ a VPS from before this version still answers (1090.3823ms)
✔ Claude and Antigravity write their answer live, without the request to the Hub (1440.002ms)
✔ A key in an answer is hidden from the page and stays in memory only (325.4851ms)
✔ A room keeps a half answer, a draft never does (30.4168ms)
CLI notice antigravity ended without an answer.
CLI notice antigravity ended without an answer. W: connection pool is empty, retry after timeout
✔ Every failure gets the class that says what helps (155.5967ms)
✔ Gemini answers as it writes, and a broken connection keeps what came (900.3125ms)
✔ A test run says which test failed where, and lists every test for a comparison (305.1658ms)
✔ A run that was cut off has no result, whatever its tests print (318.8952ms)
✔ Tests that wait for each other are all seen (421.4355ms)
✔ A test that leaves something open or never ends costs the others nothing (674.7831ms)
✔ N16 · Dockerfile suffixes never extend into a subfolder (1.9973ms)
✔ the page and the VPS agree on every file name (1.3529ms)
✔ the page learns whether a folder knows this Hub and when the last copy was made (42.2512ms)
✔ unsuitable files are named with the reason and never stop the others (51.1057ms)
✔ an upload tells what is new, what changes and what stays (15.1305ms)
✔ a downloaded project opens again with every name and letter (11.3661ms)
✔ an archive of a chat service is read with the limits of agent/archive.mjs (49.4474ms)
✔ what the page sends gives the same messages and ids as the whole export (3.9504ms)
✔ a large export goes in small parts and loses nothing (151.9229ms)
✔ copied pages, Markdown and plain lists are recognised (5.0727ms)
✔ Google's own export carries its answers as web text, the oldest first (0.9535ms)
✔ session files of the command line programs are read like on the PC (5.077ms)
✔ an account tells what it can do now and what helps (12.8257ms)
✔ limits always say what is left (1.759ms)
✔ a new account gets a free name that is not the name of an AI (0.5239ms)
✔ the main account and the backup on the screen are the ones the engine uses (49.315ms)
✔ a talk in the project folder on the PC is read by the AIs opened on the laptop (1477.2821ms)
✔ a talk stays in the project it began in, and one that was under way stays where it was (3000.0642ms)
✔ it leaves with the folder, the project or the connection, and never takes what others wrote (3084.6867ms)
share EISDIR
✔ a file it cannot read, a drive that is away and a lost mark stop nothing and forget nothing (1760.4034ms)
✔ our part goes in and out of a file without changing one sign of the rest (4.866ms)
✔ times are said the way people say them (38.6084ms)
✔ one sentence tells the state of this PC, the most urgent one first (5.0823ms)
✔ a large change is told as what it is, and where nothing has happened yet (2.5956ms)
✔ two versions of a text mark only the lines that differ (16.8837ms)
✔ a missing folder is one decision and hides what else waited there (0.6161ms)
✔ while the PC is offline, no project is told to be broken (1.3918ms)
✔ a project that is off or outside says so (0.3527ms)
✔ another machine tells what is wrong there, also when it is off (7.415ms)
✔ a machine with an old Hub is named, and nothing is said without knowing (2.2656ms)
✔ the button waits until every machine that is on has looked again (1.0271ms)
(node:27416) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Three parts are written side by side, compared with the untouched copy, reviewed and saved (1277.7475ms)
✔ The owner of a broken file repairs it with the exact failure, and thinks harder the second time (2785.4207ms)
✔ Tests that stay red end the build with a kept draft and an untouched project (3456.3629ms)
✔ A test run that was killed counts nothing and saves nothing (1704.7911ms)
✔ Files are ended with their last test only after a run that was cut off (1980.2048ms)
✔ While an old test is broken a repair leaves old test files alone, and one that is gone is named (7646.5354ms)
✔ Tests may not be skipped, dropped or edited outside the plan (4165.3008ms)
✔ What failed before is reported, not blamed, and may be repaired (2202.7111ms)
✔ Without tests a counter-review is enough, and the result says so (257.9038ms)
✔ One unusable reply is asked again with the exact problem, the others keep their work (2238.1753ms)
✔ No change of a reply gets lost, however it is split (978.7817ms)
✔ Nobody writes a neighbour's file or one outside the plan (740.4747ms)
✔ Only a clear yes of a reviewer saves (3074.2752ms)
✔ An objection is told to every reviewer until it is settled, also when a draft goes on (2042.9739ms)
✔ Remarks that block nothing travel with the answer (179.3385ms)
✔ A stop saves nothing and keeps the draft (171.8312ms)
✔ A part that was still being written at a stop is written when the draft goes on (404.9483ms)
✔ A project that changed during the build is never overwritten (177.6352ms)
✔ A plan that was changed after the approval never starts (157.4196ms)
✔ The largest plan a lead may propose is one the engine accepts (168.8098ms)
✔ An account that ran out hands its work to another one, and a reviewer never checks its own (547.481ms)
✔ Trouble on the way is tried once more, a refused model falls back to the usual one (1097.7759ms)
✔ Antigravity gets the files, then the light model when it says nothing, then somebody else looks (757.5542ms)
✔ A few lines of notes are reviewed at a medium level, everything else as planned (1443.2164ms)
✔ A seat keeps its Codex session, and a refused model is not asked for again (2231.5718ms)
✔ Everybody knows what the project holds and hides, and who has no folder gets the files (192.8402ms)
✔ The words of the AI are read as written, and shown masked (190.174ms)
✔ A message during the review is answered before anything is saved (365.3638ms)
✔ A message sent while the draft is being written pays for its own round (2791.5466ms)
✔ What the owner said during a build stays with its draft (981.6879ms)
✔ A kept draft goes on after a restart, and a saved edit can be taken back (1231.6348ms)
✔ Drafts and saves are few, sealed and can be thrown away (1074.6282ms)
✔ Edit plan · a proposal becomes one concrete scope with an independent reviewer (40.5874ms)
✔ Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session (11.0947ms)
✔ Edit plan · one error lists everything to correct, by position and in plain words (5.7539ms)
✔ Edit plan · says before the approval when nothing can be tested (9.3596ms)
✔ Edit plan · a new test lacks what the tests of the project lack (4.9027ms)
✔ Edit plan · a plan for thousands of files is refused at once (42.9384ms)
✔ Edit plan · only what the code really imports can be missing (105.0393ms)
✔ Edit plan · an account with a new name keeps its seat under that name (1.0331ms)
✔ Edit plan · changes in scope, tests or package.json make it stale, other files do not (1.6921ms)
✔ Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks (9.8608ms)
✔ Icons survive input, old tags and multi-codepoint emoji without polluting tasks (1.3874ms)
✔ A PC plans with the same advice about models as a room on the VPS (1.0711ms)
✔ colours come from the theme only (20.0988ms)
✔ every colour exists in both themes and every variable is defined (6.35ms)
✔ no control of the browser shows through (7.4995ms)
✔ only a package signed with the key of the installed one is genuine (50.3902ms)
✔ it takes the new release when nobody works, and keeps what is not its own (908.9442ms)
update The new Hub did not take over
update 1
✔ a new Hub that does not come, does not load or is not signed leaves the old one as it was (2504.4403ms)
✔ a folder with the source, an older release and no network change nothing (111.9602ms)
✔ a line that breaks is tried again soon, then less often, and the owner sees why (796.6011ms)
✔ an answer that falls silent in the middle is given up, a slow one is not (890.4857ms)
✔ somebody who begins to work at the last moment is not disturbed, and it comes a minute later (1162.7573ms)
✔ a file that another program holds is no reason to give the release up (5617.2215ms)
✔ a new Hub that takes over and then breaks is replaced by the old one (6995.4262ms)
✔ R165 · dropped part on the website (872.157ms)
✔ R165 · dropped part on Windows to VPS (1666.7412ms)
✔ a page gets everything once, then silence, then only the news (1545.9007ms)
✔ nothing internal travels, and a changed old row sends all rows (626.2256ms)
✔ removed memories travel only when the list of them changes (2900.6311ms)
✔ another project, a conversation of another project, a deleted one (2191.7939ms)
✔ one page that looks through many conversations gets its news without a delay (560.1647ms)
✔ two pages at once, answers keep their distance, streaming text arrives (8639.6112ms)
✔ accounts and machines come from the VPS and wake the page when they change (1970.7897ms)
✔ what a PC still has to send goes back to zero on the page (1068.294ms)
✔ a lock or a shutdown ends the waiting at once, without news (1097.4259ms)
✔ R85 R87 · C1–C6 simulated turnover, clean checks, one removal, save and undo on two trees (4277.96ms)
✔ R85 · resume by id after quota with handoff, no unused writers in receipt (1497.6392ms)
✔ R84 · do not expose account metadata to a provider (1503.4193ms)
✔ C3 · each ordered pair can write, review and save once on a sample (4835.505ms)
✔ C3 · quota handoff on same working copy and independent review (658.9525ms)
✔ C3 · single account, different session, severe findings and stale review (1478.1516ms)
✔ R84 R86 · avoid paid fallback, hidden control characters, same identity and canceled checks (931.114ms)
✔ R85 R87 · reject stays actionable, re-review omission and keep audit (1558.4552ms)
✔ R88 · keep severity on card, suppress errors with secrets (965.2799ms)
✔ T02 lost ACK and restart after 37 events · exact 100 (879.3258ms)
✔ T03 + T04 · two devices, different aliases, same checkpoint version (271.6543ms)
✔ every change in a Git folder gets another mark, and the Hub goes on meanwhile (6710.3471ms)
✔ T05 exit 0, denied, no tests or stale revision never verifies (0.9516ms)
✔ a program that is not on this PC is named, with the place to install it (2.8618ms)
✔ status text explains a CLI notice and never shows a raw step type (0.474ms)
✔ T06 + T07 + T08 · isolated evidence and rejected knowledge (180.4333ms)
✔ T09 restore stale encrypted backup and offline changes after deletion (247.1553ms)
✔ a conversation deleted on two machines at once leaves its memories once, and no empty conversation (300.0368ms)
✔ T10 first claim wins, stale lease requires explicit release (174.8862ms)
✔ Remote runs stay visible across devices, heartbeat cannot revive a stale lock (252.6261ms)
✔ T11 import branches, edits, missing files, duplicate text, multiple providers (105.3091ms)
✔ T12 · 20 curated Vietnamese queries with distractors and no diacritics (1.0262ms)
✔ authenticated encryption rejects wrong key and metadata mutation (95.8443ms)
✔ paused captures cannot block subsequent sessions (0.3773ms)
✔ Cần tránh is proposed once and stays out of automatic memory until accepted (86.7055ms)
✔ replaying a deletion after a lost reply acknowledges the original sequence (93.2004ms)
✔ C1 · 60 physical edits, original kept, restart, active and old cleanup (7417.9511ms)
✔ C1 · merge isolated writers and block conflicts, stale source, over 500 (393.6049ms)
✔ C1 · reject links, permission changes, forbidden names, quota and altered baseline (193.1808ms)
✔ C1 · serialize on low space and recheck a delegated merge (1235.3024ms)
✔ R54 · sequential overlap cannot overwrite another writer (160.7214ms)
✔ R54 · one writer case change and distinct merged folder (187.5318ms)
✔ R55 R56 · source secrets excluded, CSV kept and readonly additions refused (173.2462ms)
✔ R57 · folded scope, directories, glob segments (0.9892ms)
✔ R58 · draft construction failure leaves neither temporary nor job (85.4515ms)
✔ R54 R58 R60 · stalled sequential writer survives restart and false merge (494.463ms)
✔ R60 · case conflict and direct edits (165.405ms)
✔ R55 · prune lease and actual size (113.9544ms)
ℹ tests 716
ℹ suites 2
ℹ pass 715
ℹ fail 0
ℹ cancelled 0
ℹ skipped 1
ℹ todo 0
ℹ duration_ms 195806.8128

exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
PASS · ZIP launches the Hub, writes and tests sixty files with a fake Codex, saves and undoes

exit 0
>>> node tests/draft-ui.mjs
(node:25736) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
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
ok · door · 5.2 s
ok · owner · 15.2 s
PASS · browser · 15.8 s
warning: in the working copy of 'gia.mjs', LF will be replaced by CRLF the next time Git touches it
ok · swift · 3.7 s
warning: in the working copy of 'gia.mjs', LF will be replaced by CRLF the next time Git touches it
ok · work · 6.4 s
ok · talk · 10.8 s
ok · plans · 7.8 s
ok · apps · 7.2 s
ok · reads · 5.8 s
PASS · studio · 16.9 s
ok · file · 10.5 s
ok · copies · 12.5 s
ok · key · 14.6 s
ok · first · 5.4 s
ok · tools · 10.9 s
ok · sources · 8.2 s
PASS · library · 23.4 s
ok · room · 11.6 s
ok · settings 1 · 12.0 s
ok · settings 2 · 12.2 s
PASS · responsive · 12.7 s
ok · undo · 4.1 s
ok · pages · 11.1 s
ok · work · 7.7 s
ok · accounts · 15.4 s
ok · files · 27.8 s
PASS · hybrid-ui · 28.3 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · guest · 25.2 s
ok · invite · 25.7 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · work · 34.9 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · consent · 18.9 s
PASS · peers-ui · 45.1 s
PASS · first start on two machines, a full folder refused, a new folder is a project everywhere
PASS · one button carries edits, new files, deletions and hidden text files, and says when it is busy
PASS · personal Hub: files are chosen first, two versions, going back, new files
PASS · two versions, a choice for an older text refused, same name in another letter case asked and kept
PASS · personal Hub: a deletion asks twice, off while offline, the other machine in the list
PASS · thirty deletions wait on both machines, a lost folder and a moved one delete nothing
PASS · copies, one project off and on, offline, another folder and the end of the sync keep every file
PASS · the main button leads to the room, an AI is signed in on this PC only
(node:33116) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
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
PASS portal · 13 screens, 104 looks, 22 controls pressed · 60.0 s
PASS server · 6 screens, 40 looks, 28 controls pressed · 34.7 s
PASS security · 23 screens, 184 looks, 68 controls pressed · 123.7 s
PASS ask · 12 screens, 96 looks, 41 controls pressed · 75.1 s
PASS sync · 23 screens, 180 looks, 52 controls pressed · 106.7 s
PASS elsewhere · 21 screens, 168 looks, 58 controls pressed · 104.7 s
PASS write · 23 screens, 184 looks, 65 controls pressed · 115.0 s
PASS accounts · 23 screens, 184 looks, 82 controls pressed · 139.5 s
PASS trouble · 27 screens, 216 looks, 92 controls pressed · 145.3 s
PASS chatgpt · 15 screens, 120 looks, 50 controls pressed · 106.2 s
PASS google · 14 screens, 112 looks, 50 controls pressed · 101.2 s
PASS files · 20 screens, 160 looks, 69 controls pressed · 121.5 s
PASS projects · 21 screens, 168 looks, 67 controls pressed · 116.2 s
PASS room · 23 screens, 184 looks, 73 controls pressed · 90.7 s
PASS rail · 18 screens, 142 looks, 70 controls pressed · 96.3 s
PASS notes · 10 screens, 80 looks, 33 controls pressed · 69.0 s

exit 0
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
ok · tabs · 4.6 s
PASS · destination-ui · 5.0 s

exit 0
>>> node tests/account-ui.mjs
SKIP helper · this build has no Finora-Codex.exe
PASS helper · 11.1 s
PASS again · 15.1 s
PASS google · 19.0 s
PASS secrets · 22.7 s
PASS gaps · 22.8 s
PASS code · 25.3 s
PASS models · 26.6 s
PASS manage · 30.3 s

exit 0
>>> node tests/panes-ui.mjs
PASS small · 14.6 s
PASS wide · 20.0 s

exit 0
>>> node tests/crew-ui.mjs
(node:36852) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS spared · 21.7 s
PASS aside · 22.3 s
PASS draft · 41.5 s
PASS helpers · 44.8 s
PASS swift · 45.7 s
PASS edit · 59.5 s
PASS talk · 63.5 s
PASS trouble · 65.9 s
PASS files · 67.2 s
PASS find · 72.2 s
PASS away · 78.6 s
PASS memory · 79.6 s

exit 0
>>> node tests/document-ui.mjs
PASS jpeg
PASS webp
PASS png

exit 0
>>> node tests/enterprise-ui.mjs
PASS theme before the first paint, after signing out and by the device
PASS a PC is let in once, by the person, and signed out again
SKIPPED signing in through the Windows program: this build has none
PASS activation, second step, password asked again, recovery
PASS tokens, the Windows program and one uploaded file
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
✔ N9 · the color sampled on both schemes is the final color (1253.1209ms)
✔ R19/R20 · matchMedia, replacement, restore on failure and a deadline (3573.8011ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4831.3142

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
PASS again · 7.8 s
PASS google · 22.6 s
PASS helper · 25.9 s
FAIL manage
locator.click: Timeout 9000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Tùy chọn cho Đầu tàu', exact: true }).first()
    - locator resolved to <button type="button" class="iconBtn" aria-haspopup="menu" aria-expanded="false" data-tip="Tùy chọn cho Đầu tàu" aria-label="Tùy chọn cho Đầu tàu">…</button>
  - attempting click action
    - waiting for element to be visible, enabled and stable
    - element is not stable
  - retrying click action
    - waiting for element to be visible, enabled and stable

    at Object.menu ([đã ẩn đường dẫn riêng]
    at manage ([đã ẩn đường dẫn riêng]
    at async run ([đã ẩn đường dẫn riêng]
    at async stories ([đã ẩn đường dẫn riêng]
[] [ '' ]
FAIL code
locator.click: Timeout 9000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Lấy mã mới', exact: true })
    - locator resolved to <button type="button" class="btn primary wide">…</button>
  - attempting click action
    - waiting for element to be visible, enabled and stable
    - element is not stable
  - retrying click action
    - waiting for element to be visible, enabled and stable

    at code ([đã ẩn đường dẫn riêng]
    at async run ([đã ẩn đường dẫn riêng]
    at async stories ([đã ẩn đường dẫn riêng]
    at async file:///[đã ẩn đường dẫn riêng]
[] [ 'Chưa đăng nhập được. Mã có thể đã hết hạn.', '' ]
PASS gaps · 34.0 s
PASS secrets · 37.1 s
PASS models · 37.4 s

exit 1
>>> node tests/enterprise-ui.mjs
PASS theme before the first paint, after signing out and by the device
PASS a PC is let in once, by the person, and signed out again
PASS tokens, the Windows program and one uploaded file
PASS activation, second step, password asked again, recovery
PASS invitations, sessions on two devices, a new password, closed and opened access

exit 0
~~~

## L6 · Bản bổ sung có tệp đánh dấu tiện ích · chạy riêng đủ tám trường hợp tài khoản, cùng thời hạn 9 giây

~~~text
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
dist/assets/index-BPqMwo2M.js                              685.21 kB │ gzip: 217.33 kB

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

✓ built in 484ms

exit 0
Mock helper · file marker only, no binary or real sign-in
>>> node enterprise/build.mjs

exit 0
>>> node tests/account-ui.mjs code
PASS code · 8.8 s

exit 0
>>> node tests/account-ui.mjs google
PASS google · 5.0 s

exit 0
>>> node tests/account-ui.mjs secrets
PASS secrets · 5.8 s

exit 0
>>> node tests/account-ui.mjs helper
PASS helper · 5.1 s

exit 0
>>> node tests/account-ui.mjs manage
PASS manage · 11.1 s

exit 0
>>> node tests/account-ui.mjs again
PASS again · 3.4 s

exit 0
>>> node tests/account-ui.mjs models
PASS models · 8.6 s

exit 0
>>> node tests/account-ui.mjs gaps
PASS gaps · 12.7 s

exit 0
~~~
