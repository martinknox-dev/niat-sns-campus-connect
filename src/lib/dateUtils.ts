/**
 * Utility functions for 12-hour clean timestamp formatting without timezone suffixes.
 */

export function formatTime12h(date?: Date | string | null): string {
  if (!date) return 'N/A'
  const d = typeof date === 'string' ? new Date(date) : date
  let hours = d.getHours()
  const minutes = d.getMinutes().toString().padStart(2, '0')
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12
  hours = hours ? hours : 12 // the hour '0' should be '12'
  const hoursStr = hours.toString().padStart(2, '0')
  return `${hoursStr}:${minutes} ${ampm}`
}

export function formatDateWithTime(date?: Date | string | null): string {
  if (!date) return 'N/A'
  const d = typeof date === 'string' ? new Date(date) : date
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const month = months[d.getMonth()]
  const day = d.getDate().toString().padStart(2, '0')
  const year = d.getFullYear()
  const time = formatTime12h(d)
  return `${month} ${day}, ${year} • ${time}`
}

export function formatRelativeTime(date?: Date | string | null): string {
  if (!date) return 'Recently'
  const d = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMins = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMins / 60)
  const diffDays = Math.floor(diffHours / 24)

  if (diffMins < 2) return 'Just now'
  if (diffMins < 60) return `${diffMins} mins ago`
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays} days ago`

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[d.getMonth()]} ${d.getDate()}`
}

export function computeUrgencyText(deadline: Date | string): string {
  const d = typeof deadline === 'string' ? new Date(deadline) : deadline
  const now = new Date()
  const diffMs = d.getTime() - now.getTime()

  if (diffMs <= 0) return 'Closed'
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffHours / 24)

  if (diffHours < 1) return 'Closes soon'
  if (diffHours < 24) return `Closes in ${diffHours} hour${diffHours > 1 ? 's' : ''}`
  if (diffDays === 1) return 'Closes tomorrow'
  return `${diffDays} days left`
}

export function formatDeadlineText(deadline: Date | string): string {
  const d = typeof deadline === 'string' ? new Date(deadline) : deadline
  const now = new Date()
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()

  const timeStr = formatTime12h(d)
  if (isToday) {
    return `Today • ${timeStr}`
  }

  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const isTomorrow =
    d.getDate() === tomorrow.getDate() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getFullYear() === tomorrow.getFullYear()

  if (isTomorrow) {
    return `Tomorrow • ${timeStr}`
  }

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} • ${timeStr}`
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

export function formatEventDateTime(
  startIso: string,
  endIso?: string | null,
  hasEnd: boolean = true
): string {
  if (!startIso) return ''
  const s = new Date(startIso)
  if (isNaN(s.getTime())) return startIso
  const month = MONTH_NAMES[s.getMonth()]
  const day = s.getDate()
  let shours = s.getHours()
  const sminutes = String(s.getMinutes()).padStart(2, '0')
  const sampm = shours >= 12 ? 'PM' : 'AM'
  shours = shours % 12 || 12
  const startStr = `${month} ${day}, ${String(shours).padStart(2, '0')}:${sminutes} ${sampm}`

  if (hasEnd && endIso) {
    const e = new Date(endIso)
    if (!isNaN(e.getTime())) {
      let ehours = e.getHours()
      const eminutes = String(e.getMinutes()).padStart(2, '0')
      const eampm = ehours >= 12 ? 'PM' : 'AM'
      ehours = ehours % 12 || 12

      if (
        s.getFullYear() === e.getFullYear() &&
        s.getMonth() === e.getMonth() &&
        s.getDate() === e.getDate()
      ) {
        return `${startStr} – ${String(ehours).padStart(2, '0')}:${eminutes} ${eampm}`
      } else {
        const emonth = MONTH_NAMES[e.getMonth()]
        const eday = e.getDate()
        return `${startStr} – ${emonth} ${eday}, ${String(ehours).padStart(2, '0')}:${eminutes} ${eampm}`
      }
    }
  }
  return startStr
}

export function formatTimeWithSeconds(date?: Date | string | null): string {
  const target = date ?? new Date()
  const d = typeof target === 'string' ? new Date(target) : target
  if (Number.isNaN(d.getTime())) return 'N/A'
  let hours = d.getHours()
  const minutes = d.getMinutes().toString().padStart(2, '0')
  const seconds = d.getSeconds().toString().padStart(2, '0')
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  return `${hours.toString().padStart(2, '0')}:${minutes}:${seconds} ${ampm}`
}

export function toDateTimeLocalInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`
}

export function parseDateToPicker(dateText?: string | null): string {
  if (!dateText) return ''
  const clean = dateText.replace('•', '')
  const parsed = Date.parse(clean)
  if (!isNaN(parsed)) {
    const d = new Date(parsed)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  return ''
}

export function formatPickerToDeadline(pickerVal: string): string {
  if (!pickerVal) return ''
  const d = new Date(pickerVal)
  if (isNaN(d.getTime())) return pickerVal
  const month = MONTH_NAMES[d.getMonth()]
  const day = d.getDate()
  const year = d.getFullYear()
  let hours = d.getHours()
  const minutes = String(d.getMinutes()).padStart(2, '0')
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  const hoursStr = String(hours).padStart(2, '0')
  return `${month} ${day}, ${year} • ${hoursStr}:${minutes} ${ampm}`
}

export function parseToDateInput(val?: string | null): string {
  if (!val) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val
  const d = new Date(val)
  if (!isNaN(d.getTime())) {
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }
  return ''
}

export function formatDeadlineDisplay(deadlineStr?: string | null): string {
  if (!deadlineStr) return 'Rolling Basis'
  const d = new Date(deadlineStr)
  if (isNaN(d.getTime())) return deadlineStr
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/**
 * Determines whether a campus event has ended.
 * If an event has no end time provided, it is systematically considered ended 7 hours after its start time.
 * Note: This systematic 7-hour duration is purely operational and MUST NOT be shown as an explicit end time in the UI.
 */
export function isEventEnded(event: {
  startTime?: string | null
  endTime?: string | null
  hasEndTime?: boolean | null
  time?: string | null
}): boolean {
  const now = Date.now()

  // 1. Explicit end time provided
  if (event.hasEndTime && event.endTime) {
    const endMs = new Date(event.endTime).getTime()
    if (!isNaN(endMs)) {
      return endMs <= now
    }
  }

  // 2. No end time provided: systematically consider ended 7 hours after start
  const startIso = event.startTime || event.time
  if (startIso) {
    const startMs = new Date(startIso).getTime()
    if (!isNaN(startMs)) {
      const SEVEN_HOURS_MS = 7 * 60 * 60 * 1000
      return now >= startMs + SEVEN_HOURS_MS
    }
  }

  return false
}


