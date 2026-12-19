import { useEffect, useState } from 'react'
import { hasEnglishPrompts, loadPromptOptions, onPromptOptions, sceneLabel, shotPrompt, updatePromptOptions, type PromptOptions } from './prompts'
import type { Scene, ShotList } from './types'

export function usePromptOptions(): [PromptOptions, (o: PromptOptions) => void] {
  const [o, setO] = useState(loadPromptOptions)
  useEffect(() => onPromptOptions(() => setO(loadPromptOptions())), [])
  return [o, updatePromptOptions]
}

function CopyButton({ text, label = '복사' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className="copy"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setDone(true)
        setTimeout(() => setDone(false), 1500)
      }}
    >
      {done ? '복사됨 ✓' : label}
    </button>
  )
}

/** 씬 하나의 샷들을 AI 영상 툴용 영어 프롬프트로 보여준다 */
export function PromptList({ list, scene }: { list: ShotList; scene: Scene }) {
  const [o, setO] = usePromptOptions()
  const prompts = list.shots.map((s) => ({ shot: s, text: shotPrompt(s, scene, o) }))
  const all = prompts.map((p) => `[${sceneLabel(scene)} · shot ${p.shot.shot}]\n${p.text}`).join('\n\n')
  return (
    <div className="prompts">
      <p className="muted small">
        Higgsfield, Veo, Kling, Runway 같은 AI 영상 툴에 샷 하나씩 붙여넣는 영어 프롬프트예요. 카메라 값은 샷리스트에서, 장면 묘사는 샷리스트를 만들 때 함께 받아요.
        {!hasEnglishPrompts(list) && ' 이 샷리스트는 예전에 만들어서 영어 묘사가 없어요. 샷리스트를 다시 만들면 생겨요.'}
      </p>
      <div className="prompt-opts">
        <label className="grow">
          <span>공통 스타일</span>
          <input
            value={o.style}
            onChange={(e) => setO({ ...o, style: e.target.value })}
            placeholder="예: 35mm film grain, teal and amber palette, shallow depth of field"
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={o.tagCharacters} onChange={(e) => setO({ ...o, tagCharacters: e.target.checked })} />
          <span>인물을 @태그로 (Higgsfield 인물 태그)</span>
        </label>
      </div>
      {scene.characters.length > 0 && (
        <div className="prompt-looks">
          {scene.characters.map((c) => (
            <label key={c}>
              <span>{c} 외형</span>
              <input
                value={o.looks[c] ?? ''}
                onChange={(e) => setO({ ...o, looks: { ...o.looks, [c]: e.target.value } })}
                placeholder="예: woman in her 30s, short black hair, denim jacket"
              />
            </label>
          ))}
        </div>
      )}
      <div className="prompt-all">
        <CopyButton text={all} label="이 씬 전체 복사" />
      </div>
      {prompts.map(({ shot, text }) => (
        <div key={shot.shot} className="prompt-row">
          <div className="prompt-no">#{shot.shot}<span className="muted small">{shot.size} · {shot.seconds}초</span></div>
          <p className="prompt-text">{text}</p>
          <CopyButton text={text} />
        </div>
      ))}
    </div>
  )
}
