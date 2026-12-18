import { supabase } from '@/lib/supabase'

/**
 * "Ask a question" before booking a site visit. Visitors pick from fixed
 * questions and agents answer with fixed replies, so nothing free-form (phone
 * numbers, side deals) is exchanged before the paid visit. Backed by
 * public.listing_questions and the ask_listing_question /
 * answer_listing_question functions (migration 20261215120000_listing_questions).
 */
export const QUESTION_KEYS = ['available', 'advance', 'utilities', 'furnished', 'parking', 'visit_week'] as const
export type QuestionKey = (typeof QUESTION_KEYS)[number]

export const ANSWER_KEYS = ['yes', 'no', 'at_visit'] as const
export type AnswerKey = (typeof ANSWER_KEYS)[number]

/** Questions a visitor may ask per listing; matches the database limit. */
export const MAX_QUESTIONS_PER_LISTING = 3

export interface ListingQuestion {
  id: string
  property_id: string
  asker_id: string
  owner_id: string
  question: QuestionKey
  answer: AnswerKey | null
  created_at: string
  answered_at: string | null
}

export interface OwnerQuestion extends ListingQuestion {
  property?: { id: string; title: string | null } | null
  asker?: { full_name: string | null } | null
}

/** The questions the signed-in visitor has asked about one listing. */
export async function fetchMyQuestions(propertyId: string, userId: string): Promise<ListingQuestion[]> {
  const { data, error } = await supabase
    .from('listing_questions' as never)
    .select('*')
    .eq('property_id', propertyId)
    .eq('asker_id', userId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data || []) as unknown as ListingQuestion[]
}

/** Unanswered questions on the signed-in agent's listings, newest first. */
export async function fetchOpenOwnerQuestions(ownerId: string): Promise<OwnerQuestion[]> {
  const { data, error } = await supabase
    .from('listing_questions' as never)
    .select('*, property:property_id(id, title), asker:profiles!listing_questions_asker_id_fkey(full_name)')
    .eq('owner_id', ownerId)
    .is('answer', null)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data || []) as unknown as OwnerQuestion[]
}

export async function askListingQuestion(propertyId: string, question: QuestionKey) {
  const { data, error } = await supabase.rpc(
    'ask_listing_question' as never,
    { p_property_id: propertyId, p_question: question } as never,
  )
  if (error) throw error
  return data as unknown as ListingQuestion
}

export async function answerListingQuestion(questionId: string, answer: AnswerKey) {
  const { data, error } = await supabase.rpc(
    'answer_listing_question' as never,
    { p_question_id: questionId, p_answer: answer } as never,
  )
  if (error) throw error
  return data as unknown as ListingQuestion
}

/** How many questions on the agent's listings still need an answer. */
export async function countOpenOwnerQuestions(ownerId: string): Promise<number> {
  const { count, error } = await supabase
    .from('listing_questions' as never)
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ownerId)
    .is('answer', null)
  if (error) throw error
  return count || 0
}

/** Lets screens that answer questions tell the tab badge to refresh. */
const questionListeners = new Set<() => void>()
export function onOwnerQuestionsChanged(listener: () => void) {
  questionListeners.add(listener)
  return () => { questionListeners.delete(listener) }
}
export function notifyOwnerQuestionsChanged() {
  questionListeners.forEach(l => l())
}
