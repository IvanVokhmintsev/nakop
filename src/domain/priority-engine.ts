import { isAssessmentNecessaryForThreshold } from './grade-engine'
import {
  buildEdfSchedule,
  compareDates,
  findDeadlineShortfall,
  horizonDates,
  isWithinHorizon,
  sumCapacityInclusive,
} from './scheduling'
import type { PassStatus, PlannerTask, PriorityMode, RankedTask, StudyPlan } from './types'

interface StudyPlanInput {
  tasks: PlannerTask[]
  today: string
  capacityByDate: Record<string, number | undefined>
  passStatusByCourse?: Readonly<Record<string, PassStatus>>
  mode?: PriorityMode
}

const scoreFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 })

function gainPerHour(gain: number | null, minutes: number | null): number | null {
  return gain === null || minutes === null || minutes <= 0 ? null : gain * 60 / minutes
}

function isRequired(task: PlannerTask): boolean {
  return task.isRequired || task.blockingMinScore !== null
}

function passIsImpossible(task: PlannerTask, status: PassStatus | undefined): boolean {
  if (!task.gradingSupported) return false
  return status === 'confirmed_failure' ||
    (task.maxPossible !== null && task.maxPossible + 1e-8 < task.passingScore)
}

function academicLevel(task: PlannerTask, status: PassStatus | undefined, mode: PriorityMode) {
  const reasons: string[] = []
  if (task.isRequired) reasons.push('Обязательный элемент')
  if (task.blockingMinScore !== null) reasons.push(`Блокирующий минимум — ${task.blockingMinScore}`)

  if (!task.gradingSupported || task.maxPossible === null) {
    reasons.push('Академическая значимость неизвестна. Проверьте правила и веса курса')
    return { level: isRequired(task) ? 1 : 3, reasons } as const
  }

  if (passIsImpossible(task, status)) {
    reasons.push('Уточните условия сдачи или пересдачи')
    return { level: isRequired(task) ? 1 : 3, reasons } as const
  }

  const { maxPossible, maxGain, passingScore, targetScore } = task
  const necessaryForPass = isAssessmentNecessaryForThreshold({ maxPossible, maxGain, threshold: passingScore })
  if (necessaryForPass) {
    reasons.push(`Без задания максимум ${scoreFormat.format(maxPossible - maxGain)} при пороге ${scoreFormat.format(passingScore)}`)
  }
  if (isRequired(task) || necessaryForPass) return { level: 1, reasons } as const

  const necessaryForTarget = targetScore !== null &&
    isAssessmentNecessaryForThreshold({ maxPossible, maxGain, threshold: targetScore })
  const atRisk = mode === 'avoid_fail' && status === 'at_risk'
  if (necessaryForTarget) reasons.push('Нужно для ещё достижимой личной цели')
  if (atRisk) reasons.push('По курсу есть риск незачёта')
  return { level: necessaryForTarget || atRisk ? 2 : 3, reasons } as const
}

function compareNullableNumbers(a: number | null, b: number | null, descending = false): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return descending ? b - a : a - b
}

function sortRanked(a: RankedTask, b: RankedTask): number {
  return a.level - b.level ||
    compareNullableNumbers(a.slackMinutes, b.slackMinutes) ||
    compareDates(a.task.dueDate ?? '9999-12-31', b.task.dueDate ?? '9999-12-31') ||
    compareNullableNumbers(a.gainPerHour, b.gainPerHour, true) ||
    (a.gainPerHour === null && b.gainPerHour === null
      ? compareNullableNumbers(a.maxGainPerHour, b.maxGainPerHour, true)
      : 0) ||
    compareDates(a.task.id, b.task.id)
}

export function buildStudyPlan(input: StudyPlanInput): StudyPlan {
  const { today, capacityByDate, passStatusByCourse } = input
  const mode = input.mode ?? 'avoid_fail'
  const days = horizonDates(today)
  const horizonEnd = days[days.length - 1]!
  const incompleteCapacity = days.some((date) => capacityByDate[date] === undefined)
  const explanations = [
    'План учитывает задания выбранной группы.',
    'Дедлайн включает весь указанный день по Москве.',
  ]
  if (incompleteCapacity) {
    explanations.push('Доступность указана не для всех дней. План использует только заполненные дни.')
  }

  const impossibleCourses = new Map<string, string>()
  const rankedAll: RankedTask[] = []
  for (const task of input.tasks) {
    const status = passStatusByCourse?.[task.courseId]
    if (passIsImpossible(task, status)) impossibleCourses.set(task.courseId, task.courseTitle)
    if (task.status !== 'pending' && task.status !== 'in_progress') continue

    const { level, reasons } = academicLevel(task, status, mode)
    const { dueDate, remainingMinutes } = task
    const supply = dueDate !== null && isWithinHorizon(dueDate, today, horizonEnd)
      ? sumCapacityInclusive(today, dueDate, capacityByDate)
      : null
    const slackMinutes = supply !== null && remainingMinutes !== null ? supply - remainingMinutes : null
    if (dueDate === today) reasons.push('Дедлайн сегодня')
    if (remainingMinutes === 0) reasons.push('Готово к сдаче, время не требуется')
    if (slackMinutes !== null && slackMinutes < 0) {
      reasons.push(`Нужно ${remainingMinutes} мин, до дедлайна доступно ${supply} мин`)
    }

    const hasFormula = task.gradingSupported && task.maxPossible !== null
    rankedAll.push({
      task,
      level,
      slackMinutes,
      gainPerHour: gainPerHour(hasFormula ? task.potentialGain : null, remainingMinutes),
      maxGainPerHour: gainPerHour(hasFormula ? task.maxGain : null, remainingMinutes),
      reasons,
    })
  }

  for (const courseTitle of impossibleCourses.values()) {
    explanations.push(`«${courseTitle}» — проходной результат в текущей попытке недостижим. Уточните правила или условия пересдачи.`)
  }

  const overdue: RankedTask[] = []
  const needsClarification: RankedTask[] = []
  const backlog: RankedTask[] = []
  const ranked: RankedTask[] = []
  const accepted: RankedTask[] = []
  const selected: PlannerTask[] = []
  const conflicts: StudyPlan['conflicts'] = []
  let requiredConflict = false

  for (const item of rankedAll.sort(sortRanked)) {
    const { task, reasons } = item
    const { dueDate, remainingMinutes } = task
    if (dueDate !== null && dueDate < today) {
      overdue.push({ ...item, reasons: ['Срок прошёл. Уточните возможность сдачи', ...reasons] })
      continue
    }
    if (dueDate !== null && dueDate > horizonEnd) {
      backlog.push(item)
      continue
    }
    const missing: string[] = []
    if (dueDate === null) missing.push('дедлайн')
    if (remainingMinutes === null || !Number.isInteger(remainingMinutes) || remainingMinutes < 0) {
      missing.push('оставшееся время')
    }
    if (missing.length > 0) {
      needsClarification.push({ ...item, reasons: [`Уточните ${missing.join(' и ')}`, ...reasons] })
      continue
    }
    if (remainingMinutes === 0) {
      ranked.push(item)
      accepted.push(item)
      continue
    }

    const shortfall = findDeadlineShortfall({ selected, candidate: task, today, capacityByDate })
    if (shortfall === undefined) throw new Error('Некорректные данные для планирования')
    if (shortfall !== null && !shortfall.complete) {
      needsClarification.push({
        ...item,
        reasons: [`Укажите доступность до ${shortfall.deadline}. По заполненным дням не хватает ${shortfall.deficitMinutes} мин`, ...reasons],
      })
      continue
    }
    ranked.push(item)
    if (shortfall === null) {
      accepted.push(item)
      selected.push(task)
    } else {
      const { deadline, deficitMinutes } = shortfall
      conflicts.push({
        taskId: task.id,
        title: task.title,
        deficitMinutes,
        message: `«${task.title}» не помещается в план. До ${deadline} не хватает ${deficitMinutes} мин.`,
      })
      requiredConflict ||= isRequired(task)
    }
  }

  if (requiredConflict) {
    explanations.push('Конфликт обязательных или блокирующих заданий. Добавьте время, уточните трудозатраты или возможность переноса.')
  }

  const schedule = buildEdfSchedule({ accepted, today, horizonEnd, capacityByDate })
  const firstToday = schedule[0]?.items[0]
  return {
    ranked,
    accepted,
    conflicts,
    needsClarification,
    overdue,
    backlog,
    schedule,
    todayRecommendation: firstToday ? accepted.find(({ task }) => task.id === firstToday.taskId) ?? null : null,
    incompleteCapacity,
    explanations,
  }
}
