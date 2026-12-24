// Internal MCP tools on a private, in-process transport. A session contains
// only the functions the Desk granted to one writer. No socket or shared key.
export function internalTools(entries){
  const tools=Object.entries(entries).filter(([,item])=>item.call);
  function dispatch({jsonrpc,method,id,params}){
    const result=value=>({jsonrpc:"2.0",id,result:value});
    const error=code=>({jsonrpc:"2.0",id,error:{code,message:"Yêu cầu không hợp lệ."}});
    if(jsonrpc!=="2.0" || !Number.isSafeInteger(id))return error(-32600);
    if(method==="tools/list")return result({tools:tools.map(([name,{description,keys}])=>({
      name,description,inputSchema:{type:"object",additionalProperties:false,required:keys,
        properties:Object.fromEntries(keys.map(k=>[k,{type:"string"}]))}
    }))});
    if(method!=="tools/call")return error(-32601);
    const tool=tools.find(([name])=>params?.name===name)?.[1],args=params?.arguments;
    if(!tool || !args || typeof args!=="object" || Array.isArray(args) ||
      Object.keys(args).length!==tool.keys.length || !tool.keys.every(k=>Object.hasOwn(args,k) && typeof args[k]==="string"))return error(-32602);
    const reply=(text,isError=false)=>result({isError,content:[{type:"text",text}]});
    return (async()=>{
      try{return reply(await tool.call(args));}
      catch(e){return reply(e.code?"Không thực hiện được thao tác.":e.message,true);}
    })();
  }
  let serial=0;
  return {
    dispatch,
    list:dispatch({jsonrpc:"2.0",id:0,method:"tools/list"}).result.tools,
    async call(name,args){
      const response=await dispatch({jsonrpc:"2.0",method:"tools/call",id:++serial,params:{name,arguments:args}});
      if(response.error)throw Error(response.error.message);
      const text=response.result.content[0].text;
      if(response.result.isError)throw Error(text);
      return text;
    }
  };
}
