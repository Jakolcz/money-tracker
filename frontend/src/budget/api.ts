import { apiWrite } from '../api/client.ts'
import type { components } from '../api/schema.d.ts'

type Schemas = components['schemas']
export type LineRequest = Schemas['BudgetItemRequest']
export type Line = Schemas['BudgetItemResponse']
export type BudgetRequest = Schemas['BudgetRequest']
export type Budget = Schemas['BudgetResponse']

const write = (method: string, path: string, body?: LineRequest | BudgetRequest) => apiWrite<Budget>(method, path, body)

export const createMonth = (month: string) => write('POST', `/api/budgets/${month}`)

export const updateBudget = ({ key, weeks, weeksLeft, balance }: Budget, change: Partial<BudgetRequest>) =>
  write('PUT', `/api/budgets/${key}`, { weeks, weeksLeft, balance, ...change })

export const addLine = (key: string, line: LineRequest) => write('POST', `/api/budgets/${key}/items`, line)

export const updateLine = ({ id, name, amount, weekly, paid, note }: Line, change: Partial<LineRequest>) =>
  write('PUT', `/api/budget-items/${id}`, { name, amount, weekly, paid, note, ...change })

export const deleteLine = (id: string) => write('DELETE', `/api/budget-items/${id}`)
