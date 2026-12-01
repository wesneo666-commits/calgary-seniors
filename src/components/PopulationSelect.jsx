import { useEffect, useMemo, useRef, useState } from 'react'
import programs from '../data/programs.json'
import { POPULATION_GROUPS, populationLabel } from '../utils/constants.js'

// Draft "Who it's for" drop-down (2026-12-01), shown at the bottom of the
// directory's filter panel so the group can see it before deciding whether
// to keep it. Not on the landing page. Works like the service type list:
// several can be ticked, each choice closes the list, "All" clears them.
// Each option shows how many listings carry that tag, so thin groups are
// easy to spot in the discussion.
export default function PopulationSelect({ value = [], onChange, labelledBy }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  const counts = useMemo(() => {
    const c = {}
    for (const p of programs) for (const t of p.intendedPopulation || []) c[t] = (c[t] || 0) + 1
    return c
  }, [])

  useEffect(() => {
    if (!open) return undefined
    function handleClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    function handleKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const isOn = (v) => value.includes(v)
  const triggerLabel = value.length === 0
    ? 'All'
    : value.length === 1
      ? populationLabel(value[0])
      : `${value.length} groups`

  function pick(v) {
    if (v === '') onChange([])
    else onChange(isOn(v) ? value.filter((x) => x !== v) : [...value, v])
    setOpen(false)
  }

  return (
    <div className="service-select-wrap" ref={wrapRef}>
      <button
        type="button"
        className="filter-select service-select-trigger"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelledBy}
      >
        <span className="service-select-current">{triggerLabel}</span>
        <span aria-hidden="true" className="service-select-caret">▾</span>
      </button>

      {open && (
        <ul className="service-select-list population-select-list" role="listbox" aria-label="Select who the service is for" aria-multiselectable="true">
          <li>
            <button
              type="button"
              className={`service-select-option service-select-all${value.length === 0 ? ' service-select-option--active' : ''}`}
              role="option"
              aria-selected={value.length === 0}
              onClick={() => pick('')}
            >
              All
            </button>
          </li>
          {POPULATION_GROUPS.map((group) => (
            <li key={group.group} className="population-select-section">
              <span className="population-select-heading" aria-hidden="true">{group.group}</span>
              <ul role="group" aria-label={group.group}>
                {group.items.map((item) => (
                  <li key={item.value}>
                    <button
                      type="button"
                      className={`service-select-option service-select-item${isOn(item.value) ? ' service-select-option--active' : ''}`}
                      role="option"
                      aria-selected={isOn(item.value)}
                      onClick={() => pick(item.value)}
                    >
                      {isOn(item.value) && <span aria-hidden="true">✓ </span>}{item.label}
                      <span className="population-select-count"> ({counts[item.value] || 0})</span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
