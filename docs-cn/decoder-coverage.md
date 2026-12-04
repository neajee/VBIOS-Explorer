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
