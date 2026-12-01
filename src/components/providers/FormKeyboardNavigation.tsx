'use client'

import { useEffect } from 'react'

const NEXT_FIELD_INPUT_TYPES = new Set([
  'text',
  'email',
  'password',
  'search',
  'tel',
  'url',
  'number',
  'date',
  'datetime-local',
  'time',
  'month',
  'week',
])

const NAVIGABLE_FIELD_SELECTOR = [
  'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="file"]):not([type="image"]):not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button[role="combobox"]:not([disabled])',
].join(', ')

const SUBMIT_BUTTON_SELECTOR =
  'button[type="submit"], button:not([type]), input[type="submit"]'

function isElementVisible(el: HTMLElement): boolean {
  if (el.getClientRects().length === 0) return false
  const style = window.getComputedStyle(el)
  return style.visibility !== 'hidden' && style.display !== 'none'
}

/**
 * Global form keyboard navigation handler:
 * - Enter inside standard form inputs/selects moves focus to the next field (preserving Shift+Enter / textarea newlines).
 * - Ctrl+Enter (or Cmd+Enter) inside any form control submits the enclosing form.
 */
export function FormKeyboardNavigation() {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented) return

      const target = e.target as HTMLElement | null
      if (!target) return

      const form = target.closest('form')
      if (!form) return

      // Allow Ctrl+Enter or Cmd+Enter from any form control to submit immediately
      if (e.ctrlKey || e.metaKey) {
        if (
          target.closest(
            '[role="listbox"], [role="menu"], [data-radix-popper-content-wrapper]'
          )
        ) {
          return
        }

        const submitControls = Array.from(
          form.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
            SUBMIT_BUTTON_SELECTOR
          )
        ).filter((btn) => isElementVisible(btn))

        if (
          submitControls.length > 0 &&
          submitControls.every((btn) => btn.disabled)
        ) {
          e.preventDefault()
          return
        }

        e.preventDefault()
        const enabledSubmit = submitControls.find((btn) => !btn.disabled)
        if (enabledSubmit) {
          form.requestSubmit(enabledSubmit)
        } else {
          form.requestSubmit()
        }
        return
      }

      // Plain Enter only: ignore modified Enter (Shift/Alt), textareas, buttons, links, or open popovers/listboxes
      if (e.shiftKey || e.altKey) return
      if (
        target.getAttribute('aria-expanded') === 'true' ||
        target.closest(
          '[role="listbox"], [role="menu"], [data-radix-popper-content-wrapper]'
        )
      ) {
        return
      }

      const isInput = target instanceof HTMLInputElement
      const isSelect = target instanceof HTMLSelectElement

      if (isInput) {
        const inputType = (target.type || 'text').toLowerCase()
        if (!NEXT_FIELD_INPUT_TYPES.has(inputType)) return
      } else if (!isSelect) {
        return
      }

      e.preventDefault()

      const fields = Array.from(
        form.querySelectorAll<HTMLElement>(NAVIGABLE_FIELD_SELECTOR)
      ).filter((el) => {
        if (el.tabIndex === -1) return false
        if (
          (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) &&
          el.readOnly
        ) {
          return false
        }
        return isElementVisible(el)
      })

      const currentIdx = fields.indexOf(target)
      if (currentIdx >= 0 && currentIdx < fields.length - 1) {
        fields[currentIdx + 1].focus()
        return
      }

      // On the last field, move focus to the enabled submit control rather than submitting early
      const submitControl = Array.from(
        form.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
          SUBMIT_BUTTON_SELECTOR
        )
      ).find((btn) => !btn.disabled && isElementVisible(btn))

      submitControl?.focus()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return null
}
