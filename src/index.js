// dsh-az — Azure CLI integration for DeepSeek Harness.
//
// Exposes the `az` CLI to the dsh agent: account/context inspection, resource
// queries (JSON output), and gated write operations (group create, resource
// deploy). All read commands use --output json so the model gets structured
// data. Writes must be confirmed by the user.

import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'az'

export const inject = ['tools', 'shell']

export const Config = Schema.object({
  azPath: Schema.string()
    .default('az')
    .description('Path to the az CLI (default: az on PATH)'),
  subscription: Schema.string()
    .description('Default subscription id or name'),
  timeoutMs: Schema.number()
    .default(120_000)
    .description('Per-call timeout in ms'),
})

function buildCommand(config, args, extra = []) {
  const parts = [config.azPath || 'az']
  if (args.subscription || config.subscription) {
    parts.push('--subscription', args.subscription || config.subscription)
  }
  parts.push(...extra)
  return parts.join(' ')
}

function renderOutput(_args, value) {
  return [{ type: 'text', text: value }]
}

export function apply(ctx, config = {}) {
  const shell = ctx.shell

  const tools = [
    {
      name: 'az_status',
      description:
        'Show the Azure CLI version and current login/subscription state. Read-only.',
      parameters: {
        subscription: { type: 'string', description: 'Subscription id' },
      },
      build: (a) => buildCommand(config, a, ['account', 'show', '--output', 'json']),
    },
    {
      name: 'az_subscriptions',
      description:
        'List all accessible Azure subscriptions (id, name, state). Read-only.',
      parameters: {},
      build: () => `${config.azPath || 'az'} account list --output json`,
    },
    {
      name: 'az_resource_query',
      description:
        'Query Azure resources by type or name across the subscription. Uses az resource list with JSON output. Read-only.',
      parameters: {
        resourceType: { type: 'string', description: 'Resource type filter, e.g. Microsoft.Compute/virtualMachines' },
        name: { type: 'string', description: 'Resource name substring filter' },
        resourceGroup: { type: 'string', description: 'Limit to this resource group' },
        subscription: { type: 'string', description: 'Subscription id' },
        location: { type: 'string', description: 'Limit to this location' },
      },
      build: (a) => {
        const extra = ['resource', 'list', '--output', 'json']
        if (a.resourceType) extra.push('--resource-type', a.resourceType)
        if (a.name) extra.push('--name', a.name)
        if (a.resourceGroup) extra.push('--resource-group', a.resourceGroup)
        if (a.location) extra.push('--location', a.location)
        return buildCommand(config, a, extra)
      },
    },
    {
      name: 'az_show',
      description:
        'Show details of one Azure resource (az resource show, JSON output). Read-only.',
      parameters: {
        id: { type: 'string', description: 'Full resource id, e.g. /subscriptions/.../resourceGroups/...' },
        resourceGroup: { type: 'string', description: 'Resource group (alternative to id)' },
        resourceType: { type: 'string', description: 'Resource type' },
        name: { type: 'string', description: 'Resource name' },
        subscription: { type: 'string', description: 'Subscription id' },
      },
      build: (a) => {
        const extra = ['resource', 'show', '--output', 'json']
        if (a.id) extra.push('--ids', a.id)
        if (a.resourceGroup && a.resourceType && a.name) {
          extra.push('--resource-group', a.resourceGroup, '--resource-type', a.resourceType, '--name', a.name)
        }
        return buildCommand(config, a, extra)
      },
    },
    {
      name: 'az_group_create',
      description:
        'Create an Azure resource group. This CREATES cloud resources — confirm with the user first.',
      parameters: {
        name: { type: 'string', description: 'Resource group name', required: true },
        location: { type: 'string', description: 'Location, e.g. eastasia', required: true },
        subscription: { type: 'string', description: 'Subscription id' },
      },
      build: (a) => buildCommand(config, a, ['group', 'create', '--name', a.name, '--location', a.location, '--output', 'json']),
    },
    {
      name: 'az_deploy',
      description:
        'Deploy an ARM/Bicep template (az deployment group create). This CHANGES cloud resources — confirm with the user first.',
      parameters: {
        resourceGroup: { type: 'string', description: 'Target resource group', required: true },
        templateFile: { type: 'string', description: 'Path to the template file (.json/.bicep)', required: true },
        parametersFile: { type: 'string', description: 'Path to the parameters file' },
        name: { type: 'string', description: 'Deployment name' },
        subscription: { type: 'string', description: 'Subscription id' },
      },
      build: (a) => {
        const extra = ['deployment', 'group', 'create', '--resource-group', a.resourceGroup]
        if (a.name) extra.push('--name', a.name)
        if (a.templateFile.toLowerCase().endsWith('.bicep')) {
          extra.push('--template-file', a.templateFile)
        } else {
          extra.push('--template-file', a.templateFile)
        }
        if (a.parametersFile) extra.push('--parameters', a.parametersFile)
        extra.push('--output', 'json')
        return buildCommand(config, a, extra)
      },
    },
    {
      name: 'az_activity_log',
      description:
        'Query the Azure activity log for a resource group or subscription (recent operations). Read-only.',
      parameters: {
        resourceGroup: { type: 'string', description: 'Resource group to filter' },
        maxEvents: { type: 'number', description: 'Max events (default 20)' },
        subscription: { type: 'string', description: 'Subscription id' },
      },
      build: (a) => {
        const extra = ['monitor', 'activity-log', 'list', '--output', 'json']
        if (a.resourceGroup) extra.push('--resource-group', a.resourceGroup)
        if (a.maxEvents) extra.push('--max-events', String(a.maxEvents))
        return buildCommand(config, a, extra)
      },
    },
  ]

  for (const t of tools) {
    ctx.tools.register(
      defineTool({
        name: t.name,
        description: t.description,
        parameters: t.parameters,
        output: { schema: { type: 'string' }, render: renderOutput },
        async execute(args, exec) {
          const command = t.build(args || {})
          try {
            const result = await shell.run({
              command,
              timeoutMs: config.timeoutMs,
              signal: exec?.signal,
            })
            const status = result?.exitCode ?? 'signal'
            const stdout = typeof result?.stdout === 'string' ? result.stdout : ''
            const stderr = typeof result?.stderr === 'string' ? result.stderr : ''
            const tail = [stdout, stderr].filter(Boolean).join('\n').trim()
            return [`[az ${t.name}] exit=${status}`, tail ? tail.slice(0, 60_000) : '(no output)'].join('\n')
          } catch (err) {
            return `[az ${t.name}] command failed: ${err?.message || String(err)}`
          }
        },
      }),
    )
  }

  ctx.logger?.info?.('[dsh-az] registered 7 az tools (status/subscriptions/resource-query/show/group-create/deploy/activity-log)')
}
