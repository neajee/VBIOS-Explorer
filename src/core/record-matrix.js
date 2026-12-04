// Stable, sparse record matrix. Repeated field names preserve occurrence order.
// Group unlike record types separately, and never merge or discard duplicates.
export function recordMatrices(records,match=()=>true){
 const families=new Map();
 for(const r of records){const m=/^(Entry|Variable|Equation|Relation|Violation|条目|档位|配置)\s+#?(\d+)$/.exec(r.id);if(!m)continue;
  if(!families.has(m[1]))families.set(m[1],[]);families.get(m[1]).push(r);
 }
 const out=[];
 for(const [id,columns] of families){if(columns.length<2)continue;
  const rows=new Map();for(const r of columns){const occurrences=new Map();
   for(const item of r.items){const i=occurrences.get(item.leaf)||0;occurrences.set(item.leaf,i+1);
    const key=item.leaf+'\u0000'+i;let row=rows.get(key);if(!row){row={key,leaf:item.leaf,occurrence:i,cells:new Map(),matched:false};rows.set(key,row);}
    row.cells.set(r.id,item);if(match(item.field))row.matched=true;
   }
  }
  const visible=[...rows.values()].filter(r=>r.matched);if(visible.length)out.push({id,columns:columns.map(r=>r.id),rows:visible});
 }
 return out;
}
