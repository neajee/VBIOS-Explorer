# 构建与部署

## 标准构建

安装 Node.js 22.12+，在项目根目录执行：

```bash
npm install
npm test
npm run build
```

Vite 单文件插件将 React、样式与 Worker 打包进 HTML。scripts/check-build.mjs 检查产物数量、外部脚本、CSS、CSP 及演示代码残留。

## TOML 构建

需要 Python 3.11+，仅用于可选构建入口。

```bash
python scripts/build.py
python scripts/build.py --skip-install
```

Windows 也可使用 py -3 scripts/build.py。脚本读取 [build.toml](../build.toml)，顺序执行安装、测试与构建，命令失败立即退出，并检查指定产物。仅执行可信仓库的构建配置。

## Netlify

导入仓库后，[netlify.toml](../netlify.toml) 指定 Node.js、构建命令和发布目录。仍须在 Netlify 创建站点并授权。

## GitHub Pages

当前 CI 配置仅测试、构建及上传 HTML artifact，未启用 Pages。可在成功构建后将产物发布至专用分支，或配置 Pages 专用工作流。不要直接发布源码根目录的 index.html。

## 离线使用

构建成功后打开 dist/index.html。若浏览器禁止 file: 下的 Blob Worker，可使用本地静态 HTTP 服务。构建时下载依赖与运行时离线是不同概念。
