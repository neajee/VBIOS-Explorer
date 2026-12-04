# R7 解析器累计集成

本提交将 R1–R7 本地开发成果迁入正式源码：GP104 功耗、VFE 浮点/定点候选求值、显存时序候选位域、跨表关联、现代 VFE 宽索引、嵌入式 Blackwell PCI 链、静态初始化脚本、镜像元数据。仍为只读工具，不执行指令、不修改固件。未知字段和未经硬件验证的单位均保留候选标识。版本号及发布工作流保持 v4.0.10。

参考 NVIDIA open-gpu-doc Devinit/MemoryClockTable/MemoryTweakTable、Nouveau、Nova-core、nvgpu、nvoc、VIX 和 nvidia-bios-reader。旧预览中的内联 Worker 注入不进入生产源码；改由 parser.js 正式导入模块。真实样本不上传。可设置 GP104_ROM_PATHS 与 VBIOS_ROM_PATHS（以 | 分隔文件路径）运行本地真实样本测试。

## Falcon v3 与镜像元数据修复

根据 [Nova-core firmware.rs](https://github.com/torvalds/linux/blob/master/drivers/gpu/nova-core/firmware.rs) 独立实现 v3 44 字节固定前缀，读取声明头长、存储长度、PKC/接口偏移、IMEM/DMEM 元数据和引擎/签名字段；整个声明范围必须位于同一物理镜像内。5 个 Ampere/Ada 样本各有 4 个匹配记录，长度均通过字节级验证。v3 不含独立解压长度，不能沿用 v2 解释；v6 仍保留待解析。只查看签名元数据，不验证签名或硬件状态。补齐 v2 的 alternate IMEM/DMEM 长度，统一镜像编号为 1 起始，将 Falcon 状态归回对应表。新增两组专项测试。
