# 云上大亨 · 微信小程序版

用微信开发者工具打开这个目录（`miniprogram/`）就能跑，`app/` 里是全部要上传的代码，不依赖仓库里别的目录。

## 怎么打开

1. 装微信开发者工具，导入 `miniprogram/`。没有 AppID 先用测试号（`project.config.json` 里填的是 `touristappid`）。
2. 发布前把 `appid` 换成自己的。

## 和网页版的关系

| 目录 | 是什么 | 能不能手改 |
|---|---|---|
| `app/pages`、`app/components` | 小程序界面，原生 WXML / WXSS 重写 | 能 |
| `app/lib/session.js` | 一局的生命周期、弹窗、存档、操作入口 | 能 |
| `app/lib/view.js` | 把游戏状态整理成界面数据 | 能 |
| `app/lib/newgame.js` | 开局、读档、挑角色 | 能 |
| `app/lib/html.js` | 引擎弹窗里的 HTML 转成小程序能画的块 | 能 |
| `app/lib/engine.js`、`app/assets/icons` | 规则引擎和图标，从 `web/src` 生成 | **不能**，跑 `npm run build` |
| `engine-src/` | 引擎打包的入口和浏览器接口的替身 | 能 |

网页版源码没有为小程序改过一行。网页版改了规则以后，在这里跑 `npm run build` 重新生成引擎；`npm run check` 会检查是不是最新。

## 命令

```
npm install
npm run build     # 从 web/src 生成引擎和图标
npm run check     # 只检查生成的文件是不是最新
npm test          # 规则、开局一致性、界面整局（界面测试用 ../tests 里装的 Playwright）
npm run preview   # 生成 preview.html，没装开发者工具时用浏览器看排版
```

## 和网页版比，少了什么

- 联机：网页版用 WebRTC 直连，小程序没有这个接口。这里是一台手机轮流玩，或者和电脑玩。
- 英文、日文：只有中文。
- 3D 骰子和飞行动画、音效、战报图、新手引导、刷题模式。

## 上线前要自己确认

- 类目：微信一般要求游戏走「小游戏」，小程序类目可能过不了审。提交前先在公众平台查清楚类目要求。
- 名称、AWS 服务图标和商标的使用授权。
- 真机上看一遍：这里的自动测试跑在浏览器里，WXML 用微信官方的编译器编译，但没有在微信里运行过。
