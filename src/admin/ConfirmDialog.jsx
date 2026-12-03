import { useEffect, useRef } from 'react'

// In-page confirmation, replacing the browser's small OK/Cancel box. Uses the
// native <dialog> element, which traps focus and closes on Escape for free.
// The safe choice is focused first, so Enter never discards work by accident.
export default function ConfirmDialog({ title, children, confirmLabel, cancelLabel, tone = 'default', onConfirm, onCancel }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    const previouslyFocused = document.activeElement
    dialog?.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      previouslyFocused?.focus?.()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="admin-dialog"
      aria-labelledby="admin-dialog-title"
      aria-describedby="admin-dialog-body"
      onCancel={(event) => { event.preventDefault(); onCancel() }}
    >
      <h2 id="admin-dialog-title">{title}</h2>
      <div id="admin-dialog-body" className="admin-dialog-body">{children}</div>
      <div className="admin-dialog-actions">
        <button type="button" className="submission-secondary-btn" onClick={onCancel} autoFocus>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`submission-primary-btn${tone === 'danger' ? ' admin-btn-danger' : ''}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
