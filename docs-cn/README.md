# VBIOS Explorer · 中文文档

[English](../README.md) · [简体中文](README.md)

基于 React、JavaScript 与 Vite 的开源 GPU VBIOS 查看工具。ROM 在浏览器本地读取和解析，无需账号、后端或物理显卡。生产构建输出单个 HTML 文件。

**版本：** [v4.1.2 单文件 HTML](https://github.com/neajee/VBIOS-Explorer/releases/tag/v4.1.2) · [版本更新说明](release-v4.1.2.md)

## 界面截图

**A/B/C 概览对照**

![自动对照概览](../docs/screenshots/overview.png)

**浅色主题**

![浅色主题与字段展开](../docs/screenshots/light.png)

**黑灰深色主题**

![黑灰深色主题与字段展开](../docs/screenshots/dark.png)

截图来自实际生产 HTML 的 Chromium 测试，导入的是仅供测试的合成夹具，应用不内置演示 ROM。

## 功能

- PCI Option ROM、UEFI、BIT Token 与 DCB 表解析。
- 已知版本的显存类型、Strap、频率、时序、PLL、电压、功耗、温控、GPIO 等数据。
- GP104 性能功耗深度结构、Ada/Blackwell VFE 以及 RTX 5060 镜像映射。
- 概览支持 A/B/C 自动对照，只展示四项基本信息及实际可用的镜像布局、功耗限制、性能档位和风扇曲线；无表格、折叠或点击控件。顶部正中央的单个下拉框统一导入、更换 A/B/C 和分类页 ROM 切换。
- 同类记录横排、固定行列标题、分页与跨表关联跳转。
- Falcon 微码目录、候选 FUC5 指令预览及经典初始化脚本静态查看。
- 十六进制查看、地址跳转、字节搜索、A/B、A/C 详细对比与 JSON 导出。
- 简体中文和 English 界面、深浅色主题；英文解析术语仍在扩充。
- Web Worker、32 MiB 文件限制、30 秒解析超时及分页。
- 仅分析用户主动导入的文件，不内置演示 ROM。

## 快速开始

需要 Node.js 22.12+。

```bash
git clone https://github.com/neajee/VBIOS-Explorer.git
cd VBIOS-Explorer
npm install
npm run dev
npm test
npm run build
```

构建成功后直接打开 dist/index.html，或部署 dist 目录至静态站点。

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [构建与部署](build.md) | npm、TOML、Netlify、GitHub Pages |
| [项目架构](architecture.md) | React、Worker、数据流及扩展约定 |
| [解析范围](decoder-coverage.md) | 子表、相关项目与限制 |
| [安全与隐私](security.md) | 只读处理、校验和与签名区别 |

## 相关项目与致谢

- [@envytools / envytools](https://github.com/envytools/envytools)：nvbios、rnndb 与 hwdocs。
- [@NVIDIA / open-gpu-doc](https://github.com/NVIDIA/open-gpu-doc)：官方公开固件与硬件规范。
- [Nouveau 社区](https://nouveau.freedesktop.org/)：[Linux BIOS 解析源码](https://github.com/torvalds/linux/tree/master/drivers/gpu/drm/nouveau/nvkm/subdev/bios)。
- [Nova-core](https://docs.kernel.org/gpu/nova/core/vbios.html)：现代固件布局与 Falcon 查找机制。

感谢上述独立项目和社区。它们是参考资料，而非运行时依赖或对本工具的背书。本仓库采用 [Apache-2.0](../LICENSE)，上游项目保留各自许可证。目前不支持 AMD/Intel 解码、刷写、物理熔丝检测或密码学签名验证。
