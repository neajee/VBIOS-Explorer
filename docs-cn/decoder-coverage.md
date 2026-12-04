# VBIOS 解析范围

| 区域 | 当前涉及内容 |
| --- | --- |
| PCI / UEFI | 镜像头、PCIR、长度、普通校验和 |
| BIT B / S | 固件版本、厂商、产品及字符串 |
| BIT M | 显存类型、Strap、部分 M0205/M0209 |
| BIT C | 部分 PLL 与时钟配置 |
| BIT P | 部分性能、电压、功耗、温控、显存频率及时序 |
| BIT I | 初始化脚本目录及部分指令 |
| BIT p | Falcon 微码目录及部分描述符 |
| DCB | 显示接口、部分 GPIO/I²C 和外部设备 |

## 上游参考

- [envytools](https://github.com/envytools/envytools)：nvbios、rnndb 和 hwdocs；尚未完整移植。
- [NVIDIA open-gpu-doc](https://github.com/NVIDIA/open-gpu-doc)：官方公开规范。
- [Nouveau BIOS](https://github.com/torvalds/linux/tree/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios)：版本相关字段。
- [Nova VBIOS](https://docs.kernel.org/gpu/nova/core/vbios.html)：现代固件查找机制，不可直接套用至 Pascal。

文件偏移、Falcon 内部地址和 GPU MMIO 属于不同地址空间。大写 P 是性能表，小写 p 是 Falcon 目录。ROM 候选配置不能证明实际显存容量、位宽或熔丝状态。有效指针不等于结构已经确认。Pascal 私有版本、完整指令集和寄存器名称映射仍待完善；真实 ROM 验证尚不完整。

## 4.0.4 结构校核

- [envytools nvbios/bios.c](https://github.com/envytools/envytools/blob/master/nvbios/bios.c)：PCIR 对齐、PCI 分类码、Legacy 初始化校验范围、EFI 元数据。
- [NVIDIA BIT](https://nvidia.github.io/open-gpu-doc/BIOS-Information-Table/BIOS-Information-Table.html)：Token 版本、大小写、16 位与 32 位指针区别；保留未确认字段。
- [Nouveau dcb.c](https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios/dcb.c)、[gpio.c](https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios/gpio.c)、[timing.c](https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios/timing.c)：DP 速率/通道编码、GPIO 三种版本的位域和时序表头。0x42 DCB 不使用 0x41 布局。
- [Nova VBIOS](https://docs.kernel.org/gpu/nova/core/vbios.html)、[vbios.rs](https://github.com/torvalds/linux/blob/master/drivers/gpu/nova-core/vbios.rs)：NPDS、NPDE、FWSEC 逻辑偏移不计中间 EFI 镜像；只在识别到 FWSEC 镜像时使用现代地址映射，读取目录和描述符版本，不解析签名或执行微码。

以上是按公开字段布局独立实现的 JavaScript 解析，不直接复制上游驱动代码。测试夹具覆盖结构偏移、镜像遍历和位域；真实 GP104 与现代固件样本仍需验证。DP 参数是固件声明，不能证明接口实际存在或协商速率。未完成完整 rnndb、现代描述符载荷及私有表格式支持。

## 4.0.5 BIT P 深入解析

参考 [envytools power.c](https://github.com/envytools/envytools/blob/master/nvbios/power.c) 和 [NVIDIA nvgpu bios.h](https://github.com/OE4T/linux-nvgpu/blob/patches-rel-36/drivers/gpu/nvgpu/include/nvgpu/bios.h)。新增独立 power-tables.js：温度传感器、温度通道、温度策略（1/32°C）、风扇曲线、VFE 0x30、vP-State 0x20、电压轨/设备/策略、功率拓扑及现代功率策略、LPWR 总索引及 GR/MS 位域。其他 envytools 已确认固定记录布局的低功耗、温度校正、泄漏、DI/DT 等表提供版本、表头、记录大小、数量和可展开原始记录，不虚构未公开物理语义。现代功率策略限制值及部分频率/比例编码仍保留原始单位，需按类型进一步确认。新增解析限制在相邻目录指针和文件边界内。真实 GP104 ROM 样本尚未验证。

## GP104 多镜像地址映射修复 (4.0.6)

依据 [Nouveau nvbios_addr](https://github.com/torvalds/linux/blob/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios/base.c)：低地址相对 Legacy 镜像，高地址从首个 0xE0 镜像映射，跳过 EFI；所有输出偏移仍为文件位置。两种真实 GP104 样本布局的 Legacy 长度为 0xF200，首个扩展镜像位于 0x20400 或 0x20C00。32 个非空 BIT P 指针的表头经本地二进制检查确认；真实 ROM 不入库。补充 Pascal VFE 七字节表头、PSI 空表、短电压策略记录、vP-State 0x20 频率比例和 Falcon 目录描述符元数据。P-State 0x50 的记录布局基于样本交叉核对，频率字段参考 0x60 定义，只标为候选，不当成已验证的硬件参数。

## 4.0.9 私有字段：VFE、功耗管理

参考 NVIDIA nvgpu [bios.h](https://github.com/OE4T/linux-nvgpu/blob/patches-rel-36/drivers/gpu/nvgpu/include/nvgpu/bios.h)、[vfe_var.c](https://github.com/OE4T/linux-nvgpu/blob/patches-rel-36/drivers/gpu/nvgpu/common/pmu/perf/vfe_var.c)、[vfe_equ.c](https://github.com/OE4T/linux-nvgpu/blob/patches-rel-36/drivers/gpu/nvgpu/common/pmu/perf/vfe_equ.c)、[pwrdev.c](https://github.com/OE4T/linux-nvgpu/blob/patches-rel-36/drivers/gpu/nvgpu/common/pmu/pmgr/pwrdev.c)、[pwrpolicy.c](https://github.com/OE4T/linux-nvgpu/blob/patches-rel-36/drivers/gpu/nvgpu/common/pmu/pmgr/pwrpolicy.c)，并对照 [VIX structure.py](https://github.com/Panchovix/nvidia-vbios-vix-editor/blob/main/src/nvidia_vbios/rom/structure.py) 浮点表示及 [tables.py](https://github.com/Panchovix/nvidia-vbios-vix-editor/blob/main/src/nvidia_vbios/rom/tables.py) 限制单位。独立实现 0x30 VFE 已知变量/方程类型、IEEE 754 范围和系数、比较与索引，定点类型保留编码，不计算实际运行状态。功耗策略显示 W/A、按目录索引提取 TGP、新增违规记录数组（实际 GP104 13×13 B）。功率传感器 0x20 I2C 类型按 Q8.8 解码采样电阻。三个样本字节级核对 TGP 90/180/217 W，VFE 温度范围 0–105°C。真实 ROM 不上传。未知关系和违规记录仍是原始数据，不推测语义。

## 4.0.10 Pascal 时钟域与显存频率表

三份 GP104 实际 ROM 的 C v2 时钟域表均为 0x10/7/9/9（版本、表头、记录、数量），编程表均为 0x10/8/5 或 13/30，均有 4 个三字节从时钟项、1 个两字节 VFE 项。按 nvgpu bios.h、clk_prog.c 解码主从索引、频率、带符号偏移、PLL/FLL、VFE 引用；时钟 HAL 2 的物理域名称仍待独立确认，不套用其他架构。显存频率 0x11 按 NVIDIA MemoryClockTable 公开规范解码读写设置、Strap 时序索引、对齐、MRS7 与 VrefC；原始记录保留。P-State 0xFF 为跳过项，不再输出其无效时钟。三份样本中华素片存在 Level 13，而另两份此记录为 FF。物理 GDDR5X CL 等周期尚未确认，不把控制字直接命名为时序。真实 ROM 不提交仓库。

## Falcon 指令预览与横排记录

依据 [envytools falcon.c](https://github.com/envytools/envytools/blob/master/envydis/falcon.c)（MIT，保留版权许可，源 blob e0115b7ab9439f8ef894166e64860254c68f38f1）的有序 opcode mask 构建候选 FUC5 静态助记符及部分操作数解码器。只对已验证边界的 GP104 PRE_OS/DEVINIT 非安全段和匹配入口特征进行预览，最多 128 条，未知指令停止；不反编译为 C、不执行、不解密、不验证签名。v3 段范围按 Nova-core 定义核查，未知 v6 仅展示头声明长度。横排记录使用稳定稀疏矩阵、32 列/80 行分页，表头和单条记录仍可从选择器访问。

GP104 明文预览补充可选 crypt 指令助记符（仅在样本入口特征匹配时启用），分支谓词和位移显示，以及零填充尾部停止；不执行 crypt 指令，不涉及密钥提取或解密。ISA 仍为候选。

## 性能功耗工作台（源码更新，不发布 Tag）

新增可折叠的离线分析区：显式 VFE 输入与扫频/扫温曲线、定点比例手动假设、已定位电压轨与时钟编程引用、候选 Q20.12 功耗通道求值、P-State/LPWR 配置矩阵、显存频段/Strap/时序引用与 RC 一致性检查、风扇温度点曲线，以及按字段置信标记分类的覆盖统计。统计不是字节级语义覆盖率。跨表跳转优先打开精确记录，找不到则打开十六进制。仅对已审核 GP104 结构以及 Ada/Blackwell VFE 结构启用模型；不把 Kepler/Maxwell 的 0x40 域顺序套用于 GP104 0x50。物理 GDDR5X 时序、定点比例、漏电模型和低功耗状态迁移仍未确认，不伪造测量或模型。

修复 Pascal 11 字节电压轨记录（逐字段长度校验，保留已有 VFE 引用），第九档位域的 1/2/3 原始编码不再标为 MHz，显示 PCIe 代际候选；C 时钟域和编程索引关联单独列出，不强行映射物理域。增加可点击的 VFE 依赖图，未确认参数不再进入已解码筛选。GP104 64/68 字节时序位域仍为候选，官方 Memory Tweak Table 0x20 定义的基础记录为 76 字节，RC/RAS/RP 检查只验证数字一致性。

### 可视化归入概览

六个交互分析页统一放在概览的基本信息卡片下、原始数据目录上方，默认折叠以避免占用空间。性能 / 功耗页面只展示底层数据表，原有横排、记录详情及全局跨表关联跳转不变。此改动不改变解码或数学模型。

### 概览改为无交互可视化首页

导入后自动渲染 ROM 物理布局、字段分布与置信分类，并按实际可用模型绘制 TGP、候选 P-State 频率、单变量 VFE 曲线、风扇、显存引用、功耗关系和低功耗关联。首页不渲染表格、按钮、输入控件、折叠区或记录链接；全局导入与导航保留。自动扫值只使用已声明的单变量范围，不猜测 Fuse 输入或定点比例。交互式求值核心和原有工作台源码保留，但首页不挂载旧工作台。原始表和跨表导航仍位于分类页。旧 ROM 无 BIT P 时显示实际可识别镜像和字段分布，不伪造曲线。

### A/B/C 概览对照与精简

A 为基准，B、C 可独立导入。首页仅保留版本、产品、厂商、文件大小四项卡片，以及实际可用的镜像布局、TGP、性能档位、风扇、显存引用和基准差异。移除 VFE 曲线/分布/依赖图、模块统计、置信度、功耗通道和低功耗关系图（解析核心保留）。首页无交互控件或表格；分类页顶部可选择 ROM，十六进制偏移在切换时重置，结构化对比页选择 A/B 或 A/C。缺失数据不补零，不同设备的候选时钟域不强制叠加。JSON 导出增加 C。单文件最大 32 MiB，三槽独立取消旧导入。

### v4.1.2 顶部导航

A/B/C 导入按钮始终位于全局顶部栏，尚未加载 A 时 B/C 禁用。分类页和十六进制在同一顶部栏显示当前 ROM 选择器，对比页显示 A/B 或 A/C 选择器。概览不显示选择器，始终自动绘制全部已加载 ROM。初始空页面保留拖放提示，导入入口不重复。旧 v4.1.0 Tag 和 Release 保留不变。

顶部导航改为单个原生下拉选择框，桌面使用左右等宽网格使其真正居中，窄屏单独居中一行。文件导入/替换和当前 ROM 选择统一于此；概览保持被动对照。原有并排导入按钮移除。

P-State 概览统一为单 SVG：档位分组、域 0–7、固定 ROM 配色、布局不兼容时分层；不推测物理时钟名称或跨档位插值。合成 GP104 夹具覆盖 P0/P5/P8 与三槽浏览器验收。

### 正确性优先修复（v4.1.2 后开发）

1. 传感器、功耗策略、拓扑、电压设备及电压策略不再并列输出通用 Param 与已解码的同一载荷；24 位 PSV 字段严格按 3 字节读取。独立位域与完整记录仍保留。ICCSENSE 通过结构记录和 DCB 设备类型关联，不回扫中文键名；只对 Nouveau 确认的 INA209/219/3221 解析旧版采样电阻。
2. 电压 0x40 的逐条物理记录按原始字节显示；依据 Nouveau volt.c 与 volt/base.c，以有符号步进生成 VID 阶梯，不冒充逐条记录的语义。
3. Memory Clock 0x11 依据 NVIDIA 公开规范保留 26 字节头及保留段，11 字节样本仅显示共同前缀；短表头拒绝，不回退 rammap；删除死代码。
4. vP-State 0x20 展示域槽位序号及原始频率编码；GP104 Q15 保留候选，物理域未确认。P-State 0x50 仍为候选。
类型化引用在各解码器创建时注册并在解析末尾解析，覆盖旧电压记录、时钟域/编程、基础 24 字节 VFE、部分功耗及电压策略；未知/禁用目标不生成跳转。现代 VFE 扩展索引与完整补充模块统一仍待处理。

补充：现代 25 字节 VFE 独立识别并注册其真实记录地址，禁用目标不连；旧 24 字节解析不再消费未知尺寸。基础功耗字段拥有固定电压、校正斜率、偏移及索引，GP104 补充模块仅保留审计关系，不重复展示这些已解码参数。0x11 跨表关联同样拒绝短表头，最低/最高频率使用低 14 位。

### 温度与出厂时钟可视化（v4.1.2 后开发）

依据 [VIX tables.py](https://github.com/Panchovix/nvidia-vbios-vix-editor/blob/main/src/nvidia_vbios/rom/tables.py)、[blackwell.py](https://github.com/Panchovix/nvidia-vbios-vix-editor/blob/main/src/nvidia_vbios/rom/blackwell.py) 与 [extended-fields.md](https://github.com/Panchovix/nvidia-vbios-vix-editor/blob/main/docs/extended-fields.md) 的已审查结构，独立实现 P+0x98 两组 5 字节记录：A 组有符号 kHz 偏移，B 组无符号 kHz 时钟值；只对匹配 6/7 字节表头与 2+2 条记录的布局解释数值。禁用记录保留原值但不参与图表，未知标志不参与图表。A0/A1/B1 物理角色只在已审查现代 HAL 成立，界面以候选标示。P+0x50 增加现代温度策略 0x10/40B、0x20/48B 的有符号 1/32°C 三元组，按 ROM 独立展示，0x10 的最大工作温度策略索引单独标注。P+0x94 依据 envytools power.c 仅确认版本、表头、记录长度、记录数；没有可验证温度单位，保留原始记录，不绘制伪温度曲线。所有读数来自静态 ROM，不是硬件实时测量。合成回归测试覆盖截断、符号、禁用、相邻目录边界与重复指针。
