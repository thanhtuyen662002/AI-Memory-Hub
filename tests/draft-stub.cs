// Strict stdio app-server fixture. Never starts another program.
using System;
using System.Collections;
using System.IO;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.Web.Script.Serialization;
class Stub {
    static JavaScriptSerializer json=new JavaScriptSerializer();
    static int call;
    static bool writer, able, started, init, initialized, asked;
    static string mode, folder;
    static void Check(bool ok, string why) { if(!ok) throw new Exception(why); }
    static void Fields(Dictionary<string,object> data,string expected){
        Check(String.Join(" ",data.Keys.OrderBy(x=>x))==expected,"fields "+String.Join(" ",data.Keys)+" expected "+expected);
    }
    static dynamic Read(){string line=Console.ReadLine();return line==null ? null : json.DeserializeObject(line);}
    static void Send(object m){Console.WriteLine(json.Serialize(m));}
    static string Tool(string name,object args,bool ok=true) {
        string id="call"+ ++call;
        Send(new {id,method="item/tool/call",@params=new {threadId="t",turnId="u",callId=id,@namespace=(string)null,tool=name,arguments=args}});
        dynamic m=Read();
        Fields(m,"id jsonrpc result");Check(m["id"]==id,"call id");
        dynamic r=m["result"];Fields(r,"contentItems success");
        dynamic item=r["contentItems"][0];Fields(item,"text type");
        Check(item["type"]=="inputText" && r["success"]==ok,name+" "+item["text"]);
        return item["text"];
    }
    static string Write(){
        Check(Directory.GetFileSystemEntries(".").Length==0,"writer cwd");
        string list=Tool("hub_list",new {offset=0});
        Check(!list.Contains("bait") && !list.Contains("prices.test.js") && !list.Contains("package.json") && list.Contains("g4/p10.mjs"),"scope");
        Tool("hub_read",new {path="../bait.mjs",offset=0},false);
        Tool("hub_read",new {path="bait.mjs",offset=0},false);
        Tool("hub_read",new {path="g0/secret-bait.mjs",offset=0},false);
        Tool("hub_create",new {path="g0/.env",text="abc"},false);
        Tool("hub_create",new {path="g0/x.mjs",text="abc",command="x"},false);
        Tool("hub_exec",new {command="x"},false);
        Check(Tool("hub_find",new {query="price"}).Contains("p0.mjs"),"find");
        Check(Tool("hub_read",new {path="g0/p0.mjs",offset=0}).Contains(mode=="resume"?"31":"25"),"read");
        for(int g=0;g<5;g++) for(int i=0;i<12;i++){
            string path="g"+g+"/p"+i+".mjs";
            int checkpoint=File.Exists(Path.Combine(folder,"cut"))?Int32.Parse(File.ReadAllText(Path.Combine(folder,"cut"))):1;
            if(mode=="resume" && g*12+i<checkpoint)continue;
            if(i==11)Tool("hub_create",new {path,text="export const price=30;"});
            else Tool("hub_replace",new {path,before="25",after=i==0 && g==0?"31":"30"});
            if(mode=="stop" && g*12+i+1==checkpoint) {File.WriteAllText(Path.Combine(folder,"stop.ready"),"ok"); Console.ReadLine(); return "";}
        }
        string first=Tool("hub_test",new {});
        Check(first.Contains("expected-thirty"),"failure "+first.Substring(0,Math.Min(600,first.Length)));
        Tool("hub_replace",new {path="g0/p0.mjs",before="31",after="30"});
        string second=Tool("hub_test",new {});
        Check(second.Contains("pass 2") && !second.Contains("not ok"),"retest "+second.Substring(0,Math.Min(600,second.Length)));
        File.WriteAllText(Path.Combine(folder,"written"),"yes");
        return "Fixed sixty files in one turn.";
    }
    static void Serve(){
        dynamic m;
        while((m=Read())!=null){
            string method=m["method"];
            if(method=="initialized"){Fields(m,"jsonrpc method");Check(init&&!initialized,method); initialized=true;continue;}
            Fields(m,"id jsonrpc method params");
            dynamic p=m["params"];object result=new {};
            if(method=="initialize"){
                Check(!init,method);init=true;
                able=p.ContainsKey("capabilities");
                Fields(p,able?"capabilities clientInfo":"clientInfo");
                Fields(p["clientInfo"],"name version");
                if(able){Fields(p["capabilities"],"experimentalApi");Check(p["capabilities"]["experimentalApi"],method);}
            } else if(method=="thread/delete"){
                Fields(p,"threadId");Check(initialized&&!started,method);
            } else if(method=="thread/start" || method=="thread/resume"){
                Check(initialized&&!started,method);started=true;
                writer=p.ContainsKey("isolatedDynamicTools");
                bool again=method=="thread/resume";
                Check(!writer || (able && !again),"writer starts anew");
                if(writer){
                    Fields(p,"baseInstructions developerInstructions dynamicTools environments ephemeral isolatedDynamicTools");
                    Check(p["isolatedDynamicTools"] && p["ephemeral"] && p["environments"].Length==0,"isolation");
                    var names=new List<string>();
                    foreach(dynamic tool in p["dynamicTools"]){
                        Fields(tool,"description inputSchema name type");
                        Check(tool["type"]=="function","type");
                        Fields(tool["inputSchema"],"additionalProperties properties required type");
                        names.Add(tool["name"]);
                    }
                    Check(String.Join(" ",names)=="hub_list hub_read hub_find hub_create hub_replace hub_test"+(File.Exists(Path.Combine(folder,"multi"))?"":" hub_move hub_delete hub_mkdir hub_binary")+(File.Exists(Path.Combine(folder,"extension")) || File.Exists(Path.Combine(folder,"git-trial"))?" hub_extension":"")+(File.Exists(Path.Combine(folder,"sql"))?" hub_sql":"")+(File.Exists(Path.Combine(folder,"multi"))?" hub_peers":"")+(File.Exists(Path.Combine(folder,"docker")) || File.Exists(Path.Combine(folder,"browser"))?" hub_run":""),"tools");
                } else {
                    Fields(p,again?"approvalPolicy config cwd developerInstructions excludeTurns sandbox threadId":able?"approvalPolicy config cwd developerInstructions dynamicTools ephemeral sandbox":"approvalPolicy config cwd ephemeral sandbox");
                    Check(p["sandbox"]=="read-only" && p["approvalPolicy"]=="never","reader rights");
                    if(able && !again) foreach(dynamic space in p["dynamicTools"]) Check(space["name"]=="hub","reader tools");
                    if(again) Check(p["threadId"]=="t","same thread");
                    if(File.Exists(Path.Combine(folder,"web-default")))
                      Check(!p["config"].ContainsKey("web_search"),"web stays as it was");
                    else if(File.Exists(Path.Combine(folder,"extension")))
                      Check(p["config"]["web_search"]==(File.ReadAllText(Path.Combine(folder,"extension"))=="on"?"live":"disabled"),"web");
                }
                result=new {thread=new {id="t"},model="fake",isolatedDynamicTools=writer && mode!="old"};
            } else if(method=="turn/start"){
                Check(started && (!writer || (!asked && mode!="old")),method);
                Fields(p,"effort input model serviceTier threadId");
                Fields(p["input"][0],"text text_elements type");
                asked=true;
                result=new {turn=new {id="u"}};
            } else throw new Exception(method);
            Send(new {id=m["id"],result});
            if(method!="turn/start")continue;
            string text=p["input"][0]["text"];
            string answer;
            if(mode=="sample"){
                string path=File.ReadAllText(Path.Combine(folder,"sample"));
                bool asset=File.Exists(Path.Combine(folder,"asset"));
                bool multi=File.Exists(Path.Combine(folder,"multi"));
                if(writer && File.Exists(Path.Combine(folder,"sql"))){
                    string data=Tool("hub_sql",new {query="SELECT * FROM dbo.Items",expected=""});
                    Check(data.Contains("4201") && !data.Contains("51010"),"sql filtered");
                }
                if(writer && File.Exists(Path.Combine(folder,"git-trial")))
                  Check(Tool("hub_extension",new {path="Git",tool="history",input=""}).Contains("demo"),"git history");
                var ext=new {path="tips/SKILL.md",tool="",input=""};
                if(writer && File.Exists(Path.Combine(folder,"extension")))
                  Check(Tool("hub_extension",ext).Contains("Trial-blue"),"skill");
                if(!writer && text.Contains("VisionTrial")){
                  Check(p["input"].Length==2 && p["input"][1]["type"]=="image","image input");
                  string url=p["input"][1]["url"];
                  Check(url.StartsWith("data:image/png;base64,iVBOR") && !text.Contains("iVBOR"),"png content");
                  var marker=Path.Combine(folder,"vision-retry");
                  if(text.Contains("R257") && !File.Exists(marker)){File.WriteAllText(marker,"retry");return;}
                  Send(new {method="item/completed",@params=new {threadId="t",turnId="u",item=new {type="imageGeneration",id="fake",status="completed",result=url.Split(',')[1]}}});
                  answer="Vision OK";
                }else if(!writer && (text.Contains("ExtensionTrial") || text.Contains("[HubToolResult]"))){
                  answer=text.Contains("Trial-blue")?"Trial OK":text.Contains("hub_extension")?json.Serialize(new {hub_extension=ext}):"disabled now";
                }else if(!writer && (text.Contains("HubSQLResult") || text.Contains("DBTrial-"))){
                  if(text.Contains("HubSQLResult")){
                    Check(text.Contains("Items") || text.Contains("Price") || text.Contains("changed") || text.Contains("trả lại"),"SQL data");
                    answer="DB result received.";
                  }else{
                    Check(text.Contains("hub_sql"),"SQL is available");
                    var q=text.Contains("DBTrial-schema")?"SCHEMA":text.Contains("DBTrial-read")?"SELECT * FROM dbo.Items":"UPDATE dbo.Items SET Price = 43 WHERE Id = 1";
                    answer=json.Serialize(new {hub_sql=new {query=q,expected=q.StartsWith("UPDATE")?(text.Contains("DBTrial-mismatch")?"2":"1"):""}});
                  }
                }else if(writer && multi){
                    string current=Tool("hub_read",new {path,offset=0});
                    if(current.Contains("25")){
                      Tool("hub_replace",new {path,before="25",after="32"});
                      answer="First suggestion";
                    }else{
                      Check(Tool("hub_peers",new {path,offset=0}).Contains("30"),"peer proposal");
                      Check(current.Contains("32") && text.Contains("30") && text.Contains("gộp"),"conflict");
                      Tool("hub_replace",new {path,before="32",after="30"});
                      answer="Merged suggestions";
                    }
                }else if(writer){
                    if(asset){
                        Check(Tool("hub_list",new {offset=0}).Contains("map.asset"),"asset names");
                        Tool("hub_delete",new {path="../bait.gd"},false);
                        Tool("hub_move",new {path="scene/rename.gd",to="outside.gd"},false);
                        Tool("hub_delete",new {path="scene/drop.gd"});
                        Tool("hub_move",new {path="scene/rename.gd",to="scene/new.gd"});
                        Tool("hub_mkdir",new {path="scene/empty"});
                        Tool("hub_mkdir",new {path="scene/nested/inside"});
                        Tool("hub_mkdir",new {path="scene/code"});
                        Tool("hub_create",new {path="scene/code/bonus.gd",text="var bonus=0"});
                        Tool("hub_binary",new {path="scene/map.asset",base64="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="});
                    }
                    if(File.Exists(Path.Combine(folder,"refuse")) && Tool("hub_read",new {path,offset=0}).Contains("30")){
                        Tool("hub_test",new {});
                        answer="Kept rule.";
                    }else{
                    Check(Tool("hub_read",new {path,offset=0}).Contains("25"),"original");
                    Tool("hub_replace",new {path,before="25",after="31"});
                    if(File.Exists(Path.Combine(folder,"docker")))Check(Tool("hub_run",new {family="node",command="[\"npm\",\"test\"]"}).Contains("expected-thirty"),"docker red");
                    Check(Tool("hub_test",new {}).Contains("expected-thirty"),"red");
                    Tool("hub_replace",new {path,before="31",after="30"});
                    if(File.Exists(Path.Combine(folder,"docker")))Check(Tool("hub_run",new {family="node",command="[\"npm\",\"test\"]"}).Contains("pass 1"),"docker green");
                    if(File.Exists(Path.Combine(folder,"product")))
                      Check(Tool("hub_run",new {family="python",command="[\"hub-export\",\"report.zip\",\"python\",\"deliver.py\"]"}).Contains("report.zip"),"product");
                    Check(Tool("hub_test",new {}).Contains("pass 1"),"green");
                    if(File.Exists(Path.Combine(folder,"last-red")))Tool("hub_run",new {family="node",command="[\"node\",\"-e\",\"process.exit(1)\"]"});
                    if(File.Exists(Path.Combine(folder,"last-red")))Tool("hub_run",new {family="node",command="[\"node\",\"flood.mjs\"]"},false);
                    answer="Changed rule.";
                    }
                }else if(text.Contains("TEAM_REVIEW")){
                    Check(text.Contains(path) && File.ReadAllText(path).Contains("30"),"diff");
                    answer=File.Exists(Path.Combine(folder,"refuse"))?json.Serialize(new {ok=false,note="Rename it",issues=new[]{new {path,problem="Name is unclear",fix="Rename",blocking=true}}})
                      :json.Serialize(new {ok=true,note="Reviewed",issues=new object[0]});
                }else if(text.Contains("saved-question")){
                    Check((text.Contains("Đã lưu 1 tệp") || text.Contains("Đã lưu 1")) && text.Contains(path),"saved context");
                    Check(File.ReadAllText(path).Contains("30"),"saved value");
                    answer="Confirmed saved rule 30";
                }else if(multi)answer="Propose\n```hub\n"+json.Serialize(new {edit=new {mode="draft",summary="Adjust rule",work=new[]{new {member="a1",paths=new[]{path},task="Price"},new {member="@Lan",paths=new[]{path},task="Tax"}}}})+"\n```";
                else answer="Propose\n```hub\n"+json.Serialize(new {edit=new {mode="draft",summary="Adjust rule",work=new[]{new {member=File.Exists(Path.Combine(folder,"lan"))?"@Lan":"a1",paths=new[]{asset?"scene/":path},task="Change 25 to 30"}}}})+"\n```";
            }else if(writer)answer=Write();
            else if(text.Contains("TEAM_REVIEW")){
                Check(text.Contains("g0/p0.mjs"),"review");
                // Who checks can look for other places that use what changed.
                Check(File.Exists("bait.mjs") && File.Exists("g0/p0.mjs"),"the reviewer sees the project");
                answer=json.Serialize(new {ok=true,note="Verified.",issues=new object[0]});
            }else if(text.Contains("TEAM_EDIT"))answer=json.Serialize(new {note="old JSON",edits=new[]{new {path="g0/p0.mjs",before="25",after="30"}}});
            else answer="Draft plan\n```hub\n"+json.Serialize(new {edit=new {mode="draft",summary="Update prices",work=new[]{new {member="a1",paths=new[]{"g0/","g1/","g2/","g3/","g4/"},task="Make price 30"}}}})+"\n```";
            Send(new {method="item/completed",@params=new {threadId="t",item=new {type="agentMessage",text=answer}}});
            Send(new {method="turn/completed",@params=new {threadId="t",turn=new {id="u",status="completed"}}});
        }
    }
    static int Main(string[] args){
        folder=Path.GetDirectoryName(Environment.GetCommandLineArgs()[0]);
        try{
            Console.InputEncoding=new UTF8Encoding(false); Console.OutputEncoding=new UTF8Encoding(false);
            Check(args.Length==1 && args[0]=="app-server","argv");
            mode=File.ReadAllText(Path.Combine(folder,"mode"));Serve();return 0;
        }catch(Exception e){File.AppendAllText(Path.Combine(folder,"error"),e.Message+"\n");return 1;}
    }
}
