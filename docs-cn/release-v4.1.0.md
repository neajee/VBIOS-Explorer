# VBIOS Explorer v4.1.0

累积更新（相较 v4.0.10）。下载单文件 `VBIOS-Explorer.html`，在现代浏览器离线打开即可使用；无需安装依赖或上传 ROM。

## 首页更新（同版本重新发布）

- 首页改为自动渲染的纯可视化仪表盘，导入 ROM 即绘图，无表格、折叠、切换标签、输入框或记录点击控件。
- 展示实际 ROM 镜像布局、字段分布、可用 VFE 曲线、风扇曲线、TGP、P-State 与低功耗关联；不自动假设 Fuse 数值或定点比例。
- 底层记录、横排矩阵、搜索与跨表跳转仍保留在分类页。全局导航、导入与主题不变。
- v4.1.0 Tag 与同名 HTML 附件已安排同步刷新；版本号和下载地址保持不变。原始发布源码提交：`10e3e7c7c278ed5f55c6b75465eb649505f184b229a56f9ac767b381be10fb2e`。

## 新增 / Features

- 扩展 GP104 BIT P 性能功耗结构：32 个非空子表定位，31 个声明结构确认，保留待确认尾部；补充电压、风扇、功耗拓扑、低功耗索引与显存时序。
- 概览自动绘制可用的单变量 VFE 曲线、依赖图、风扇转速/占空比曲线、功耗通道关系、P-State/LPWR、Strap 引用分布及字段置信统计；保留离线求值核心。
- 默认横排同类记录，固定行列标题、横向滚动及分页；支持单条查看、原始字节及关联记录跳转。
- 扩展 Ada / Blackwell VFE 表和 RTX 5060 前置数据、PCI 镜像地址映射。
- 扩展经典 Devinit 静态指令、子脚本引用、Falcon v3 描述符及有界明文 FUC5 候选助记符预览。

## 修复 / Fixes

- 修复 vP-State 旧频率解释、超频双数组、电压轨短记录、MS 空闲阈值与 VFE 扩展索引；未确认参数明确标记，不把第九时钟域编码当作 MHz。
- 改进记录边界、截断处理、空引用、方程循环及计算预算检查；未知指令停止解析。
- 可视化统一归入概览，性能功耗页面保留纯数据表。

## 范围与限制 / Limitations

开发过程中使用 12 份真实 ROM（早期 GeForce 至 RTX 5060）进行分阶段回归，用户 ROM 不随发布分发。候选位域不是已验证物理参数，漏电模型、定点比例、完整时钟域映射、部分低功耗语义与 Falcon v6 内部结构仍待研究。仅静态只读分析，不执行固件，不刷写、不验证签名、不测量硬件。字段统计不是位级语义覆盖率。

The release includes expanded power, memory, firmware and modern VFE decoding; a passive, chart-only Overview with no tables or interactive controls; horizontal record tables; and linked-record navigation. Calculations are offline models, not GPU telemetry. Unverified semantics remain explicitly marked.
