import {useEffect,useRef,useState} from "react";
import {account} from "./this-pc";
import type {Room} from "./room-state";
import {Group} from "./settings-parts";
import {Button,Check,Fold,Input,Notice,Select,toast} from "./ui";
import {said,type Vps} from "./vps";

type Settings={mode:string;slots:number;quietFrom:number;quietTo:number;notify:boolean;remote?:boolean;leave:Record<string,number>};
const hours=Array.from({length:24},(_,i)=>({value:String(i),label:i+" giờ"}));
export function WorkSettings({project,folder,data}:{project:string;folder:string;data:Vps}){
  const device=data.local.device;
  const [state,set]=useState<Settings>(),[message,show]=useState(""),[saving,wait]=useState(false);
  useEffect(()=>{
    let active=true;
    void account("workload",{action:"status",project,folder,device}).then(v=>{if(active && v.mode)set(v);},e=>{if(active)show(said(e));});
    return ()=>{active=false;};
  },[project,folder,device]);
  if(!state)return message?<Notice tone="warn">{message}</Notice>:null;
  const save=async()=>{
    wait(true);
    try{
      if(state.notify && (!("Notification" in window) || (await Notification.requestPermission())!=="granted"))throw Error("Chưa cho phép thông báo của trình duyệt. Bỏ chọn thông báo để lưu.");
      set(await account("workload",{action:"save",confirmed:true,project,folder,device,config:state}));
      show("Đã lưu cho việc tiếp theo.");
    }catch(e){show(said(e));}finally{wait(false);}
  };
  return <Group title="Thời gian và hàng chờ" hint="Chọn cho việc trên máy này. Hub dừng khi xong hoặc ba vòng không tiến triển.">
    <Fold title="Giới hạn cho việc mới">
      <Select label="Thời gian làm việc" value={state.mode} onChange={mode=>set({...state,mode})} options={[
        {value:"quick",label:"Nhanh · 8 phút, 8 lượt"},{value:"normal",label:"Vừa · như trước"},{value:"long",label:"Tới khi xong · 8 giờ, 200 lượt"}]}/>
      <p>Đây là mức tối đa mỗi lần hỏi hoặc duyệt. Việc dài có thể dùng nhiều hạn mức. Đóng Hub khi đang sửa thì mở lại phòng, chọn Làm tiếp.</p>
      <Select label="Số chỗ cho AI trên máy" value={String(state.slots)} onChange={v=>set({...state,slots:Number(v)})} options={Array.from({length:8},(_,i)=>({value:String(i+1),label:String(i+1)}))}/>
      <p>Khi còn dưới 2 GB bộ nhớ trống, Hub chỉ nhận thêm việc cần một chỗ khi máy rảnh.</p>
      <Fold title="Hạn mức cần chừa lại">
        <p>Đặt 0 nếu không cần chừa lại. Trên 0, nếu chưa có số liệu thì tài khoản sẽ chờ bạn kiểm tra.</p>
        {data.profiles.filter(p=>p.enabled!==false).map(p=><Input key={p.id} label={p.name+" · phần trăm cần chừa"} maxLength={3}
          value={String(state.leave[p.id] ?? 0)} onChange={v=>{if(/^\d{0,3}$/.test(v))set({...state,leave:{...state.leave,[p.id]:Number(v)}});}}/>)}
      </Fold>
      <Check label="Cho phép tôi duyệt kế hoạch sửa bản nháp từ trang web" checked={!!state.remote} onChange={remote=>set({...state,remote})}/>
      {state.remote && <p>Chỉ áp dụng cho kế hoạch mới khi máy này đang mở. Lệnh, truy vấn SQL và Lưu vẫn cần duyệt trên máy.</p>}
      <Check label="Báo trên Windows khi đang mở trang" checked={state.notify} onChange={notify=>set({...state,notify})}/>
      {state.notify && <>
        <Select label="Yên lặng từ" options={hours} value={String(state.quietFrom)} onChange={v=>set({...state,quietFrom:Number(v)})}/>
        <Select label="Đến" options={hours} value={String(state.quietTo)} onChange={v=>set({...state,quietTo:Number(v)})}/>
        <p>Để hai giờ bằng nhau nếu luôn muốn nhận thông báo.</p>
      </>}
      <Button onClick={()=>void save()} disabled={saving}>Lưu giới hạn</Button>
      {message && <p role="status">{message}</p>}
    </Fold>
  </Group>;
}
export function WorkStatus({room,open}:{room:Room;open:(task:string)=>void}){
  const {project,task,data}=room,w=data!.workload!,current=w.list.find(j=>j.task===task);
  const prior=useRef<string[]>([]),last=useRef("");
  useEffect(()=>{
    const review=data?.approval?.id || (data?.projectAccess?.sql?task:"");
    const done=prior.current.filter(t=>!w.list.some(j=>j.task===t));
    prior.current=w.list.map(j=>j.task);
    const show=review && last.current!==review;
    last.current=review || "";
    if(!w.notify || !("Notification" in window) || Notification.permission!=="granted")return;
    const h=new Date().getHours(),{quietFrom:a,quietTo:b}=w;
    if(a>b?h>=a || h<b:h>=a && h<b)return;
    const announce=(id:string,label:string)=>{
      try{
        const message=new Notification("Hub Windows",{body:label,tag:id});
        message.onclick=()=>{window.focus();location.hash="#work/"+encodeURIComponent(id);message.close();};
      }catch{/* The room still shows the status. */}
    };
    if(show)announce(task,"Có việc chờ bạn duyệt.");
    for(const id of done)if(id!==task || !show)announce(id,"Một việc đã kết thúc. Mở phòng để xem kết quả.");
  },[w,data,task]);
  if(!current || (!current.position && w.mode==="normal"))return null;
  const first=()=>account("workload",{project,device:w.device,folder:data!.folder,action:"first",id:current.id}).catch(e=>toast(said(e),"warn"));
  const next=w.list.find(x=>x.position && x.task!==task);
  return <Notice action={current.position?<Button size="s" onClick={()=>void first()}>Đưa lên đầu</Button>:
    next?<Button size="s" onClick={()=>open(next.task)}>Xem hàng chờ</Button>:undefined}>
    {current.position?"Hàng chờ · số "+current.position+" · Bấm Dừng để bỏ":
      current.used+" / "+(current.limit || "…")+" lượt · Hạn mức còn "+(current.remaining.map(v=>v===null?"chưa rõ":v+"%").join(", ") || "chưa rõ")}
  </Notice>;
}
