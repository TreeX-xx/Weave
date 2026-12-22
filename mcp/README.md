# 脉络 Weave · MCP 3.0.0-alpha.8

这是独立试用版。用自然语言讨论项目、确认取舍、修改工程或回顾想法。短规则随 MCP 初始化下发，详细方法按需取用。客户端决定是否把说明交给模型，服务端不使用 Hook，不能保证模型每次都调用。JanusX 使用随脉络插件分发的固定版本。

## 日常讨论和实施

- 讨论方案或被质疑时，先查相关决定和证据，调用 `weave_read` 读 `socratesX`。指出隐含假设，给出替代方案、推荐和改变判断的依据。只问会影响结果且尚未决定的问题。只讨论时不写入。
- 小改直接做，保留用户改动。涉及多个入口、跨模块或高风险时，先读 `engineeringX`，追到共用原因，检查正常、边界和失败路径。交付前复查差异，分开说明实测、人工复核、未测及风险。
- 两项方法独立加载，各一次可读全。初始化说明与三个核心工具的描述和参数合计不超过 400 Token，每项方法的工具返回内容不超过 200 Token。预算按 o200k_base 计算，不含协议封装、客户端提示或项目查询。

## 进度与验证

需求的 progress 记录工程交付事实，state 记录需求是否确认，checks 保留逐项验收。未写进度的草稿显示待规划，已确认需求显示已确认。Agent 按改动文件调用 weave_list 的 file 参数，分批读取关联需求与待复验条件。用 weave_get 读取 id#work/progress 后，可在读写模式下向 weave_write 传入需求 ref 和 progress，例如 \`{"stage":"active","summary":"已交付本地预览，跨设备同步仍在开发。"}\`。核对预览后提交。进度更新不重写验证结果。

同一次连接可先读完同一需求的进度和多条条件，再分别预览和提交。单项更新保留同一版本里已读且未改的其他条件和进度。每次仍核对输入和规则，旧预览不可复用。换连接或修改原文需要重新读，输入变化后需要重新验证。

客户端须将 MCP 说明交给 Agent 并授权工具。Agent 在开发过程中运行检查并登记结果。MCP 核对输入和证据，不能在没有 Agent 的情况下运行测试。

## 迁移到 Weave

JanusX 管理的终端由新版宿主迁移。独立安装时先关闭旧连接，备份配置，将服务名改为 weave，调整启动文件和下列环境变量。保留原有项目范围、角色与读写权限。新版拒绝带有旧权限变量的启动请求，避免丢失只读限制。重新连接并核对工具列表后，再移除旧文件。项目的 .weave/ 原样保留。

| 旧接口 | 新接口 |
| --- | --- |
| workflowx_read | weave_read |
| workflowx_note_list | weave_list |
| workflowx_note_read | weave_get |
| workflowx_note_context | weave_context |
| workflowx_note_write | weave_write |
| workflowx_note_init | weave_init |
| WORKFLOWX_WORKSPACE_ROOT | WEAVE_WORKSPACE_ROOT |
| WORKFLOWX_NOTE_ACCESS | WEAVE_NOTE_ACCESS |
| WORKFLOWX_NOTE_ROLE | WEAVE_NOTE_ROLE |

## 运行

在 Weave 仓库根目录使用 Node.js 22.13 或更新的版本。

    npm ci --prefix mcp
    npm run build --prefix mcp
    npm test --prefix mcp

在独立的 stdio 客户端中以 node 启动 mcp/dist/weave-mcp.cjs。只需要这一个构建文件。示例为只读配置，两个绝对路径需指向本机的文件和工程目录。

~~~json
{
  "mcpServers": {
    "weave": {
      "command": "node",
      "args": ["/path/to/weave-mcp.cjs"],
      "env": {
        "WEAVE_WORKSPACE_ROOT": "/path/to/your/project",
        "WEAVE_NOTE_ACCESS": "read-only"
      }
    }
  }
}
~~~

### 工作树与授权

- WEAVE_WORKSPACE_ROOT 显式限定单个项目。否则每次调用向客户端核对 roots，多根时用 workspacePath 选中一个。客户端不提供 roots 时使用启动目录。切换项目、撤销授权或重连后需重新读取、预览。
- WEAVE_NOTE_ACCESS 设为 read-only 时不提供写入和初始化。委派角色 worker 同样只读。默认 read-write 允许在本工作树预览和提交单个文件，客户端仍需按用户授权审批。授权不等于要求保存。
- 仅想让助手把已执行的验收写回现有需求时，将 WEAVE_NOTE_ACCESS 设为 evidence，并用 WEAVE_WORKSPACE_ROOT 固定项目。这个选项明确授予助手核对预览后提交单项结果的权限。服务只接受已确认主题的现有条件，禁止初始化、改写全文和归档。用户当次要求不保存时，助手仍须遵守。MCP 无法代替客户端审批，也不能限制其他文件工具。
- 仅在需要受限采集时设置 capture，同时指定 WEAVE_MODULE 为已确认的模块 ID。必须先检索，在该模块目录最多新建一篇想法草稿或已确认的决策，不能覆盖旧文档、初始化或归档原件。每次新建需要重新检索。客户端的文件工具权限仍由宿主管理。
- 默认增量索引仅驻留在连接内。可选 WEAVE_CACHE_DIR 指向工作树外、仅供当前用户访问的已有绝对目录，按工作树复用 SQLite 索引。缓存包含元数据和检索词，按项目资料保管。停止服务后可清除并重建。未指定时没有缓存文件。

## 一次完整操作

1. 开空项目先用 weave_list 查看。需要建立项目入口时，用 weave_init 传 name 预览，获准后只传返回的 previewId 提交。已有新结构的工作树可以直接读取。
2. 通过 weave_list 传 query 检索，选填 module 作为排序提示。没有关键词时可浏览 view 与指定模块的直属项。列表每页最多五项、512 个 o200k_base Token，前三项按匹配情况附摘录。摘要能回答问题时停止，缺少依据再按章节或条件取原文。需要继续时沿用原参数并传 cursor 为上一页的 next。issues 提示未归属、来源或结构问题。
3. 用 weave_get 读取 ref。主题 ID 对应完整 Markdown，id#section/键 指向局部架构或决策，id#条件键 指向验收条件，资料使用项目相对路径。weave_context 返回归属、关系、检查状态和引用者。正文、上下文、维护指南和结构定义每页最多 2,048 Token（含元数据），单页正文最多 4,096 个 UTF-16 代码单元。初始化说明和两项方法每页最多 200 Token。按需续读，串接 text 后再解析上下文 JSON。替换全文前仍须读到最后一页。
4. 先查重。用 weave_write 传 path 和 text 预览完整新文件。修改全文时必须先在同一连接读完主题原文，并把 hash 作为 expectedHash。标题、章节和条件保留稳定键。预览被缩短时用 read 读取 fullDiff。核对后再用相同 path 和 previewId 提交。预览本身不落盘。
5. 成功返回 applied。内容未变返回 unchanged，相同资料返回 reused。断连或写入结果不明时先重读并核对版本，避免重复创建。单文件提交使用同目录临时文件与互斥锁，外部编辑器不受锁约束。若进程中断留下 .weave.lock，先确认没有活跃写入并核对原件，再由维护者清理。当前不支持跨文件事务、移动或删除。

### 换会话补验

关键词检索的首项如有未测条件，untested 指向其中一条。用 context 查全量状态。实现改完后，在当前连接读完要验证的条件，如 return#restore。实际运行检查后，向 weave_write 传入以下三项即可预览。

~~~json
{ "ref": "return#restore", "method": "进入子模块后返回，核对之前选中的节点与缩放", "result": "pass" }
~~~

这里的步骤只演示参数。result 必须反映实际检查的 pass 或 fail。服务按读取时的输入生成依据，只修改该条件的 proof。获准后仅传预览返回的 path 和 previewId 提交，再读回核对。检查前后若原文、规则或输入已变，重新读取并实测。没有运行的项目保持待验证。引用原有报告用全文编辑。

### 主题示例

文件 .weave/navigation/module.md 声明模块，普通目录只分组。

~~~markdown
---
id: navigation
role: module
state: confirmed
---
# 模块导航

管理模块切换、浏览历史与视口恢复。
~~~

文件 .weave/navigation/return.md 在同一主题里维护多种信息。

~~~markdown
---
id: return
role: requirement
state: confirmed
checks:
  restore:
    expect: 返回父模块时恢复原先的选中项和缩放。
---
# 返回父模块

## 历史记录
<!-- weave: architecture id=history -->

每条记录保留进入前的模块、选中项和视口。

## 恢复顺序
<!-- weave: decision id=precedence -->

返回时采用当前历史。只有重开项目才查询持久化视口。
~~~

用 return#restore 读取检查，用 return#section/history 和 return#section/precedence 读章节。检查原文、共同规则和输入文件确定依据，报告只支持按 cases[at].result 寻址的 JSON。服务不执行资料中的命令。手工结果由提交者如实提供。

原件放在模块 assets/ 下，整棵子树都作为资料处理。只读文本与归档接受 UTF-8 Markdown、纯文本和 JSON，单文件最多 2 MiB。扫描原件和核对输入文件限 32 MiB。输入为项目内普通相对路径，除根目录 .weave/ 外拒绝隐藏目录，同时拒绝符号链接、硬链接与越界路径。相同内容复用已有版本，冲突版本需另存新路径。原有 .agents/notes/ 不会自动读写或迁移。

完整字段见 [Topic 结构](topic.schema.json)，维护规则见 [knowledge](knowledge.md)。通过 weave_read 可按需读取 engineeringX、socratesX、knowledge 和 topic.schema.json。list 列出可用资源。单页预算只限制工具返回，客户端自行注入的描述、重复历史和源码读取另计。

## 蓝图工作台

宿主为获准的工作树单独启动连接，设置 WEAVE_WORKSPACE_ROOT 和 WEAVE_BLUEPRINT=1。通过 MCP 资源 weave://blueprint/index 获取模块、引用、摘要、章节和验收状态。选择文档时使用 weave://blueprint/source/ 加上 URL 编码后的主题标识或原件相对路径。完整读取主题后，仍由同一连接的 weave_write 预览和提交。只读连接不提供写入。普通助手连接不加载工作台资源。
