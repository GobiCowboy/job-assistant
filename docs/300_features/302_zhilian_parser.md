# 302 Zhilian Parser

最后更新：2026-07-03

## 功能目标

把智联招聘接口响应解析为统一 `ParsedRecord`，再交给 Merge 层生成或更新 Job。

## 当前状态

已实现第一版。

## 当前能力

- 通过 URL 识别职位列表和职位详情接口。
- 详情接口基于真实响应做字段映射。
- 列表接口实现第一版启发式数组扫描，优先寻找带 `positionNumber / number` 和 `positionName / name` 的对象数组。

## 已确认详情字段

- `positionNumber / number`
- `positionName / name`
- `companyName`
- `companyNumber`
- `companySize`
- `industryNameLevel`
- `salary60`
- `positionWorkCity / workCity`
- `positionCityDistrict / cityDistrict`
- `education`
- `positionWorkingExp / workingExp`
- `workType / emplType`
- `jobTypeLevelName`
- `recruitNumber`
- `latitude`
- `longitude`
- `skillLabel`
- `jobDescPC / jobDesc`
- `welfareLabel`
- `positionPublishTime / publishTime`
- `positionUrl`

## 文件位置

- [parser.ts](/Users/jago/Documents/docker/project/Employee/src/adapters/zhilian/parser.ts)
- [index.ts](/Users/jago/Documents/docker/project/Employee/src/adapters/zhilian/index.ts)
- [fixture](/Users/jago/Documents/docker/project/Employee/tests/fixtures/zhilian-position-detail.json)
- [parser test](/Users/jago/Documents/docker/project/Employee/tests/unit/zhilian-parser.test.ts)

## 当前限制

- 列表接口暂时没有真实样本落库到测试夹具，所以 summary 映射仍保持保守。
- 等你在真实页面里跑一轮后，我们可以把列表响应样本抽出来，把 parser 继续收紧。
