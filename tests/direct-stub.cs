// No UI, provider, account, shell or network. Only the synthetic test folder.
using System;
using System.IO;
using System.Linq;
class Open {
  static int Main(string[] args){
    if(!File.Exists("fixture.txt") || File.ReadAllText("fixture.txt")!="demo")return 71;
    if(args.Contains("--permission-mode") && (!args.Contains("--append-system-prompt") || !args.Last().Contains("git push") || !args.Last().Contains("mật khẩu")))return 72;
    if(args.Contains("--no-server") && args.Length!=1 || args.Contains("--ask-for-approval") && args.Length!=2)return 75;
    if(Environment.GetEnvironmentVariable("HUB_PROGRAM")!=null)return 73;
    if(!args.Contains("--no-server") && !args.Contains("--ask-for-approval") && !args.Contains("--permission-mode"))return 74;
    File.WriteAllText("fixture.txt","written");
    return 0;
  }
}
