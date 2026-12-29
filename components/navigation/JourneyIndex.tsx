'use client'

import { useRef } from 'react'
import Link from 'next/link'
import type { journeyIndex } from '@/lib/db/journey'

type Rows = ReturnType<typeof journeyIndex>

export function JourneyIndex({ trips }: { trips: Rows }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const personal = trips.filter(t => t.files)
  const other = trips.filter(t => !t.files)
  function entry(t: Rows[number]) {
    return (
      <Link key={t.slug} href={'/trip/' + t.slug} prefetch={false}
        className="journey-row" onClick={() => dialog.current?.close()}>
        {t.cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img loading="lazy" src={t.cover} alt="" width="80" height="60" />
        )}
        <span>
          <strong>{t.title}</strong>
          <small>{t.date.slice(0, 7).replace('-', ' · ')}{t.files ? '  /  ' + t.files + ' 项' : t.samples ? '  /  示例' : '  /  暂无影像'}</small>
        </span>
        <span className="journey-arrow" aria-hidden="true">→</span>
      </Link>
    )
  }

  return (
    <>
      <button type="button" className="journey-trigger" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true">
          <rect x="2" y="4" width="16" height="12" rx="2" />
          <path d="m2 14 5-5 5 5 3-3 3 3" /><circle cx="13" cy="8" r="1" />
        </svg>
        浏览行程
      </button>
      <dialog ref={dialog} className="journey-directory" aria-labelledby="journey-title"
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close() }}>
        <div lang="zh-CN">
          <div className="journey-head">
            <h2 id="journey-title">旅行相册</h2>
            <button type="button" aria-label="关闭" onClick={() => dialog.current?.close()}>×</button>
          </div>
          {personal.map(entry)}
          {!!other.length && (
            <details>
              <summary>其他行程 · {other.length}</summary>
              {other.map(entry)}
            </details>
          )}
        </div>
      </dialog>
    </>
  )
}
