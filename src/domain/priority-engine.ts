import { isAssessmentNecessaryForThreshold } from './grade-engine'
import {
  addCalendarDays,
  buildEdfSchedule,
  canAddWithoutBreakingDeadlines,
  compareDates,
  horizonDates,
  isWithinHorizon,
  sumCapacityInclusive,
} from './scheduling'
import type {
  PlannerTask,
  PriorityMode,
  RankedTask,
  StudyPlan,
} from './types'

function computeSlack(
  task: PlannerTask,
  today: string,
  capacityByDate: Record<string, number | undefined>,
): number | null {
  if (task.dueDate === null || task.remainingMinutes === null) return null
  if (task.dueDate < today) return null
  const supply = sumCapacityInclusive(today, task.dueDate, capacityByDate)
  if (supply === null) return null
  return supply - task.remainingMinutes
}

function gainPerHour(gain: number | null, remainingMinutes: number | null): number | null {
  if (gain === null || remainingMinutes === null) return null
  if (remainingMinutes <= 0) return null
  return gain / (remainingMinutes / 60)
}

function academicLevel(
  task: PlannerTask,
  mode: PriorityMode,
): { level: 1 | 2 | 3; reasons: string[] } {
  const reasons: string[] = []

  if (!task.gradingSupported) {
    reasons.push('Формула курса неподдерживаемая — академическая значимость неизвестна')
    if (task.isRequired || task.blockingMinScore !== null) {
      return { level: 1, reasons: [...reasons, 'Обязательный/блокирующий элемент'] }
    }
    return { level: 3, reasons }
  }

  const maxPossible = task.maxPossible
  const necessaryForPass =
    maxPossible !== null &&
    isAssessmentNecessaryForThreshold({
      maxPossible,
      maxGain: task.maxGain,
      threshold: task.passingScore,
    })

  const passAlreadyImpossible =
    maxPossible !== null && maxPossible + 1e-8 < task.passingScore

  if (passAlreadyImpossible) {
    reasons.push('Проходной результат в текущей попытке недостижим — уточните правила/пересдачу')
  }

  const level1 =
    task.isRequired ||
    task.blockingMinScore !== null ||
    (!passAlreadyImpossible && necessaryForPass)

  if (task.isRequired) reasons.push('Обязательный элемент')
  if (task.blockingMinScore !== null) {
    reasons.push(`Блокирующий минимум ${task.blockingMinScore}`)
  }
  if (necessaryForPass && maxPossible !== null) {
    reasons.push(
      `Без него максимум ${(maxPossible - task.maxGain).toFixed(1)} при пороге ${task.passingScore}`,
    )
  }

  if (level1 && !passAlreadyImpossible) {
    return { level: 1, reasons }
  }

  const necessaryForTarget =
    task.targetScore !== null &&
    maxPossible !== null &&
    isAssessmentNecessaryForThreshold({
      maxPossible,
      maxGain: task.maxGain,
      threshold: task.targetScore,
    })

  if (necessaryForTarget) {
    reasons.push('Нужно для ещё достижимой личной цели')
  }

  // at_risk signal: pass not secured by scenario — approximate via maxPossible still open
  const atRiskCourse =
    maxPossible !== null &&
    maxPossible + 1e-8 >= task.passingScore &&
    (task.maxPossible ?? 0) - task.maxGain + 1e-8 < task.passingScore * 2

  if (mode === 'reach_targets') {
    if (level1) return { level: 1, reasons }
    if (necessaryForTarget) return { level: 2, reasons }
    return { level: 3, reasons }
  }

  // default avoid_fail
  if (level1 && !passAlreadyImpossible) return { level: 1, reasons }
  if (necessaryForTarget || atRiskCourse) {
    if (atRiskCourse) reasons.push('Курс ещё не защищён по проходному сценарию')
    return { level: 2, reasons }
  }
  return { level: 3, reasons }
}

function sortRanked(a: RankedTask, b: RankedTask): number {
  if (a.level !== b.level) return a.level - b.level
  const slackA = a.slackMinutes
  const slackB = b.slackMinutes
  if (slackA !== null && slackB !== null && slackA !== slackB) return slackA - slackB
  if (slackA === null && slackB !== null) return 1
  if (slackA !== null && slackB === null) return -1

  const dueA = a.task.dueDate
  const dueB = b.task.dueDate
  if (dueA && dueB) {
    const dueCmp = compareDates(dueA, dueB)
    if (dueCmp !== 0) return dueCmp
  } else if (dueA && !dueB) return -1
  else if (!dueA && dueB) return 1

  const gainA = a.gainPerHour
  const gainB = b.gainPerHour
  if (gainA !== null && gainB !== null && gainA !== gainB) return gainB - gainA
  if (gainA !== null && gainB === null) return -1
  if (gainA === null && gainB !== null) return 1

  const maxA = a.maxGainPerHour
  const maxB = b.maxGainPerHour
  if (maxA !== null && maxB !== null && maxA !== maxB) return maxB - maxA

  return a.task.id.localeCompare(b.task.id)
}

export function buildStudyPlan(input: {
  tasks: PlannerTask[]
  today: string
  capacityByDate: Record<string, number | undefined>
  mode?: PriorityMode
}): StudyPlan {
  const mode = input.mode ?? 'avoid_fail'
  const horizonEnd = addCalendarDays(input.today, 6)
  const explanations: string[] = [
    'План строится только для выбранной группы (ограничение MVP).',
    'Дедлайн — ограничение выполнимости, а не синоним приоритета.',
  ]

  const candidates = input.tasks.filter(
    (task) => task.status === 'pending' || task.status === 'in_progress',
  )

  const rankedAll: RankedTask[] = candidates.map((task) => {
    const { level, reasons } = academicLevel(task, mode)
    const slackMinutes = computeSlack(task, input.today, input.capacityByDate)
    const gph = gainPerHour(task.potentialGain, task.remainingMinutes)
    const maxGph = gainPerHour(task.maxGain, task.remainingMinutes)
    const extra = [...reasons]
    if (task.dueDate === input.today) extra.push('Дедлайн сегодня')
    if (task.remainingMinutes === 0) extra.push('Готово к сдаче (0 мин) — без выделения времени')
    if (task.potentialGain === null && task.remainingMinutes && task.remainingMinutes > 0) {
      extra.push('Показан максимальный вклад/час, не ожидаемый')
    }
    if (
      task.remainingMinutes !== null &&
      slackMinutes !== null &&
      slackMinutes < 0
    ) {
      extra.push(
        `Нужно ${task.remainingMinutes} мин, доступно меньше на интервале до дедлайна`,
      )
    }
    return {
      task,
      level,
      slackMinutes,
      gainPerHour: gph,
      maxGainPerHour: maxGph,
      reasons: extra,
    }
  })

  const overdue: RankedTask[] = []
  const needsClarification: RankedTask[] = []
  const backlog: RankedTask[] = []
  const plannable: RankedTask[] = []

  for (const item of rankedAll) {
    const { task } = item
    if (task.dueDate !== null && task.dueDate < input.today) {
      overdue.push({
        ...item,
        reasons: [
          ...item.reasons,
          'Срок прошёл — уточните возможность сдачи. Не планируется автоматически как missed.',
        ],
      })
      continue
    }
    if (
      task.dueDate === null ||
      task.remainingMinutes === null ||
      (task.dueDate !== null &&
        isWithinHorizon(task.dueDate, input.today, horizonEnd) &&
        sumCapacityInclusive(input.today, task.dueDate, input.capacityByDate) === null)
    ) {
      needsClarification.push({
        ...item,
        reasons: [
          ...item.reasons,
          'Недостаточно данных: срок, трудозатраты или доступность дней до дедлайна',
        ],
      })
      continue
    }
    if (task.dueDate > horizonEnd) {
      backlog.push(item)
      continue
    }
    if (task.remainingMinutes === 0) {
      // zero-minute submit/check — visible but not scheduled as work
      plannable.push(item)
      continue
    }
    plannable.push(item)
  }

  const sorted = [...plannable].sort(sortRanked)
  const accepted: RankedTask[] = []
  const conflicts: StudyPlan['conflicts'] = []

  const horizonDays = horizonDates(input.today, 7)
  const incompleteCapacity = horizonDays.some(
    (date) => input.capacityByDate[date] === undefined,
  )
  if (incompleteCapacity) {
    explanations.push(
      'Календарь доступности заполнен не полностью — прогноз выполнимости неполный; используются только явно заданные дни.',
    )
  }

  for (const item of sorted) {
    if (item.task.remainingMinutes === 0) {
      accepted.push(item)
      continue
    }
    const ok = canAddWithoutBreakingDeadlines({
      selected: accepted.map((entry) => entry.task),
      candidate: item.task,
      today: input.today,
      capacityByDate: input.capacityByDate,
    })
    if (ok) {
      accepted.push(item)
    } else {
      const supply =
        item.task.dueDate === null
          ? null
          : sumCapacityInclusive(input.today, item.task.dueDate, input.capacityByDate)
      const selectedDemand = accepted
        .filter(
          (entry) =>
            entry.task.dueDate !== null &&
            item.task.dueDate !== null &&
            entry.task.dueDate <= item.task.dueDate,
        )
        .reduce((sum, entry) => sum + (entry.task.remainingMinutes ?? 0), 0)
      const need = (item.task.remainingMinutes ?? 0) + selectedDemand
      const deficit = supply === null ? item.task.remainingMinutes ?? 0 : Math.max(0, need - supply)
      conflicts.push({
        taskId: item.task.id,
        title: item.task.title,
        deficitMinutes: deficit,
        message: `«${item.task.title}» не помещается в текущий бюджет времени без нарушения сроков. Дефицит ≈ ${deficit} мин.`,
      })
    }
  }

  const requiredConflicts = conflicts.filter((conflict) => {
    const task = input.tasks.find((entry) => entry.id === conflict.taskId)
    return task?.isRequired || task?.blockingMinScore !== null
  })
  if (requiredConflicts.length > 0) {
    explanations.push(
      'Конфликт обязательных заданий: увеличьте доступность, пересмотрите трудозатраты после проверки или уточните перенос срока.',
    )
  }

  const workAccepted = accepted.filter((item) => (item.task.remainingMinutes ?? 0) > 0)
  const schedule = buildEdfSchedule({
    accepted: workAccepted,
    today: input.today,
    horizonEnd,
    capacityByDate: input.capacityByDate,
  })

  const todaySchedule = schedule.find((day) => day.date === input.today)
  let todayRecommendation: RankedTask | null = null
  if (todaySchedule && todaySchedule.items.length > 0) {
    const firstId = todaySchedule.items[0]?.taskId
    todayRecommendation = accepted.find((item) => item.task.id === firstId) ?? null
  } else {
    todayRecommendation =
      accepted.find((item) => item.task.remainingMinutes === 0) ??
      accepted.find((item) => item.task.dueDate === input.today) ??
      null
  }

  return {
    ranked: [...sorted].sort(sortRanked),
    accepted,
    conflicts,
    needsClarification,
    overdue,
    backlog: backlog.sort(sortRanked),
    schedule,
    todayRecommendation,
    incompleteCapacity,
    explanations,
  }
}
