# VBIOS Explorer v4.1.0

累积更新（相较 v4.0.10）。下载单文件 `VBIOS-Explorer.html`，在现代浏览器离线打开即可使用；无需安装依赖或上传 ROM。

## 新增 / Features

- 扩展 GP104 BIT P 性能功耗结构：32 个非空子表定位，31 个声明结构确认，保留待确认尾部；补充电压、风扇、功耗拓扑、低功耗索引与显存时序。
- 新增概览可视化工作台：VFE 显式输入、扫值曲线、候选定点计算、依赖图、风扇转速/占空比曲线、功耗通道计算、P-State/LPWR、Strap 引用检查及字段置信统计。
- 默认横排同类记录，固定行列标题、横向滚动及分页；支持单条查看、原始字节及关联记录跳转。
- 扩展 Ada / Blackwell VFE 表和 RTX 5060 前置数据、PCI 镜像地址映射。
- 扩展经典 Devinit 静态指令、子脚本引用、Falcon v3 描述符及有界明文 FUC5 候选助记符预览。

## 修复 / Fixes

- 修复 vP-State 旧频率解释、超频双数组、电压轨短记录、MS 空闲阈值与 VFE 扩展索引；未确认参数明确标记，不把第九时钟域编码当作 MHz。
- 改进记录边界、截断处理、空引用、方程循环及计算预算检查；未知指令停止解析。
- 可视化统一归入概览，性能功耗页面保留纯数据表。

## 范围与限制 / Limitations

开发过程中使用 12 份真实 ROM（早期 GeForce 至 RTX 5060）进行分阶段回归，用户 ROM 不随发布分发。候选位域不是已验证物理参数，漏电模型、定点比例、完整时钟域映射、部分低功耗语义与 Falcon v6 内部结构仍待研究。仅静态只读分析，不执行固件，不刷写、不验证签名、不测量硬件。字段统计不是位级语义覆盖率。

The release includes expanded power, memory, firmware and modern VFE decoding; a visual analysis workbench in Overview; horizontal record tables; and linked-record navigation. Calculations are offline models, not GPU telemetry. Unverified semantics remain explicitly marked.
