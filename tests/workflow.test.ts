import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Step {
  uses?: string
  run?: string
  with?: Record<string, string>
  id?: string
}
interface Job {
  needs?: string | string[]
  steps: Step[]
}
interface Workflow {
  on: { push?: { branches?: string[] }; workflow_dispatch?: unknown }
  permissions: Record<string, string>
  jobs: Record<string, Job>
}

const workflow = parse(
  readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8'),
) as Workflow

const runs = (job: Job) => job.steps.map((s) => s.run).filter((r): r is string => Boolean(r))

// Feature: Application web statique publiée sur GitHub Pages (REQ-WEB-001)
//   Rule: le workflow ne publie que si lint, tests et construction réussissent
describe('REQ-WEB-001 : workflow de déploiement', () => {
  // Scenario: Publication sur la branche main
  it('se déclenche sur main et à la demande', () => {
    expect(workflow.on.push?.branches).toEqual(['main'])
    expect('workflow_dispatch' in workflow.on).toBe(true)
  })

  it('demande uniquement les permissions nécessaires à Pages', () => {
    expect(workflow.permissions).toEqual({ contents: 'read', pages: 'write', 'id-token': 'write' })
  })

  it('lance lint, tests puis construction, dans cet ordre', () => {
    const commands = runs(workflow.jobs.build)
    const order = ['npm ci', 'npm run lint', 'npm test', 'npm run build'].map((c) =>
      commands.findIndex((r) => r.startsWith(c)),
    )
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('prend la version de Node dans .nvmrc', () => {
    const setup = workflow.jobs.build.steps.find((s) => s.uses?.startsWith('actions/setup-node'))
    expect(setup?.with?.['node-version-file']).toBe('.nvmrc')
  })

  it('passe le nom réel du dépôt à la construction (BASE_PATH)', () => {
    const build = workflow.jobs.build.steps.find((s) => s.run?.startsWith('npm run build')) as Step & {
      env?: Record<string, string>
    }
    expect(build.env?.BASE_PATH).toBe('/${{ github.event.repository.name }}/')
  })

  // Scenario: Échec d'une étape → pas de déploiement
  it('ne déploie qu’après la construction', () => {
    const needs = workflow.jobs.deploy.needs
    expect([needs].flat()).toContain('build')
    expect(workflow.jobs.deploy.steps.some((s) => s.uses?.startsWith('actions/deploy-pages'))).toBe(true)
  })

  it('publie le dossier dist', () => {
    const upload = workflow.jobs.build.steps.find((s) => s.uses?.startsWith('actions/upload-pages-artifact'))
    expect(upload?.with?.path).toBe('dist')
  })
})
