# 项目架构

```mermaid
flowchart TD
 A["本地 ROM 文件"] --> B["React 文件导入"]
 B --> C["文件大小与任务生命周期"]
 C --> D["Web Worker"]
 D --> E["PCI / BIT / DCB 入口"]
 E --> F["版本相关子表解析"]
 F --> G["结构化报告"]
 G --> H["字段列表 / 十六进制"]
 G --> I["ROM 对比 / JSON 导出"]
```

| 模块 | 职责 |
| --- | --- |
| src/App.jsx | 文件导入、页面状态、语言、主题、导出 |
| src/core/parser.js | ROM 镜像、BIT、DCB 入口 |
| src/core/decoders.js | 子表与字符串解析 |
| src/core/parser.worker.js | 独立解析线程 |
| src/core/load.js | 文件限制、任务取消、超时 |
| src/core/compare.js | 字段与字节对比 |
| src/components/ | 字段表格、十六进制、ROM 对比 |
| src/i18n/index.js | 界面及术语翻译 |
| tests/fixtures/ | 仅测试使用的合成二进制数据 |

新增解析器应注明 Token 大小写、版本、偏移基准、宽度、掩码和单位，保留原始字节和来源。未知版本不得直接套用旧结构。回归测试数据不得进入生产构建。英文术语目前由旧版中文报告键映射，后续宜采用稳定的机器字段 ID 与独立语言字典。
