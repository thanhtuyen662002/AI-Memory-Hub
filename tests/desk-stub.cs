// Stand-in Windows executables. Never forward the input or start another program.
using System;
using System.IO;
using System.Web.Script.Serialization;

class Stub {
    static void Main(string[] args) {
        string name = Path.GetFileNameWithoutExtension(Environment.GetCommandLineArgs()[0]);
        string answer = "reply-from-" + name;
        if (name == "codex" && Array.IndexOf(args, "app-server") >= 0) {
            var json = new JavaScriptSerializer();
            string line;
            while ((line = Console.ReadLine()) != null) {
                dynamic m = json.DeserializeObject(line);
                if (!m.ContainsKey("id")) continue;
                object result = new {};
                string method = m["method"];
                if (method == "thread/start") result = new { thread = new { id = "t" }, model = "fake" };
                if (method == "turn/start") result = new { turn = new { id = "u" } };
                Console.WriteLine(json.Serialize(new { id = m["id"], result }));
                if (method != "turn/start" || !line.Contains("N12-question")) continue;
                Console.WriteLine(json.Serialize(new { method="item/completed", @params=new { threadId="t", item=new { type="agentMessage", text=answer } } }));
                Console.WriteLine(json.Serialize(new { method="turn/completed", @params=new { threadId="t", turn=new { id="u", status="completed" } } }));
            }
            return;
        }
        if (!Console.In.ReadToEnd().Contains("N12-question")) return;
        if (name == "agy") Console.WriteLine("{\"event\":\"result\",\"result\":{\"status\":\"SUCCESS\",\"response\":\"reply-from-agy\"}}");
        if (name == "claude") Console.WriteLine("{\"type\":\"result\",\"result\":\"reply-from-claude\"}");
    }
}
