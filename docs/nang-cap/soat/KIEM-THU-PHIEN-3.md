# Kiểm thử phiên 3 · Windows · 24/12/2026

Codex lưu phần kết quả cho Claude Code đối chiếu vì Antigravity báo nhật ký tới công cụ bị cắt ở vòng 56. Dùng dự án mẫu, AI giả và bản sao tạm. Không có tài khoản AI thật trong bộ thử.

## N12 trước sửa

Bản sao 041b63e với các bài ở e3bba4b. Trích dòng hỏng, bỏ ngăn xếp lỗi và nội dung trang thử. Cả ba AI trả cùng thông báo dưới đây.

~~~text
>>> node --test tests/desk-launch.test.mjs
  ✖ codex (1134.3957ms)
  ✖ antigravity (668.045ms)
  ✖ claudecode (574.6772ms)
✖ codex (1134.3957ms)
✖ antigravity (668.045ms)
✖ claudecode (574.6772ms)
Máy chưa chứng minh được lệnh của AI chỉ đọc trong bản nháp. Hub đang khóa chạy lệnh.
exit 1
>>> node --test --test-name-pattern=approved.edit.is.tested tests/desk.test.mjs
✖ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (3048.6345ms)
✖ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (3048.6345ms)
  +   'failed',
  +   'Máy chưa chứng minh được lệnh của AI chỉ đọc trong bản nháp. Hub đang khóa chạy lệnh.'
exit 1
>>> node tests/finora-windows-ui.mjs upgrade
FAIL · 5f450c8 → current · stay AssertionError [ERR_ASSERTION]: never: old Hub exits on manual takeover
update The new Hub did not take over
FAIL · 5f450c8 → current · update AssertionError [ERR_ASSERTION]: old Hub rolled back the signed update
exit 1
~~~

## Dựng và kiểm thử tự động

Mã ứng dụng b9c2c4c. Trích lệnh và mã thoát của bước dựng, giữ đủ đầu ra của bộ 698 bài. Bài liên quan mô hình E5 cần tệp mô hình thực.

~~~text
>>> npx tsc --noEmit
exit 0
>>> npx vite build
exit 0
>>> node enterprise/build.mjs
exit 0
>>> node --test tests/*.test.mjs
✔ R21 · local revocation counter independent of a replayed connector; old profiles locked (1878.9411ms)
✔ R22 · authenticate listener before sending anything, including install identity (16.0454ms)
✔ R23 · a missing operation cannot start a Windows program (1477.4094ms)
✔ R24 · selecting the companion keeps raw destination separate from the room protocol (2078.7293ms)
✔ R25 · native radios and tooltip-only descriptions are not allowed (21.1117ms)
✔ R26 · no privilege request by CLI, peers or generated responses (1396.0186ms)
✔ R21 · missing counter may never be reused as initial version (1579.3482ms)
✔ R21 · invalid counter may not start a fresh sequence without a profile (1735.6569ms)
✔ R23 · missing scope is denied (1.086ms)
✔ R25 · rights survive restart for both mirror and machine projects (5.8591ms)
✔ R24 · hosted preflight and retry must not bypass destination (2.7194ms)
✔ Unicode tags, reserved handles, exact profile assignments and automatic delegation (27.1618ms)
✔ Account settings stay scoped to user and project, name is global and no credential is published (829.8208ms)
✔ Quota snapshot includes all enabled profiles, caps background calls and separates model limits (104.9371ms)
✔ owner bootstrap, one-time invitations, member key recovery, isolation and immediate revocation (6651.318ms)
✔ expired, cancelled and wrong tickets rejected, challenge replay and throttling (1367.5007ms)
✔ web gate validates browser & origin, invalidates sessions, requires login after restart (3152.3855ms)
✔ B4 · interrupted, duplicate and forged parts, scope, reservation, delete (1199.7923ms)
✔ B4 · 10 files, 50 MB, 500 MB reserved separately, wrong full hash and secrets (1737.1934ms)
✔ B4 · local room stores references only, duplicate send runs once, erasure cascades (3781.5084ms)
✔ R44 · 50 MB in ten files fits web request rate and worker ships (35.967ms)
✔ R46 · vault and Windows names blocked; unverified parts stay off disk (189.2579ms)
✔ R47 · rolled-back message releases the reservation for a different retry (232.897ms)
✔ R48 · retry a lost response once, clean up on permanent network loss (771.3479ms)
✔ R45 · Windows upload reaches VPS room when selected (1472.275ms)
✔ R47 · concurrent bind to two messages never frees a stored attachment (342.8772ms)
✔ R48 · plan on another machine explicitly says it lacks attached data (9.1268ms)
✔ R49 · reject final part after lost upload state (139.1108ms)
✔ R51 · link synchronized files without reading their encrypted text (208.8468ms)
✔ R52 · concurrent conversions are bounded before reading documents (303.4597ms)
✔ R45 · Windows hosted files reserve only server space, with request headroom (1654.5266ms)
✔ R53 · resolve on the VPS reserves the conversation, next turn can recall it (1841.7749ms)
✔ N15 · rejecting a final part preserves the first error and removes the upload (94.4337ms)
✔ N15 · a failed resolution cannot reserve even the first complete file (250.0166ms)
✔ N15 · Windows to VPS releases the reservation before a new conversation retries (2098.1314ms)
✔ N15 · a rejected 50 MB batch releases all files, stale rollback cannot undo a retry (658.3558ms)
✔ Windows inline text retains name and content checks before being added to chat (1772.1834ms)
✔ Codex callback is single-use, private and bound to one actor, session and pending CLI (503.0907ms)
✔ revocation between code exchange and commit prevents a saved profile (1113.672ms)
✔ never relay redirect secrets or send a callback off loopback (19.0666ms)
✔ B2 · local names, long paths, withheld material, links, snapshot and refresh (4121.3391ms)
✔ B2 · same project on two machines has separate local and sync lists (3949.5021ms)
✔ R30 · code directories and project markers (14.069ms)
✔ R31 · rebuild broken db, withhold collisions and very large files, reject change during open (379.0253ms)
✔ R32 R33 · simultaneous inventory requests and null sync hashes (2525.2476ms)
✔ R33 · Windows exclusive file lock affects one file only (1489.8411ms)
✔ R31 · damaged entries and changed encryption key rebuild from the source (210.1142ms)
✔ R29 R34 · exclusions first, next page uses the snapshot, cancel queue immediately (3056.4474ms)
✔ R33 · frontend and server agree on project filenames (2.5757ms)
✔ R33 · 12,001 withheld entries before a readable file (562.7615ms)
✔ R29 R34 · missing page and a hidden secret after hundreds of exclusions (9919.5918ms)
✔ R31 · SQLite overflow page damage after index traversal repairs the snapshot (326.3213ms)
✔ R35 · no contradiction when only local files exist (1.1968ms)
✔ remaining quota uses provider units and excludes unreported limits (6.3398ms)
✔ usage totals use actual counts and never count Codex cache twice (1.5103ms)
✔ installation denies arbitrary executables and switching during a turn (2.7503ms)
✔ One thread takes every turn and counts each one by itself (111.8404ms)
✔ What one turn runs on is not left to the next one (40.127ms)
✔ Codex is told what it runs on, once until that changes (8.0807ms)
✔ Requests for more rights are declined, whatever they ask for (14.3135ms)
✔ What the provider reports decides what happens next (11.6569ms)
✔ Time that runs out brings what was written so far (215.5347ms)
✔ Remarks between two steps are no answer, and keys stay hidden from the page (169.3696ms)
✔ What is left of the account comes with the answers (5.6775ms)
✔ Codex personal token never published, encrypted on disk, isolated and rotated without route changes (569.1188ms)
✔ Codex token verification cannot commit across sessions, during jobs, after deletion or twice (636.6128ms)
✔ Codex token rejects confused credential types, aliases and raw errors, redacts logs and file uploads (238.803ms)
✔ revoked tokens do not trigger paid fallback or overwrite a replacement's status (227.5775ms)
✔ Web rechecks Finora session after verification and cancels pending save on logout (1266.2235ms)
✔ allowlisted Windows snapshot (4.9846ms)
✔ rejects secrets, paths, chats, unknown keys and invalid status (4.5289ms)
✔ reject malformed timestamps or missing sources (0.5473ms)
✔ A simple question costs one turn and calls nobody (78.6383ms)
✔ The assigner picks a model per task and helpers work side by side (41.2603ms)
✔ Everybody the user names starts at once with the request, and the lead concludes (46.3064ms)
✔ Who comes after the others waits for their results (5085.5955ms)
✔ Peers question each other directly and only the asker is answered (80.9515ms)
✔ Two people waiting for each other, or endless questions, still end inside the limit (336.0573ms)
✔ Helpers are capped, cannot call helpers, and nobody is called without a turn to answer (160.0494ms)
✔ A request the Hub cannot use is explained, and asked again only once (101.33ms)
✔ An account outside the room answers as a helper (62.4443ms)
✔ A short word to the asker is a note, and the real answer still arrives (60.3935ms)
✔ What stands beside a message reaches the one who waits, too (123.1571ms)
✔ An answer that comes after its asker had to go on is read by the lead (794.9229ms)
✔ A second question from the same person leaves the first task open (309.058ms)
✔ What the lead says after its conclusion never takes its place (174.5927ms)
✔ The user can speak to the lead or a helper while they work, and the lead hears both (82.0557ms)
✔ A message Codex could not take in time is kept for the next turn (45.6643ms)
✔ What the user says into a turn that breaks is still read (327.7878ms)
✔ A room that has ended opens no further program (115.6551ms)
✔ Whoever starts anew for each turn still knows whom it asked what (48.226ms)
✔ The program of a helper ends with its answer, and its history opens it again (79.1754ms)
✔ One bad moment is cured once: waiting, a nudge or a new session (168.5896ms)
✔ An account that refuses a model keeps level and speed, and is remembered (64.2038ms)
✔ A helper moves to another free account once, never to a paid one (204.1624ms)
✔ Helpers that change their account wait until there is room with the new one (141.1408ms)
✔ A named person who could not answer is reported, unless they work again later (188.9672ms)
✔ When the lead cannot go on, somebody else concludes and says so (361.6941ms)
✔ What others found for somebody who had to stop goes to the one who waits (540.3762ms)
✔ A paid account answers in place of others only as the chosen backup, and only for quota (60.5307ms)
✔ When nobody can conclude, the finished parts still reach the user (44.7957ms)
✔ A part that went out as a message counts for who comes later, a new lead and the user (242.021ms)
✔ The last turn always brings a conclusion (300.1388ms)
✔ Every request to the Hub is found and hidden, wherever it stands (29.9832ms)
✔ JSON somebody asked for stays in the answer (5.3789ms)
✔ Odd values in a request cost nobody the answer (151.2439ms)
✔ An answer full of broken requests keeps the engine from nobody (318.6038ms)
✔ Several answers in one turn keep every text and request (1.591ms)
✔ The room ends with an edit plan the user can approve, corrected once when needed (96.8026ms)
✔ An edit waits for the others, comes only from the lead, and goes when the user objects (92.5424ms)
✔ A wish that comes while the plan is written is part of the plan, also with few turns left (250.1256ms)
✔ A plan for thousands of files is refused at once, and nobody reads a list of all mistakes (569.0563ms)
✔ The lead may keep two things and name the conversation, a rule only on the user's word (79.7126ms)
✔ Names and words with separate accents count like the usual ones (81.0118ms)
✔ A secret in an answer never reaches the feed, the result or another AI (53.0647ms)
✔ The answer being written is shown whole, and never next to the finished one (49.5687ms)
✔ Stop ends every session at once and keeps what was written (51.6294ms)
✔ Without automatic choice nobody is offered a model (46.9125ms)
✔ Only known models and levels survive, and a pinned model stays (1.4501ms)
✔ A message to a member is delivered even when the lead is on the last turn (74.7288ms)
✔ A message to somebody whose turn never comes is reported (16.9197ms)
✔ A process that ended between turns is replaced and told the history (6.4604ms)
✔ Repairing CLI helpers waits for an upgrade and never undoes it (66.4692ms)
✔ Whoever answers while the lead still writes is read before the conclusion (267.9086ms)
✔ C5 · two tabs race, omit invalidates both checks and review (7006.6716ms)
✔ C5 · repair cannot change prior tests; extra confirmation including package (5003.8509ms)
✔ C5 · two simulated hosts compete on the same snapshot (5095.8477ms)
✔ R65 · prevent empty or self review, confirm tooling and test changes (2935.8193ms)
✔ R66 · discard after failure releases lease (2277.4799ms)
✔ R66 · omit last then continue includes next edit (2840.9729ms)
✔ R69 · reject before start or omit a whole move (3044.1545ms)
▶ N12 · dispatch through the Windows launcher to each managed executable
  ✔ codex (2777.1479ms)
  ✔ antigravity (2278.883ms)
  ✔ claudecode (1419.9928ms)
✔ N12 · dispatch through the Windows launcher to each managed executable (12387.0821ms)
✔ a message on the PC is answered there, with the memory of the account, and the laptop has it all (5664.4699ms)
✔ Codex opens its session in the copy of the project, and only reads there (4223.7306ms)
(node:26856) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (15044.8276ms)
✔ a file that somebody changes meanwhile, or that the AIs may not see, is never replaced (8351.5648ms)
✔ a program that broke off, a place that changed and a PC without its folder are told in words (4637.5589ms)
✔ three accounts of Codex sign in through the browser of the PC, each with a home of its own (16331.8229ms)
✔ the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in (3825.2947ms)
✔ every further Antigravity keeps its Google account in its own home, or is not taken at all (6979.1631ms)
✔ a program gets a home of its own and ends with all it started (2109.2712ms)
✔ the tests of a draft stay in their own folder (1088.7182ms)
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (22407.3369ms)
✔ direct SSH verifies both independent pins before authentication and rejects changed metadata (515.329ms)
✔ explicit owner bootstrap and isolated vault over real Windows OpenSSH, no admin secret saved (3474.1782ms)
✔ direct primary pairing rejects wrong password and expired grant, syncs same key, binds once, revokes (5100.6411ms)
✔ lost response after SSH grant removes own key and pending invitation, keeps owner (1616.6329ms)
✔ recovery binds the host and ciphertext, rejects stale updates, replaces and removes only after verification (17534.1657ms)
✔ password recovery via OpenSSH uses the owner ledger, automatically syncs both ways and can be revoked (13425.8579ms)
✔ laptop to primary via real OpenSSH: two ten-character passwords, source revoke, replay, two-way sync (18364.5321ms)
✔ B3 · workbook order, shared strings, slide, document page break and CSV (2424.2625ms)
✔ B3 · compressed streams across twenty text pages (190.8194ms)
✔ B3 · reject forged extensions, corrupt, encrypted, macro, expansion, secrets and cancellation (2007.0857ms)
✔ B3 · only a fake vision adapter accepts a verified image envelope (411.8071ms)
✔ B3 · extract a named document in a local room, no modification (2644.2872ms)
✔ R36 · mixed documents, NFC and explicit page selection on long text (4098.6293ms)
✔ R37 R39 · reject disguised structures, XML expansion and locked files with reasons (1078.6525ms)
✔ R37 · correctly ordered UTF-16 page content and empty cover (235.3907ms)
✔ R38 · fake image transport strips descriptive metadata (292.6214ms)
✔ R39 · a real high-ratio deflate stream is refused before expansion (384.6293ms)
✔ R39 · GIF image descriptor and trailer (141.954ms)
✔ R37 · active content and compound filters stay out (1151.6884ms)
✔ R41 · two blank pages, absolute slide target and presentation order (594.7724ms)
✔ R42 · byte arrays are accepted by the fake adapter (166.9828ms)
✔ R37 R43 · embedded file denied, unrelated picture filter accepted (331.6706ms)
✔ N14 · a PDF printed by Edge has readable text or an accurate format warning (16361.3672ms)
▶ N14 · print settings and chart data do not replace Office text
  ✔ giá.xlsx (243.7888ms)
  ✔ quán.docx (211.4232ms)
  ✔ bài.pptx (228.2259ms)
✔ N14 · print settings and chart data do not replace Office text (686.9402ms)
(node:22092) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ A broken reply of a writer or a reviewer keeps the engine from nobody (199.9379ms)
✔ A broken reply is explained, but never with a part of a key (1.5819ms)
✔ A .js file may hold JSX where the project already writes it that way (113.0994ms)
✔ A test that breaks among many old failures still comes with its reason (2030.1489ms)
✔ A run that was cut off never counts as one in which nothing broke (14.0134ms)
✔ One test that fails inside groups is one failure, and only tests are missed (2275.3621ms)
✔ A new test file has to hold a test, unless the project tests with plain scripts (1304.146ms)
✔ a key that is refused, and a maker that does not answer, are told apart (24.4901ms)
✔ Reading runs share a project, up to three per person and four on the VPS (1551.7293ms)
✔ An edit has the project for itself, reading goes on beside it (1236.3566ms)
✔ A page that waits hears of a change at once, and of nothing in time (852.4527ms)
(node:45592) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Results are found again by their id, per conversation and after a restart (1394.754ms)
✔ A run that was cut by a restart says so, and names the draft it left (536.6588ms)
✔ Leftover work folders go when the service starts, accounts and data stay (144.9935ms)
✔ Every file the AIs cannot see is named, with the reason (395.7943ms)
✔ Two files whose names differ only in capitals never part ways (465.932ms)
✔ An account is guarded only while it works itself (285.9566ms)
✔ An account that got a new name after the plan is guarded as well (336.8191ms)
✔ A new main account keeps the backup the owner chose (301.7812ms)
✔ The people picker says who can work and how much is left (111.2739ms)
✔ A login that expired is shown on its card, and the same card signs in again (2016.3775ms)
✔ Late news about an old login never touches the new one (148.0839ms)
✔ Files change only through an approved plan (150.0358ms)
✔ invitation activated once, MFA replay, roles, encrypted versions, isolation, revocation (10673.3202ms)
✔ a remembered device reopens while it is used and ends after 30 idle days, sign-out, revocation or a new password (7589.3554ms)
✔ the password is given again in place, with a code when two-step is on (18332.9746ms)
✔ one answer can go to thousands of suggestions, other operations stay small (462.0858ms)
✔ public boundary requires exact host, origin and JSON and excludes Windows APIs (1503.9786ms)
✔ browser adapter gemini · explicit opt-in, dedup and stop on navigation (59.5084ms)
✔ browser adapter openai · explicit opt-in, dedup and stop on navigation (6.4956ms)
✔ browser adapter claude · explicit opt-in, dedup and stop on navigation (7.258ms)
✔ site-wide opt-in reattaches after SPA navigation without replaying stale DOM (22.1191ms)
✔ a loaded-anew extension watches again where the owner had chosen it, and nowhere else (20.5902ms)
✔ a draft that goes on works and ends in its own request, not in the newest one (152.2942ms)
✔ a message to the AIs at work and its file belong to the request they work on (0.905ms)
✔ an old draft can go on twice, be dropped, or its plan be approved late (0.8887ms)
✔ rows of older versions and of runs on a PC stay with the message above them (0.4698ms)
✔ the names of new tasks and the sentence after them are kept apart (6.9617ms)
✔ an answer from another app is headed by that app (10.3577ms)
✔ a long list shows its first part, and the open conversation all the same (163.2344ms)
✔ the line at the bottom tells a lost connection apart from what the owner can change (2.2146ms)
✔ the state of the sync comes before the name, and only PCs with files in sync count (10.0271ms)
✔ a name typed as it is written, or without its marks, calls that AI and no other (15.6078ms)
✔ the list after @ finds names without marks and by the name of the program (23.8733ms)
✔ choosing another AI at work replaces the name and keeps the text (2.1943ms)
✔ a table saved by Excel or an old program is read, a picture is not (2.5841ms)
✔ a time that is not of today names its day (5.0231ms)
✔ a request sent again stands there once, with its newest try (1.3661ms)
✔ a run that nobody could take says what to do, and only at the newest request (76.6475ms)
✔ a plan the owner refused, a dropped draft and an edit without changes end in their own words (7.1313ms)
✔ files outside the plan lead to a new plan, not back to the same draft (2.9432ms)
✔ who did not answer is named above a plan that waits (4.7534ms)
✔ what another app asks for is a request of its own (1.2967ms)
✔ the bookmark shows what is kept, and a note that is gone is not named any more (18.3923ms)
✔ model, time and tokens wait behind a button, unless another model answered (38.7601ms)
✔ the details say where the time of an answer went (41.4019ms)
✔ a long note shows its first lines without the signs of Markdown (7.539ms)
✔ the one who waits names the others as the same block shows them (16.1589ms)
✔ the AIs at work say who writes, and how many turns are left when it gets close (29.048ms)
✔ a file is shown only when its text makes the same file again (3.2625ms)
✔ a name that stands in the text is not said again below it (7.741ms)
✔ Project files · real keys and passwords stay out (45.794ms)
✔ Project files · ordinary source code goes in (7.6806ms)
✔ Project files · names that belong to code pass, places for keys do not (20.1555ms)
✔ Project files · everything left out is named with its reason (147.6776ms)
✔ Project files · many pictures never hide a file that somebody has to know of (2574.6716ms)
✔ Project files · nothing outside the folder gets in, and each text is read once (141.18ms)
✔ Project files · a project stored under older rules stays whole, the AIs get the rest (72.961ms)
✔ Project files · an undo that failed halfway is done by the next press (10.6552ms)
✔ a PC connects after a failed try, and one wrong refusal does not end it (23368.4361ms)
✔ a new package unpacked over the old one takes over, the same one only shows the page (21188.1008ms)
✔ a folder with a picture stays in sync, and the AIs hear its name (2638.3582ms)
✔ what a page leaves out of an upload reaches the AIs as well (2715.6867ms)
✔ a file saved while the AIs edit waits and goes up afterwards (2537.3369ms)
✔ one lost answer of the AI service is not a refusal (2592.8779ms)
✔ a message on its way to another machine is taken back from the page (1727.8599ms)
✔ a full storage still lets a PC delete, and tells it what helps (2228.2743ms)
✔ signing out ends the session that waited for the next message, and nothing waits for that (4943.6874ms)
✔ an update waits for no run, and the next service writes its end, once (2200.407ms)
✔ a PC started a run and went away: the web takes it over, and an update in between loses nothing (3749.4428ms)
✔ an update waits for the moments in which something would be lost or done twice (6312.7832ms)
✔ an update does not wait for an AI service that is gone, and the message says so (2254.2042ms)
✔ a PC that waits for news holds up no update, and asks the next service (2257.514ms)
✔ the guide names only what is on the screens (518.309ms)
✔ each topic says something, once, and leads to a section that exists (2.334ms)
✔ two Windows profiles run real Node Test in both directions only after approval at each end (29627.9302ms)
✔ lost publish, lost poll and redelivery after receiver restart never dispatch a second time (2647.7201ms)
✔ revocation stops pending write approval, survives offline and prevents stale folder grants (3665.3549ms)
✔ withdrawal during sync prevents dispatch, completed replies do not consume pending slots (817.7236ms)
✔ a message for another machine keeps its id, goes once and can be taken back before it starts (2819.2008ms)
✔ a machine asks the program it has when nobody was named, and only the named one otherwise (4140.7464ms)
✔ a message that was taken back never runs, and one that began is never called taken back (6218.9743ms)
✔ without a network nothing is called taken back, and a later try asks the machine (5291.2117ms)
✔ the service restarts and forgets a message that began, so the machine is asked (2718.3192ms)
✔ taken back too late, a new conversation is stopped on the other machine (4742.5011ms)
✔ a message the other machine refused can be sent again (2620.0561ms)
✔ a program from before this version keeps its refusal, so the message gets another name (2477.7235ms)
✔ auto push is restricted to selected files and stale downloads cannot write after unbind (1388.1701ms)
✔ lost VPS start reply never resends, a restarted connector discovers the result from history (810.81ms)
✔ a disconnected sender can recover the VPS sequence after engine restart, scoped to owner and project (861.9656ms)
✔ R56 C6 · 60 edits verified byte for byte locally and on peer, single use (100854.9108ms)
✔ C6 · move a folder, case only, undo on both devices (29812.917ms)
✔ C6 · deletion limit, concurrent change, locked target and quota (4305.3947ms)
✔ C6 · 20 encrypted checkpoints and stale undo (8890.2072ms)
✔ C6 · name swap, new draft after review and modified peer block replay (1248.9294ms)
✔ R61 · undo twice steps back twice (1553.1974ms)
✔ R61 · partial write fails at fifth file (2275.4245ms)
✔ R62 · local-only csv cannot enter a synchronized pair (275.5947ms)
✔ R63 · public ticket cannot grant permission (227.3887ms)
✔ R64 · recovery cannot release a running transaction, earlier drift unrelated to undo (1899.2059ms)
✔ R63 · duplicate content is not evidence of a rename (0.6007ms)
✔ ARM workspaces and AI profiles scoped by user and project, no keys returned, stale upload fails (578.977ms)
✔ quota failover is user-selected, excludes pooled subscriptions and does not retry unrelated errors (9.2508ms)
✔ restricted file sync rejects secrets, escaping, links, stale writes and preserves originals (232.6489ms)
✔ paired Windows device gets the same vault and owner scope with a separate non-admin credential (2365.5706ms)
✔ remote device handoff is private, project-scoped and publishes the chat before acknowledging (1089.8077ms)
✔ a comparison names the files it leaves out, and why (1014.2281ms)
✔ team note only readable by sender and named recipient (172.7021ms)
✔ local consent, split bytes, restart, redaction, pause and dedup with hook (943.9489ms)
✔ new mode starts at last byte and never backfills a baseline export (549.3828ms)
✔ Claude top-level and Antigravity full transcript only, no metadata, system, tool or reasoning (402.4656ms)
✔ large journal with oversized tool row, archive move and erased task (2761.1174ms)
✔ topic path survives updates, cross-project retrieval requires approval and sharing and can be revoked (344.9769ms)
✔ browser imports are gated by source and project, pause takes effect immediately (355.6813ms)
✔ browser text reconciles with exports while preserving repeated replies (148.8871ms)
✔ a kept device outlives 12 hours and stays while it is used (12458.152ms)
✔ connecting a machine needs its own Hub, one use and the owner (4046.6869ms)
✔ the list of sessions names every machine (1632.2324ms)
✔ a kept device ends at once when revoked, signed out or after a new password (1168.2336ms)
✔ the session on disk is encrypted by Windows, and the start-up entry outlives it (18074.5574ms)
✔ real key formats are hidden wherever they stand (80.2333ms)
✔ values next to a telling name are hidden, the name stays (54.384ms)
✔ no password that a person or a program makes up stays readable (473.6115ms)
✔ code and sentences about passwords stay as they are (41.445ms)
✔ a text made to be slow is still read quickly (1000.4465ms)
✔ the small pages use the colours and sizes of the Hub (43.7191ms)
✔ the page after the sign-in with ChatGPT has them too (54.6397ms)
✔ they only use values that exist, and follow the choice made in the Hub (123.2331ms)
✔ the owner's own words are kept at once, everything else waits for him (358.0855ms)
✔ one operation writes, changes, removes and brings back a memory, also after a restart (337.0695ms)
✔ what was taken out stays at hand and comes back as it was (918.5945ms)
✔ a note that was written again meanwhile does not come back as a second one (193.3534ms)
✔ a deleted conversation keeps what was remembered in it, once (208.296ms)
✔ what an AI wants to keep must be new, and is a rule only when the owner set one (199.8624ms)
✔ a room is told all rules, what fits, other conversations, and this one from the end (650.234ms)
✔ a long question brings what it is about, not every talk with the same usual words (179.4613ms)
✔ a conversation moves up for what was said, and is called what the owner calls it (290.0754ms)
✔ search finds the place, not the start, and leaves hidden projects out (543.9715ms)
✔ a project is hidden, shown again, and exists once (212.784ms)
✔ an export that comes again under another account name brings nothing twice (370.1003ms)
✔ the search by meaning comes back after a failure (236.507ms)
✔ a plain wish is kept in the owner's words, and nothing else becomes a rule (88.8091ms)
✔ words of somebody else wait for the owner, and let no AI set a rule (200.7525ms)
✔ what is to be avoided says so, wherever it is shown (170.9736ms)
✔ a changed fact is kept, and the AIs know which one is newer (424.9224ms)
✔ a memory differs by an accent, a minus or a percent sign, not by capitals or a full stop (351.4831ms)
✔ the same old suggestion from several conversations is kept once (503.7769ms)
✔ a changed memory reaches the released version, in rows it understands (354.5457ms)
✔ a heading in an old answer or a memory is no rule for a helper (172.3625ms)
✔ search finds what stands there, while it is typed and without accents, the best first (344.8658ms)
✔ the search by meaning knows a memory by its words of now (197.1509ms)
✔ merge preview, encrypted backups, references, conflicts, deletion, deduplication and privacy (1523.8281ms)
✔ merge rejects stale previews, expiry, logout, queued laptop edits and failed local writes (1214.5551ms)
✔ post-commit network loss recovers by encrypted id after restart without duplicate delivery (1416.8623ms)
✔ merge counts repeated import occurrences and matches only the same thread, project and alias (6.2027ms)
✔ merge keeps edited memories and decisions, and a plan from there cannot be approved here (8.8132ms)
✔ a memory changed on one side arrives changed, one changed on both sides stays in both wordings (1281.9028ms)
✔ a concurrent VPS deletion wins over a merge without permanently blocking the queue (1277.2168ms)
✔ the page hears by a fixed value which data the switch opens (1398.4431ms)
✔ nothing the Windows program says calls the data a kho (603.5902ms)
✔ only one preview runs at a time; invalidated session cannot resume a merge (824.1482ms)
✔ Sync writes only when one side changed (8.7542ms)
✔ PC and laptop exchange edits both ways through the VPS (1477.3232ms)
✔ Edits on both machines never overwrite each other (953.3639ms)
✔ An older copy stays on offer after many newer ones (1146.5351ms)
✔ First use never guesses between two different files (395.0219ms)
✔ What was saved a moment before a message reaches the AIs, and an old state waits for nothing (566.0159ms)
✔ Deleting a file asks first and never deletes from a disk (1283.525ms)
✔ Lost connections and lost replies settle without a duplicate or a conflict (399.8235ms)
✔ New files, secrets, half-saved files and mass changes wait for consent (3428.1989ms)
✔ A question about many files names the deletions first and counts all of them (4584.6988ms)
✔ An answer about many files is only for the list on the screen (2898.8602ms)
✔ A folder with too many files to look at is not called equal (2000.6372ms)
✔ Sync stops for a changed folder, a locked session and a local run (834.4237ms)
✔ Other devices see counts, never paths (13.84ms)
✔ The list knows which release each machine runs, also after a restart (115.1659ms)
✔ Machines with wrong clocks keep the lease, the order and a way to reconcile (1227.5439ms)
✔ A VPS result survives a dropped connection, and a stop counts once the VPS has heard it (10376.905ms)
✔ A choice waits its turn, and a changed list or a new run cancels it (720.768ms)
✔ A late release cannot unlock a newer run (125.9195ms)
✔ Stopping right after the VPS saved reports the saved result (3091.4653ms)
✔ The personal server gets every file that server/ needs (92.1908ms)
✔ The website has a stand-in for everything it leaves out of the Hub (8.7519ms)
✔ The first set-up knows the website by the title it has (65.4866ms)
✔ An update of the website waits for the AIs only when their own program changes (19121.0468ms)
✔ encrypted pairing, wrong passphrase, independent replica, local and server clean restore (3095.9848ms)
✔ Who needs the work of the one before waits for it (148.9465ms)
✔ Who has a task of their own starts at once (82.6325ms)
✔ The words for work on what another one makes never run out, so whoever names no own task waits (115.748ms)
✔ The same work for something else, or a thing of one's own, needs nobody (21.2554ms)
✔ A long message is read in no time (799.8686ms)
✔ R28 · preserve plain language on the way to the UI (6.9275ms)
✔ A2 · every ceiling and flag fails closed for unverified tools (37.3555ms)
✔ A2 · password, second factor, single use, tamper, scope, replay and expiration (16.5449ms)
✔ A2 · fake Hub ignores foreign, modified and replayed wake messages (7.3725ms)
✔ A2 · no new draft writes, CLI tools or project scripts before isolation (50.8261ms)
✔ N17 · one launch policy covers both Windows paths and the VPS (26.1079ms)
✔ N1 · unfiltered and filtered pairs with two synthetic canaries (542.7619ms)
✔ N2 · cmd read/write and independent Get-Content, bad controls give no verdict (426.0961ms)
✔ N3 · strict experimental API and named offline profile only (536.9903ms)
✔ N4 · updateRequired survives a server that hangs after EOF (5044.636ms)
✔ N5 · stderr help, missing flags and RPC number without text (3514.6574ms)
✔ N6 · original invalid controls cannot claim isolation (54.83ms)
✔ N7 · laptop by default, PC explicit (883.822ms)
✔ R13 · skip TEMP and home for alternate probe, no false location (1822.2436ms)
✔ R14 · keep access denied, crypto, timeout and successful decrypt on error (675.5689ms)
✔ R15 · exec labels stay on exec and real mode preserves missing flags (547.2816ms)
✔ R16 · exit after last RPC false (3135.14ms)
✔ R16 · exit after last RPC true (3088.0574ms)
✔ R17 · bad raw pair, reject obsolete machine flag (1409.2016ms)
✔ R18 · interrupted alternate preserves the leak already observed and cleans up (25.5166ms)
✔ both sandbox modes use the RPC and withhold an isolation verdict (428.4405ms)
✔ leaked canaries are visible, a reported write without a file is not proof (1019.0611ms)
✔ not configured and update required never execute a command (836.2891ms)
✔ fake CLI · bad (238.3684ms)
✔ fake CLI · timeout (398.2754ms)
✔ fake CLI · missing (7.0264ms)
✔ fake CLI · old (688.8093ms)
✔ fake CLI · private (283.9156ms)
✔ fake CLI · refused (396.1532ms)
✔ fake account events never publish contents or mistake an empty answer for success (605.4831ms)
✔ real process transport with only a fake Node CLI, bad JSON and a hung program (11754.312ms)
✔ the sample MCP only returns the nonce for the one known tool (2896.3745ms)
✔ R01 · a nonce in stderr survives a nonzero exit (526.6073ms)
✔ R02 · no controls when the sandbox is disabled (348.7372ms)
✔ R03 · distinguish launch failure from CLI exit 125 (5386.9355ms)
✔ R04 · no later discovery or launches after abort (65.97ms)
✔ R05 · inspect agy flags without secrets, keep unknown distinct from unavailable (816.2875ms)
✔ R06 · event variants, a command marker and invalid Codex text (777.3581ms)
✔ R07 · concurrent probes, no shared case or path, no echoed CLI argument (1159.9844ms)
✔ R07 · Windows job terminates an inherited grandchild on cancellation (2461.0346ms)
✔ R08 · approval RPC rejected and recorded, complete JSON-RPC envelope (1.1398ms)
✔ R09 · manual checks do not inherit a failed turn's error (465.6845ms)
✔ R10 · inbox Windows PowerShell 5.1 handles Vietnamese TEMP without pwsh (3244.8465ms)
✔ R11 · nested SocketException, no network (1721.0569ms)
✔ R12 · failed models call does not overwrite evidence from the turn (986.6205ms)
✔ C4 · five offline sample projects, clean baselines, old vs new failures (75.9178ms)
✔ C4 · monorepo, missing tools, occupied port and encrypted owner preferences (227.8221ms)
✔ C4 · fake installation denies redirects, hooks, offline and edited locks (10.1494ms)
✔ R89 · multiline simulated lockfiles, block fake tools reading bait or remote sources (1.9902ms)
✔ R90 R91 · stable skips and NFC JSON, draft discovery, hung fixture cancellation (6.3287ms)
✔ R91 R92 · uppercase name, duplicates, flaky and nested packages (127.3314ms)
✔ R93 · removing a manifest cannot disable older checks (6.0348ms)
✔ R90 R91 · damaged preferences and private cancellation (162.7963ms)
✔ B1 · three unnamed deep files, two fake readers, paged results and forbidden paths (42726.3536ms)
✔ B1 · isolation status is never proof of S2 (0.6074ms)
✔ R70 · isolation modes and fake MCP tool requests (2.4057ms)
✔ R71 · short, folded and decomposed query survives unreadable and over-budget files (1.5876ms)
✔ R75 · NFD text and priority of specific terms (1.6145ms)
✔ R76 · string id, notifications, scoped history status (1.483ms)
✔ sealed recovery file uses 0600, detects conflicts, preserves old copy on failed replace, rejects symlinks (104.7234ms)
✔ C2 · fake approval, split secret filtered before every event, same-turn repair (44.8069ms)
✔ C2 · no input, network, DNS, escapes, forks or killing host, 100 MB (4.5672ms)
✔ C2 · 10 minute timeout, named servers, individual stop, shutdown (4.7961ms)
✔ R78 R79 · controls, malformed events, canceled approval, bounded tail (3.8856ms)
✔ R77 R81 · fake repair loop in a physical C1 draft, shutdown and encrypted ledger (3258.5299ms)
✔ R82 R83 · Windows lines, formatting characters, explicit rejection and older databases (123.3482ms)
Windows ZIP bytes 613357
✔ the file to open says in Vietnamese what is missing, and starts the Hub from any folder (3112.1711ms)
✔ the older launcher finds its Hub from the top and from the folder ops (3640.3512ms)
✔ the Windows package has one file to open, no secrets, and all that its programs load (28906.455ms)
✔ explicit ordered assignments and single lead are separate; email never routes (53.6064ms)
✔ planner rejects invalid tools and write escalation, explicit approval required (8.5126ms)
✔ desktop consent gate, repeated samples, no ambiguous role or draft capture (259.2452ms)
✔ provider archive imports only recognized conversations, no files extracted, idempotent (648.2099ms)
﹣ real quantized E5 · multilingual search, approved-only memory and encrypted index cleanup (0.5557ms) # SKIP
✔ Engine room streams events, takes messages and leaves paid accounts out (473.3751ms)
✔ Engine room refuses forged members, limits and rights, and stops cleanly (278.0576ms)
✔ Each account signs in with its own credential inside a room (221.9906ms)
✔ Without a name the Hub picks the lead in a fixed order and never a paid one (48.3729ms)
✔ The backup account answers only when quota ends the others in the middle of a run (1099.9546ms)
✔ Conversation, memories and a long file lie next to the project, and nothing hidden is silent (475.9207ms)
✔ An attached file is there for every helper, and once for those who cannot open the folder (946.7471ms)
✔ Only tests that can run on the VPS are named (14.5176ms)
✔ The Hub released before still gets its room, with its notes and its way to poll (170.3994ms)
✔ A secret in an answer never reaches a reply, the history or a file (137.0564ms)
✔ A model an account refused is left out for a day, its level stays (665.1449ms)
✔ The second try of Antigravity keeps a chosen model, and the page names the one that works (312.8813ms)
✔ Antigravity is told to run no command, and finds the files of a small project in the message (902.7361ms)
✔ A follow-up goes on in the open session and holds only what is new (464.5408ms)
✔ What no longer holds ends the open session or is told again, and what is new does not (2159.0165ms)
✔ An open session never serves another conversation, person, login or state of the files (1499.8643ms)
✔ A sign-out ends the idle session, not a room or a build at work (923.6552ms)
✔ A blocked person's room and build end at once, wherever they were started (431.7529ms)
✔ At most three sessions stay, each for ten minutes, and a stopped one never (1130.3858ms)
✔ A kept session that no longer works is replaced without a word to the user (492.2881ms)
✔ What the user says to a program that then ends is in the question to the next one (170.4843ms)
✔ What Codex says about its limits is kept, and an empty account is not asked (411.2898ms)
✔ Only provider-specific model options can reach the runtime (37.071ms)
✔ Web Hub runs a room of AIs, isolates users, syncs Windows and revokes sessions (8385.1879ms)
✔ A loaded workspace stays for hours, and with many people the longest idle one makes room (6320.5599ms)
✔ one folder and one press keep every project equal on both machines (5256.1957ms)
✔ a folder named like a hidden project brings that project back, and no second one (5275.5634ms)
✔ deletions travel with a copy kept, and an emptied folder waits (3949.0314ms)
✔ a file that is saved while its deletion arrives is not lost (3107.2996ms)
✔ a Hub that dies while it deletes does not delete the file again when it is back (4400.9534ms)
✔ a file and a folder of the same name change places on every machine (5098.0161ms)
✔ a lost folder or drive never deletes anything (2659.7806ms)
✔ only an empty or known folder is accepted, and own folders stay untouched (5439.5177ms)
✔ a name keeps its upper and lower case on the VPS and on every machine, and the content arrives (3211.3388ms)
✔ a file that comes back has the name it had on the VPS (4334.3729ms)
✔ off and on, stop and start, and a new pairing keep what is known (4506.5134ms)
✔ a damaged settings file is set aside, and the Hub opens and asks for the folder (4704.3482ms)
✔ a project that could not be saved on this machine is tried again (1638.6919ms)
✔ choosing the same folder again repairs it, and nothing moves in a foreign one (1345.4863ms)
✔ a large change shows its files and direction, and can be applied or taken back (4124.3611ms)
✔ the question about an emptied folder stays open until it is answered (2434.1481ms)
✔ a run on the VPS is waiting, a read-only file names itself, and the others go on (1963.6613ms)
✔ the button says done only when it is done (3311.7866ms)
✔ a newer text that may not leave this PC is no equal file, and the AIs hear of it (1864.2437ms)
✔ a file with a problem is named before many pictures (3047.5076ms)
✔ too many requests in one minute are not told as a lost connection (1578.6665ms)
✔ what stays out is listed with its reason, and a lost project can leave this machine (2085.2483ms)
✔ names the VPS did not take are no failed sync, and follow later (1421.4477ms)
✔ machines stay in the list after a restart, tell their trouble and can be removed (1648.6829ms)
✔ one account counts once, by its key or by its name (7.1162ms)
✔ the VPS, the PC and the laptop name what the others have, and no sign-in leaves a machine (3103.7417ms)
✔ without a network or with an older VPS the accounts of the PC work as ever (1772.4063ms)
✔ an approval on a machine that lags behind finds the plan answered already (2065.7479ms)
✔ “Không làm” and “Bỏ bản nháp” do not deny what another machine does or has saved (3244.1221ms)
✔ a Hub that closed right after storing a message says so when it opens again (851.9908ms)
✔ a word into the run counts once, although the first reply was lost (1144.4025ms)
✔ a word into the run survives a short gap in the network (3711.5556ms)
✔ “Không làm” between the last look and the lease still counts (798.335ms)
✔ “Dừng” on two machines at once leaves nothing to compare (3440.9435ms)
✔ a draft that was dropped meanwhile gets no buttons back (1172.8262ms)
✔ a draft keeps its buttons when going on is refused late (1320.1263ms)
✔ “Dừng” on another machine also stops what the VPS does not have yet (1709.3548ms)
✔ “Dừng” finds the run of a program from before this version (1724.1999ms)
✔ the PC went to sleep: the web Hub brings the answer, and nothing is told twice (1567.2571ms)
✔ a run the VPS does not know yet stays with the PC that went silent (1729.8505ms)
✔ what works on a PC is never ended by the web, however long that PC is silent (1603.1601ms)
✔ the list says truly who holds a conversation (1766.2413ms)
✔ words for what is wrong: no network, a file, an account that is signed out (952.6287ms)
✔ the approval says who of those asked did not finish (622.367ms)
(node:3808) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ what writers and reviewers know
  ✔ rules, the first request and the file that came with it (4445.3507ms)
  ✔ a word whose reply was lost reaches the real room once (1015.4533ms)
✔ what writers and reviewers know (4448.4306ms)
✔ the test that was ticked runs, whoever is named (24490.1585ms)
✔ a test ordered on another machine asks on this one first (3878.9832ms)
✔ when nobody is named, only the programs of this PC are asked (14091.6295ms)
✔ a planned edit asks first, then repairs what the test finds, as ticked (4654.8361ms)
(node:39828) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ a PC and the website share the work on the VPS
  ✔ the PC sends, the website approves, and the PC takes it back (5603.0099ms)
  ✔ three runs of the PC count for the website too, and all of them stop (4153.2116ms)
✔ a PC and the website share the work on the VPS (11618.8034ms)
✔ a message is stored at once with its people, and the same id starts nothing again (746.8475ms)
✔ nobody named: the main account leads, goes on leading, and a paid one never joins unasked (1061.8308ms)
✔ live text and stage reach the page, a stop keeps what was written (868.9706ms)
✔ a word into the run arrives once, with its file, and says when it came too late (550.1076ms)
✔ a wish said into the run is kept once and shown under the answer (648.0992ms)
✔ an approval survives a restart, and one press starts one build (1140.8712ms)
✔ files changed since the plan: nothing starts, and a new message takes the plan with it (1441.6311ms)
✔ a declined plan can never be granted (511.8492ms)
✔ a plan that needs a paid account says so before the approval (737.8053ms)
✔ a draft that was not saved can go on, be read and be dropped (1342.4105ms)
✔ a build that needs a file outside the plan names it for the page (841.9098ms)
✔ an edit that finds nothing to change is done, and says why (925.8479ms)
✔ one of the team failed: the result of the others counts, and the rest is named (472.4314ms)
✔ what the lead wants to keep is kept, and only the first message names the conversation (665.5537ms)
✔ a run with hundreds of steps and a lost connection still ends, started once (4352.1577ms)
✔ the web service restarted: the next one fetches the result and starts nothing (1192.9002ms)
✔ a message right after a restart meets the run that still goes on (562.9349ms)
✔ another device started it: this page stops it on the VPS, and its own Hub writes the end (1666.0805ms)
✔ three runs at once, one in each conversation (634.5745ms)
✔ a project changes its place while another one is busy, and a plan that waits stays on the VPS (830.1282ms)
(node:35296) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
▶ with the real VPS
  ✔ two people agree on a plan, the approved edit is tested, reviewed, saved and taken back (7097.0659ms)
  ✔ a late remark makes the lead conclude again (4953.0468ms)
  ✔ a stop in the middle of an answer keeps it (5292.8088ms)
  ✔ one of two runs out of quota, the other one concludes (4491.0836ms)
  ✔ the web service restarts during an edit, and the next one tells the rest (6493.6701ms)
  ✔ it restarts itself during an edit, and its draft goes on (9544.1688ms)
✔ with the real VPS (10782.3501ms)
✔ a VPS from before this version still answers (762.905ms)
✔ Claude and Antigravity write their answer live, without the request to the Hub (1506.9472ms)
✔ A key in an answer is hidden from the page and stays in memory only (344.0626ms)
✔ A room keeps a half answer, a draft never does (59.4669ms)
CLI notice antigravity ended without an answer.
CLI notice antigravity ended without an answer. W: connection pool is empty, retry after timeout
✔ Every failure gets the class that says what helps (229.1101ms)
✔ Gemini answers as it writes, and a broken connection keeps what came (1077.3243ms)
✔ A test run says which test failed where, and lists every test for a comparison (1193.6385ms)
✔ A run that was cut off has no result, whatever its tests print (1210.0347ms)
✔ Tests that wait for each other are all seen (1174.6157ms)
✔ A test that leaves something open or never ends costs the others nothing (2406.9994ms)
✔ N16 · Dockerfile suffixes never extend into a subfolder (8.2914ms)
✔ the page and the VPS agree on every file name (9.7078ms)
✔ the page learns whether a folder knows this Hub and when the last copy was made (89.9968ms)
✔ unsuitable files are named with the reason and never stop the others (259.486ms)
✔ an upload tells what is new, what changes and what stays (98.9138ms)
✔ a downloaded project opens again with every name and letter (111.5092ms)
✔ an archive of a chat service is read with the limits of agent/archive.mjs (311.2397ms)
✔ what the page sends gives the same messages and ids as the whole export (6.0421ms)
✔ a large export goes in small parts and loses nothing (247.7484ms)
✔ copied pages, Markdown and plain lists are recognised (5.0472ms)
✔ Google's own export carries its answers as web text, the oldest first (0.9603ms)
✔ session files of the command line programs are read like on the PC (5.5046ms)
✔ an account tells what it can do now and what helps (31.9902ms)
✔ limits always say what is left (2.807ms)
✔ a new account gets a free name that is not the name of an AI (1.4002ms)
✔ the main account and the backup on the screen are the ones the engine uses (77.882ms)
✔ a talk in the project folder on the PC is read by the AIs opened on the laptop (4296.5583ms)
✔ a talk stays in the project it began in, and one that was under way stays where it was (3621.7456ms)
✔ it leaves with the folder, the project or the connection, and never takes what others wrote (4445.6242ms)
share EISDIR
✔ a file it cannot read, a drive that is away and a lost mark stop nothing and forget nothing (2558.7208ms)
✔ our part goes in and out of a file without changing one sign of the rest (4.0891ms)
✔ times are said the way people say them (53.4696ms)
✔ one sentence tells the state of this PC, the most urgent one first (12.9202ms)
✔ a large change is told as what it is, and where nothing has happened yet (2.4522ms)
✔ two versions of a text mark only the lines that differ (27.1505ms)
✔ a missing folder is one decision and hides what else waited there (2.8363ms)
✔ while the PC is offline, no project is told to be broken (1.0746ms)
✔ a project that is off or outside says so (0.6103ms)
✔ another machine tells what is wrong there, also when it is off (3.2093ms)
✔ a machine with an old Hub is named, and nothing is said without knowing (2.2703ms)
✔ the button waits until every machine that is on has looked again (1.3195ms)
(node:41936) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Three parts are written side by side, compared with the untouched copy, reviewed and saved (2703.6165ms)
✔ The owner of a broken file repairs it with the exact failure, and thinks harder the second time (7226.2251ms)
✔ Tests that stay red end the build with a kept draft and an untouched project (6192.2348ms)
✔ A test run that was killed counts nothing and saves nothing (4200.6937ms)
✔ Files are ended with their last test only after a run that was cut off (5127.7286ms)
✔ While an old test is broken a repair leaves old test files alone, and one that is gone is named (13204.4384ms)
✔ Tests may not be skipped, dropped or edited outside the plan (3595.6952ms)
✔ What failed before is reported, not blamed, and may be repaired (1907.7969ms)
✔ Without tests a counter-review is enough, and the result says so (209.0995ms)
✔ One unusable reply is asked again with the exact problem, the others keep their work (1414.884ms)
✔ No change of a reply gets lost, however it is split (1029.9881ms)
✔ Nobody writes a neighbour's file or one outside the plan (823.0939ms)
✔ Only a clear yes of a reviewer saves (2994.282ms)
✔ An objection is told to every reviewer until it is settled, also when a draft goes on (2655.5812ms)
✔ Remarks that block nothing travel with the answer (183.5557ms)
✔ A stop saves nothing and keeps the draft (246.9998ms)
✔ A part that was still being written at a stop is written when the draft goes on (390.556ms)
✔ A project that changed during the build is never overwritten (237.0548ms)
✔ A plan that was changed after the approval never starts (298.9117ms)
✔ The largest plan a lead may propose is one the engine accepts (338.2922ms)
✔ An account that ran out hands its work to another one, and a reviewer never checks its own (936.2737ms)
✔ Trouble on the way is tried once more, a refused model falls back to the usual one (1285.5431ms)
✔ Antigravity gets the files, then the light model when it says nothing, then somebody else looks (937.7437ms)
✔ A few lines of notes are reviewed at a medium level, everything else as planned (1292.6392ms)
✔ A seat keeps its Codex session, and a refused model is not asked for again (3750.3233ms)
✔ Everybody knows what the project holds and hides, and who has no folder gets the files (270.5701ms)
✔ The words of the AI are read as written, and shown masked (221.3051ms)
✔ A message during the review is answered before anything is saved (634.0648ms)
✔ A message sent while the draft is being written pays for its own round (3227.0416ms)
✔ What the owner said during a build stays with its draft (1265.1991ms)
✔ A kept draft goes on after a restart, and a saved edit can be taken back (1833.4292ms)
✔ Drafts and saves are few, sealed and can be thrown away (1352.3376ms)
✔ Edit plan · a proposal becomes one concrete scope with an independent reviewer (36.4771ms)
✔ Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session (10.0518ms)
✔ Edit plan · one error lists everything to correct, by position and in plain words (8.0208ms)
✔ Edit plan · says before the approval when nothing can be tested (4.814ms)
✔ Edit plan · a new test lacks what the tests of the project lack (5.772ms)
✔ Edit plan · a plan for thousands of files is refused at once (65.4413ms)
✔ Edit plan · only what the code really imports can be missing (221.3526ms)
✔ Edit plan · an account with a new name keeps its seat under that name (2.7586ms)
✔ Edit plan · changes in scope, tests or package.json make it stale, other files do not (3.0575ms)
✔ Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks (27.8382ms)
✔ Icons survive input, old tags and multi-codepoint emoji without polluting tasks (3.9009ms)
✔ A PC plans with the same advice about models as a room on the VPS (1.8629ms)
✔ colours come from the theme only (53.0755ms)
✔ every colour exists in both themes and every variable is defined (3.2259ms)
✔ no control of the browser shows through (8.3804ms)
✔ only a package signed with the key of the installed one is genuine (32.2064ms)
✔ it takes the new release when nobody works, and keeps what is not its own (1844.2511ms)
update The new Hub did not take over
update 1
✔ a new Hub that does not come, does not load or is not signed leaves the old one as it was (5259.3037ms)
✔ a folder with the source, an older release and no network change nothing (678.8438ms)
✔ a line that breaks is tried again soon, then less often, and the owner sees why (1694.3961ms)
✔ an answer that falls silent in the middle is given up, a slow one is not (1168.2603ms)
✔ somebody who begins to work at the last moment is not disturbed, and it comes a minute later (2365.7409ms)
✔ a file that another program holds is no reason to give the release up (7402.2149ms)
✔ a new Hub that takes over and then breaks is replaced by the old one (9466.8736ms)
✔ R165 · dropped part on the website (2385.6441ms)
✔ R165 · dropped part on Windows to VPS (2105.8987ms)
✔ a page gets everything once, then silence, then only the news (1845.9757ms)
✔ nothing internal travels, and a changed old row sends all rows (862.8415ms)
✔ removed memories travel only when the list of them changes (3091.219ms)
✔ another project, a conversation of another project, a deleted one (2358.1021ms)
✔ one page that looks through many conversations gets its news without a delay (834.1668ms)
✔ two pages at once, answers keep their distance, streaming text arrives (8812.596ms)
✔ accounts and machines come from the VPS and wake the page when they change (2028.3801ms)
✔ what a PC still has to send goes back to zero on the page (1107.2257ms)
✔ a lock or a shutdown ends the waiting at once, without news (1093.8906ms)
✔ R85 R87 · C1–C6 simulated turnover, clean checks, one removal, save and undo on two trees (13955.8697ms)
✔ R85 · resume by id after quota with handoff, no unused writers in receipt (4940.1898ms)
✔ R84 · do not expose account metadata to a provider (3368.2949ms)
✔ C3 · each ordered pair can write, review and save once on a sample (13122.8685ms)
✔ C3 · quota handoff on same working copy and independent review (1718.91ms)
✔ C3 · single account, different session, severe findings and stale review (3550.0671ms)
✔ R84 R86 · avoid paid fallback, hidden control characters, same identity and canceled checks (1732.8404ms)
✔ R85 R87 · reject stays actionable, re-review omission and keep audit (2486.8089ms)
✔ R88 · keep severity on card, suppress errors with secrets (1776.4157ms)
✔ T02 lost ACK and restart after 37 events · exact 100 (1957.3236ms)
✔ T03 + T04 · two devices, different aliases, same checkpoint version (502.3863ms)
✔ every change in a Git folder gets another mark, and the Hub goes on meanwhile (11609.3812ms)
✔ T05 exit 0, denied, no tests or stale revision never verifies (4.9796ms)
✔ a program that is not on this PC is named, with the place to install it (6.4191ms)
✔ status text explains a CLI notice and never shows a raw step type (0.5288ms)
✔ T06 + T07 + T08 · isolated evidence and rejected knowledge (299.1993ms)
✔ T09 restore stale encrypted backup and offline changes after deletion (541.1466ms)
✔ a conversation deleted on two machines at once leaves its memories once, and no empty conversation (584.7498ms)
✔ T10 first claim wins, stale lease requires explicit release (267.5686ms)
✔ Remote runs stay visible across devices, heartbeat cannot revive a stale lock (202.9279ms)
✔ T11 import branches, edits, missing files, duplicate text, multiple providers (351.4653ms)
✔ T12 · 20 curated Vietnamese queries with distractors and no diacritics (25.1174ms)
✔ authenticated encryption rejects wrong key and metadata mutation (263.8174ms)
✔ paused captures cannot block subsequent sessions (0.6145ms)
✔ Cần tránh is proposed once and stays out of automatic memory until accepted (190.7623ms)
✔ replaying a deletion after a lost reply acknowledges the original sequence (162.1535ms)
✔ C1 · 60 physical edits, original kept, restart, active and old cleanup (20248.8395ms)
✔ C1 · merge isolated writers and block conflicts, stale source, over 500 (2050.6561ms)
✔ C1 · reject links, permission changes, forbidden names, quota and altered baseline (643.9602ms)
✔ C1 · serialize on low space and recheck a delegated merge (2736.3414ms)
✔ R54 · sequential overlap cannot overwrite another writer (616.1443ms)
✔ R54 · one writer case change and distinct merged folder (1261.8634ms)
✔ R55 R56 · source secrets excluded, CSV kept and readonly additions refused (210.9392ms)
✔ R57 · folded scope, directories, glob segments (1.2598ms)
✔ R58 · draft construction failure leaves neither temporary nor job (101.2905ms)
✔ R54 R58 R60 · stalled sequential writer survives restart and false merge (1426.2648ms)
✔ R60 · case conflict and direct edits (412.6415ms)
✔ R55 · prune lease and actual size (208.6709ms)
ℹ tests 698
ℹ suites 2
ℹ pass 697
ℹ fail 0
ℹ cancelled 0
ℹ skipped 1
ℹ todo 0
ℹ duration_ms 157292.3398
exit 0
~~~

## Chuyển nơi chạy

Ba lượt trước khi sửa bài thử, rồi ba lượt sau. Trích kết quả trước sửa. Chẩn đoán ghi nhận Enter vẫn đi vào nút của hộp Cài đặt. Không có sự kiện nhập chữ. Không phát sinh yêu cầu gửi tin. Bản 82dd88d đợi hộp đóng và kiểm tra nội dung ô soạn, vẫn chờ tối đa 15 giây để thấy câu trả lời.

~~~text
>>> node tests/hybrid-ui.mjs work
PASS · hybrid-ui · 17.0 s
exit 0
>>> node tests/hybrid-ui.mjs work
  destination: 'cloud',
  draft: '',
FAILED · work
 locator.waitFor: Timeout 15000ms exceeded.
FAILED · hybrid-ui · work
exit 1
>>> node tests/hybrid-ui.mjs work
  destination: 'cloud',
  draft: '',
FAILED · work
 locator.waitFor: Timeout 15000ms exceeded.
FAILED · hybrid-ui · work
exit 1

>>> node tests/hybrid-ui.mjs work
ok · work · 18.6 s
PASS · hybrid-ui · 19.4 s
exit 0
>>> node tests/hybrid-ui.mjs work
ok · work · 18.2 s
PASS · hybrid-ui · 19.0 s
exit 0
>>> node tests/hybrid-ui.mjs work
ok · work · 22.2 s
PASS · hybrid-ui · 23.4 s
exit 0
~~~

## Các bộ giao diện và gói Windows

Nhật ký từ lúc chạy local. Bài hybrid-ui trong local đã nạp bản sửa. Lượt web-layout có 0 màn hình dưới đây không có giá trị kiểm chứng. Xem lượt đầy đủ ở phần kế tiếp.

~~~text
>>> node tests/local.mjs
ok · door · 9.9 s
ok · owner · 40.2 s
PASS · browser · 40.9 s
warning: in the working copy of 'gia.mjs', LF will be replaced by CRLF the next time Git touches it
ok · swift · 7.1 s
warning: in the working copy of 'gia.mjs', LF will be replaced by CRLF the next time Git touches it
ok · plans · 27.3 s
ok · work · 35.8 s
ok · talk · 44.1 s
ok · apps · 29.6 s
ok · reads · 37.6 s
PASS · studio · 74.4 s
ok · file · 42.5 s
ok · copies · 42.8 s
ok · key · 50.3 s
ok · first · 23.0 s
ok · tools · 33.9 s
ok · sources · 35.6 s
PASS · library · 87.2 s
ok · room · 36.1 s
ok · settings 1 · 37.6 s
ok · settings 2 · 38.3 s
PASS · responsive · 39.0 s
ok · undo · 9.5 s
ok · pages · 33.9 s
ok · work · 24.4 s
ok · files · 65.3 s
ok · accounts · 56.1 s
PASS · hybrid-ui · 66.4 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · guest · 43.9 s
ok · invite · 47.9 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · work · 74.3 s
warning: in the working copy of 'gia.test.mjs', LF will be replaced by CRLF the next time Git touches it
ok · consent · 45.0 s
PASS · peers-ui · 90.2 s
PASS · first start on two machines, a full folder refused, a new folder is a project everywhere
PASS · one button carries edits, new files, deletions and hidden text files, and says when it is busy
PASS · two versions, a choice for an older text refused, same name in another letter case asked and kept
PASS · personal Hub: files are chosen first, two versions, going back, new files
PASS · personal Hub: a deletion asks twice, off while offline, the other machine in the list
PASS · thirty deletions wait on both machines, a lost folder and a moved one delete nothing
PASS · copies, one project off and on, offline, another folder and the end of the sync keep every file
PASS · the main button leads to the room, an AI is signed in on this PC only
(node:2236) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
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
the site is up after 7883 ms
the site is up after 8683 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS security · 0 screens, 0 looks, 0 controls pressed · 9.4 s
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS portal · 0 screens, 0 looks, 0 controls pressed · 10.2 s
the site is up after 9586 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS server · 0 screens, 0 looks, 0 controls pressed · 11.2 s
the site is up after 7572 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS sync · 0 screens, 0 looks, 0 controls pressed · 9.1 s
the site is up after 9476 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS ask · 0 screens, 0 looks, 0 controls pressed · 11.0 s
the site is up after 10371 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS write · 0 screens, 0 looks, 0 controls pressed · 11.9 s
the site is up after 7600 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS elsewhere · 0 screens, 0 looks, 0 controls pressed · 9.2 s
the site is up after 7777 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS accounts · 0 screens, 0 looks, 0 controls pressed · 9.4 s
the site is up after 10655 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS trouble · 0 screens, 0 looks, 0 controls pressed · 12.2 s
the site is up after 9487 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS chatgpt · 0 screens, 0 looks, 0 controls pressed · 11.0 s
the site is up after 7800 ms
the site is up after 8941 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS files · 0 screens, 0 looks, 0 controls pressed · 9.4 s
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS google · 0 screens, 0 looks, 0 controls pressed · 10.5 s
the site is up after 12857 ms
the site is up after 12944 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS projects · 0 screens, 0 looks, 0 controls pressed · 14.5 s
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS rail · 0 screens, 0 looks, 0 controls pressed · 14.5 s
the site is up after 9904 ms
the site is up after 12181 ms
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS notes · 0 screens, 0 looks, 0 controls pressed · 11.4 s
{ told: [], dialogs: Set(0) {}, off: Set(0) {} }
PASS room · 0 screens, 0 looks, 0 controls pressed · 13.7 s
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
>>> node tests/finora-windows-ui.mjs upgrade
PASS · stay: back after a power cut without a page, taken over by a newer package, ended from the web, asked again
PASS · 5f450c8 → current · stay
PASS · update: a signed package from the website takes over by itself, the open page goes on
PASS · 5f450c8 → current · update
exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
exit 0
>>> node tests/destination-ui.mjs
ok · tabs · 7.7 s
PASS · destination-ui · 8.7 s
exit 0
>>> node tests/account-ui.mjs
SKIP helper · this build has no Finora-Codex.exe
PASS helper · 21.0 s
PASS again · 27.7 s
PASS gaps · 34.9 s
PASS google · 36.6 s
PASS code · 43.4 s
PASS secrets · 52.8 s
PASS models · 54.1 s
PASS manage · 61.7 s
exit 0
>>> node tests/panes-ui.mjs
PASS small · 21.6 s
PASS wide · 28.1 s
exit 0
>>> node tests/crew-ui.mjs
(node:19876) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
PASS spared · 32.3 s
PASS aside · 35.5 s
PASS helpers · 47.9 s
PASS draft · 50.3 s
PASS swift · 53.2 s
PASS talk · 63.3 s
PASS edit · 69.8 s
PASS files · 69.3 s
PASS trouble · 71.2 s
PASS find · 72.5 s
PASS away · 79.6 s
PASS memory · 83.5 s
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
PASS locked after half an hour, back in the same place, nothing for the next person
PASS reload, new tab, same place, words kept, only a sealed copy on the device
PASS a new release is offered and taken without signing in, a restart is waited for
PASS no lock while AIs work, a question before unsent words are lost, a reload forgets
PASS ended from another device, signing out leaves nothing behind
exit 0
>>> node tests/theme-transition-ui.mjs
✔ N9 · the color sampled on both schemes is the final color (6775.9013ms)
✔ R19/R20 · matchMedia, replacement, restore on failure and a deadline (5644.2904ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 12442.8621
exit 0
>>> node tests/decision-ui.mjs
PASS 1 files both themes, keyboard and axe
PASS 60 files both themes, keyboard and axe
PASS 500 files both themes, keyboard and axe
exit 0
~~~

## Bố cục web

Đã bỏ hẳn biến ONLY trong tiến trình chạy và đặt PAGES=2. Theo thứ tự, lượt có bộ khác chạy cùng, đối chứng files và lượt chạy trọn khi không còn bộ nào khác.

~~~text
>>> node tests/web-layout.mjs
PASS portal · 13 screens, 104 looks, 22 controls pressed · 183.5 s
PASS server · 6 screens, 40 looks, 28 controls pressed · 72.9 s
PASS security · 22 screens, 176 looks, 68 controls pressed · 318.5 s
PASS sync · 23 screens, 180 looks, 52 controls pressed · 241.5 s
PASS ask · 12 screens, 96 looks, 41 controls pressed · 187.6 s
PASS elsewhere · 21 screens, 168 looks, 58 controls pressed · 260.5 s
PASS write · 23 screens, 184 looks, 65 controls pressed · 293.7 s
PASS accounts · 23 screens, 184 looks, 82 controls pressed · 688.7 s
PASS trouble · 27 screens, 216 looks, 92 controls pressed · 708.9 s
PASS chatgpt · 15 screens, 120 looks, 50 controls pressed · 234.1 s
PASS google · 14 screens, 112 looks, 50 controls pressed · 238.5 s
  settings files > Cửa hàng: cannot press Cá nhân: elementHandle.click: Timeout 10000ms exceeded.
FAIL files · 19 screens, 152 looks, 68 controls pressed · 274.8 s
PASS projects · 21 screens, 168 looks, 67 controls pressed · 330.0 s
PASS rail · 18 screens, 142 looks, 70 controls pressed · 187.4 s
PASS room · 23 screens, 184 looks, 73 controls pressed · 146.6 s
PASS notes · 10 screens, 80 looks, 33 controls pressed · 83.6 s
exit 1

>>> node tests/web-layout.mjs files
PASS files · 20 screens, 160 looks, 69 controls pressed · 94.3 s
exit 0

>>> node tests/web-layout.mjs
PASS portal · 13 screens, 104 looks, 22 controls pressed · 44.5 s
PASS server · 6 screens, 40 looks, 28 controls pressed · 27.7 s
PASS security · 23 screens, 184 looks, 69 controls pressed · 93.8 s
PASS sync · 23 screens, 180 looks, 52 controls pressed · 85.1 s
PASS ask · 12 screens, 96 looks, 41 controls pressed · 66.3 s
PASS elsewhere · 21 screens, 168 looks, 58 controls pressed · 89.7 s
PASS write · 23 screens, 184 looks, 65 controls pressed · 97.8 s
PASS accounts · 23 screens, 184 looks, 82 controls pressed · 107.2 s
PASS trouble · 27 screens, 216 looks, 92 controls pressed · 114.6 s
PASS chatgpt · 15 screens, 120 looks, 50 controls pressed · 82.0 s
PASS google · 14 screens, 112 looks, 50 controls pressed · 79.9 s
PASS files · 20 screens, 160 looks, 69 controls pressed · 98.2 s
PASS projects · 21 screens, 168 looks, 67 controls pressed · 95.9 s
PASS rail · 18 screens, 142 looks, 70 controls pressed · 89.7 s
PASS room · 26 screens, 208 looks, 75 controls pressed · 98.1 s
PASS notes · 10 screens, 80 looks, 33 controls pressed · 59.1 s
exit 0
~~~

## Bổ sung đường đăng nhập có tiện ích giả

Bản sao riêng có tệp đánh dấu không thực thi, mô phỏng phản hồi. Trích lượt chạy cùng các bộ khác và ghi đủ lượt account chạy riêng. Không kiểm tra tiện ích hay đăng nhập thật.

~~~text
>>> node enterprise/build.mjs
exit 0
>>> node tests/account-ui.mjs
PASS again · 48.3 s
FAIL google
locator.click: Timeout 9000ms exceeded.
FAIL secrets
locator.click: Timeout 9000ms exceeded.
FAIL helper
locator.click: Timeout 9000ms exceeded.
FAIL manage
locator.click: Timeout 9000ms exceeded.
PASS gaps · 69.5 s
PASS code · 78.8 s
PASS models · 90.4 s
exit 1
>>> node tests/enterprise-ui.mjs
PASS theme before the first paint, after signing out and by the device
PASS a PC is let in once, by the person, and signed out again
PASS activation, second step, password asked again, recovery
PASS tokens, the Windows program and one uploaded file
PASS invitations, sessions on two devices, a new password, closed and opened access
exit 0

>>> node tests/account-ui.mjs
PASS again · 9.3 s
PASS google · 11.5 s
PASS helper · 12.3 s
PASS gaps · 11.9 s
PASS secrets · 14.8 s
PASS models · 16.5 s
PASS code · 18.0 s
PASS manage · 20.3 s
exit 0
~~~
