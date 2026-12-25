import {useEffect,useState} from "react";
import type {Call} from "./hub";
import {Button,ask} from "./ui";
type Item={id:string;name:string;generated:boolean;size:number};

export function Pictures({call,msg}:{call:Call;msg:string}){
  const [items,set]=useState<Item[]>([]),[error,show]=useState("");
  useEffect(()=>{
    let current=true;
    void call("picture",{action:"list",msg}).then(v=>{if(current && v.items)set(v.items);},()=>{});
    return ()=>{current=false;};
  },[call,msg]);
  async function remove(item:Item){
    if(!await ask({title:"Bỏ ảnh này?",text:"Xóa bản trên máy này khỏi cuộc trò chuyện.",action:"Bỏ ảnh",danger:true}))return;
    try{set((await call("picture",{action:"remove",msg,ref:item.id})).items);}
    catch{show("Không thể bỏ ảnh.");}
  }
  if(!items.length)return null;
  return <div>{items.map(item=><Photo key={item.id} item={item} msg={msg} call={call} remove={()=>void remove(item)}/>)}{error && <p role="alert">{error}</p>}</div>;
}
function Photo({item,msg,call,remove}:{item:Item;msg:string;call:Call;remove:()=>void}){
  const [src,set]=useState(""),[big,toggle]=useState(false);
  useEffect(()=>{
    let current=true;
    void call("picture",{action:"open",msg,ref:item.id}).then(v=>{if(current && v.data)set("data:image/png;base64,"+v.data);},()=>{if(current)set("error");});
    return ()=>{current=false;};
  },[call,msg,item.id]);
  return <figure style={{margin:"12px 0",overflowWrap:"anywhere"}}>
    {src && src!=="error" && <button type="button" aria-label={big?"Thu nhỏ ảnh":"Xem ảnh lớn"} onClick={()=>toggle(!big)} style={{maxWidth:"100%",padding:0,background:"transparent"}}>
      <img style={{display:"block",width:big?"100%":180,maxWidth:"100%",height:"auto",borderRadius:10}} src={src} alt={item.name}/>
    </button>}
    <figcaption>{item.generated?"Ảnh AI tạo hoặc chụp":"Ảnh đã gửi"} · {item.name} · {Math.ceil(item.size/1000)} KB · Chỉ trên máy này</figcaption>
    {src==="error"?"Không đọc được ảnh.":src && <a download={item.name} href={src}>Tải ảnh về</a>}
    {item.generated && <Button onClick={remove}>Bỏ ảnh</Button>}
  </figure>;
}
