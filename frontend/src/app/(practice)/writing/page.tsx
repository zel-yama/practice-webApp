"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import DailyNoteCard from "@/components/DailyNoteCard";
import { usePracticeUser } from "@/components/PracticeShell";
import WritingGuide from "@/components/WritingGuide";
import { apiFetch } from "@/lib/api";
import type { WordCategoryListResponse } from "@/lib/words";
import {
  countWords,
  type DailyNote,
  type DailyNoteDeleteResponse,
  type DailyNoteListResponse,
  formatFullNoteDate,
  getCalendarParts,
  getTodayIsoDate,
  MAX_NOTE_CONTENT_LENGTH,
  MAX_NOTE_TITLE_LENGTH,
  type NoteFormErrors,
  type SuggestedWord,
  validateNoteForm,
  type WritingStarterPrompt,
} from "@/lib/writing";

export default function WritingPage() {
  const { user, token } = usePracticeUser();

  // Keep latest JWT in a ref so silent token refreshes never interrupt writing.
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Notes list & stats
  const [notes, setNotes] = useState<DailyNote[]>([]);
  const [totalNotes, setTotalNotes] = useState(0);
  const [streakDays, setStreakDays] = useState(0);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);
  const [isLoadingNotes, setIsLoadingNotes] = useState(true);
  const [notesError, setNotesError] = useState<string | null>(null);

  // Search filter
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  // Guide & composer visibility
  const [isGuideOpen, setIsGuideOpen] = useState(true);
  const [isComposerOpen, setIsComposerOpen] = useState(true);
  const hasInitializedUiRef = useRef(false);

  // New day card form state
  const [noteDateInput, setNoteDateInput] = useState(() => getTodayIsoDate());
  const [titleInput, setTitleInput] = useState("");
  const [contentInput, setContentInput] = useState("");
  const [formErrors, setFormErrors] = useState<NoteFormErrors>({});
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);
  const [isCreatingNote, setIsCreatingNote] = useState(false);

  // Active card mutation state
  const [isAnalyzingCard, setIsAnalyzingCard] = useState(false);
  const [isUpdatingCard, setIsUpdatingCard] = useState(false);
  const [isDeletingCard, setIsDeletingCard] = useState(false);
  const [actionBanner, setActionBanner] = useState<{
    tone: "info" | "error";
    text: string;
  } | null>(null);

  // Word Buffer integration state (save suggested words in 1 click)
  const [defaultWordCategoryId, setDefaultWordCategoryId] = useState<
    number | null
  >(null);
  const [savedWordKeys, setSavedWordKeys] = useState<Set<string>>(new Set());
  const [savingWordKey, setSavingWordKey] = useState<string | null>(null);

  const composerRef = useRef<HTMLElement | null>(null);
  const activeCardRef = useRef<HTMLDivElement | null>(null);

  const fetchNotesData = useCallback(async (searchQuery: string) => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) {
      params.set("search", searchQuery.trim());
    }
    const queryString = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<DailyNoteListResponse>(`/api/writing/notes${queryString}`, {
      headers: {
        Authorization: `Bearer ${tokenRef.current}`,
      },
    });
  }, []);

  const applyNotesData = useCallback((data: DailyNoteListResponse) => {
    setNotes(data.items);
    setTotalNotes(data.total);
    setStreakDays(data.streak_days);
    setReviewedCount(data.reviewed_count);

    setSelectedNoteId((currentId) => {
      if (currentId && data.items.some((item) => item.id === currentId)) {
        return currentId;
      }
      return data.items[0]?.id ?? null;
    });

    if (!hasInitializedUiRef.current) {
      hasInitializedUiRef.current = true;
      // Keep the guide open for brand-new writers; collapse cleanly once they have cards.
      setIsGuideOpen(data.total === 0);
      setIsComposerOpen(data.total === 0);
    }
  }, []);

  const loadNotes = useCallback(
    async (searchQuery: string) => {
      setIsLoadingNotes(true);
      setNotesError(null);
      try {
        const data = await fetchNotesData(searchQuery);
        applyNotesData(data);
      } catch (error) {
        setNotesError(
          error instanceof Error
            ? error.message
            : "Could not load your daily writing notes."
        );
      } finally {
        setIsLoadingNotes(false);
      }
    },
    [applyNotesData, fetchNotesData]
  );

  useEffect(() => {
    let cancelled = false;

    async function syncNotes() {
      try {
        const data = await fetchNotesData(appliedSearch);
        if (cancelled) {
          return;
        }
        setNotesError(null);
        applyNotesData(data);
      } catch (error) {
        if (cancelled) {
          return;
        }
        setNotesError(
          error instanceof Error
            ? error.message
            : "Could not load your daily writing notes."
        );
      } finally {
        if (!cancelled) {
          setIsLoadingNotes(false);
        }
      }
    }

    void syncNotes();

    return () => {
      cancelled = true;
    };
  }, [appliedSearch, applyNotesData, fetchNotesData]);

  const activeNote = useMemo(
    () => notes.find((item) => item.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  // Detect if the user already has a saved card for the currently chosen composer date.
  const existingCardForChosenDate = useMemo(
    () => notes.find((item) => item.note_date === noteDateInput) ?? null,
    [notes, noteDateInput]
  );

  function handlePickStarterPrompt(prompt: WritingStarterPrompt) {
    setIsComposerOpen(true);
    setTitleInput((current) => (current.trim() ? current : prompt.suggestedTitle));
    setContentInput((current) => (current.trim() ? current : prompt.starterText));
    setFormErrors({});
    setFormSubmitError(null);
    window.setTimeout(() => {
      composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  async function handleCreateNote(event: FormEvent, runAiReview: boolean) {
    event.preventDefault();
    setFormSubmitError(null);
    setActionBanner(null);

    const errors = validateNoteForm({
      noteDate: noteDateInput,
      title: titleInput,
      content: contentInput,
    });
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    setIsCreatingNote(true);

    try {
      const created = await apiFetch<DailyNote>("/api/writing/notes", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({
          note_date: noteDateInput,
          title: titleInput.trim(),
          content: contentInput.trim(),
          run_ai_review: runAiReview,
        }),
      });

      setTitleInput("");
      setContentInput("");
      setIsComposerOpen(false);
      setSelectedNoteId(created.id);
      setActionBanner({
        tone: "info",
        text: runAiReview
          ? `Saved "${created.title}" and generated your step-by-step syntax lessons.`
          : `Saved draft "${created.title}" for ${formatFullNoteDate(created.note_date)}.`,
      });
      await loadNotes(appliedSearch);
      window.setTimeout(() => {
        activeCardRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 60);
    } catch (error) {
      setFormSubmitError(
        error instanceof Error
          ? error.message
          : "Could not save your daily note card."
      );
    } finally {
      setIsCreatingNote(false);
    }
  }

  async function handleAnalyzeCard(noteId: number) {
    setIsAnalyzingCard(true);
    setActionBanner(null);
    try {
      const updated = await apiFetch<DailyNote>(
        `/api/writing/notes/${noteId}/analyze`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
        }
      );
      setNotes((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      await loadNotes(appliedSearch);
      setActionBanner({
        tone: "info",
        text: "AI syntax feedback updated! Step through the micro-lessons below your paragraph.",
      });
    } catch (error) {
      setActionBanner({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Could not analyze this note right now.",
      });
    } finally {
      setIsAnalyzingCard(false);
    }
  }

  async function handleUpdateCard(
    noteId: number,
    payload: {
      note_date: string;
      title: string;
      content: string;
      run_ai_review: boolean;
    }
  ): Promise<boolean> {
    setIsUpdatingCard(true);
    setActionBanner(null);
    try {
      const updated = await apiFetch<DailyNote>(`/api/writing/notes/${noteId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify(payload),
      });
      setNotes((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      await loadNotes(appliedSearch);
      setActionBanner({
        tone: "info",
        text: payload.run_ai_review
          ? "Updated your day card and refreshed your micro-lessons."
          : "Saved your edits to this day card.",
      });
      return true;
    } catch (error) {
      setActionBanner({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Could not update this daily note card.",
      });
      return false;
    } finally {
      setIsUpdatingCard(false);
    }
  }

  async function handleDeleteCard(noteId: number) {
    setIsDeletingCard(true);
    setActionBanner(null);
    try {
      await apiFetch<DailyNoteDeleteResponse>(`/api/writing/notes/${noteId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
      });
      setActionBanner({
        tone: "info",
        text: "Daily note card deleted.",
      });
      await loadNotes(appliedSearch);
    } catch (error) {
      setActionBanner({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Could not delete this daily note card.",
      });
    } finally {
      setIsDeletingCard(false);
    }
  }

  async function ensureDefaultWordCategoryId(): Promise<number> {
    if (defaultWordCategoryId) {
      return defaultWordCategoryId;
    }
    const categoriesData = await apiFetch<WordCategoryListResponse>(
      "/api/words/categories",
      {
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
      }
    );
    const dailyLife =
      categoriesData.categories.find(
        (cat) => cat.name.toLowerCase() === "daily life"
      ) ?? categoriesData.categories[0];

    if (!dailyLife) {
      throw new Error("Could not find a Word Buffer category.");
    }
    setDefaultWordCategoryId(dailyLife.id);
    return dailyLife.id;
  }

  async function handleSaveSuggestedWord(item: SuggestedWord) {
    const key = item.word.toLowerCase();
    setSavingWordKey(key);
    setActionBanner(null);
    try {
      const categoryId = await ensureDefaultWordCategoryId();
      await apiFetch("/api/words", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({
          word: item.word,
          meaning: item.meaning,
          example: item.example,
          category_id: categoryId,
        }),
      });
      setSavedWordKeys((prev) => new Set(prev).add(key));
      setActionBanner({
        tone: "info",
        text: `Saved "${item.word}" to your Word Buffer (Daily Life).`,
      });
    } catch (error) {
      setActionBanner({
        tone: "error",
        text:
          error instanceof Error
            ? error.message
            : "Could not save this word to your Word Buffer.",
      });
    } finally {
      setSavingWordKey(null);
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setAppliedSearch(searchInput);
  }

  return (
    <div className="space-y-6">
      {/* =================================================================
          PAGE HEADER & QUICK STATS
         ================================================================= */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-fg-subtle">
              Skill 03 • Writing ({user.english_level})
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg">
              Daily Writing Notes
            </h1>
            <p className="mt-1 max-w-xl text-sm text-fg-muted">
              Create one structured card for any day, give it a title, and learn
              English syntax step by step right beneath your paragraph.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsGuideOpen((open) => !open)}
              className="rounded-lg border border-line bg-surface-subtle px-3.5 py-2 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
            >
              {isGuideOpen ? "Hide Guide" : "Show Guide"}
            </button>
            <button
              type="button"
              onClick={() => setIsComposerOpen((open) => !open)}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
            >
              {isComposerOpen ? "Close New Card" : "+ New Day Card"}
            </button>
          </div>
        </div>

        {/* Compact Progress Strip */}
        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line-subtle pt-4">
          <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
            <p className="text-[11px] uppercase tracking-wider text-fg-subtle">
              Saved Days
            </p>
            <p className="mt-0.5 text-lg font-semibold text-fg">{totalNotes}</p>
          </div>
          <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
            <p className="text-[11px] uppercase tracking-wider text-fg-subtle">
              Current Streak
            </p>
            <p className="mt-0.5 text-lg font-semibold text-fg">
              {streakDays} {streakDays === 1 ? "day" : "days"}
            </p>
          </div>
          <div className="rounded-xl border border-line-subtle bg-surface-subtle px-3.5 py-2.5">
            <p className="text-[11px] uppercase tracking-wider text-fg-subtle">
              AI Reviewed
            </p>
            <p className="mt-0.5 text-lg font-semibold text-fg">
              {reviewedCount}
            </p>
          </div>
        </div>
      </section>

      {/* =================================================================
          USER GUIDE (Collapsible)
         ================================================================= */}
      <WritingGuide
        isOpen={isGuideOpen}
        onToggle={() => setIsGuideOpen((open) => !open)}
        onPickPrompt={handlePickStarterPrompt}
      />

      {/* =================================================================
          CREATE A NEW DAY CARD COMPOSER
         ================================================================= */}
      {isComposerOpen && (
        <section
          ref={composerRef}
          className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-fg-subtle">
                New Day Card
              </p>
              <h2 className="mt-0.5 text-lg font-semibold text-fg">
                Write a Note for Any Day
              </h2>
            </div>
            <span className="rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium text-fg-secondary">
              1 Card = 1 Day
            </span>
          </div>

          <form
            onSubmit={(event) => void handleCreateNote(event, true)}
            className="mt-5 space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="new-note-date"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-muted"
                >
                  Choose Date
                </label>
                <input
                  id="new-note-date"
                  type="date"
                  value={noteDateInput}
                  onChange={(event) => {
                    setNoteDateInput(event.target.value);
                    setFormErrors((prev) => ({ ...prev, noteDate: undefined }));
                    setFormSubmitError(null);
                  }}
                  className="w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-fg focus:border-line-strong focus:outline-none"
                />
                {formErrors.noteDate && (
                  <p className="mt-1 text-xs text-danger-fg">
                    {formErrors.noteDate}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="new-note-title"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-fg-muted"
                >
                  Day Title
                </label>
                <input
                  id="new-note-title"
                  type="text"
                  maxLength={MAX_NOTE_TITLE_LENGTH}
                  value={titleInput}
                  onChange={(event) => {
                    setTitleInput(event.target.value);
                    setFormErrors((prev) => ({ ...prev, title: undefined }));
                  }}
                  placeholder="e.g., A productive rainy morning at the cafe"
                  className="w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none"
                />
                {formErrors.title && (
                  <p className="mt-1 text-xs text-danger-fg">
                    {formErrors.title}
                  </p>
                )}
              </div>
            </div>

            {/* Friendly Duplicate-Date Guard */}
            {existingCardForChosenDate && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-line bg-warning-subtle px-4 py-2.5 text-xs text-warning-fg">
                <span>
                  You already have a card for{" "}
                  <strong>{formatFullNoteDate(noteDateInput)}</strong> (&ldquo;
                  {existingCardForChosenDate.title}&rdquo;). Pick another date or
                  open that card to edit it.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNoteId(existingCardForChosenDate.id);
                    setIsComposerOpen(false);
                    window.setTimeout(() => {
                      activeCardRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    }, 50);
                  }}
                  className="rounded-md border border-warning-line bg-surface px-2.5 py-1 text-xs font-semibold text-fg transition hover:border-line-strong"
                >
                  Open Existing Card
                </button>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="new-note-content"
                  className="text-xs font-medium uppercase tracking-wide text-fg-muted"
                >
                  Your Daily Paragraph
                </label>
                <span className="text-xs text-fg-subtle">
                  {countWords(contentInput)} words • {contentInput.length}/
                  {MAX_NOTE_CONTENT_LENGTH}
                </span>
              </div>
              <textarea
                id="new-note-content"
                rows={5}
                maxLength={MAX_NOTE_CONTENT_LENGTH}
                value={contentInput}
                onChange={(event) => {
                  setContentInput(event.target.value);
                  setFormErrors((prev) => ({ ...prev, content: undefined }));
                }}
                placeholder="Write 3–5 sentences about your day. Example: Yesterday i go to the park with my freind and we was talking alot about our plans..."
                className="w-full rounded-xl border border-line bg-input p-3.5 text-sm leading-relaxed text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none"
              />
              {formErrors.content && (
                <p className="mt-1 text-xs text-danger-fg">
                  {formErrors.content}
                </p>
              )}
            </div>

            {formSubmitError && (
              <div className="rounded-xl border border-danger-line bg-danger-subtle px-4 py-2.5 text-xs text-danger-fg-strong">
                {formSubmitError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-fg-subtle">
                AI will show one small lesson at a time under your paragraph.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isCreatingNote || Boolean(existingCardForChosenDate)}
                  onClick={(event) => void handleCreateNote(event, false)}
                  className="rounded-lg border border-line-strong bg-surface px-4 py-2.5 text-xs font-medium text-fg transition hover:bg-surface-muted disabled:opacity-40"
                >
                  Save Draft Only
                </button>
                <button
                  type="submit"
                  disabled={isCreatingNote || Boolean(existingCardForChosenDate)}
                  className="rounded-lg bg-accent px-5 py-2.5 text-xs font-medium text-accent-fg transition hover:bg-accent-hover disabled:bg-disabled-solid"
                >
                  {isCreatingNote
                    ? "Saving & Checking Syntax..."
                    : "Save & Check with AI"}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Feedback Banner */}
      {actionBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            actionBanner.tone === "error"
              ? "border-danger-line bg-danger-subtle text-danger-fg-strong"
              : "border-line bg-surface text-fg-secondary"
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-fg-subtle hover:text-fg"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================
          SAVED DAY CARDS LIBRARY
         ================================================================= */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg">
              Your Saved Day Cards
            </h2>
            <p className="text-xs text-fg-subtle">
              Select any day card to read your paragraph and step through its AI
              micro-lessons.
            </p>
          </div>

          {totalNotes > 0 && (
            <form
              onSubmit={handleSearchSubmit}
              className="flex w-full items-center gap-2 sm:w-auto"
            >
              <input
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search titles or notes..."
                className="w-full rounded-lg border border-line bg-input px-3 py-1.5 text-xs text-fg placeholder:text-fg-faint focus:border-line-strong focus:outline-none sm:w-56"
              />
              <button
                type="submit"
                className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:border-line-hover hover:text-fg"
              >
                Search
              </button>
              {appliedSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setAppliedSearch("");
                  }}
                  className="text-xs text-fg-subtle underline hover:text-fg"
                >
                  Clear
                </button>
              )}
            </form>
          )}
        </div>

        {notesError && (
          <div className="rounded-xl border border-danger-line bg-danger-subtle p-4 text-xs text-danger-fg-strong">
            {notesError}
          </div>
        )}

        {isLoadingNotes ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-24 animate-pulse rounded-xl border border-line-subtle bg-skeleton"
              />
            ))}
          </div>
        ) : notes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
            <p className="text-sm font-semibold text-fg">
              {appliedSearch
                ? `No day cards match "${appliedSearch}".`
                : "No daily note cards saved yet"}
            </p>
            <p className="mt-1 text-xs text-fg-muted">
              {appliedSearch
                ? "Try another search word or clear the filter."
                : "Create your first day card above — even 3 sentences is a great start!"}
            </p>
            {!appliedSearch && !isComposerOpen && (
              <button
                type="button"
                onClick={() => setIsComposerOpen(true)}
                className="mt-4 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
              >
                + Create First Day Card
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Compact Day Card Selector Grid */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {notes.map((item) => {
                const cal = getCalendarParts(item.note_date);
                const isSelected = item.id === activeNote?.id;
                const lessonCount = item.feedback?.lessons.length ?? 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedNoteId(item.id)}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? "border-line-strong bg-surface shadow-sm"
                        : "border-line bg-surface hover:border-line-hover"
                    }`}
                  >
                    <div
                      className={`flex w-11 shrink-0 flex-col items-center justify-center rounded-lg py-1 text-center ${
                        isSelected
                          ? "bg-accent text-accent-fg"
                          : "border border-line-subtle bg-surface-subtle text-fg"
                      }`}
                    >
                      <span className="text-[9px] font-semibold tracking-wider opacity-80">
                        {cal.monthShort}
                      </span>
                      <span className="text-base leading-tight font-bold">
                        {cal.dayNumber}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-fg">
                        {item.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-fg-muted">
                        {item.content}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-fg-subtle">
                        <span>{item.word_count}w</span>
                        <span>•</span>
                        <span>
                          {item.feedback
                            ? lessonCount === 0
                              ? "Clean syntax"
                              : `${lessonCount} ${
                                  lessonCount === 1 ? "lesson" : "lessons"
                                }`
                            : "Draft"}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Well-Structured Day Card */}
            {activeNote && (
              <div ref={activeCardRef} className="pt-2">
                <DailyNoteCard
                  key={`${activeNote.id}-${activeNote.updated_at}`}
                  note={activeNote}
                  isAnalyzing={isAnalyzingCard}
                  isUpdating={isUpdatingCard}
                  isDeleting={isDeletingCard}
                  savedWordKeys={savedWordKeys}
                  savingWordKey={savingWordKey}
                  onAnalyze={handleAnalyzeCard}
                  onUpdate={handleUpdateCard}
                  onDelete={handleDeleteCard}
                  onSaveSuggestedWord={handleSaveSuggestedWord}
                />
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
