export type ScheduleMember = {
  id: number
  displayName: string
  totalCount: number
}

export type ScheduleDay = {
  index: number
  label: string
}

export type SchedulePeriod = {
  index: number
  label: string
  startTime: string
  endTime: string
}

export type AvailabilitySlot = {
  userId: number
  dayIndex: number
  periodIndex: number
  preference: number
}

export type ScheduleConstraints = {
  maxPerDay?: number
  maxPerWeek?: number
}

export type GeneratedSlot = {
  dayIndex: number
  periodIndex: number
  userId: number | null
}

function getAvailabilityKey(userId: number, dayIndex: number, periodIndex: number) {
  return `${userId}:${dayIndex}:${periodIndex}`
}

export function generateBalancedSchedule(input: {
  members: ScheduleMember[]
  days: ScheduleDay[]
  periods: SchedulePeriod[]
  availability: AvailabilitySlot[]
  constraints: ScheduleConstraints
}) {
  const availabilityMap = new Map<string, number>()
  const weekCounts = new Map<number, number>()
  const dayCounts = new Map<string, number>()
  const maxPerDay = input.constraints.maxPerDay ?? 2
  const maxPerWeek = input.constraints.maxPerWeek ?? 10

  for (const slot of input.availability) {
    availabilityMap.set(getAvailabilityKey(slot.userId, slot.dayIndex, slot.periodIndex), slot.preference)
  }

  for (const member of input.members) {
    weekCounts.set(member.id, 0)
  }

  const slots = input.days.flatMap((day) => (
    input.periods.map((period) => ({
      dayIndex: day.index,
      periodIndex: period.index,
      availableCount: input.members.filter((member) => {
        const preference = availabilityMap.get(getAvailabilityKey(member.id, day.index, period.index)) ?? 3
        return preference >= 2
      }).length,
    }))
  ))

  slots.sort((left, right) => left.availableCount - right.availableCount)

  const generated: GeneratedSlot[] = []

  for (const slot of slots) {
    const candidates = input.members
      .map((member) => {
        const preference = availabilityMap.get(getAvailabilityKey(member.id, slot.dayIndex, slot.periodIndex)) ?? 3
        const weekCount = weekCounts.get(member.id) ?? 0
        const dayCount = dayCounts.get(`${member.id}:${slot.dayIndex}`) ?? 0

        return {
          member,
          preference,
          weekCount,
          dayCount,
          score: member.totalCount + weekCount - (preference - 2) * 0.5,
        }
      })
      .filter((candidate) => (
        candidate.preference >= 2
        && candidate.weekCount < maxPerWeek
        && candidate.dayCount < maxPerDay
      ))
      .sort((left, right) => left.score - right.score || left.member.id - right.member.id)

    const chosen = candidates[0]?.member ?? null

    generated.push({
      dayIndex: slot.dayIndex,
      periodIndex: slot.periodIndex,
      userId: chosen?.id ?? null,
    })

    if (chosen) {
      weekCounts.set(chosen.id, (weekCounts.get(chosen.id) ?? 0) + 1)
      dayCounts.set(`${chosen.id}:${slot.dayIndex}`, (dayCounts.get(`${chosen.id}:${slot.dayIndex}`) ?? 0) + 1)
    }
  }

  return generated.sort((left, right) => left.dayIndex - right.dayIndex || left.periodIndex - right.periodIndex)
}
