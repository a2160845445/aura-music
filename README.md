# Aura Music

一款 Apple Music 风格的开源 Web 音乐聚合播放器，使用 React + Vite + TypeScript，后端为 Node.js（Express），可选部署到 Cloudflare Workers。

本项目为非商业开源项目，只接入合法授权或官方开放的音乐来源，不提供、也不支持绕过任何平台付费或访问限制的功能。

## 功能

- **Apple Music 风格界面**：毛玻璃侧边栏、顶部居中播放控台、亮 / 暗 / 跟随系统三态主题，完整适配桌面端与移动端浏览器。
- **动态歌词页**：根据专辑封面提取主色生成流动背景，支持滚动歌词、双语歌词和点击歌词跳转。
- **统一多音源架构**：每个音源是一个独立适配器，可在「音源与接口中心」自由启用或停用。
- **聚合搜索与分类**：并发搜索多个音源，单个音源失败不影响其他音源；支持按「歌名 + 歌手」智能去重、无限下拉加载、按歌手分组视图及繁简中文统一显示。
- **快捷键**：`Space` 播放 / 暂停，`←` / `→` 快退 / 快进 5 秒，`L` 展开 / 收起全屏歌词，`Esc` 关闭浮层。

## 内置开放音源

| 音源 | 内容 | 播放范围 | 说明 |
| --- | --- | --- | --- |
| **Apple / iTunes Search API** | 主流商业曲库的搜索与元数据 | 仅 30 秒官方试听 | 试听仅用于推广，请遵守 Apple 的使用条款，并提供跳转到 Apple Music 的入口 |
| **Audius** | 去中心化平台上的独立音乐人作品 | 完整播放 | Audius API 免费，要求署名艺人，播放器界面已显示艺人名和原曲来源链接 |
| **Internet Archive** | 公共数字图书馆开放音频与现场档案 | 完整播放 | 遵循各条目对应的开放许可或公有领域协议，界面提供原条目详情页链接 |
| **Radio Browser** | 社区维护的全球开源网络电台目录 | 实时直播流 | 覆盖全球数万个免费公开电台，各直播流版权归对应电台机构所有 |
| **本地音乐** | 你自己拥有的 MP3 / FLAC / WAV / M4A 文件 | 完整播放 | 文件只在浏览器本地处理，不会上传；可同时拖入同名 `.lrc` 歌词 |
| **自定义 HTTP JSON** | 你自己提供的接口 | 取决于接口 | 仅用于接入你有权使用的服务，接入内容的合法性由使用者自行负责 |

歌词兜底使用开放的 [LRCLIB](https://lrclib.net/) 数据库。部分歌曲的歌词仍受版权保护，请仅在个人学习和非商业场景下使用，并遵守 LRCLIB 的条款。

## 快速开始

环境要求：Node.js 20 或更高版本。

```bash
npm install
cp .env.example .env  # 按需填写，见下方「配置」
npm run dev
```

启动后访问 `http://localhost:5173`。后端 API 默认监听 `http://127.0.0.1:3001`。

其他命令：

```bash
npm run build   # 构建前端到 dist/
npm start       # 启动后端服务
```

## 配置

所有密钥和私有配置都通过环境变量提供，不要写进代码，也不要提交到仓库。`.env`、`data/`、`.wrangler/` 已加入 `.gitignore`。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `PORT` | 否 | 本地 Express 后端端口，默认 `3001` |
| `ALLOWED_ORIGINS` | 部署到公网时建议配置 | 允许跨域访问的站点来源，逗号分隔（如 `https://your-domain.com`） |
| `PROXY_SIGN_SECRET` | 部署到公网时建议配置 | Cloudflare Worker 代理流 HMAC-SHA256 短期签名密钥 |

## 部署到 Cloudflare Workers（可选）

`cloudflare-relay/` 提供静态站点托管和受限边缘转发接口（内置 `security.js` 安全模块）：

- 转发接口只允许访问白名单中的域名，并拦截私网、回环及云元数据地址（防 SSRF）。
- `Access-Control-Allow-Origin` 仅放行自有白名单站点，不使用 `*`。
- 代理流接口启用短期 HMAC 签名与按 IP 滑动窗口限速，防止开放代理滥用。

```bash
cd cloudflare-relay
npx wrangler deploy
```

## 扩展自定义音源

在 `server/providers/` 下新建适配器文件，实现 `MusicProviderAdapter` 接口：

```ts
interface MusicProviderAdapter {
  type: string;
  displayName: string;
  configSchema: SourceConfigField[];
  search(keyword: string, config: SourceInstanceConfig, limit?: number): Promise<Track[]>;
  getStream(rawId: string, config: SourceInstanceConfig, extra?: Record<string, unknown>): Promise<StreamResult>;
  getLyric(rawId: string, config: SourceInstanceConfig, extra?: Record<string, unknown>): Promise<LyricResult>;
  ping(config: SourceInstanceConfig): Promise<{ ok: boolean; latencyMs: number; message: string }>;
}
```

然后在 `server/providers/index.ts` 注册，即可在前端「音源与接口中心」中使用。

### 贡献音源适配器的要求

- 只接入官方开放 API 或明确允许第三方使用的服务。
- 遵守该服务的使用条款，注明授权类型和署名要求。
- 不接受绕过付费墙、会员限制、地区限制或 DRM 的适配器，这类贡献会被拒绝。

## 版权与合规声明

- 本项目不托管、不存储、不分发任何音频文件，只调用各服务官方开放的接口，或播放用户自己的本地文件。
- 各音源的内容版权归原权利人所有。使用本项目时，请遵守对应服务的条款和所在地区的法律。
- 本项目与 Apple、Audius、Internet Archive、Radio Browser、LRCLIB 等服务没有隶属或合作关系，相关名称和商标归各自所有者。
- 本项目不提供也不支持任何绕过付费、会员或访问限制的功能，不应将其用于此类用途。
- 如果你是权利人，认为本项目的某部分内容侵犯了你的权利，请通过仓库 Issues 告知，我们会尽快处理。

更多第三方条款细节请见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。

## 许可证

本项目以 [MIT License](./LICENSE) 开源。第三方服务和依赖库遵循各自的许可证与使用条款。
