// What the owner chose while AIs were at work, and what would take the ground from
// under them: a folder they work in, the place where a project runs, the name an
// account is known by. The choice is kept, also when the Hub closes, and made real
// as soon as they are finished. Everything else in the settings is stored at once,
// and the next run reads it.
import { stable } from "./log.mjs";

const projectId = (s) => stable("workspace:" + s);

export class Later {
  constructor(hub) {
    this.hub = hub;
  }
  get kept() {
    return this.hub.connector.cfg.later || {};
  }
  // `kind`: "folder" and "target" of one project, "allow" when other machines may use
  // it, "account", or "root", the folder that holds all projects.
  busy(kind, of) {
    const { runs, connector, pressing } = this.hub;
    if (kind === "account") return !!connector.desk?.holds(of);
    if (kind === "allow") return runs.size > 0;
    const going = [...runs.values(), ...connector.sending.values()];
    if (kind === "root") return !!(pressing || connector.desk?.busy || going.some((r) => r.folder));
    return !!(pressing || connector.desk?.occupied(of) || going.some((r) => r.project === of));
  }
  key = (kind, of) => (kind === "root" ? kind : kind + ":" + (kind === "account" ? of : projectId(of)));
  // `ask`: the request, made again then. `say`: what the page tells until then.
  // The last choice counts.
  keep(kind, of, ask, say) {
    const { cfg } = this.hub.connector;
    cfg.later = { ...cfg.later, [this.key(kind, of)]: { kind, of, ask, say } };
    this.changed();
    return { later: say };
  }
  drop(kind, of) {
    const { cfg } = this.hub.connector, key = this.key(kind, of);
    if (!cfg.later?.[key]) return;
    delete cfg.later[key];
    this.changed();
  }
  changed() {
    this.hub.connector.save();
    this.hub.ping();
  }
  list() {
    return Object.values(this.kept).map(({ kind, of, say }) => ({ kind, of, say }));
  }
  async settle() {
    if (this.settling || this.hub.suspended) return;
    this.settling = true;
    try {
      for (const { kind, of, ask, say } of Object.values(this.kept)) {
        if (this.busy(kind, of)) continue;
        this.drop(kind, of);
        await this.hub.dispatch(ask).catch((e) => {
          this.hub.issue = "Chưa làm được: " + say + " " + e.message;
          this.hub.ping();
        });
      }
    } finally {
      this.settling = false;
    }
  }
}
