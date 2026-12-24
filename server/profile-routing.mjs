import {clean} from "../agent/log.mjs";
import {choices, efforts, preferences, withTuning} from "../agent/models.mjs";
import {guard} from "./files.mjs";

const reserved = new Set(["codex","claudecode","claude","gemini","antigravity","agy","test"]);
function handle(name) {
  return name.normalize("NFC").trim().replace(/[\uFE0E\uFE0F]/gu,"").replace(/[^\p{L}\p{M}\p{N}_]+/gu,"_").replace(/^_+|_+$/g,"");
}

// Duplicate legacy aliases, punctuation-only names and provider names stay usable.
export function forProject(profiles, settings={}) {
  const taken=new Set(reserved);
  return profiles.map(p=>{
    const name=p.savedTag?.replace(/[\uFE0E\uFE0F]/gu,"") || handle(p.name) || p.agent;
    let tag=name;
    for(let i=2;taken.has(tag.toLowerCase());i++) tag=name+"_"+i;
    taken.add(tag.toLowerCase());
    const option=settings[p.id];
    return {...p,tag,enabled:option?.enabled!==false,model:option?.model||""};
  });
}
// Preserve disambiguated tags when another account is renamed or removed.
export function retainTags(profiles) {
  const tagged=forProject(profiles);
  return profiles.map((p,i)=>({...p,savedTag:tagged[i].tag}));
}
export function editAccount(s,project,a) {
  const profiles=retainTags(s.load("profiles",[]));
  const p=profiles.find(x=>x.id===a.id);
  guard(p,"Không tìm thấy tài khoản.");
  if(a.actionType==="rename"){
    guard(typeof a.name==="string","Nhập tên tài khoản.");
    const name=a.name.normalize("NFC").trim(), tag=handle(name).toLowerCase();
    guard(tag && name.length<=45 && !/[\x00-\x1f\x7f]/.test(name) && clean(name)===name,
      "Dùng tên có chữ hoặc số, tối đa 45 ký tự.");
    guard(!reserved.has(tag) && !forProject(profiles).some(other=>other.id!==p.id &&
      (other.tag.toLowerCase()===tag || handle(other.name).toLowerCase()===tag)),
      "Tên gọi đã dùng hoặc trùng tên AI. Hãy chọn tên khác.");
    guard(p.name===a.previous,"Tên vừa được đổi ở nơi khác. Đóng ô này rồi mở lại.");
    if(p.token || p.key) guard(name.length<10 || !(p.token||p.key).includes(name),"Tên không được chứa thông tin xác thực.");
    p.name=name;
    p.savedTag=handle(name);
    s.save("profiles",profiles);
  }else{
    const options=s.load("accountSettings",{});
    const config=options[project]??={};
    const value=config[p.id]??={};
    if(a.actionType==="toggle") {
      guard(typeof a.enabled==="boolean");
      value.enabled=a.enabled;
    }else{
      guard(a.actionType==="model" && (a.model==="" || choices[p.agent]?.includes(a.model)),
        "Model không hợp lệ cho tài khoản này.");
      value.model=a.model;
    }
    if(value.enabled!==false && !value.model) delete config[p.id];
    if(!Object.keys(config).length) delete options[project];
    s.save("accountSettings",options);
  }
  return {ok:true};
}

export function accountModels(settings,p){
  if(!p.model) return settings;
  const config={...settings?.[p.agent],model:p.model};
  if(!efforts(p.agent,p.model).includes(config.effort)) delete config.effort;
  return preferences({...settings,[p.agent]:config});
}
// The assigner picks per task. A model the user pinned to an account stays.
export function assignedModels(settings,p,pick){
  return withTuning(accountModels(settings,p)||{},p.agent,pick && p.model ? {...pick,model:p.model} : pick);
}
export function pickRoute(agent,route,profileId) {
  if(profileId==null) return route;
  guard(agent!=="test" && typeof profileId==="string" && profileId.length>0);
  // Never substitute a fallback for a specifically named account.
  return {primary:profileId};
}

// The accounts somebody signs in to, told to the other machines: which AI, and
// the name the owner gave. Never a sign-in, a key or an address.
// A machine that said nothing for so long is gone.
export const STALE = 90 * 86400000;
const key = (p) => p.link || p.id;
export const signIns = (profiles) =>
  profiles.filter((p) => !["api", "token", "subscription"].includes(p.method) && ["ready", "login"].includes(p.state))
    .map((p) => ({ key: key(p), agent: p.agent, name: p.name }));
// One account, also when it was given the same name on both machines by hand.
const equal = (a, b) => a.key === b.key || (a.agent === b.agent && a.name.toLowerCase() === b.name.toLowerCase());
// What other places have and this one lacks. `places`: [{ name, accounts }]
export function elsewhere(profiles, places) {
  const own = profiles.map((p) => ({ key: key(p), agent: p.agent, name: p.name })), out = [];
  for (const { name, accounts } of places)
    for (const a of accounts) {
      if (own.some((p) => equal(p, a))) continue;
      const known = out.find((p) => equal(p, a));
      if (!known) out.push({ key: a.key, agent: a.agent, name: a.name, at: [name] });
      else if (!known.at.includes(name)) known.at.push(name);
    }
  return out;
}
