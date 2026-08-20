---
name: az
description: "Use when the user wants to manage Azure resources: 'what VMs do I have', 'show this resource', 'list subscriptions', 'create a resource group', 'deploy this template', 'check activity log'. Drives the az CLI through the az_* tools."
---

# az：Azure 云资源管理

通过 Azure CLI 管理 Azure 资源。本技能通过 dsh-az 插件的 7 个 `az_*` 工具驱动。所有查询用 `--output json`，模型直接读结构化数据。

## 工具速查

| 工具 | 行为 | 安全 |
|---|---|---|
| `az_status` | 登录状态/订阅 | 🔵 只读 |
| `az_subscriptions` | 列出订阅 | 🔵 只读 |
| `az_resource_query` | 按类型/名称/组查询资源 | 🔵 只读 |
| `az_show` | 单个资源详情 | 🔵 只读 |
| `az_activity_log` | 活动日志（最近操作） | 🔵 只读 |
| `az_group_create` | 创建资源组（**创建云资源，确认**） | 🔴 确认 |
| `az_deploy` | 部署 ARM/Bicep 模板（**改云资源，确认**） | 🔴 确认 |

## 常用流程

```text
# 1. 看状态
az_status
az_subscriptions

# 2. 查询（只读）
az_resource_query resourceType=Microsoft.Compute/virtualMachines
az_show id=/subscriptions/<sub>/resourceGroups/<rg>/providers/Microsoft.Compute/virtualMachines/<vm>

# 3. 部署（确认后）
az_group_create name=my-rg location=eastasia
az_deploy resourceGroup=my-rg templateFile=./main.bicep
```

## 注意事项

- **az 需要先登录**（`az login`）——未登录时 `az_status` 报错，提示用户登录。
- **创建/部署是红线**：产生真实云资源与费用，执行前必须确认。
- 多订阅环境用 `subscription` 参数指定，避免在错误订阅操作。
- Bicep 与 ARM JSON 模板都支持（`--template-file` 自动识别）。
