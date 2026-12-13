// Mirrors contracts/schemas.py — keep in sync with the Pydantic models.

export type SkillSource = "user" | "assessment" | "inferred";

export interface Skill {
  name: string;
  level: number;
  source: SkillSource;
}

export interface UserProfile {
  name: string;
  skills: Skill[];
  certs: string[];
  projects: string[];
  target_role: string;
  target_company: string | null;
}

export type Priority = "must" | "good" | "bonus";

export interface RoleRequirement {
  skill: string;
  level_required: number;
  priority: Priority;
  note: string;
}

export interface RoleRequirements {
  role: string;
  company: string | null;
  requirements: RoleRequirement[];
  tools: string[];
  certs: string[];
  interview_process: string[];
  confidence: "curated" | "ai_estimated";
  disclaimer: string;
}

export type RecommendationType =
  | "project"
  | "cert"
  | "interview_prep"
  | "open_source"
  | "networking";

export interface Recommendation {
  title: string;
  type: RecommendationType;
  why: string;
  effort_hours: number;
}

export interface GapItem {
  skill: string;
  current: number;
  required: number;
  gap: number;
  priority: Priority;
}

export interface GapReport {
  match_percent: number;
  gaps: GapItem[];
  strengths: string[];
}

export interface Resource {
  title: string;
  url: string;
}

export type StepStatus = "todo" | "doing" | "done" | "revision";

export interface RoadmapStep {
  order: number;
  skill: string;
  target_level: number;
  resources: Resource[];
  mini_project: string;
  practice_tasks: string[];
  status: StepStatus;
}

export interface Roadmap {
  steps: RoadmapStep[];
  est_hours: number;
}

export interface QuizQuestion {
  id: string;
  q: string;
  options: string[];
  answer_index: number;
  explanation: string;
}

export interface Quiz {
  skill: string;
  questions: QuizQuestion[];
}

export interface ScoreResult {
  skill: string;
  score_percent: number;
  new_level: number;
  weak: boolean;
}

export interface LogEntry {
  agent: string;
  action: string;
  reason: string;
  timestamp: string;
}

export type League = "bronze" | "silver" | "gold" | "platinum" | "diamond";

export type NotificationType =
  | "achievement"
  | "streak_warning"
  | "heart_regen"
  | "badge_earned"
  | "goal_update"
  | "system"
  | "reminder"
  | "xp_gain";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  action_url: string | null;
  created_at: string;
}

export interface Gamification {
  xp: number;
  streak: number;
  hearts: number;
  hearts_max?: number;
  league: League;
  last_login_date: string | null;
  daily_goal_target: number;
  daily_goal_progress: number;
  daily_goal_date: string | null;
  badges: string[];
  completed_lessons: string[];
  hearts_updated_at: string | null;
}

export type InterviewCategory = "behavioral" | "technical" | "situational" | "general";

export interface InterviewQuestion {
  id: number;
  question: string;
  focus: string;
  category: InterviewCategory;
  hint: string;
  keywords: string[];
}

export interface InterviewAnswer {
  question_id: number;
  answer: string;
  score: number;
  word_count: number;
  strengths: string[];
  improvements: string[];
  feedback: string;
  answered_at: string;
}

export interface InterviewSession {
  id: string;
  role: string;
  created_at: string;
  questions: InterviewQuestion[];
  answers: InterviewAnswer[];
  overall_score: number;
  xp_earned: number;
  voice: boolean;
  completed: boolean;
}

export interface InterviewAnswerResult {
  question_index: number;
  question_id: number;
  score: number;
  word_count: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  keywords: string[];
  xp_gained: number;
  completion_bonus: number;
  overall_score: number;
  completed: boolean;
  next_index: number | null;
  streak: number;
  level: number;
  league: League;
  level_up: boolean;
  new_badges: string[];
}

export interface VoiceCapabilities {
  stt: boolean;
  tts: boolean;
  tts_provider: "edge" | "espeak" | "none";
  model: string;
  max_seconds: number;
  max_chars: number;
  voices: { id: string; label: string }[];
}

export interface VoiceTranscript {
  text: string;
  duration: number;
  language: string;
  provider: string;
}

export interface InterviewMutationResponse extends MutationResponse {
  session: InterviewSession;
  result: InterviewAnswerResult | Record<string, never>;
}

export interface AppState {
  profile: UserProfile;
  requirements: RoleRequirements | null;
  gap: GapReport | null;
  roadmap: Roadmap | null;
  recommendations: Recommendation[];
  scores: ScoreResult[];
  log: LogEntry[];
  gamification: Gamification;
  notifications: AppNotification[];
  interview_sessions: InterviewSession[];
}

/** Shape returned by agents.career_matcher.radar_data for the gap radar chart. */
export interface RadarData {
  labels: string[];
  current: number[];
  required: number[];
}

/* ---------------------------------------------------------------------------
   API response envelopes (server/app.py)
   --------------------------------------------------------------------------- */

export interface SessionResponse {
  username: string | null;
  fixture_mode: boolean;
}

export interface StateResponse {
  username: string;
  fixture_mode: boolean;
  state: AppState;
  latest_explanation: string;
  profile_ready: boolean;
}

export interface MetaResponse {
  roles: string[];
  companies: string[];
  known_skills: string[];
  known_certs: string[];
  fixture_mode: boolean;
}

export interface MutationResponse {
  state: AppState;
  latest_explanation: string;
  error: string | null;
}

export interface ScoreResponse extends MutationResponse {
  result: ScoreResult;
}

export interface ChatResponse extends MutationResponse {
  reply: string;
}

export interface SkillRow {
  name: string;
  level: number;
}

export interface RequiredSkillRow {
  skill: string;
  required: number;
  current: number;
  priority: Priority;
  status: "met" | "gap" | "missing";
}

export interface RoadmapProgress {
  done: number;
  total: number;
  percent: number;
  next_step: string | null;
}

export interface DashboardResponse {
  known_languages: SkillRow[];
  required_skills: RequiredSkillRow[];
  advantages: string[];
  disadvantages: string[];
  progress: RoadmapProgress;
}

/* ---------------------------------------------------------------------------
   Gamification, catalogue, and learning
   --------------------------------------------------------------------------- */

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  condition_type: string;
  condition_value: Record<string, number>;
  earned: boolean;
}

export interface GamificationSummary {
  xp: number;
  level: number;
  level_xp_current: number;
  level_xp_required: number;
  next_level_xp: number;
  league: League;
  streak: number;
  hearts: number;
  hearts_max: number;
  seconds_to_next_heart: number | null;
  daily_goal_target: number;
  daily_goal_progress: number;
  completed_lessons: string[];
  badges: BadgeDefinition[];
  unread_notifications: number;
}

export interface GamificationResponse {
  gamification: GamificationSummary;
  notifications: AppNotification[];
}

export interface DailyLoginBonus {
  streak: number;
  awarded: number;
  is_new_day: boolean;
  new_badges?: string[];
}

export interface GamificationMutationResponse extends MutationResponse {
  bonus: DailyLoginBonus;
}

export interface HeartsResponse extends MutationResponse {
  hearts: number;
  regen_seconds: number | null;
}

export interface CatalogItem {
  id: string;
  type: "career" | "skill";
  title: string;
  description: string;
  category: string;
  difficulty: string;
  estimated_hours: number;
  xp_reward: number;
  emoji: string;
  skills: string[];
  target_role: string | null;
}

export interface CatalogResponse {
  items: CatalogItem[];
  total: number;
  categories: string[];
}

export type LessonQuestionType =
  | "multiple_choice"
  | "fill_blank"
  | "match_pairs"
  | "order_steps"
  | "speed_round";

export interface MatchPair {
  left: string;
  right: string;
}

export interface LessonQuestion {
  id: string;
  type: LessonQuestionType;
  prompt: string;
  options: string[];
  correct_answer: string | string[] | Record<string, string> | null;
  explanation: string;
  hint: string;
  pairs: MatchPair[];
  steps: string[];
  before: string;
  after: string;
}

export interface Lesson {
  id: string;
  skill: string;
  title: string;
  description: string;
  difficulty: number;
  estimated_minutes: number;
  xp_reward: number;
  content: string;
  questions: LessonQuestion[];
}

export interface LessonSummary {
  id: string;
  skill: string;
  title: string;
  description: string;
  difficulty: number;
  estimated_minutes: number;
  xp_reward: number;
  question_count: number;
}

export interface LessonRecommendation {
  lesson: Lesson | null;
  recommended_skills: string[];
  reasoning: string;
}

export interface GameResultItem {
  question_id: string;
  answer: unknown;
}

export interface GameQuestionDetail {
  question_id: string;
  is_correct: boolean;
  correct_answer: unknown;
  explanation: string;
}

export interface GameSubmitResult {
  lesson_id: string;
  skill: string;
  xp_gained: number;
  correct_count: number;
  total: number;
  max_streak: number;
  completed: boolean;
  first_time: boolean;
  hearts_remaining: number;
  streak: number;
  level: number;
  league: League;
  level_up: boolean;
  new_badges: string[];
  details: GameQuestionDetail[];
}

export interface GameSubmitResponse extends MutationResponse {
  result: GameSubmitResult;
}
