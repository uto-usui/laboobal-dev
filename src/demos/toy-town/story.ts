import script from './assets/kawazoe-v3.json' with { type: 'json' }

export type Line = { who: string | null; text: string; if?: string }
type Choice = { id: string; label: string; lines: Line[] }
export type Scene = {
  id: string
  place: string
  when: string
  cast: string[]
  lines: Line[]
  choice?: Choice[]
  item?: { name: string; quantity: number; from: string }
  /** 途中から来る人と、歩いて出て来るページ。書かなければ地の文から決める。 */
  enter?: Record<string, number>
  /** 前の場面と同じ日の続きか。書かなければ when の日付から決める。 */
  sameDay?: boolean
  exit?: string[]
  ticket?: number
  flower?: { give: number; return: number }
}

const scenes: Scene[] = script

export class Story {
  readonly scenes = scenes
  readonly history: Scene[] = []
  private choice?: Choice

  get next(): Scene | undefined {
    return scenes[this.history.length]
  }

  get count() {
    return scenes.length
  }

  get item() {
    return this.history.at(-1)?.item
  }

  // 選んだ直後に閉じても、次は選んだ続きまで同じ順に聞く。
  read(scene: Scene) {
    const lines = scene.lines.filter((l) => !l.if || l.if === this.choice?.id)
    if (scene.choice && this.choice) lines.push(...this.choice.lines)
    return lines
  }

  options(scene: Scene) {
    if (!this.choice && scene === this.next) return scene.choice
  }

  choose(scene: Scene, choice: Choice) {
    if (this.options(scene)?.includes(choice)) this.choice = choice
  }

  complete(scene: Scene) {
    if (scene !== this.next || this.options(scene)) return
    this.history.push(scene)
    return scene.item
  }
}
