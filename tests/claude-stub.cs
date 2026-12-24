// Test binary only. Two independent processes rendezvous before answering.
using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
class Stub {
    static string Env(string name) {return Environment.GetEnvironmentVariable(name);}
    static void Send(object v){ Console.WriteLine(new JavaScriptSerializer().Serialize(v)); }
    static int Main(string[] args){
        Console.OutputEncoding=new UTF8Encoding(false);
        string root=AppDomain.CurrentDomain.BaseDirectory, dir=Env("CLAUDE_CONFIG_DIR");
        if(dir!=Path.Combine(Env("HOME"),".claude") || Env("ANTHROPIC_API_KEY")!=null || Env("CLAUDE_CODE_OAUTH_TOKEN")!=null) return 3;
        string id=Path.GetFileName(Env("HOME")), file=Path.Combine(dir,"fixture"), mode=Path.Combine(root,id);
        switch(String.Join(" ",args)){
          case "auth login --claudeai":
            File.WriteAllText(file,id);
            Console.WriteLine("private-login-output");
            return 0;
          case "auth status --json":
            bool valid=File.Exists(file) && File.ReadAllText(file)==id && !File.Exists(Path.Combine(root,"refuse"));
            Send(new {loggedIn=valid,authMethod=valid?"claude.ai":"none",email="private-status-output"});
            return valid?0:1;
          case "auth logout":
            File.Delete(file);
            File.WriteAllText(mode+".logout","yes");
            return 0;
        }
        if(args.Contains("--restricted")){
            if(!args.Contains("--strict-mcp-config") || !args.Contains("--disable-slash-commands") ||
              !args.Contains("--no-chrome") || !args.Contains("--tools") || args[Array.IndexOf(args,"--tools")+1]!="" ||
              !args.Contains("dontAsk") || !args.Contains("--no-session-persistence") || Directory.GetFileSystemEntries(".").Length!=0)return 16;
            string text=Console.In.ReadToEnd();
            string path="src/price.ts";
            object reply;
            if(text.Contains("pass 1"))reply=new {note="Fixed"};
            else if(text.Contains("expected-thirty"))reply=new {calls=new object[]{
              new {name="hub_replace",args=new {path,before="31",after="30"}},new {name="hub_test",args=new {}}}};
            else reply=new {calls=new object[]{
              new {name="hub_read",args=new {path,offset=0}},
              new {name="hub_replace",args=new {path,before="25",after="31"}},new {name="hub_test",args=new {}}}};
            Send(new {type="result",is_error=false,result=new JavaScriptSerializer().Serialize(reply)});
            return 0;
        }
        if(!args.Contains("-p") || !args.Contains("stream-json") || !args.Contains("plan"))return 4;
        Console.In.ReadToEnd();
        string action=File.Exists(mode)?File.ReadAllText(mode):"ok";
        File.AppendAllText(mode+".calls","x");
        if(action=="pair"){
            File.WriteAllText(mode+".arrived","yes");
            if(!SpinWait.SpinUntil(()=>Directory.GetFiles(root,"*.arrived").Length==2,15000))return 5;
        }
        if(action=="expired" || !File.Exists(file)){Send(new {type="result",is_error=true,result="401 login required"});return 1;}
        if(action=="quota"){Send(new {type="result",is_error=true,result="usage limit"});return 1;}
        Send(new {type="result",is_error=false,result="reply-"+File.ReadAllText(file).Substring(0,8)});
        return 0;
    }
}
