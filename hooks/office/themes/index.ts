import type { EngineInterface } from 'claude-code'
import { greenhouse, greenhouseArt } from './greenhouse'
import { christmas } from './christmas'
import type { OfficeTheme } from './greenhouse'

const builtins = [greenhouse, christmas]
export let themes: readonly OfficeTheme[] = builtins
export const defaultTheme = greenhouse

export const findTheme = (name: string): OfficeTheme | undefined => {
  const key = name.trim().toLowerCase()
  return themes.find(theme => theme.id === key || theme.name === key)
}

export const themeFor = (id?: string): OfficeTheme =>
  id === undefined ? defaultTheme : findTheme(id) ?? defaultTheme

export const themeList = (selected: OfficeTheme): string =>
  themes.map(theme => `${theme.name} (${theme.id})${theme === selected ? ' [현재]' : ''} — ${theme.description}`).join('\n') +
  '\n/office-theme <이름 또는 ID>'

// Declarative themes ship alongside the plugin code. Never take a filename
// or SVG from the user preference, which selects an already registered id.
function decoration(source: string): OfficeTheme {
  const data = JSON.parse(source)
  const { id, name, description, room = '', defs = '', css = '', nightLights = '' } = data
  if (![id, name, description, room, defs, css, nightLights].every(s => typeof s === 'string') ||
      !/^[a-z][a-z0-9-]*$/.test(id) || !name.trim() || name.trim() !== name || !description.trim() ||
      findTheme(id) || findTheme(name)) throw new Error('Invalid or duplicate theme')
  return {
    id, name, description, ...greenhouseArt({ floor: room, defs }),
    css: () => css, nightLights: greenhouse.nightLights + nightLights,
  }
}

export async function loadThemes($: EngineInterface): Promise<void> {
  themes = builtins
  const directory = `${$.plugin.root}/hooks/office/themes`
  try {
    const files = (await $.fs.list(directory))
      .filter(file => file.kind === 'file' && !file.isLink && /^[\w-]+\.theme\.json$/.test(file.name))
      .map(file => file.name).sort()
    for (const file of files) {
      try {
        const theme = decoration(await $.fs.read(`${directory}/${file}`))
        themes = [...themes, theme]
      } catch {
        $.ui.log(`pixel-office-codex: 테마를 불러오지 못함 (${file})`)
      }
    }
  } catch {
    $.ui.log('pixel-office-codex: 테마 폴더를 읽지 못해 내장 테마만 사용함')
  }
}
