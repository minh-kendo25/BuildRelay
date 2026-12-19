import { parseArgs } from 'node:util'
import { agents } from './src/workflow.mjs'
import {
  checkConnection,
  report,
  waitForJobs,
  waitChat,
} from './src/relay-client.mjs'
import { scoped, status, write } from './src/relay-client.mjs'

const commands = {
  'chat-claim': 'claim_chat',
  reply: 'reply_chat',
  handoff: 'request_job',
  claim: 'claim_job',
  finish: 'finish_job',
  memory: 'add_memory',
  feature: 'report_feature',
  build: 'record_build',
  task: 'create_task',
  'task-update': 'update_task',
  note: 'add_note',
}
const help = [
  'BuildRelay --cli <command> --project <UUID> [options]',
  'projects     Show the selected shared project (can infer from cwd)',
  'ping         [--agent NAME] Confirm a live round trip to BuildRelay',
  'status       [--platform Android|iOS] [--limit 1..50] [--agent NAME]',
  'handoff      --platform Android|iOS --os win32|darwin --agent NAME --title TEXT [--details TEXT] [--role work|inspect] [--reviewer NAME --tester NAME]',
  'messages     --agent NAME --platform Android|iOS [--session UUID] [--seconds 0..45]',
  'chat-claim   --agent NAME --platform Android|iOS --id UUID --session UUID --revision N',
  'reply        same as chat-claim plus --answer TEXT. reply and finish accept --input N --output N [--usd N]',
  'inbox        --agent NAME [--platform Android|iOS] [--seconds 0..45]',
  'claim        --id JOB_UUID --revision N --agent NAME --session UUID',
  'finish       --id JOB_UUID --revision N --agent NAME --session UUID --status done|failed --result TEXT',
  'memory       --platform Android|iOS|Chung --title TEXT --details TEXT [--kind TEXT]',
  'feature      --platform Android|iOS --title TEXT --status unknown|missing|partial|complete --evidence TEXT [--id UUID --revision N]',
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
    'os',
    'agent',
    'reviewer',
    'tester',
    'role',
    'session',
    'kind',
    'evidence',
    'result',
    'seconds',
    'answer',
    'input',
    'output',
    'usd',
  ]
  const {
    values: { project, ...rest },
  } = parseArgs({
    args,
    options: Object.fromEntries(flags.map((k) => [k, { type: 'string' }])),
  })
  if (!project && cmd !== 'projects') throw Error('Provide --project UUID')
  if (cmd === 'ping' || cmd === 'status') {
    if (rest.agent !== undefined && !agents.includes(rest.agent))
      throw Error(help)
    if (cmd === 'ping') {
      if (Object.keys(rest).some((key) => key !== 'agent')) throw Error(help)
      return checkConnection(snapshot, project, project, {
        transport: 'CLI',
        agent: rest.agent || 'Terminal',
      })
    }
  }
  const client = {
    transport: 'CLI',
    agent:
      [
        'status',
        'inbox',
        'messages',
        'chat-claim',
        'reply',
        'claim',
        'finish',
      ].includes(cmd) && rest.agent
        ? rest.agent
        : 'Terminal',
  }
  if (cmd === 'inbox' || cmd === 'messages') {
    const seconds = Number(rest.seconds ?? 0)
    if (
      !agents.includes(rest.agent) ||
      !Number.isInteger(seconds) ||
      seconds < 0 ||
      seconds > 45 ||
      (rest.platform !== undefined &&
        !['Android', 'iOS'].includes(rest.platform)) ||
      Object.keys(rest).some(
        (k) =>
          !['agent', 'platform', 'seconds'].includes(k) &&
          !(cmd === 'messages' && k === 'session'),
      )
    )
      throw Error(help)
    const scope = scoped(snapshot, project)
    const result = await (cmd === 'messages' ? waitChat : waitForJobs)(
      snapshot,
      project,
      {
        ...rest,
        sessionId: rest.session,
        projectId: project,
        seconds,
      },
    )
    report(snapshot, scope, client)
    return result
  }
  if (!['status', 'projects'].includes(cmd) && !Object.hasOwn(commands, cmd))
    throw Error(help)
  if (Object.hasOwn(commands, cmd)) {
    const input = { projectId: project }
    for (const [k, v] of Object.entries(rest)) {
      if (['input', 'output', 'usd'].includes(k)) {
        ;(input.usage ??= {})[k] = v.trim() ? Number(v) : NaN
        continue
      }
      const field =
        {
          number: 'buildNumber',
          session: 'sessionId',
          id: ['chat-claim', 'reply'].includes(cmd)
            ? 'messageId'
            : cmd === 'feature'
              ? 'featureId'
              : cmd === 'task-update'
                ? 'taskId'
                : 'jobId',
        }[k] || k
      input[field] = k === 'revision' ? Number(v) : v
    }
    const scope = scoped(snapshot, project)
    const saved = await write(snapshot, project, commands[cmd], input)
    report(snapshot, scope, client)
    return saved
  }
  const scope = scoped(snapshot, project)
  const { source, syncedAt, id, items, grant } = scope
  if (
    Object.keys(rest).some(
      (k) => cmd === 'projects' || !['limit', 'platform', 'agent'].includes(k),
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
  report(snapshot, scope, client)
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
