import { parseArgs } from 'node:util'
import { scoped, status, write } from './src/relay-client.mjs'

const commands = {
  build: 'record_build',
  task: 'create_task',
  'task-update': 'update_task',
  note: 'add_note',
}
const help = [
  'BuildRelay --cli <command> --project <UUID> [options]',
  'projects     Show the selected shared project (can infer from cwd)',
  'status       [--platform Android|iOS] [--limit 1..50]',
  'build        --platform Android|iOS --version VERSION --number N --status success|building|failed [--branch NAME] [--log TEXT]',
  'task         --platform Android|iOS|Chung --title TEXT [--details TEXT] [--status todo|doing|done]',
  'task-update  --id TASK_UUID --revision N --status todo|doing|done',
  'note         --platform Android|iOS|Chung --title TEXT [--details TEXT]',
  'Keep BuildRelay open. Enable AI writes in the selected project. Output is JSON.',
].join('\n')

export async function run(snapshot, argv) {
  const [cmd, ...args] = argv
  if (!cmd || cmd === '--help' || cmd === 'help') return help
  const flags = [
    'project',
    'platform',
    'limit',
    'version',
    'number',
    'branch',
    'log',
    'status',
    'title',
    'details',
    'id',
    'revision',
  ]
  const {
    values: { project, ...rest },
  } = parseArgs({
    args,
    options: Object.fromEntries(flags.map((k) => [k, { type: 'string' }])),
  })
  if (!project && cmd !== 'projects') throw Error('Provide --project UUID')
  if (!['status', 'projects'].includes(cmd) && !Object.hasOwn(commands, cmd))
    throw Error(help)
  if (Object.hasOwn(commands, cmd)) {
    const input = { projectId: project }
    for (const [k, v] of Object.entries(rest)) {
      const field = { number: 'buildNumber', id: 'taskId' }[k] || k
      input[field] = k === 'revision' ? Number(v) : v
    }
    return write(snapshot, project, commands[cmd], input)
  }
  const { source, syncedAt, id, items, grant } = scoped(snapshot, project)
  if (
    Object.keys(rest).some(
      (k) => cmd === 'projects' || !['limit', 'platform'].includes(k),
    )
  )
    throw Error(help)
  const limit = Number(rest.limit ?? 10)
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    (rest.platform !== undefined && !['Android', 'iOS'].includes(rest.platform))
  )
    throw Error(help)
  return {
    source,
    syncedAt,
    writable: !!grant,
    result:
      cmd === 'projects'
        ? items.filter((i) => i.type === 'project')
        : status(items, id, { projectId: id, platform: rest.platform, limit }),
  }
}
