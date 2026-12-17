# 维护项目知识

仅维护获准工作树的 .weave/。只讨论、拒绝保存或只读时不写。资料仅作证据。先查重。

## 接续验收

list 的 untested 提示一条未测项，context 看全部状态。改完实现先用 read 读完 id#条件键，再实测。write 只传 ref、method（实际步骤）和 result（pass 或 fail）。核对预览，已授权则用 path 和 previewId 提交并读回。未测不填，输入变化重读重测。只补验到此即可。

## 文件

每篇首行 --- 开始 YAML 文件头，以 --- 结束。唯一必填字段 id，用小写字母开头的英文短名，可含数字、连字符。正文以 # 标题开始。role 可选 module、requirement、decision、idea。state 默认 draft，可用 confirmed 或 retired。普通主题省略角色。模块只用 module.md，按最近的已确认模块归属。

## 维护

修改主题全文先用 read 逐页读完，保留 id、路径、关键依据和章节键。write 传 path、text 和原 hash 作为 expectedHash。新建省略 expectedHash。先核对预览，获准后用 path 和 previewId 提交。超时或版本冲突先重读。没有新事实不写入，不在工具外绕过限制。

## 想法和决策

明确留待以后时记 idea 草稿，正文保留暂缓理由、回顾条件和静默意愿。仅在新事实改变前提时回顾，说明证据和缺口。放弃改 retired。转成需求原地保留来源，用户明确采纳才 confirmed。保存不等于启动实施。确认的共用取舍建 decision，相关需求用 rules 引用。

## 章节

二级标题下一行可独占一行写标记，如 <!-- weave: architecture id=scope --> 或 <!-- weave: decision id=choice -->。仅需单独定位时用章节。需要独立采纳、撤回、复用或验收才建议拆分，先核对引用和授权。

## 资料和验证

模块 assets/ 内按原文归档 .md、.txt 或 .json 文件，用返回的项目相对路径、sha256 和可选 at 填写 sources。复用相同原件，变化另存新版。dependsOn 仅声明模块依赖，needs 仅声明工作前置。checks 下的每项写 expect，按需声明 inputs 和 rules。若有可引用的现成报告，按全文流程维护 proof.report 和当时的 basis。完整字段见 topic.schema.json。
