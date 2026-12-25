// A fresh Windows SqlClient connection per approval. No user-controlled text in
// the command line, shell source, environment or diagnostic messages.
import {spawn} from "node:child_process";
import {join} from "node:path";
export const program=String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
try {
 $data=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))|ConvertFrom-Json
 $cfg=$data.config
 $b=New-Object System.Data.SqlClient.SqlConnectionStringBuilder
 $b['Data Source']=$cfg.server
 $b['Initial Catalog']=$cfg.database
 $b['Pooling']=$false
 $b['Connect Timeout']=8
 # What stays on this PC needs no certificate, and a usual installation has none
 # that anybody signed. For another machine the owner says so.
 $here=($cfg.server -split '[\\,]')[0] -in @('.','localhost','127.0.0.1','(localdb)',$env:COMPUTERNAME)
 $b['Encrypt']=!$here
 $b['TrustServerCertificate']=!$here -and $cfg.trust -eq $true
 $b['Integrated Security']=$cfg.auth -eq 'windows'
 if($cfg.auth -eq 'sql'){ $b['User ID']=$cfg.user; $b['Password']=$cfg.password }
 $c=New-Object System.Data.SqlClient.SqlConnection $b.ConnectionString
 $c.Open()
 try{
  if($c.Database -ine $cfg.database){throw 'database'}
  $cmd=$c.CreateCommand()
  $cmd.CommandTimeout=15
  $cmd.CommandText="SELECT CASE WHEN IS_MEMBER('db_owner')=1 OR IS_MEMBER('db_datawriter')=1 OR EXISTS (SELECT 1 FROM fn_my_permissions(NULL,'DATABASE') WHERE permission_name IN ('INSERT','UPDATE','DELETE','ALTER','CONTROL')) OR EXISTS (SELECT 1 FROM sys.tables t WHERE HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(t.schema_id))+'.'+QUOTENAME(t.name),'OBJECT','UPDATE')=1 OR HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(t.schema_id))+'.'+QUOTENAME(t.name),'OBJECT','INSERT')=1 OR HAS_PERMS_BY_NAME(QUOTENAME(SCHEMA_NAME(t.schema_id))+'.'+QUOTENAME(t.name),'OBJECT','DELETE')=1) THEN 1 ELSE 0 END"
  $writable=[bool]$cmd.ExecuteScalar()
  $cmd.CommandText=$data.statement
  if($data.write){
   $tx=$c.BeginTransaction()
   try{
    $cmd.Transaction=$tx
    $n=$cmd.ExecuteNonQuery()
    if($n -ne $data.expected){$tx.Rollback();$out=@{rollback=$true}}
    else{$tx.Commit();$out=@{changed=$n;writable=$writable}}
   }finally{$tx.Dispose()}
  }else{
   $r=$cmd.ExecuteReader([Data.CommandBehavior]::SequentialAccess)
   $rows=New-Object Collections.ArrayList
   $size=0
   $more=$false
   while($r.Read()){
    if($rows.Count -ge 200 -or $size -gt 100000){$more=$true;break}
    $row=@{}
    for($i=0;$i -lt $r.FieldCount;$i++){
     $name=$r.GetName($i)
     if(($data.config.mask -contains $name.Normalize()) -or (($name.Normalize() -replace '[-_ ]','') -match 'password|secret|token|passw|apikey|credential|privatekey|connectionstring|matkhau|mậtkhẩu|pwd')){$v='***'}
     elseif($r.IsDBNull($i)){$v=$null}
     elseif($r.GetFieldType($i) -eq [string]){
      $buf=New-Object char[] 4097
      $len=$r.GetChars($i,0,$buf,0,$buf.Length)
      if($len -gt 4096){$v='[large]'}else{$v=New-Object string (,$buf);$v=$v.Substring(0,$len)}
     }elseif($r.GetFieldType($i) -in @([int],[double],[decimal],[bool],[int16],[byte])){$v=$r.GetValue($i)}
     elseif($r.GetFieldType($i) -in @([long],[guid],[datetime])){$v=$r.GetValue($i).ToString()}
     else{$v='[other]'}
     $size+=$name.Length+([string]$v).Length+6
     if($size -gt 100000){$more=$true;break}
     $row[$name]=$v
    }
    if($more){break}
    $null=$rows.Add($row)
   }
   $r.Close()
   $out=@{rows=$rows.ToArray();writable=$writable;truncated=$more}
  }
 }finally{$c.Dispose()}
 [Console]::WriteLine((ConvertTo-Json -Compress -Depth 5 -InputObject $out))
}catch{exit 1}
`;
export function executeSql(config,request,signal){
  return new Promise((resolve,reject)=>{
    const child=spawn(join(process.env.SystemRoot,"System32/WindowsPowerShell/v1.0/powershell.exe"),
      ["-NoProfile","-NonInteractive","-EncodedCommand",Buffer.from(program,"utf16le").toString("base64")],
      {windowsHide:true,timeout:35000,signal,stdio:["pipe","pipe","ignore"]});
    const failed=()=>reject(Error(request.write?"Chưa xác nhận được giao dịch. Kiểm tra dữ liệu trước khi thử lại.":"Không đọc được SQL Server. Kiểm tra chứng chỉ, kết nối và quyền."));
    child.on("error",failed);
    child.stdin.on("error",failed);
    child.stdin.end(Buffer.from(JSON.stringify({config,...request})).toString("base64")+"\n");
    let raw="";
    child.stdout.setEncoding("utf8").on("data",s=>{raw+=s;if(raw.length>800000)child.kill();});
    child.once("close",code=>{
      if(code!==0)return failed();
      try{resolve(JSON.parse(raw));}catch{failed();}
    });
  });
}
