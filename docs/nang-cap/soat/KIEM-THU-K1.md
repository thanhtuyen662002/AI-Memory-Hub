# K1 · Đầu ra kiểm thử đã che thông tin riêng

~~~text
node --test --test-reporter=tap tests/claude-local.test.mjs
TAP version 13
# Subtest: K1 · subscription not accepted on remote engine
ok 1 - K1 · subscription not accepted on remote engine
  ---
  duration_ms: 12.3734
  type: 'test'
  ...
# Subtest: K1 · two local Claude sign-ins, concurrent replies, expiry, logout, retry and removal
not ok 2 - K1 · two local Claude sign-ins, concurrent replies, expiry, logout, retry and removal
  ---
  duration_ms: 1006.4776
  type: 'test'
  location: 'D:\\Projects\\AI-Memory-Hub\\tests\\claude-local.test.mjs:47:1'
  failureType: 'testCodeFailure'
  error: 'Cách đăng nhập không hợp lệ.'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    Desk.ask (file:///[ẩn]/agent/desk.mjs:295:27)
  ...
1..2
# tests 2
# suites 0
# pass 1
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1267.4866

node --test --test-reporter=tap tests/claude-local.test.mjs
TAP version 13
# Subtest: K1 · subscription not accepted on remote engine
ok 1 - K1 · subscription not accepted on remote engine
  ---
  duration_ms: 14.2858
  type: 'test'
  ...
# Subtest: K1 · two local Claude sign-ins, concurrent replies, expiry, logout, retry and removal
not ok 2 - K1 · two local Claude sign-ins, concurrent replies, expiry, logout, retry and removal
  ---
  duration_ms: 4925.9949
  type: 'test'
  location: 'D:\\Projects\\AI-Memory-Hub\\tests\\claude-local.test.mjs:20:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected

    + 0
    - 1798137711317

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 1798137711317
  actual: 0
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///[ẩn]/tests/claude-local.test.mjs:66:10)
    async Test.run (node:internal/test_runner/test:1409:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
  ...
1..2
# tests 2
# suites 0
# pass 1
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5360.2093

node tests/claude-ui.mjs
locator.waitFor: Timeout 20000ms exceeded.
exit 1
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
dist/assets/index-DzIQ61Xn.js                              686.61 kB │ gzip: 217.67 kB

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

✓ built in 611ms

exit 0
>>> node enterprise/build.mjs

exit 0
>>> node --test --test-concurrency=3 tests/claude-local.test.mjs tests/desk.test.mjs tests/crew*.test.mjs tests/team*.test.mjs tests/project-roundtrip.test.mjs
✔ K1 · subscription not accepted on remote engine (19.3103ms)
✔ K1 · two local Claude sign-ins, concurrent replies, expiry, logout, retry and removal (6117.3134ms)
✔ A simple question costs one turn and calls nobody (22.5879ms)
✔ The assigner picks a model per task and helpers work side by side (34.4301ms)
✔ Everybody the user names starts at once with the request, and the lead concludes (29.3746ms)
✔ Who comes after the others waits for their results (3621.2846ms)
✔ Peers question each other directly and only the asker is answered (78.3547ms)
✔ Two people waiting for each other, or endless questions, still end inside the limit (328.2856ms)
✔ Helpers are capped, cannot call helpers, and nobody is called without a turn to answer (142.3007ms)
✔ A request the Hub cannot use is explained, and asked again only once (94.1486ms)
✔ An account outside the room answers as a helper (31.5009ms)
✔ A short word to the asker is a note, and the real answer still arrives (79.1845ms)
✔ What stands beside a message reaches the one who waits, too (111.5835ms)
✔ An answer that comes after its asker had to go on is read by the lead (530.7787ms)
✔ A second question from the same person leaves the first task open (312.7854ms)
✔ What the lead says after its conclusion never takes its place (187.4086ms)
✔ The user can speak to the lead or a helper while they work, and the lead hears both (62.9098ms)
✔ A message Codex could not take in time is kept for the next turn (47.0169ms)
✔ What the user says into a turn that breaks is still read (312.5638ms)
✔ A room that has ended opens no further program (117.4673ms)
✔ Whoever starts anew for each turn still knows whom it asked what (39.806ms)
✔ The program of a helper ends with its answer, and its history opens it again (78.8084ms)
✔ One bad moment is cured once: waiting, a nudge or a new session (170.853ms)
✔ An account that refuses a model keeps level and speed, and is remembered (79.5796ms)
✔ A helper moves to another free account once, never to a paid one (173.0669ms)
✔ Helpers that change their account wait until there is room with the new one (94.0897ms)
✔ A named person who could not answer is reported, unless they work again later (155.1188ms)
✔ When the lead cannot go on, somebody else concludes and says so (333.2066ms)
✔ What others found for somebody who had to stop goes to the one who waits (548.4321ms)
✔ A paid account answers in place of others only as the chosen backup, and only for quota (62.8384ms)
✔ When nobody can conclude, the finished parts still reach the user (47.3054ms)
✔ A part that went out as a message counts for who comes later, a new lead and the user (220.7566ms)
✔ The last turn always brings a conclusion (231.2763ms)
✔ Every request to the Hub is found and hidden, wherever it stands (1.9378ms)
✔ JSON somebody asked for stays in the answer (14.3139ms)
✔ Odd values in a request cost nobody the answer (94.7353ms)
✔ An answer full of broken requests keeps the engine from nobody (144.2149ms)
✔ Several answers in one turn keep every text and request (1.1393ms)
✔ The room ends with an edit plan the user can approve, corrected once when needed (90.5678ms)
✔ An edit waits for the others, comes only from the lead, and goes when the user objects (110.2395ms)
✔ A wish that comes while the plan is written is part of the plan, also with few turns left (219.0817ms)
✔ A plan for thousands of files is refused at once, and nobody reads a list of all mistakes (139.416ms)
✔ The lead may keep two things and name the conversation, a rule only on the user's word (78.7319ms)
✔ Names and words with separate accents count like the usual ones (93.6226ms)
✔ A secret in an answer never reaches the feed, the result or another AI (46.5411ms)
✔ The answer being written is shown whole, and never next to the finished one (47.3526ms)
✔ Stop ends every session at once and keeps what was written (48.3794ms)
✔ Without automatic choice nobody is offered a model (45.3456ms)
✔ Only known models and levels survive, and a pinned model stays (1.6668ms)
✔ A message to a member is delivered even when the lead is on the last turn (78.4537ms)
✔ A message to somebody whose turn never comes is reported (14.5776ms)
✔ A process that ended between turns is replaced and told the history (2.3846ms)
✔ Repairing CLI helpers waits for an upgrade and never undoes it (14.6259ms)
✔ Whoever answers while the lead still writes is read before the conclusion (262.9184ms)
✔ a message on the PC is answered there, with the memory of the account, and the laptop has it all (1786.7592ms)
✔ Codex opens its session in the copy of the project, and only reads there (1656.2092ms)
(node:1620) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ an approved edit is tested on the PC, written into the folder, reaches the laptop and can be undone (8149.4649ms)
✔ a file that somebody changes meanwhile, or that the AIs may not see, is never replaced (3010.6123ms)
✔ a program that broke off, a place that changed and a PC without its folder are told in words (1653.4977ms)
✔ three accounts of Codex sign in through the browser of the PC, each with a home of its own (6730.4295ms)
✔ the first Antigravity uses the Google account of Windows, and asks for it only when nobody is signed in (1890.2714ms)
✔ every further Antigravity keeps its Google account in its own home, or is not taken at all (2848.2282ms)
✔ a program gets a home of its own and ends with all it started (735.0126ms)
✔ the tests of a draft stay in their own folder (660.2668ms)
✔ R29 R33 · question reaches a file beyond sync, and stop interrupts scanning (12511.528ms)
✔ Windows sample · Godot · approve, red, repair, green, save, next message and undo (8288.1705ms)
✔ Windows sample · ERP .NET · approve, red, repair, green, save, next message and undo (8237.4231ms)
(node:32928) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Windows sample · Vite · approve, red, repair, green, save, next message and undo (8734.6471ms)
(node:32948) ExperimentalWarning: stripTypeScriptTypes is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
✔ Three parts are written side by side, compared with the untouched copy, reviewed and saved (791.1259ms)
✔ The owner of a broken file repairs it with the exact failure, and thinks harder the second time (1850.5813ms)
✔ Tests that stay red end the build with a kept draft and an untouched project (2426.6285ms)
✔ A test run that was killed counts nothing and saves nothing (1312.599ms)
✔ Files are ended with their last test only after a run that was cut off (1887.7011ms)
✔ While an old test is broken a repair leaves old test files alone, and one that is gone is named (5590.3655ms)
✔ Tests may not be skipped, dropped or edited outside the plan (2858.754ms)
✔ What failed before is reported, not blamed, and may be repaired (1330.8105ms)
✔ Without tests a counter-review is enough, and the result says so (191.5804ms)
✔ One unusable reply is asked again with the exact problem, the others keep their work (1463.426ms)
✔ No change of a reply gets lost, however it is split (770.8663ms)
✔ Nobody writes a neighbour's file or one outside the plan (947.9287ms)
✔ Only a clear yes of a reviewer saves (2343.7809ms)
✔ An objection is told to every reviewer until it is settled, also when a draft goes on (2167.3992ms)
✔ Remarks that block nothing travel with the answer (233.2416ms)
✔ A stop saves nothing and keeps the draft (200.7281ms)
✔ A part that was still being written at a stop is written when the draft goes on (387.7528ms)
✔ A project that changed during the build is never overwritten (204.1554ms)
✔ A plan that was changed after the approval never starts (223.6767ms)
✔ The largest plan a lead may propose is one the engine accepts (189.4118ms)
✔ An account that ran out hands its work to another one, and a reviewer never checks its own (596.9967ms)
✔ Trouble on the way is tried once more, a refused model falls back to the usual one (1133.9884ms)
✔ Antigravity gets the files, then the light model when it says nothing, then somebody else looks (784.9094ms)
✔ A few lines of notes are reviewed at a medium level, everything else as planned (1222.2707ms)
✔ A seat keeps its Codex session, and a refused model is not asked for again (2600.6143ms)
✔ Everybody knows what the project holds and hides, and who has no folder gets the files (208.6409ms)
✔ The words of the AI are read as written, and shown masked (190.344ms)
✔ A message during the review is answered before anything is saved (380.456ms)
✔ A message sent while the draft is being written pays for its own round (2671.7807ms)
✔ What the owner said during a build stays with its draft (1072.6219ms)
✔ A kept draft goes on after a restart, and a saved edit can be taken back (1260.1784ms)
✔ Drafts and saves are few, sealed and can be thrown away (1244.0474ms)
✔ Edit plan · a proposal becomes one concrete scope with an independent reviewer (17.8548ms)
✔ Edit plan · reviewers never wrote anything, paid accounts only when named, one account checks in a new session (5.3798ms)
✔ Edit plan · one error lists everything to correct, by position and in plain words (4.8168ms)
✔ Edit plan · says before the approval when nothing can be tested (2.746ms)
✔ Edit plan · a new test lacks what the tests of the project lack (2.7379ms)
✔ Edit plan · a plan for thousands of files is refused at once (26.1008ms)
✔ Edit plan · only what the code really imports can be missing (68.5995ms)
✔ Edit plan · an account with a new name keeps its seat under that name (1.4661ms)
✔ Edit plan · changes in scope, tests or package.json make it stale, other files do not (2.0109ms)
✔ Shared Vietnamese questions keep their full intent, explicit jobs keep their tasks (11.6879ms)
✔ Icons survive input, old tags and multi-codepoint emoji without polluting tasks (1.271ms)
✔ A PC plans with the same advice about models as a room on the VPS (0.8412ms)
ℹ tests 112
ℹ suites 0
ℹ pass 112
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 51447.5625

exit 0
>>> node tests/claude-ui.mjs
PASS · K1 Claude local subscription, API option, rename, logout and login again

exit 0
>>> node tests/finora-windows-ui.mjs package
PASS · Windows ZIP excludes the six disconnected modules
PASS · ZIP Windows Godot, ERP and Vite round trips
PASS · ZIP launches two independent fake Claude accounts
PASS · ZIP launches the Hub, writes and tests sixty files with a fake Codex, saves and undoes

exit 0
~~~
