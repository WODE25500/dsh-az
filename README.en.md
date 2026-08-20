# dsh-az

# dsh-az

**Azure CLI integration for DeepSeek Harness** — manage Azure resources
through the dsh agent: query, show, deploy and diagnose.

> Independent community project, not official. Based on
> [Azure/azure-cli](https://github.com/Azure/azure-cli) (MIT).

## Features

- 7 native tools: `az_status` / `az_subscriptions` / `az_resource_query` / `az_show` / `az_activity_log` / `az_group_create` / `az_deploy`
- All queries use `--output json` for structured results
- Bicep and ARM JSON template deployment
- Writes (group create / deploy) require confirmation

## Install

```yaml
- insert:
    - id: az
      name: './src/index.js'
      config:
        azPath: az
```

## License

MIT.
