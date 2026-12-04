// Presentation-only grouping. Preserve all field objects, occurrence order and offsets.
export const tokenParts=f=>f.key.match(/^(\S+) v(\d+) · (.+)$/);
const aliases={
 'PLL':'PLL 锁相环信息表','PLL 锁相环限制':'PLL 锁相环信息表',
 '显存配置':'显存信息表','显存配置 M0205':'M0205 候选配置表','显存位域 M0209':'M0209 候选位域表',
 '显存频率 / Strap':'显存频率表','显存时序':'显存时序微调表',
 'GPIO':'GPIO 引脚表','通信':'I²C / AUX 通信表','外部设备':'外部 I²C 设备表','接口':'物理显示接口表',
 '风扇':'风扇散热器表','风扇表':'风扇散热器表','DCB Path':'DCB','脚本':'设备初始化脚本表',
 'Falcon':'Falcon 微码目录','性能表':'性能状态表','电压映射表':'连续虚拟分档表','功耗预算表':'功耗策略表'
};
export function tableIdentity(f){
 const m=tokenParts(f),token=m?m[1]+' v'+m[2]:'',s=m?m[3]:f.key,parts=s.split(' · '),first=parts[0];
 let title=first,record='Header',leaf=parts.slice(1).join(' · ')||first;
 if(f.group==='PCI / UEFI'&&/^镜像 \d+ /.test(s)){title=s.match(/^镜像 \d+/)[0];leaf=s.slice(title.length+1);}
 else if(f.group==='PCI / UEFI'){title='PCI / UEFI';leaf=s;}
 else if(f.group==='概览'){title='概览';leaf=s;}
 else if(f.group==='BIOS 信息'){title=token.startsWith('S ')?'字符串':token.startsWith('B ')?'BIOS 信息':first;leaf=s;}
 else if(/^Falcon (?:逻辑目录偏移|目录版本|目录条目数)$/.test(first)){title='Falcon 微码目录';leaf=first;}
 else if(/^DCB (?:版本|条目数)$/.test(first)){title='DCB';leaf=first;}
 else if(/^未解码区|^剩余原始区/.test(first)){title='未解码数据';leaf=s;}
 else {
  const indexed=first.match(/^(.+?)\s+#?(\d+)$/);
  if(indexed){title=indexed[1];record='Entry '+indexed[2];}
  else if(parts.length>1&&/^(?:Entry|Variable|Equation|Relation|Violation|条目|档位|配置)\s+#?\d+/.test(parts[1])){record=parts[1];leaf=parts.slice(2).join(' · ')||parts[1];}
  else if(parts.length>1&&/^Header$|^表头$/.test(parts[1]))leaf=parts.slice(2).join(' · ')||parts[1];
  else if(/^(?:GPIO|DCB Path|PLL|Falcon|脚本|风扇)\s*#?\d+/.test(first)){title=first.replace(/\s*#?\d+.*$/,'');record=first;leaf=parts.slice(1).join(' · ')||first;}
  if(title==='显存信息表'&&indexed)record='Entry '+indexed[2];
  title=aliases[title]||title;
 }
 return {id:token+'|'+title,title,token,record,leaf};
}
export function groupTables(fields){
 const map=new Map();
 for(const f of fields){const i=tableIdentity(f);let g=map.get(i.id);if(!g){g={id:i.id,title:i.title,token:i.token,items:[],offset:null,pointer:null};map.set(i.id,g);}
  g.items.push({field:f,record:i.record,leaf:i.leaf});
  // A directory pointer takes priority over the first decoded field as the table location.
  if(g.offset===null&&f.offset!=null)g.offset=f.offset;
  if(f.target!=null&&g.pointer===null&&i.record==='Header'){g.pointer=f;g.offset=f.target;}
 }
 return [...map.values()];
}
export function groupRecords(items){
 const m=new Map();for(const item of items){if(!m.has(item.record))m.set(item.record,[]);m.get(item.record).push(item);}return [...m].map(([id,items])=>({id,items}));
}
export const isUnknown=f=>/未解码区|剩余原始区|Unknown \+/.test(f.key)||/未覆盖|未支持|不支持或损坏|未展开/.test(f.value)||/未支持的版本|未确认字段含义/.test(f.note||'');
export const isNull=f=>f.value==='NULL';
export const isDecoded=f=>f.confidence!=='candidate'&&f.confidence!=='unknown'&&f.confidence!=='simulation'&&!/候选|待确认|未证实|未验证|candidate/i.test([f.key,f.value,f.note].join(' '))&&!isUnknown(f)&&!isNull(f)&&!/超出文件/.test(f.note||'')&&(f.target==null||!/^0x[0-9a-f]+$/i.test(f.value));
