import {useEffect,useState} from "react";
import {download,bytesOf,type Call} from "./hub";
import {Package} from "lucide-react";
import {Group,Line,Lines,Opens} from "./settings-parts";
import {Button,Input,ask} from "./ui";
type Item={id:string;name:string;generated:boolean;size:number;task?:string;msg?:string};
type Props={call:Call;msg?:string;folder?:string;device?:string};
export function Pictures({call,msg,folder,device}:Props){
  const [items,set]=useState<Item[]>([]),[error,show]=useState(""),[query,filter]=useState("");
  useEffect(()=>{
    let current=true;
    void call("picture",{action:msg?"list":"shelf",msg}).then(v=>{if(current && v.items)set(v.items);},()=>{if(current)show("Không mở được danh sách sản phẩm.");});
    return ()=>{current=false;};
  },[call,msg]);
  async function action(item:Item,save:boolean){
    if(!await ask(save?{title:"Lưu vào dự án?",text:item.name+" · "+folder+". Chỉ tạo tệp mới. Không ghi đè. Hãy kiểm tra tệp do AI tạo trước khi mở.",action:"Lưu vào dự án"}:
      {title:"Bỏ sản phẩm này?",text:"Xóa bản trên máy này khỏi cuộc trò chuyện. Bản đã tải hoặc lưu vẫn còn.",action:"Bỏ",danger:true}))return;
    try{
      await call("picture",{action:save?"save":"remove",msg:item.msg||msg,ref:item.id,confirmed:true,device,folder,...(item.task && {task:item.task})});
      if(!save)set(prev=>prev.filter(f=>f.id!==item.id));
      show(save?"Đã lưu "+item.name:"Đã bỏ "+item.name);
    }catch{show(save?"Chưa lưu. Kiểm tra tên tệp trùng, mức Bản nháp và các việc đang chạy.":"Không thể bỏ tệp.");}
  }
  const found=items.filter(f=>f.name.toLowerCase().includes(query.toLowerCase()));
  const list=<div>
    {!msg && <Input label="Tìm sản phẩm theo tên" value={query} onChange={filter}/>}
    {!msg && !found.length && <p>Không có sản phẩm phù hợp trên máy này.</p>}
    {found.slice(0,50).map(item=><Product key={item.id} item={item} msg={item.msg||msg!} call={call}
      save={folder && device?()=>void action(item,true):undefined} remove={()=>void action(item,false)} shelf={!msg}/>)}
    {found.length>50 && <p>Đang hiện 50 sản phẩm đầu. Nhập tên để tìm thêm.</p>}
    {error && <p role="status">{error}</p>}
  </div>;
  return msg?list:<Group title="Sản phẩm AI đã tạo">
    <Lines label="Sản phẩm AI đã tạo">
      <Line icon={<Package/>} title={items.length?items.length+" sản phẩm trên máy này":"Chưa có sản phẩm nào"} hint={error || "Ảnh, video kiểm thử, tệp Office, PDF và tệp nén AI tạo trong các cuộc trò chuyện của dự án này."}>
        {!!items.length && <Opens label="Xem" name="Xem sản phẩm AI đã tạo" title="Sản phẩm trên máy này" size="l">{list}</Opens>}
      </Line>
    </Lines>
  </Group>;
}
function Product({item,msg,call,remove,save,shelf}:{item:Item;msg:string;call:Call;remove:()=>void;save?:()=>void;shelf:boolean}){
  const [src,set]=useState(""),[big,toggle]=useState(false),[opened,open]=useState(!shelf);
  const image=/\.png$/i.test(item.name);
  const video=/\.webm$/i.test(item.name);
  const read=()=>call("picture",{action:"open",msg,ref:item.id,...(item.task && {task:item.task})});
  async function get(){
    try{
      const data=(image||video) && src.startsWith("data:")?src.split(",")[1]:(await read()).data;
      download(item.name,bytesOf(data),image?"image/png":video?"video/webm":"application/octet-stream");
    }catch{set("error");}
  }
  useEffect(()=>{
    if(!(image||video) || !opened)return;
    let current=true;
    void read().then(v=>{
      if(current && v.data)set("data:"+(image?"image/png":"video/webm")+";base64,"+v.data);
    },()=>{if(current)set("error");});
    return ()=>{current=false;};
  },[call,msg,item.id,item.task,opened,image,video]);
  return <figure style={{margin:"12px 0",overflowWrap:"anywhere"}}>
    {image && src && src!=="error" && <button type="button" aria-label={big?"Thu nhỏ ảnh":"Xem ảnh lớn"} onClick={()=>toggle(!big)} style={{maxWidth:"100%",padding:0,background:"transparent"}}>
      <img style={{display:"block",width:big?"100%":180,maxWidth:"100%",height:"auto",borderRadius:10}} src={src} alt={item.name}/>
    </button>}
    {video && src && src!=="error" && <video controls muted preload="metadata" style={{maxWidth:"100%",maxHeight:480}} src={src} aria-label={item.name}/>}
    <figcaption>{video?"Video kiểm thử không tiếng":!image?"Tệp AI tạo":item.generated||shelf?"Ảnh AI tạo hoặc chụp":"Ảnh đã gửi"} · {item.name} · {Math.ceil(item.size/1000)} KB · Chỉ trên máy này</figcaption>
    {!image && !video && <p>Hãy kiểm tra tệp trước khi mở. Không bật nội dung chủ động.</p>}
    {(image||video) && !opened?<Button onClick={()=>open(true)}>Xem sản phẩm</Button>:<Button onClick={()=>void get()}>Tải {image?"ảnh":"tệp"} về</Button>}
    {src==="error" && <span role="alert">Không đọc được tệp.</span>}
    {(item.generated||shelf) && <>
      {save && <Button onClick={save}>Lưu vào dự án</Button>}
      <Button onClick={remove}>Bỏ {image?"ảnh":"tệp"}</Button>
    </>}
  </figure>;
}
