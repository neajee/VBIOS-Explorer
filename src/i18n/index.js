// UI keys are independent of the parser's legacy Chinese report schema.
export const labels={
 title:['GPU firmware workbench','GPU 固件工作台'],
 open:['Open ROM A','导入 ROM A'],compare:['Open ROM B','导入 ROM B'],demo:['Demo','演示'],export:['Export JSON','导出 JSON'],
 light:['Light','浅色'],dark:['Dark','深色'],readonly:['Local · Read-only','本地 · 只读'],loading:['Analyzing ROM…','正在解析 ROM…'],
 empty:['Drop a ROM here or choose a file','拖放 ROM 或选择文件'],hint:['.rom / .bin / .bios / .dat · up to 32 MiB per file','单文件最大 32 MiB'],
 none:['Not loaded','未导入'],field:['Field','字段'],value:['Decoded value','解析值'],offset:['File offset','文件偏移'],note:['Description','说明'],
 raw:['Raw bytes','原始字节'],source:['Reference','解析依据'],target:['Follow pointer','跳转指针'],search:['Search fields, values or offsets','搜索字段、数值或偏移'],
 decoded:['Decoded fields','已解码'],all:['All fields','全部字段'],unknown:['Undecoded','未解码'],prev:['Previous','上一页'],next:['Next','下一页'],
 noResults:['No matching fields','没有匹配字段'],rows:['Rows','条目'],jump:['Jump','跳转'],find:['Find bytes','查找字节'],inspect:['Byte inspector','字节检查器'],
 noByte:['Select a byte to inspect it','点击字节查看'],noDiff:['No differences in this view','当前视图没有差异'],needB:['Load ROM B to compare','导入 ROM B 进行比较'],
 diffFields:['Changed fields','不同字段'],diffBytes:['Different bytes','不同字节'],byteDiff:['Byte differences','字节差异'],invalid:['Invalid address or byte pattern','地址或字节格式无效'],notFound:['Byte sequence not found','未找到字节序列'],
 synthetic:['Synthetic demo only; not a real or flashable ROM.','合成演示，非真实固件，不可刷写。'],
 disclaimer:['A valid pointer or checksum is not proof of authenticity or physical GPU capability.','有效指针或校验和不代表固件真实可信，也不代表实际硬件能力。'],
 partial:['English interface; some legacy decoder descriptions remain in Chinese.','解析结果保留原始语义，英文词条仍在扩充。'],
 failed:['Import failed','导入失败'],size:['Choose a file between 1 byte and 32 MiB.','请选择 1 字节至 32 MiB 的文件。'],
 tokens:['Show token fields','查看 Token 子字段'],clear:['Clear filter','清除筛选']
};
export const groups={'概览':'Overview','PCI / UEFI':'PCI / UEFI','BIT 数据表':'BIT directory','BIOS 信息':'BIOS information','板卡配置':'Board configuration','时钟配置':'Clock configuration','显存配置':'Memory configuration','显示接口':'Display interfaces','初始化 / Falcon':'Initialization / Falcon','性能 / 功耗':'Performance / power','性能档位':'Performance states','电压':'Voltage','温控 / 风扇':'Thermal / fan','功耗预算':'Power budget','Falcon 微码':'Falcon firmware','未解码数据':'Undecoded data','十六进制':'Hex viewer','BIOS 对比':'ROM comparison'};
export const pages=Object.keys(groups);
export const tr=(lang,key)=>labels[key]?.[lang==='zh'?1:0]??key;
export const groupName=(lang,key)=>lang==='zh'?key:groups[key]??key;
// Incremental terminology map; unrecognized source text is never fabricated.
const terms={...groups,'文件名':'File name','文件大小':'File size','镜像数量':'Image count','镜像':'Image','类型':'Type','长度':'Length','最大长度':'Maximum length','实际长度':'Actual length','固件版本':'Firmware version','版本字符串':'Version string','启动消息':'Boot message','版权信息':'Copyright','OEM 字符串':'OEM string','板卡厂商名称':'Board vendor','板卡产品名称':'Board product','板卡版本':'Board revision','字符串':'String','编码':'Encoding','校验通过':'Checksum passed','字节校验':'Byte checksum','未配置':'Not configured','未识别':'Not recognized','指针超出文件':'Pointer outside file','指向文件内数据':'Points into file','未解码区':'Undecoded range','剩余原始区':'Remaining raw data','原始字节':'Raw bytes','数据区有效':'Data range valid','范围无效':'Invalid range','空操作':'No operation','表头':'Header','版本':'Version','条目':'Entry','配置':'Configuration','显存类型':'Memory type','显存频率':'Memory clock','显存时序':'Memory timing','显存容量':'Memory capacity','实际位宽':'Actual bus width','实际':'Actual','显存':'Memory','最低频率':'Minimum frequency','最高频率':'Maximum frequency','核心频率':'Core clock','时钟域':'Clock domain','频率':'Frequency','时序索引':'Timing index','时序':'Timing','索引':'Index','指针':'Pointer','描述符':'Descriptor','入口地址':'Entry address','引导段':'Boot segment','代码段':'Code segment','数据段':'Data segment','应用 ID':'Application ID','目标处理器':'Target processor','电压表':'Voltage table','最低电压':'Minimum voltage','最高电压':'Maximum voltage','电压':'Voltage','功耗预算':'Power budget','功耗':'Power','采样电阻':'Shunt resistance','电流检测':'Current sensing','通道':'Channel','风扇':'Fan','占空比':'Duty cycle','温度':'Temperature','关机':'Shutdown','降频':'Downclock','初始化脚本':'Initialization script','寄存器':'Register','条件':'Condition','数据':'Data','保留':'Reserved','字节':'bytes','周期':'cycles','通过':'Passed','未检测':'Not measured','是':'Yes','否':'No'};
const ordered=Object.entries(terms).sort((a,b)=>b[0].length-a[0].length);
const pattern=new RegExp(ordered.map(([k])=>k.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&')).join('|'),'g');
export function localize(lang,text){if(lang==='zh'||text==null)return text??'';return String(text).replace(pattern,k=>terms[k]);}
export function fieldValue(lang,f){
 // Never translate text extracted from the ROM itself.
 if(f.group==='BIOS 信息'&&/启动消息|版本字符串|版权信息|OEM 字符串|板卡厂商名称|板卡产品名称|板卡版本/.test(f.key)&&!(/长度|指针|编码/.test(f.key)))return f.value;
 if(f.key==='文件名')return f.value;
 return localize(lang,f.value);
}
