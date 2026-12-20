"use client";

import { type FormEvent, useState } from "react";
import {
  countWords,
  type DailyNote,
  formatAiSourceLabel,
  formatFullNoteDate,
  getCalendarParts,
  MAX_NOTE_CONTENT_LENGTH,
  MAX_NOTE_TITLE_LENGTH,
  type NoteFormErrors,
  type SuggestedWord,
  validateNoteForm,
} from "@/lib/writing";

type FeedbackTab = "lessons" | "corrected" | "words";

type DailyNoteCardProps = {
  note: DailyNote;
  isAnalyzing: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  savedWordKeys: Set<string>;
  savingWordKey: string | null;
  onAnalyze: (noteId: number) => Promise<void>;
  onUpdate: (
    noteId: number,
    payload: {
      note_date: string;
      title: string;
      content: string;
      run_ai_review: boolean;
    }
  ) => Promise<boolean>;
  onDelete: (noteId: number) => Promise<void>;
  onSaveSuggestedWord: (word: SuggestedWord) => Promise<void>;
};

export default function DailyNoteCard({
  note,
  isAnalyzing,
  isUpdating,
  isDeleting,
  savedWordKeys,
  savingWordKey,
  onAnalyze,
  onUpdate,
  onDelete,
  onSaveSuggestedWord,
}: DailyNoteCardProps) {
  // Progressive micro-lesson state resets whenever the user switches to a different day card.
  const [activeTab, setActiveTab] = useState<FeedbackTab>("lessons");
  const [lessonIndex, setLessonIndex] = useState(0);
  const [understoodIds, setUnderstoodIds] = useState<number[]>([]);
  const [showAllLessons, setShowAllLessons] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<"corrected" | "natural" | null>(
    null
  );

  // Inline edit state for this card.
  const [isEditing, setIsEditing] = useState(false);
  const [editDate, setEditDate] = useState(note.note_date);
  const [editTitle, setEditTitle] = useState(note.title);
  const [editContent, setEditContent] = useState(note.content);
  const [editErrors, setEditErrors] = useState<NoteFormErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const calendar = getCalendarParts(note.note_date);
  const feedback = note.feedback;
  const lessons = feedback?.lessons ?? [];
  const safeLessonIndex =
    lessons.length > 0 ? Math.min(lessonIndex, lessons.length - 1) : 0;
  const activeLesson = lessons[safeLessonIndex] ?? null;
  const allLessonsUnderstood =
    lessons.length > 0 && understoodIds.length >= lessons.length;

  function handleStartEdit() {
    setEditDate(note.note_date);
    setEditTitle(note.title);
    setEditContent(note.content);
    setEditErrors({});
    setConfirmDelete(false);
    setIsEditing(true);
  }

  async function handleSaveEdit(
    event: FormEvent,
    runAiReview: boolean
  ) {
    event.preventDefault();
    const errors = validateNoteForm({
      noteDate: editDate,
      title: editTitle,
      content: editContent,
    });
    if (Object.keys(errors).length > 0) {
      setEditErrors(errors);
      return;
    }

    setEditErrors({});
    const ok = await onUpdate(note.id, {
      note_date: editDate,
      title: editTitle.trim(),
      content: editContent.trim(),
      run_ai_review: runAiReview,
    });
    if (ok) {
      setIsEditing(false);
      setLessonIndex(0);
      setUnderstoodIds([]);
    }
  }

  function handleMarkUnderstood(lessonId: number) {
    setUnderstoodIds((prev) =>
      prev.includes(lessonId) ? prev : [...prev, lessonId]
    );
    if (safeLessonIndex < lessons.length - 1) {
      setLessonIndex(safeLessonIndex + 1);
    }
  }

  async function handleCopyText(
    text: string,
    target: "corrected" | "natural"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((current) => (current === target ? null : current));
      }, 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
      {/* =================================================================
          1. CARD HEADER (Calendar Badge + Title + Status + Actions)
         ================================================================= */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle bg-surface-subtle px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3.5">
          {/* Structured Calendar Tile */}
          <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl border border-line bg-surface py-1.5 text-center shadow-xs">
            <span className="text-[10px] font-semibold tracking-wider text-fg-subtle">
              {calendar.monthShort}
            </span>
            <span className="text-xl leading-tight font-bold text-fg">
              {calendar.dayNumber}
            </span>
            <span className="text-[10px] text-fg-faint">
              {calendar.weekdayShort}
            </span>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium text-fg-subtle">
              {formatFullNoteDate(note.note_date)}
            </p>
            <h2 className="mt-0.5 break-words text-lg font-semibold tracking-tight text-fg sm:text-xl">
              {note.title}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-fg-secondary">
                {note.word_count} {note.word_count === 1 ? "word" : "words"}
              </span>
              {feedback ? (
                <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-fg">
                  {lessons.length === 0
                    ? "Clean Syntax"
                    : `${lessons.length} ${
                        lessons.length === 1 ? "Micro-Lesson" : "Micro-Lessons"
                      }`}
                </span>
              ) : (
                <span className="rounded-full border border-line bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-fg-muted">
                  Not Reviewed Yet
                </span>
              )}
              {feedback && (
                <span className="text-[11px] text-fg-subtle">
                  via {formatAiSourceLabel(feedback.ai_source)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {!isEditing && (
            <>
              <button
                type="button"
                onClick={handleStartEdit}
                disabled={isAnalyzing || isDeleting}
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg disabled:opacity-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => void onAnalyze(note.id)}
                disabled={isAnalyzing || isDeleting}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg transition hover:bg-accent-hover disabled:bg-disabled-solid"
              >
                {isAnalyzing
                  ? "Checking..."
                  : feedback
                  ? "Re-check AI"
                  : "Check with AI"}
              </button>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  disabled={isAnalyzing || isDeleting}
                  className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-danger-fg transition hover:border-danger-line-strong hover:bg-danger-subtle disabled:opacity-50"
                >
                  Delete
                </button>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg border border-danger-line bg-danger-subtle px-2.5 py-1">
                  <span className="text-[11px] font-medium text-danger-fg-strong">
                    Delete?
                  </span>
                  <button
                    type="button"
                    onClick={() => void onDelete(note.id)}
                    disabled={isDeleting}
                    className="rounded bg-danger px-2 py-0.5 text-[11px] font-medium text-danger-btn-fg transition hover:bg-danger-hover disabled:opacity-50"
                  >
                    {isDeleting ? "..." : "Yes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isDeleting}
                    className="rounded border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-fg-secondary"
                  >
                    No
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </header>

      {/* =================================================================
          2. YOUR DAILY NOTE PARAGRAPH (Read View or Inline Edit View)
         ================================================================= */}
      <div className="px-5 py-5 sm:px-6">
        {isEditing ? (
          <form
            onSubmit={(event) => void handleSaveEdit(event, true)}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="edit-note-date"
                  className="mb-1 block text-xs font-medium uppercase tracking-wide text-fg-muted"
                >
                  Day Date
                </label>
                <input
                  id="edit-note-date"
                  type="date"
                  value={editDate}
                  onChange={(event) => setEditDate(event.target.value)}
                  className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-fg focus:border-line-strong focus:outline-none"
                />
                {editErrors.noteDate && (
                  <p className="mt-1 text-xs text-danger-fg">
                    {editErrors.noteDate}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="edit-note-title"
                  className="mb-1 block text-xs font-medium uppercase tracking-wide text-fg-muted"
                >
                  Card Title
                </label>
                <input
                  id="edit-note-title"
                  type="text"
                  maxLength={MAX_NOTE_TITLE_LENGTH}
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  className="w-full rounded-xl border border-line bg-input px-3 py-2 text-sm text-fg focus:border-line-strong focus:outline-none"
                />
                {editErrors.title && (
                  <p className="mt-1 text-xs text-danger-fg">
                    {editErrors.title}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="edit-note-content"
                  className="text-xs font-medium uppercase tracking-wide text-fg-muted"
                >
                  Your Daily Paragraph
                </label>
                <span className="text-xs text-fg-subtle">
                  {countWords(editContent)} words
                </span>
              </div>
              <textarea
                id="edit-note-content"
                rows={5}
                maxLength={MAX_NOTE_CONTENT_LENGTH}
                value={editContent}
                onChange={(event) => setEditContent(event.target.value)}
                className="w-full rounded-xl border border-line bg-input p-3.5 text-sm leading-relaxed text-fg focus:border-line-strong focus:outline-none"
              />
              {editErrors.content && (
                <p className="mt-1 text-xs text-danger-fg">
                  {editErrors.content}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={isUpdating}
                className="rounded-lg border border-line bg-surface px-3.5 py-2 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={(event) => void handleSaveEdit(event, false)}
                className="rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-xs font-medium text-fg transition hover:bg-surface-muted disabled:opacity-50"
              >
                {isUpdating ? "Saving..." : "Save Draft"}
              </button>
              <button
                type="submit"
                disabled={isUpdating}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover disabled:bg-disabled-solid"
              >
                {isUpdating ? "Analyzing..." : "Save & Re-check AI"}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-fg-subtle">
                Your Daily Note
              </span>
            </div>
            <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4 text-sm leading-relaxed whitespace-pre-line text-fg">
              {note.content}
            </div>
          </div>
        )}

        {/* =================================================================
            3. UNDER THE PARAGRAPH: PROGRESSIVE AI SYNTAX FEEDBACK
               (Step-by-step micro-teaching so learning never feels boring)
           ================================================================= */}
        {!isEditing && (
          <div className="mt-6 border-t border-line-subtle pt-5">
            {!feedback ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-line bg-surface-subtle p-4">
                <div>
                  <p className="text-sm font-medium text-fg">
                    Ready for bite-sized syntax lessons?
                  </p>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    AI will place syntax rules, a corrected version, and step-by-step
                    lessons right below your paragraph.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onAnalyze(note.id)}
                  disabled={isAnalyzing}
                  className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover disabled:bg-disabled-solid"
                >
                  {isAnalyzing
                    ? "Analyzing Paragraph..."
                    : "Check Syntax with AI"}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Warm 1-Line Coach Summary */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-4 py-3">
                  <p className="text-xs leading-relaxed text-fg-secondary">
                    <span className="font-semibold text-fg">AI Coach: </span>
                    {feedback.overall_encouragement}
                  </p>
                </div>

                {/* Focused Sub-Tabs (Prevents Dumping Everything At Once) */}
                <div
                  role="tablist"
                  aria-label="AI feedback sections"
                  className="flex flex-wrap gap-1.5 border-b border-line-subtle pb-3"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "lessons"}
                    onClick={() => setActiveTab("lessons")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      activeTab === "lessons"
                        ? "bg-accent text-accent-fg"
                        : "border border-line bg-surface text-fg-secondary hover:border-line-hover hover:text-fg"
                    }`}
                  >
                    Step-by-Step Lessons ({lessons.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "corrected"}
                    onClick={() => setActiveTab("corrected")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      activeTab === "corrected"
                        ? "bg-accent text-accent-fg"
                        : "border border-line bg-surface text-fg-secondary hover:border-line-hover hover:text-fg"
                    }`}
                  >
                    Corrected Version & Rules ({feedback.syntax_rules.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "words"}
                    onClick={() => setActiveTab("words")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      activeTab === "words"
                        ? "bg-accent text-accent-fg"
                        : "border border-line bg-surface text-fg-secondary hover:border-line-hover hover:text-fg"
                    }`}
                  >
                    Useful Words ({feedback.suggested_words.length})
                  </button>
                </div>

                {/* -------------------------------------------------------
                    TAB 1: STEP-BY-STEP MICRO-LESSONS (ONE NOTE AT A TIME)
                   ------------------------------------------------------- */}
                {activeTab === "lessons" && (
                  <div className="space-y-3.5">
                    {lessons.length === 0 ? (
                      <div className="rounded-xl border border-line bg-surface-subtle p-5 text-center">
                        <p className="text-sm font-semibold text-fg">
                          Clean syntax — no errors found!
                        </p>
                        <p className="mt-1 text-xs text-fg-muted">
                          Check the{" "}
                          <button
                            type="button"
                            onClick={() => setActiveTab("corrected")}
                            className="font-medium text-fg underline underline-offset-2"
                          >
                            Corrected Version & Rules
                          </button>{" "}
                          tab to compare a smoother natural rewrite.
                        </p>
                      </div>
                    ) : !showAllLessons && activeLesson ? (
                      <>
                        {/* Compact Step Progress Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-fg">
                              Lesson {safeLessonIndex + 1} of {lessons.length}
                            </span>
                            <span className="text-xs text-fg-subtle">
                              • {understoodIds.length}/{lessons.length} understood
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {lessons.map((lesson, idx) => {
                              const isCurrent = idx === safeLessonIndex;
                              const isDone = understoodIds.includes(lesson.id);
                              return (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => setLessonIndex(idx)}
                                  aria-label={`Open lesson ${idx + 1}`}
                                  className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold transition ${
                                    isCurrent
                                      ? "bg-accent text-accent-fg"
                                      : isDone
                                      ? "border border-line-strong bg-surface-muted text-fg"
                                      : "border border-line bg-surface text-fg-subtle hover:border-line-hover"
                                  }`}
                                >
                                  {isDone ? "✓" : idx + 1}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Thin Progress Track */}
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-skeleton">
                          <div
                            className="h-full rounded-full bg-accent transition-all duration-300"
                            style={{
                              width: `${
                                ((safeLessonIndex + 1) / lessons.length) * 100
                              }%`,
                            }}
                          />
                        </div>

                        {/* Single Focused Micro-Lesson Card */}
                        <div className="rounded-xl border border-line bg-surface-subtle p-4 sm:p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-fg">
                                {activeLesson.category}
                              </span>
                              <h3 className="text-sm font-semibold text-fg">
                                {activeLesson.rule_title}
                              </h3>
                            </div>
                            {understoodIds.includes(activeLesson.id) && (
                              <span className="text-xs font-medium text-fg-secondary">
                                ✓ Understood
                              </span>
                            )}
                          </div>

                          {/* Syntax Rule Formula */}
                          <div className="mt-3 rounded-lg border border-line-subtle bg-surface px-3 py-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                              Syntax Rule
                            </span>
                            <p className="mt-0.5 font-mono text-xs text-fg">
                              {activeLesson.rule_formula}
                            </p>
                          </div>

                          {/* Before -> After Snippet Comparison */}
                          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                            <div className="rounded-lg border border-danger-line bg-danger-subtle p-3">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-danger-fg-strong">
                                What You Wrote
                              </span>
                              <p className="mt-1 text-sm text-danger-fg-strong line-through decoration-danger-fg/60">
                                {activeLesson.original_snippet}
                              </p>
                            </div>
                            <div className="rounded-lg border border-line-strong bg-surface p-3">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                                Correct Syntax
                              </span>
                              <p className="mt-1 text-sm font-medium text-fg">
                                {activeLesson.corrected_snippet}
                              </p>
                            </div>
                          </div>

                          {/* Short Bite-Sized Explanation */}
                          <div className="mt-3 space-y-2">
                            <div>
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                                Why It Was Wrong
                              </span>
                              <p className="mt-0.5 text-sm leading-relaxed text-fg-secondary">
                                {activeLesson.why_wrong}
                              </p>
                            </div>
                            <div className="rounded-lg border border-line-subtle bg-surface px-3 py-2">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                                Quick Example
                              </span>
                              <p className="mt-0.5 text-xs italic text-fg-secondary">
                                &ldquo;{activeLesson.quick_example}&rdquo;
                              </p>
                            </div>
                          </div>

                          {/* Step Navigation Controls */}
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3.5">
                            <button
                              type="button"
                              disabled={safeLessonIndex === 0}
                              onClick={() =>
                                setLessonIndex((idx) => Math.max(0, idx - 1))
                              }
                              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg disabled:opacity-40"
                            >
                              ← Previous
                            </button>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleMarkUnderstood(activeLesson.id)
                                }
                                className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                              >
                                {safeLessonIndex < lessons.length - 1
                                  ? "Got it & Next →"
                                  : "Got it ✓"}
                              </button>
                              {safeLessonIndex < lessons.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLessonIndex((idx) =>
                                      Math.min(lessons.length - 1, idx + 1)
                                    )
                                  }
                                  className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                                >
                                  Skip →
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {allLessonsUnderstood && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-strong bg-surface-muted px-4 py-2.5 text-xs text-fg">
                            <span>
                              Nice work — you stepped through all {lessons.length}{" "}
                              micro-lessons for this day!
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab("corrected")}
                              className="font-semibold underline underline-offset-2"
                            >
                              View Corrected Paragraph →
                            </button>
                          </div>
                        )}

                        {lessons.length > 1 && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setShowAllLessons(true)}
                              className="text-xs text-fg-subtle underline underline-offset-2 transition hover:text-fg"
                            >
                              Show all {lessons.length} lessons at once
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      /* Optional compact overview if user asks to see all lessons */
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-fg">
                            All {lessons.length} Micro-Lessons
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAllLessons(false)}
                            className="text-xs text-fg-subtle underline underline-offset-2 hover:text-fg"
                          >
                            Back to 1-by-1 mode
                          </button>
                        </div>
                        {lessons.map((lesson, idx) => (
                          <div
                            key={lesson.id}
                            className="rounded-xl border border-line-subtle bg-surface-subtle p-3.5"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold text-fg-faint">
                                #{idx + 1}
                              </span>
                              <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-fg-secondary">
                                {lesson.category}
                              </span>
                              <span className="text-xs font-semibold text-fg">
                                {lesson.rule_title}
                              </span>
                            </div>
                            <p className="mt-2 text-xs text-fg-secondary">
                              <span className="text-danger-fg line-through">
                                {lesson.original_snippet}
                              </span>{" "}
                              →{" "}
                              <span className="font-medium text-fg">
                                {lesson.corrected_snippet}
                              </span>
                            </p>
                            <p className="mt-1 text-xs text-fg-muted">
                              {lesson.why_wrong}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* -------------------------------------------------------
                    TAB 2: CORRECTED VERSION & SYNTAX RULES SUMMARY
                   ------------------------------------------------------- */}
                {activeTab === "corrected" && (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-line bg-surface-subtle p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-widest text-fg-subtle">
                          Corrected Version
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              feedback.corrected_text,
                              "corrected"
                            )
                          }
                          className="rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                        >
                          {copiedTarget === "corrected" ? "Copied ✓" : "Copy"}
                        </button>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-fg">
                        {feedback.corrected_text}
                      </p>
                    </div>

                    {feedback.natural_version &&
                      feedback.natural_version.trim() !==
                        feedback.corrected_text.trim() && (
                        <div className="rounded-xl border border-line-subtle bg-surface-subtle p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-widest text-fg-subtle">
                              More Natural Everyday Phrasing
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(
                                  feedback.natural_version,
                                  "natural"
                                )
                              }
                              className="rounded-md border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
                            >
                              {copiedTarget === "natural" ? "Copied ✓" : "Copy"}
                            </button>
                          </div>
                          <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-fg-secondary">
                            {feedback.natural_version}
                          </p>
                        </div>
                      )}

                    {feedback.syntax_rules.length > 0 && (
                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-fg-subtle">
                          Syntax Rules Applied
                        </p>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {feedback.syntax_rules.map((rule) => (
                            <div
                              key={`${rule.name}-${rule.pattern}`}
                              className="rounded-xl border border-line-subtle bg-surface-subtle p-3.5"
                            >
                              <p className="text-xs font-semibold text-fg">
                                {rule.name}
                              </p>
                              <p className="mt-1 font-mono text-[11px] text-fg-secondary">
                                {rule.pattern}
                              </p>
                              <p className="mt-1.5 text-xs text-fg-muted">
                                {rule.short_tip}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* -------------------------------------------------------
                    TAB 3: USEFUL WORDS (ONE-CLICK SAVE TO WORD BUFFER)
                   ------------------------------------------------------- */}
                {activeTab === "words" && (
                  <div className="space-y-3">
                    {feedback.suggested_words.length === 0 ? (
                      <p className="rounded-xl border border-line-subtle bg-surface-subtle p-4 text-xs text-fg-muted">
                        No extra vocabulary suggestions for this note.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {feedback.suggested_words.map((item) => {
                          const key = item.word.toLowerCase();
                          const isSaved = savedWordKeys.has(key);
                          const isSaving = savingWordKey === key;
                          return (
                            <div
                              key={item.word}
                              className="flex flex-col justify-between rounded-xl border border-line-subtle bg-surface-subtle p-3.5"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="text-sm font-semibold text-fg">
                                    {item.word}
                                  </h4>
                                  <button
                                    type="button"
                                    disabled={isSaved || isSaving}
                                    onClick={() => void onSaveSuggestedWord(item)}
                                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                                      isSaved
                                        ? "border border-line bg-surface-muted text-fg-subtle"
                                        : "bg-accent text-accent-fg hover:bg-accent-hover disabled:bg-disabled-solid"
                                    }`}
                                  >
                                    {isSaved
                                      ? "Saved ✓"
                                      : isSaving
                                      ? "Saving..."
                                      : "+ Save to Buffer"}
                                  </button>
                                </div>
                                <p className="mt-1 text-xs text-fg-secondary">
                                  {item.meaning}
                                </p>
                                <p className="mt-1.5 text-xs italic text-fg-muted">
                                  &ldquo;{item.example}&rdquo;
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Transparent Notice When Using Built-in Local Coach */}
                {feedback.ai_source === "local_coach" && (
                  <p className="rounded-xl border border-warning-line bg-warning-subtle px-3.5 py-2 text-[11px] text-warning-fg">
                    Using the built-in local Syntax Coach (works offline with no API
                    key). Add a free <code className="font-mono">GEMINI_API_KEY</code>{" "}
                    or <code className="font-mono">GROQ_API_KEY</code> in{" "}
                    <code className="font-mono">backend/.env</code> for full LLM
                    rewrites and deeper grammar coaching.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
