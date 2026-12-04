# VBIOS Explorer v4.1.2

相较 v4.1.0，本次主要更新多 ROM 对照与顶部导航。

- 新增 A/B/C 三槽独立导入、替换、自动概览对照，A 为基准。
- 顶部导航统一管理 ROM；其他分类页和十六进制可在顶部选择当前 ROM，详细对比支持 A/B 与 A/C。
- 概览只保留 VBIOS 版本、产品名称、板卡厂商、文件大小四项信息；自动展示可用的 TGP、性能档位、风扇、显存频段、镜像布局和差异概况。
- 移除首页研究型图表（VFE 曲线、类型分布、依赖图、置信度、模块统计、功耗通道、低功耗关系）；保留底层解析代码。
- JSON 导出同时支持 A/B/C。缺失值不补零，不同设备的候选时钟域分别绘制。

下载唯一附件 `VBIOS-Explorer.html`，离线打开即可。仅静态只读分析，不刷写、不执行固件。私有字段和候选物理单位仍需验证。

English: three-ROM automatic overview, compact four-metric summary, global top-bar imports and ROM selection, A/B or A/C detailed comparisons, and offline JSON export. The old v4.1.0 release is unchanged.
