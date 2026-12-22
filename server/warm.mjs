import { rmSync } from "node:fs";
import { digest } from "./files.mjs";
import { LIFE } from "./codex-live.mjs";

const STAY = 600000, MOST = 3;
// What a session signed in with. After another login it has to start again.
const login = (p) => digest(JSON.stringify([p.id, p.state, p.method, p.version, p.token, p.key]));

// After an answer the lead's session stays open for a while. The next message
// of the same conversation then starts at once, and the AI still knows what it
// has read. A kept session belongs to one person, project, conversation and
// login, to files that did not change, and to a `basis` of which nothing is
// gone. Anything else ends it.
export class Warm {
  kept = [];
  constructor({ stay = STAY, most = MOST } = {}) {
    Object.assign(this, { stay, most });
  }
  // Hands out the session of this conversation once, or ends it.
  take({ actor, project, task, basis, profile, revision }) {
    const e = this.kept.find((x) => x.actor === actor && x.project === project && x.task === task);
    if (!e) return;
    // Half an hour is left for the coming answer.
    const fits = profile && e.login === login(profile) && e.revision === revision && e.basis.every((x) => basis.includes(x)) &&
      !e.session.closed && Date.now() - e.session.born < LIFE - 1800000;
    if (!fits) return this.end((x) => x === e);
    clearTimeout(e.timer);
    this.kept = this.kept.filter((x) => x !== e);
    return e;
  }
  // { actor, project, task, basis, profile, revision, session, told, root }
  keep({ profile, ...entry }) {
    const e = { ...entry, account: profile.id, login: login(profile) };
    e.timer = setTimeout(() => this.end((x) => x === e), this.stay);
    e.timer.unref();
    this.kept.push(e);
    const oldest = this.kept.slice(0, -this.most);
    this.end((x) => oldest.includes(x));
  }
  end(test) {
    for (const e of this.kept.filter(test)) {
      clearTimeout(e.timer);
      e.session.close();
      rmSync(e.root, { recursive: true, force: true });
    }
    this.kept = this.kept.filter((e) => !test(e));
  }
  // Something about this person was stored. An account that is gone or signed in
  // again and new files end what rests on them.
  stored(actor, id, data) {
    this.end((e) => e.actor === actor && (id === e.project ||
      (id === "profiles" && !data.some((p) => p.id === e.account && login(p) === e.login))));
  }
}
