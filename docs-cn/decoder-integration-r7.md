# R7 解析器累计集成

本提交将 R1–R7 本地开发成果迁入正式源码：GP104 功耗、VFE 浮点/定点候选求值、显存时序候选位域、跨表关联、现代 VFE 宽索引、嵌入式 Blackwell PCI 链、静态初始化脚本、镜像元数据。仍为只读工具，不执行指令、不修改固件。未知字段和未经硬件验证的单位均保留候选标识。版本号及发布工作流保持 v4.0.10。

参考 NVIDIA open-gpu-doc Devinit/MemoryClockTable/MemoryTweakTable、Nouveau、Nova-core、nvgpu、nvoc、VIX 和 nvidia-bios-reader。旧预览中的内联 Worker 注入不进入生产源码；改由 parser.js 正式导入模块。真实样本不上传。可设置 GP104_ROM_PATHS 与 VBIOS_ROM_PATHS（以 | 分隔文件路径）运行本地真实样本测试。
