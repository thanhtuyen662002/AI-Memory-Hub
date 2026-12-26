import {useEffect,useRef,useState} from "react";
import {Gauge,Timer,Users} from "lucide-react";
import {Elapsed} from "./live";
import {account} from "./this-pc";
import type {Room} from "./room-state";
import {Group,Line,Lines} from "./settings-parts";
import {Button,Dialog,Input,Notice,Select,Switch,Waiting,toast} from "./ui";
import {said,type Vps} from "./vps";

type Settings={mode:string;slots:number;quietFrom:number;quietTo:number;notify:boolean;remote?:boolean;leave:Record<string,number>};
const hours=Array.from({length:24},(_,i)=>({value:String(i),label:i+" giờ"}));
// Each choice is stored when it is made, also while AIs work. They keep what they began with.
export function WorkSettings({project,folder,data,working}:{project:string;folder:string;data:Vps;working:boolean}){
  const device=data.local.device;
  const [state,set]=useState<Settings>(),[message,show]=useState(""),[leaving,leave]=useState(false);
  const stored=useRef<Settings>(undefined),turn=useRef(Promise.resolve());
  useEffect(()=>{
    let active=true;
    void account("workload",{action:"status",project,folder,device}).then(v=>{if(active && v.mode){stored.current=v;set(v);}},e=>{if(active)show(said(e));});
    return ()=>{active=false;};
  },[project,folder,device]);
  if(!state)return <Group title="Thời gian và hàng chờ">{message?<Notice tone="warn">{message}</Notice>:<Waiting lines={2}/>}</Group>;
  const save=(more:Partial<Settings>)=>{
    set({...state,...more});
    show("");
    // One after another, so an older choice never comes last.
    return turn.current=turn.current.then(async()=>{
      try{
        if(more.notify && (!("Notification" in window) || (await Notification.requestPermission())!=="granted"))throw Error("Trình duyệt chưa cho phép thông báo. Cho phép trong trình duyệt rồi bật lại.");
        stored.current=await account("workload",{action:"save",confirmed:true,project,folder,device,config:{...stored.current,...more}}) as Settings;
        toast(working?"Đã lưu. Việc đang chạy giữ mức cũ, việc sau dùng mức mới.":"Đã lưu.");
      }catch(e){set(stored.current);show(said(e));}
    });
  };
  const kept=data.profiles.filter(p=>p.enabled!==false && state.leave[p.id]);
  return <Group title="Thời gian và hàng chờ" hint="Đổi là lưu ngay, kể cả khi AI đang làm. Áp dụng từ việc tiếp theo.">
    <Lines label="Thời gian và hàng chờ">
      <Line icon={<Timer/>} title="Thời gian làm việc" hint="Mức tối đa cho mỗi lần hỏi hoặc duyệt. Hub dừng sớm khi xong hoặc khi ba vòng liền không tiến triển.">
        <Select className="linePick" hideLabel label="Thời gian làm việc" value={state.mode} onChange={mode=>void save({mode})} options={[
          {value:"quick",label:"Nhanh · 8 phút, 8 lượt"},{value:"normal",label:"Vừa · khoảng 30 phút"},{value:"long",label:"Tới khi xong · tối đa 8 giờ"}]}/>
      </Line>
      <Line icon={<Users/>} title="Số AI chạy cùng lúc" hint="Tính cho cả máy này. Khi bộ nhớ trống còn khoảng 2 GB, Hub tự đợi rồi mới mở thêm.">
        <Select className="linePick" hideLabel label="Số AI chạy cùng lúc" value={String(state.slots)} onChange={v=>void save({slots:Number(v)})} options={Array.from({length:9},(_,i)=>({value:String(i),label:i?i+" AI":"Không giới hạn"}))}/>
      </Line>
      <Line icon={<Gauge/>} title="Hạn mức cần chừa lại" hint={kept.length?kept.map(p=>p.name+" "+state.leave[p.id]+"%").join(", "):"Chưa chừa. AI được dùng tới khi hết hạn mức của tài khoản."}>
        <Button size="s" aria-label={(kept.length?"Đổi":"Đặt")+" hạn mức cần chừa lại"} onClick={()=>leave(true)}>{kept.length?"Đổi":"Đặt"}</Button>
      </Line>
      <li className="line"><Switch label="Duyệt kế hoạch từ trang web" hint="Dùng khi bạn không ngồi ở máy này. Câu lệnh SQL và bước Lưu vẫn duyệt tại đây." checked={!!state.remote} onChange={remote=>void save({remote})}/></li>
      <li className="line">
        <Switch label="Báo trên Windows khi xong việc" hint="Cần để trang này mở." checked={state.notify} onChange={notify=>void save({notify})}/>
        {state.notify && <div className="twoColumns">
          <Select label="Yên lặng từ" options={hours} value={String(state.quietFrom)} onChange={v=>void save({quietFrom:Number(v)})}/>
          <Select label="Đến" hint="Để hai giờ bằng nhau nếu luôn muốn nhận." options={hours} value={String(state.quietTo)} onChange={v=>void save({quietTo:Number(v)})}/>
        </div>}
      </li>
    </Lines>
    {message && <Notice tone="warn">{message}</Notice>}
    {leaving && <Reserve state={state} data={data} close={()=>leave(false)} save={leave=>save({leave})}/>}
  </Group>;
}
function Reserve({state,data,close,save}:{state:Settings;data:Vps;close:()=>void;save:(v:Record<string,number>)=>Promise<void>}){
  const [draft,set]=useState(state.leave),people=data.profiles.filter(p=>p.enabled!==false);
  const wrong=people.find(p=>(draft[p.id] ?? 0)>100);
  return <Dialog title="Hạn mức cần chừa lại" close={close} foot={<>
    <Button onClick={close}>Hủy</Button>
    <Button kind="primary" disabled={!!wrong || !people.length} onClick={()=>{void save(draft);close();}}>Lưu</Button>
  </>}>
    <div className="formStack">
      <p>AI ngừng dùng một tài khoản khi hạn mức của nó xuống tới phần trăm này. Để 0 nếu không cần chừa.</p>
      {people.map(p=><Input key={p.id} label={p.name+" · phần trăm cần chừa"} inputMode="numeric" maxLength={3} error={(draft[p.id] ?? 0)>100?"Từ 0 đến 100.":undefined}
        value={String(draft[p.id] ?? 0)} onChange={v=>{if(/^\d{0,3}$/.test(v))set({...draft,[p.id]:Number(v)});}}/>)}
      {!people.length && <p>Chưa có tài khoản AI nào.</p>}
      <p className="faint">Tài khoản chưa có số liệu hạn mức sẽ chờ bạn kiểm tra nếu đặt trên 0.</p>
    </div>
  </Dialog>;
}
export function WorkStatus({room,open}:{room:Room;open:(task:string)=>void}){
  const {project,task,data}=room,w=data!.workload!,current=w.list.find(j=>j.task===task);
  if(!current || (!current.position && w.mode==="normal"))return null;
  const first=()=>account("workload",{project,device:w.device,folder:data!.folder,action:"first",id:current.id}).catch(e=>toast(said(e),"warn"));
  const next=w.list.find(x=>x.position && x.task!==task);
  return <Notice action={current.position && current.position>1?<Button size="s" onClick={()=>void first()}>Đưa lên đầu</Button>:
    next?<Button size="s" onClick={()=>open(next.task)}>Xem hàng chờ</Button>:undefined}>
    <Elapsed since={current.since}/> · {current.position?"Hàng chờ · số "+current.position+" · Bấm Dừng để bỏ":
      current.used+(current.limit?" / "+current.limit:"")+" lượt · Hạn mức còn "+(current.remaining.map(v=>v===null?"chưa rõ":v+"%").join(", ") || "chưa rõ")}
  </Notice>;
}

export function useWorkAlerts(room:Room){
  const seen=useRef(new Set<string>());
  useEffect(()=>{
    if(!("Notification" in window) || Notification.permission!=="granted")return;
    for(const {task,project,id,review} of room.data?.alerts || []){
      if(seen.current.has(id))continue;
      seen.current.add(id);
      try{
        const message=new Notification("Hub Windows",{body:review?"Có việc chờ bạn duyệt.":"Một việc đã kết thúc. Mở phòng để xem kết quả.",tag:id});
        message.onclick=()=>{window.focus();location.hash="#work/"+encodeURIComponent(task)+"/"+encodeURIComponent(project);message.close();};
      }catch{/* The room still shows the status. */}
    }
  },[room.data]);
}
