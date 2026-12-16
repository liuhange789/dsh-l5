# L5 自检（L5 Ready）— 发布前先过一遍，别再卡在"不兼容"

大多数被退回的 DSH 插件，失败原因就那么几个：bundle patch 没进 `files`、engines 区间不包含当前 dsh、缺 locale 文件、README 格式索引站读不了。L5 自检对一个插件目录离线跑 18 项检查，每项失败都给具体改法。

## 安装

```bash
dsh plugin --profile web add dsh-l5
```

装好之后直接用一句话问，或者敲斜杠命令：

- `/l5`  检查当前工作区
- 或者直接说需求，让模型调用工具

## 它给你什么

- 18 项检查：包名、版本、描述长度、关键词、许可证、`dsh.bundle.patch`、入口、files 白名单、engines、locale、中英 README、provenance、仓库字段、lib 是否构建、是否含凭据样式字符串。
- 对目录离线运行：不安装、不发布、不联网。
- `l5_fix_plan` 把失败项整理成按顺序执行的修改清单。
- `l5_readme_block` 直接输出索引站要的那段安装说明。

## 模型可调用的工具

| 工具 | 作用 | 风险 |
| --- | --- | --- |
| `l5_check` | 对一个插件目录跑 18 项检查 | R0 read-only |
| `l5_fix_plan` | 把失败项变成有序修复清单 | R1 local write |
| `l5_readme_block` | 生成索引站期望的 README 段落 | R1 local write |

## 你可以敲的命令

| 命令 | 作用 |
| --- | --- |
| `/l5` | 检查当前工作区 |
| `/l5-fix` | 打印修复清单 |

## 实际输出长这样

```text
@liuhange/dsh-doctor: 18/18 checks passed

| code | check | result | found |
| --- | --- | --- | --- |
| L007 | dsh.bundle.patch | pass | ./cordis.patch.yml |
| L010 | engines.dsh | pass | >=0.2.2-rc.5 <0.3.0 |
| L013 | README.md | pass | present |
| L018 | lib/ | pass | no credential-shaped strings |
```

## 兼容性

- `dsh` >= 0.2.2-rc.5 < 0.3.0，实测版本 0.2.2-rc.5；Node >= 20。
- 以 DSH bundle 形式发布（`dsh.bundle.patch` + `cordis.patch.yml`），`--dump-config` 里能看到 `# == dsh-l5` 这一层。
- MIT。不要账号、不发遥测、没有后端、也不要求自己的 API key：用 DSH 已配好的模型。

## 安全与数据

只读你指定的目录。不安装、不发布、不联网。

## 限制

它检查契约，不检查行为：一个插件可以通过全部 18 项却依然没用，所以最后一步永远是"在干净 profile 里真装一次"。检查标准跟随当前 dsh 版本，契约变了检查项也会变。

---

[English README](./README.md) · 其他插件：[dsh-doctor](../dsh-doctor) 等本套十件
