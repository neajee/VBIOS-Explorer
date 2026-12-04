// Insert reproducible screenshots only after a successful browser run.
import {readFile,writeFile} from 'node:fs/promises';
const items=[
 ['README.md','## Features','## Screenshots\n\n**Light theme**\n\n![Light theme – expandable BIT fields](docs/screenshots/light.png)\n\n**Graphite dark theme**\n\n![Dark theme – expandable BIT fields](docs/screenshots/dark.png)\n\nScreenshots from the built HTML in Chromium using a test-only synthetic fixture. No demonstration ROM is bundled.\n\n'],
 ['docs-cn/README.md','## 功能','## 界面截图\n\n**浅色主题**\n\n![浅色主题与字段展开](../docs/screenshots/light.png)\n\n**黑灰深色主题**\n\n![黑灰深色主题与字段展开](../docs/screenshots/dark.png)\n\n截图来自实际生产 HTML 的 Chromium 测试，导入的是仅供测试的合成夹具，应用不内置演示 ROM。\n\n']
];
for(const [path,anchor,section] of items){
 let text=await readFile(path,'utf8');
 const heading=section.split('\n')[0];
 if(!text.includes(heading)){
  if(!text.includes(anchor))throw new Error('Missing README anchor: '+path);
  text=text.replace(anchor,section+anchor);
  await writeFile(path,text,'utf8');
 }
}
