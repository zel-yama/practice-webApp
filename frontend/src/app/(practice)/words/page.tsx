"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { usePracticeUser } from "@/components/PracticeShell";
import { apiFetch } from "@/lib/api";
import {
  formatWordDate,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_CUSTOM_CATEGORIES,
  MAX_EXAMPLE_LENGTH,
  MAX_MEANING_LENGTH,
  MAX_WORD_LENGTH,
  MAX_WORDS_PER_USER,
  normalizeSpaces,
  type SavedWord,
  type SavedWordDeleteResponse,
  type SavedWordListResponse,
  validateCategoryName,
  validateWordForm,
  type WordCategory,
  type WordCategoryDeleteResponse,
  type WordCategoryListResponse,
  type WordFormErrors,
  WORDS_PAGE_SIZE,
} from "@/lib/words";

type ActiveTab = "add" | "browse";
type SelectedCategoryView = number | "all" | null;

export default function WordsBufferPage() {
  const { token } = usePracticeUser();

  // Keep latest JWT in a ref so silent token refreshes do not interrupt active views.
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Top-level tab & drill-down state: Categories -> List Words -> Word Card
  const [activeTab, setActiveTab] = useState<ActiveTab>("add");
  const [selectedCategory, setSelectedCategory] =
    useState<SelectedCategoryView>(null);
  const [activeWordCard, setActiveWordCard] = useState<SavedWord | null>(null);

  // Categories & limits metadata
  const [categories, setCategories] = useState<WordCategory[]>([]);
  const [fixedCount, setFixedCount] = useState(5);
  const [customCount, setCustomCount] = useState(0);
  const [maxCustomCategories, setMaxCustomCategories] = useState(
    MAX_CUSTOM_CATEGORIES
  );
  const [totalWords, setTotalWords] = useState(0);
  const [maxWords, setMaxWords] = useState(MAX_WORDS_PER_USER);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  // Add Word form state
  const [wordInput, setWordInput] = useState("");
  const [meaningInput, setMeaningInput] = useState("");
  const [exampleInput, setExampleInput] = useState("");
  const [categoryIdInput, setCategoryIdInput] = useState("");
  const [formErrors, setFormErrors] = useState<WordFormErrors>({});
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<{
    message: string;
    categoryId: number;
  } | null>(null);
  const [isSubmittingWord, setIsSubmittingWord] = useState(false);

  // Category CRUD state (create, rename, delete)
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryError, setNewCategoryError] = useState<string | null>(null);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [categoryFeedback, setCategoryFeedback] = useState<string | null>(null);

  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(
    null
  );
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [editingCategoryError, setEditingCategoryError] = useState<
    string | null
  >(null);
  const [isSavingCategory, setIsSavingCategory] = useState(false);

  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<
    number | null
  >(null);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);

  // Words list & pagination state (Level 2)
  const [words, setWords] = useState<SavedWord[]>([]);
  const [wordsTotal, setWordsTotal] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [isLoadingWords, setIsLoadingWords] = useState(false);
  const [wordsError, setWordsError] = useState<string | null>(null);

  // Word Card edit & delete state (Level 3)
  const [isEditingWord, setIsEditingWord] = useState(false);
  const [editWordInput, setEditWordInput] = useState("");
  const [editMeaningInput, setEditMeaningInput] = useState("");
  const [editExampleInput, setEditExampleInput] = useState("");
  const [editCategoryIdInput, setEditCategoryIdInput] = useState("");
  const [editWordErrors, setEditWordErrors] = useState<WordFormErrors>({});
  const [editWordServerError, setEditWordServerError] = useState<string | null>(
    null
  );
  const [isUpdatingWord, setIsUpdatingWord] = useState(false);
  const [confirmDeleteWord, setConfirmDeleteWord] = useState(false);
  const [isDeletingWord, setIsDeletingWord] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const data = await apiFetch<WordCategoryListResponse>(
        "/api/words/categories",
        {
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
        }
      );

      setCategories(data.categories);
      setFixedCount(data.fixed_count);
      setCustomCount(data.custom_count);
      setMaxCustomCategories(data.max_custom_categories);
      setTotalWords(data.total_words);
      setMaxWords(data.max_words);
      setCategoriesError(null);

      setCategoryIdInput((prev) => {
        if (prev && data.categories.some((cat) => String(cat.id) === prev)) {
          return prev;
        }
        return data.categories[0] ? String(data.categories[0].id) : "";
      });
    } catch (err) {
      setCategoriesError(
        err instanceof Error
          ? err.message
          : "Could not load your word categories."
      );
    } finally {
      setIsLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchInitialCategories() {
      try {
        const data = await apiFetch<WordCategoryListResponse>(
          "/api/words/categories",
          {
            headers: {
              Authorization: `Bearer ${tokenRef.current}`,
            },
          }
        );

        if (cancelled) {
          return;
        }

        setCategories(data.categories);
        setFixedCount(data.fixed_count);
        setCustomCount(data.custom_count);
        setMaxCustomCategories(data.max_custom_categories);
        setTotalWords(data.total_words);
        setMaxWords(data.max_words);
        setCategoriesError(null);

        setCategoryIdInput((prev) => {
          if (prev && data.categories.some((cat) => String(cat.id) === prev)) {
            return prev;
          }
          return data.categories[0] ? String(data.categories[0].id) : "";
        });
      } catch (err) {
        if (!cancelled) {
          setCategoriesError(
            err instanceof Error
              ? err.message
              : "Could not load your word categories."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingCategories(false);
        }
      }
    }

    void fetchInitialCategories();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadWords = useCallback(
    async (categoryView: SelectedCategoryView, page: number, search: string) => {
      if (categoryView === null) {
        return;
      }

      const params = new URLSearchParams({
        page: String(page),
        page_size: String(WORDS_PAGE_SIZE),
      });
      if (typeof categoryView === "number") {
        params.set("category_id", String(categoryView));
      }
      if (search.trim()) {
        params.set("search", search.trim());
      }

      try {
        const data = await apiFetch<SavedWordListResponse>(
          `/api/words?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokenRef.current}`,
            },
          }
        );

        setWords(data.items);
        setWordsTotal(data.total);
        setCurrentPage(data.page);
        setTotalPages(data.total_pages);
        setTotalWords(data.total_user_words);
        setMaxWords(data.max_words);
        setWordsError(null);
      } catch (err) {
        setWords([]);
        setWordsError(
          err instanceof Error ? err.message : "Could not load saved words."
        );
      } finally {
        setIsLoadingWords(false);
      }
    },
    []
  );

  useEffect(() => {
    if (activeTab !== "browse" || selectedCategory === null) {
      return;
    }

    let cancelled = false;

    async function fetchCategoryWords() {
      const params = new URLSearchParams({
        page: String(currentPage),
        page_size: String(WORDS_PAGE_SIZE),
      });
      if (typeof selectedCategory === "number") {
        params.set("category_id", String(selectedCategory));
      }
      if (appliedSearch.trim()) {
        params.set("search", appliedSearch.trim());
      }

      try {
        const data = await apiFetch<SavedWordListResponse>(
          `/api/words?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${tokenRef.current}`,
            },
          }
        );

        if (cancelled) {
          return;
        }

        setWords(data.items);
        setWordsTotal(data.total);
        setCurrentPage(data.page);
        setTotalPages(data.total_pages);
        setTotalWords(data.total_user_words);
        setMaxWords(data.max_words);
        setWordsError(null);
      } catch (err) {
        if (!cancelled) {
          setWords([]);
          setWordsError(
            err instanceof Error ? err.message : "Could not load saved words."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingWords(false);
        }
      }
    }

    void fetchCategoryWords();
    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedCategory, currentPage, appliedSearch]);

  const fixedCategories = categories.filter((cat) => cat.is_fixed);
  const customCategories = categories.filter((cat) => !cat.is_fixed);
  const isBufferFull = totalWords >= maxWords;
  const isCustomLimitReached = customCount >= maxCustomCategories;
  const usagePercent = Math.min(
    100,
    maxWords > 0 ? Math.round((totalWords / maxWords) * 100) : 0
  );

  const selectedCategoryObj =
    typeof selectedCategory === "number"
      ? categories.find((cat) => cat.id === selectedCategory) ?? null
      : null;

  // --- Add Word Handlers ---
  async function handleAddWordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormSubmitError(null);
    setFormSuccess(null);

    if (isBufferFull) {
      setFormSubmitError(
        `Your Word Buffer is full (${maxWords} words max). Delete a word to add a new one.`
      );
      return;
    }

    const errors = validateWordForm({
      word: wordInput,
      meaning: meaningInput,
      example: exampleInput,
      categoryId: categoryIdInput,
    });
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmittingWord(true);
    try {
      const created = await apiFetch<SavedWord>("/api/words", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({
          word: normalizeSpaces(wordInput),
          meaning: normalizeSpaces(meaningInput),
          example: normalizeSpaces(exampleInput),
          category_id: Number(categoryIdInput),
        }),
      });

      setWordInput("");
      setMeaningInput("");
      setExampleInput("");
      setFormErrors({});
      setFormSuccess({
        message: `Saved "${created.word}" to ${created.category_name}.`,
        categoryId: created.category_id,
      });

      await loadCategories();
    } catch (err) {
      setFormSubmitError(
        err instanceof Error ? err.message : "Could not save this word."
      );
    } finally {
      setIsSubmittingWord(false);
    }
  }

  // --- Category CRUD Handlers ---
  async function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNewCategoryError(null);
    setCategoryFeedback(null);

    if (isCustomLimitReached) {
      setNewCategoryError(
        `You reached the limit of ${maxCustomCategories} custom categories.`
      );
      return;
    }

    const validationError = validateCategoryName(newCategoryName, categories);
    if (validationError) {
      setNewCategoryError(validationError);
      return;
    }

    setIsCreatingCategory(true);
    try {
      const created = await apiFetch<WordCategory>("/api/words/categories", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenRef.current}`,
        },
        body: JSON.stringify({ name: normalizeSpaces(newCategoryName) }),
      });

      setNewCategoryName("");
      setCategoryFeedback(`Created custom category "${created.name}".`);
      await loadCategories();
    } catch (err) {
      setNewCategoryError(
        err instanceof Error ? err.message : "Could not create category."
      );
    } finally {
      setIsCreatingCategory(false);
    }
  }

  function startEditingCategory(category: WordCategory) {
    setEditingCategoryId(category.id);
    setEditingCategoryName(category.name);
    setEditingCategoryError(null);
    setConfirmDeleteCategoryId(null);
    setCategoryFeedback(null);
  }

  async function handleSaveCategoryRename(categoryId: number) {
    setEditingCategoryError(null);
    setCategoryFeedback(null);

    const validationError = validateCategoryName(
      editingCategoryName,
      categories,
      categoryId
    );
    if (validationError) {
      setEditingCategoryError(validationError);
      return;
    }

    setIsSavingCategory(true);
    try {
      const updated = await apiFetch<WordCategory>(
        `/api/words/categories/${categoryId}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: JSON.stringify({ name: normalizeSpaces(editingCategoryName) }),
        }
      );

      setEditingCategoryId(null);
      setEditingCategoryName("");
      setCategoryFeedback(`Renamed category to "${updated.name}".`);
      await loadCategories();
    } catch (err) {
      setEditingCategoryError(
        err instanceof Error ? err.message : "Could not rename category."
      );
    } finally {
      setIsSavingCategory(false);
    }
  }

  async function handleDeleteCategory(categoryId: number) {
    setIsDeletingCategory(true);
    setCategoryFeedback(null);
    setCategoriesError(null);

    try {
      const result = await apiFetch<WordCategoryDeleteResponse>(
        `/api/words/categories/${categoryId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
        }
      );

      setConfirmDeleteCategoryId(null);
      if (selectedCategory === categoryId) {
        setSelectedCategory(null);
        setActiveWordCard(null);
      }

      const movedText =
        result.moved_words_count > 0
          ? ` ${result.moved_words_count} word(s) moved to "${result.fallback_category_name}".`
          : "";
      setCategoryFeedback(`Custom category deleted.${movedText}`);

      await loadCategories();
    } catch (err) {
      setCategoriesError(
        err instanceof Error ? err.message : "Could not delete category."
      );
    } finally {
      setIsDeletingCategory(false);
    }
  }

  // --- Navigation Helpers (Pages -> Category -> List Words -> Word Card) ---
  function openCategory(view: SelectedCategoryView) {
    setActiveTab("browse");
    setSelectedCategory(view);
    setActiveWordCard(null);
    setIsEditingWord(false);
    setConfirmDeleteWord(false);
    setSearchInput("");
    setAppliedSearch("");
    setCurrentPage(1);
    setWordsError(null);
    if (view !== null) {
      setIsLoadingWords(true);
    }
  }

  function openWordCard(item: SavedWord) {
    setActiveWordCard(item);
    setIsEditingWord(false);
    setConfirmDeleteWord(false);
    setEditWordErrors({});
    setEditWordServerError(null);
  }

  function startEditingWordCard(item: SavedWord) {
    setEditWordInput(item.word);
    setEditMeaningInput(item.meaning);
    setEditExampleInput(item.example);
    setEditCategoryIdInput(String(item.category_id));
    setEditWordErrors({});
    setEditWordServerError(null);
    setConfirmDeleteWord(false);
    setIsEditingWord(true);
  }

  async function handleUpdateWordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeWordCard) {
      return;
    }

    setEditWordServerError(null);
    const errors = validateWordForm({
      word: editWordInput,
      meaning: editMeaningInput,
      example: editExampleInput,
      categoryId: editCategoryIdInput,
    });
    setEditWordErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsUpdatingWord(true);
    try {
      const updated = await apiFetch<SavedWord>(
        `/api/words/${activeWordCard.id}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
          body: JSON.stringify({
            word: normalizeSpaces(editWordInput),
            meaning: normalizeSpaces(editMeaningInput),
            example: normalizeSpaces(editExampleInput),
            category_id: Number(editCategoryIdInput),
          }),
        }
      );

      setActiveWordCard(updated);
      setIsEditingWord(false);
      await loadCategories();
      if (selectedCategory !== null) {
        await loadWords(selectedCategory, currentPage, appliedSearch);
      }
    } catch (err) {
      setEditWordServerError(
        err instanceof Error ? err.message : "Could not update this word."
      );
    } finally {
      setIsUpdatingWord(false);
    }
  }

  async function handleDeleteWordCard() {
    if (!activeWordCard) {
      return;
    }

    setIsDeletingWord(true);
    setEditWordServerError(null);
    try {
      await apiFetch<SavedWordDeleteResponse>(
        `/api/words/${activeWordCard.id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${tokenRef.current}`,
          },
        }
      );

      setActiveWordCard(null);
      setConfirmDeleteWord(false);
      setIsEditingWord(false);
      await loadCategories();
      if (selectedCategory !== null) {
        await loadWords(selectedCategory, currentPage, appliedSearch);
      }
    } catch (err) {
      setEditWordServerError(
        err instanceof Error ? err.message : "Could not delete this word."
      );
    } finally {
      setIsDeletingWord(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWordsError(null);
    setIsLoadingWords(true);
    setCurrentPage(1);
    setAppliedSearch(searchInput.trim());
  }

  function jumpToAddInCategory(categoryId: number) {
    setCategoryIdInput(String(categoryId));
    setFormSuccess(null);
    setFormSubmitError(null);
    setActiveTab("add");
  }

  return (
    <div className="space-y-6">
      {/* Header & Buffer Capacity Summary */}
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-block rounded-full border border-line bg-surface-muted px-3 py-1 text-xs font-medium uppercase tracking-widest text-fg-secondary">
              Vocabulary • Personal Buffer
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              Word Buffer
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-fg-muted">
              Save new English words with meanings and example sentences,
              organize them into categories, and review each word card anytime.
            </p>
          </div>

          {/* Capacity & Category Limits Badge */}
          <div className="w-full rounded-xl border border-line-subtle bg-surface-subtle p-4 sm:w-64">
            <div className="flex items-center justify-between text-xs font-medium text-fg-secondary">
              <span>Buffer Capacity</span>
              <span
                className={
                  isBufferFull
                    ? "font-semibold text-danger-fg"
                    : "text-fg"
                }
              >
                {totalWords} / {maxWords} words
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-skeleton">
              <div
                className={`h-full rounded-full transition-all ${
                  isBufferFull ? "bg-danger" : "bg-accent"
                }`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-fg-subtle">
              {fixedCount} fixed • {customCount} / {maxCustomCategories} custom
              categories
            </p>
          </div>
        </div>

        {/* Main Page Tabs */}
        <div
          role="tablist"
          aria-label="Word Buffer sections"
          className="mt-6 flex flex-wrap gap-2 border-t border-line-subtle pt-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "add"}
            onClick={() => setActiveTab("add")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === "add"
                ? "bg-accent text-accent-fg"
                : "border border-line bg-surface text-fg-secondary hover:border-line-hover hover:text-fg"
            }`}
          >
            + Add New Word
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "browse"}
            onClick={() => {
              setActiveTab("browse");
              setActiveWordCard(null);
            }}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === "browse"
                ? "bg-accent text-accent-fg"
                : "border border-line bg-surface text-fg-secondary hover:border-line-hover hover:text-fg"
            }`}
          >
            Categories &amp; Saved Words ({totalWords})
          </button>
        </div>
      </section>

      {/* Global Categories Load Error */}
      {categoriesError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-line bg-danger-subtle px-4 py-3 text-sm text-danger-fg-strong"
        >
          <span>{categoriesError}</span>
          <button
            type="button"
            onClick={() => {
              setIsLoadingCategories(true);
              void loadCategories();
            }}
            className="rounded-lg border border-danger-line bg-surface px-3 py-1 text-xs font-medium text-danger-fg-strong hover:border-danger-line-strong"
          >
            Retry
          </button>
        </div>
      )}

      {/* ==================== TAB 1: ADD WORD FORM ==================== */}
      {activeTab === "add" && (
        <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-fg">
                Add a Word to Your Buffer
              </h2>
              <p className="mt-0.5 text-xs text-fg-subtle">
                Include a clear meaning, a real example sentence, and choose a
                category.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab("browse");
                setSelectedCategory(null);
                setActiveWordCard(null);
              }}
              className="rounded-lg border border-line bg-surface-subtle px-3 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover"
            >
              Manage Categories →
            </button>
          </div>

          {isBufferFull && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-warning-line bg-warning-subtle px-4 py-3 text-sm text-warning-fg"
            >
              Your Word Buffer has reached its maximum size of{" "}
              <strong>{maxWords} words</strong>. Delete a saved word in the
              Categories tab before adding more.
            </div>
          )}

          {formSubmitError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-danger-line bg-danger-subtle px-4 py-3 text-sm text-danger-fg-strong"
            >
              {formSubmitError}
            </div>
          )}

          {formSuccess && (
            <div
              role="status"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-fg"
            >
              <span>{formSuccess.message}</span>
              <button
                type="button"
                onClick={() => openCategory(formSuccess.categoryId)}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
              >
                View in Category →
              </button>
            </div>
          )}

          <form
            onSubmit={handleAddWordSubmit}
            noValidate
            className="mt-6 space-y-5"
          >
            <div className="grid gap-5 sm:grid-cols-2">
              {/* Word Field */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="word-input"
                    className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                  >
                    Word or Phrase *
                  </label>
                  <span
                    className={`text-xs ${
                      wordInput.length > MAX_WORD_LENGTH
                        ? "font-semibold text-danger-fg"
                        : "text-fg-subtle"
                    }`}
                  >
                    {wordInput.length} / {MAX_WORD_LENGTH}
                  </span>
                </div>
                <input
                  id="word-input"
                  type="text"
                  maxLength={MAX_WORD_LENGTH}
                  value={wordInput}
                  disabled={isBufferFull || isSubmittingWord}
                  onChange={(e) => {
                    setWordInput(e.target.value);
                    if (formErrors.word) {
                      setFormErrors((prev) => ({ ...prev, word: undefined }));
                    }
                  }}
                  placeholder="e.g. resilient, break the ice"
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint outline-none transition ${
                    formErrors.word
                      ? "border-danger-line-strong bg-danger-subtle"
                      : "border-line bg-input focus:border-line-strong"
                  }`}
                />
                {formErrors.word && (
                  <p className="mt-1 text-xs text-danger-fg">
                    {formErrors.word}
                  </p>
                )}
              </div>

              {/* Category Selector */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="category-select"
                    className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                  >
                    Category *
                  </label>
                  <span className="text-xs text-fg-subtle">
                    {categories.length} available
                  </span>
                </div>
                <select
                  id="category-select"
                  value={categoryIdInput}
                  disabled={
                    isLoadingCategories || isBufferFull || isSubmittingWord
                  }
                  onChange={(e) => {
                    setCategoryIdInput(e.target.value);
                    if (formErrors.categoryId) {
                      setFormErrors((prev) => ({
                        ...prev,
                        categoryId: undefined,
                      }));
                    }
                  }}
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-fg outline-none transition ${
                    formErrors.categoryId
                      ? "border-danger-line-strong bg-danger-subtle"
                      : "border-line bg-input focus:border-line-strong"
                  }`}
                >
                  {isLoadingCategories && (
                    <option value="">Loading categories...</option>
                  )}
                  {fixedCategories.length > 0 && (
                    <optgroup label="Fixed Categories">
                      {fixedCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name} ({cat.word_count})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {customCategories.length > 0 && (
                    <optgroup label="Your Custom Categories">
                      {customCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name} ({cat.word_count})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {formErrors.categoryId && (
                  <p className="mt-1 text-xs text-danger-fg">
                    {formErrors.categoryId}
                  </p>
                )}
              </div>
            </div>

            {/* Meaning Field */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="meaning-input"
                  className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                >
                  Meaning *
                </label>
                <span
                  className={`text-xs ${
                    meaningInput.length > MAX_MEANING_LENGTH
                      ? "font-semibold text-danger-fg"
                      : "text-fg-subtle"
                  }`}
                >
                  {meaningInput.length} / {MAX_MEANING_LENGTH}
                </span>
              </div>
              <textarea
                id="meaning-input"
                rows={3}
                maxLength={MAX_MEANING_LENGTH}
                value={meaningInput}
                disabled={isBufferFull || isSubmittingWord}
                onChange={(e) => {
                  setMeaningInput(e.target.value);
                  if (formErrors.meaning) {
                    setFormErrors((prev) => ({ ...prev, meaning: undefined }));
                  }
                }}
                placeholder="Write a simple definition in your own words..."
                className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint outline-none transition ${
                  formErrors.meaning
                    ? "border-danger-line-strong bg-danger-subtle"
                    : "border-line bg-input focus:border-line-strong"
                }`}
              />
              {formErrors.meaning && (
                <p className="mt-1 text-xs text-danger-fg">
                  {formErrors.meaning}
                </p>
              )}
            </div>

            {/* Example Sentence Field */}
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="example-input"
                  className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                >
                  Example Sentence *
                </label>
                <span
                  className={`text-xs ${
                    exampleInput.length > MAX_EXAMPLE_LENGTH
                      ? "font-semibold text-danger-fg"
                      : "text-fg-subtle"
                  }`}
                >
                  {exampleInput.length} / {MAX_EXAMPLE_LENGTH}
                </span>
              </div>
              <textarea
                id="example-input"
                rows={3}
                maxLength={MAX_EXAMPLE_LENGTH}
                value={exampleInput}
                disabled={isBufferFull || isSubmittingWord}
                onChange={(e) => {
                  setExampleInput(e.target.value);
                  if (formErrors.example) {
                    setFormErrors((prev) => ({ ...prev, example: undefined }));
                  }
                }}
                placeholder="e.g. She stayed resilient even when the project got difficult."
                className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-fg placeholder:text-fg-faint outline-none transition ${
                  formErrors.example
                    ? "border-danger-line-strong bg-danger-subtle"
                    : "border-line bg-input focus:border-line-strong"
                }`}
              />
              {formErrors.example && (
                <p className="mt-1 text-xs text-danger-fg">
                  {formErrors.example}
                </p>
              )}
            </div>

            {/* Submit Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
              <p className="text-xs text-fg-subtle">
                Max word length: {MAX_WORD_LENGTH} chars • Buffer limit:{" "}
                {maxWords} words.
              </p>
              <button
                type="submit"
                disabled={
                  isBufferFull || isSubmittingWord || isLoadingCategories
                }
                className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmittingWord ? "Saving Word..." : "Save to Word Buffer"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ==================== TAB 2: CATEGORIES -> WORDS -> WORD CARD ==================== */}
      {activeTab === "browse" && (
        <div className="space-y-6">
          {/* Breadcrumb Bar (Pages -> Category -> List Words -> Word Card) */}
          <nav
            aria-label="Word Buffer hierarchy"
            className="flex flex-wrap items-center gap-2 text-xs font-medium text-fg-subtle"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setActiveWordCard(null);
              }}
              className={`transition hover:text-fg ${
                selectedCategory === null ? "font-semibold text-fg" : ""
              }`}
            >
              Categories
            </button>

            {selectedCategory !== null && (
              <>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveWordCard(null);
                    setIsEditingWord(false);
                    setConfirmDeleteWord(false);
                  }}
                  className={`transition hover:text-fg ${
                    activeWordCard === null ? "font-semibold text-fg" : ""
                  }`}
                >
                  {selectedCategory === "all"
                    ? "All Words"
                    : selectedCategoryObj?.name ?? "Category"}
                </button>
              </>
            )}

            {activeWordCard !== null && (
              <>
                <span>/</span>
                <span className="font-semibold text-fg">
                  {activeWordCard.word}
                </span>
              </>
            )}
          </nav>

          {/* ---------- LEVEL 1: CATEGORIES LIST & MANAGEMENT ---------- */}
          {selectedCategory === null && (
            <div className="space-y-6">
              {categoryFeedback && (
                <div
                  role="status"
                  className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-fg shadow-sm"
                >
                  {categoryFeedback}
                </div>
              )}

              {/* Create New Custom Category Card */}
              <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-fg">
                      Create Custom Category
                    </h2>
                    <p className="mt-0.5 text-xs text-fg-subtle">
                      You have {fixedCount} fixed categories and can create up
                      to {maxCustomCategories} custom categories.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      isCustomLimitReached
                        ? "bg-warning-badge text-warning-fg"
                        : "bg-surface-muted text-fg-secondary"
                    }`}
                  >
                    Custom: {customCount} / {maxCustomCategories}
                  </span>
                </div>

                <form
                  onSubmit={handleCreateCategory}
                  noValidate
                  className="mt-4 flex flex-col gap-3 sm:flex-row"
                >
                  <div className="flex-1">
                    <div className="relative">
                      <input
                        type="text"
                        maxLength={MAX_CATEGORY_NAME_LENGTH}
                        value={newCategoryName}
                        disabled={isCustomLimitReached || isCreatingCategory}
                        onChange={(e) => {
                          setNewCategoryName(e.target.value);
                          if (newCategoryError) {
                            setNewCategoryError(null);
                          }
                        }}
                        placeholder={
                          isCustomLimitReached
                            ? "Custom category limit reached (5/5)"
                            : "e.g. Movies, Coding, Cooking..."
                        }
                        className="w-full rounded-xl border border-line bg-input px-3.5 py-2.5 pr-16 text-sm text-fg placeholder:text-fg-faint outline-none transition focus:border-line-strong disabled:bg-surface-muted"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-fg-faint">
                        {newCategoryName.length}/{MAX_CATEGORY_NAME_LENGTH}
                      </span>
                    </div>
                    {newCategoryError && (
                      <p className="mt-1 text-xs text-danger-fg">
                        {newCategoryError}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isCustomLimitReached || isCreatingCategory}
                    className="h-[42px] shrink-0 rounded-xl bg-accent px-5 text-sm font-medium text-accent-fg transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isCreatingCategory ? "Creating..." : "+ Add Category"}
                  </button>
                </form>
              </section>

              {/* Fixed Categories Grid */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-fg">
                    Fixed Categories ({fixedCategories.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => openCategory("all")}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover"
                  >
                    View All Saved Words ({totalWords}) →
                  </button>
                </div>

                {isLoadingCategories ? (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className="h-28 animate-pulse rounded-2xl border border-line-subtle bg-surface p-5"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {fixedCategories.map((category) => (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => openCategory(category.id)}
                        className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 text-left shadow-sm transition hover:border-line-hover"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-medium text-fg-muted">
                            Fixed
                          </span>
                          <span className="text-xs font-medium text-fg-subtle transition group-hover:text-fg">
                            Open →
                          </span>
                        </div>
                        <div className="mt-4">
                          <h3 className="text-base font-semibold text-fg">
                            {category.name}
                          </h3>
                          <p className="mt-1 text-xs text-fg-subtle">
                            {category.word_count}{" "}
                            {category.word_count === 1 ? "word" : "words"}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Custom Categories Grid (with Edit & Delete) */}
              <section className="space-y-3">
                <h2 className="text-base font-semibold text-fg">
                  Your Custom Categories ({customCategories.length} /{" "}
                  {maxCustomCategories})
                </h2>

                {customCategories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center text-sm text-fg-subtle">
                    No custom categories yet. Create one above to group words by
                    your own topics!
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {customCategories.map((category) => {
                      const isEditing = editingCategoryId === category.id;
                      const isConfirmingDelete =
                        confirmDeleteCategoryId === category.id;

                      return (
                        <div
                          key={category.id}
                          className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-sm"
                        >
                          {isEditing ? (
                            <div className="space-y-3">
                              <label className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                                Rename Category
                              </label>
                              <input
                                type="text"
                                maxLength={MAX_CATEGORY_NAME_LENGTH}
                                value={editingCategoryName}
                                onChange={(e) => {
                                  setEditingCategoryName(e.target.value);
                                  if (editingCategoryError) {
                                    setEditingCategoryError(null);
                                  }
                                }}
                                className="w-full rounded-lg border border-line bg-input px-3 py-1.5 text-sm text-fg outline-none focus:border-line-strong"
                              />
                              {editingCategoryError && (
                                <p className="text-xs text-danger-fg">
                                  {editingCategoryError}
                                </p>
                              )}
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={isSavingCategory}
                                  onClick={() =>
                                    void handleSaveCategoryRename(category.id)
                                  }
                                  className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50"
                                >
                                  {isSavingCategory ? "Saving..." : "Save"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCategoryId(null);
                                    setEditingCategoryError(null);
                                  }}
                                  className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-fg-secondary hover:border-line-hover"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openCategory(category.id)}
                                className="group text-left"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-fg">
                                    Custom
                                  </span>
                                  <span className="text-xs font-medium text-fg-subtle transition group-hover:text-fg">
                                    Open →
                                  </span>
                                </div>
                                <h3 className="mt-4 text-base font-semibold text-fg">
                                  {category.name}
                                </h3>
                                <p className="mt-1 text-xs text-fg-subtle">
                                  {category.word_count}{" "}
                                  {category.word_count === 1 ? "word" : "words"}
                                </p>
                              </button>

                              {/* Edit / Delete Controls */}
                              <div className="mt-4 border-t border-line-subtle pt-3">
                                {isConfirmingDelete ? (
                                  <div className="space-y-2">
                                    <p className="text-xs text-danger-fg">
                                      Delete &ldquo;{category.name}&rdquo;?
                                      {category.word_count > 0
                                        ? ` Its ${category.word_count} word(s) will move to Daily Life.`
                                        : ""}
                                    </p>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        disabled={isDeletingCategory}
                                        onClick={() =>
                                          void handleDeleteCategory(category.id)
                                        }
                                        className="rounded-lg bg-danger px-3 py-1 text-xs font-medium text-danger-btn-fg hover:bg-danger-hover disabled:opacity-50"
                                      >
                                        {isDeletingCategory
                                          ? "Deleting..."
                                          : "Confirm"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setConfirmDeleteCategoryId(null)
                                        }
                                        className="rounded-lg border border-line px-3 py-1 text-xs font-medium text-fg-secondary hover:border-line-hover"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        startEditingCategory(category)
                                      }
                                      className="rounded-lg border border-line bg-surface-subtle px-2.5 py-1 text-xs font-medium text-fg-secondary transition hover:border-line-hover"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteCategoryId(category.id);
                                        setEditingCategoryId(null);
                                      }}
                                      className="rounded-lg border border-danger-line-subtle bg-danger-subtle px-2.5 py-1 text-xs font-medium text-danger-fg transition hover:border-danger-line-strong"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---------- LEVEL 2: LIST WORDS INSIDE SELECTED CATEGORY ---------- */}
          {selectedCategory !== null && activeWordCard === null && (
            <section className="space-y-5 rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    className="rounded-lg border border-line bg-surface-subtle px-3.5 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover"
                  >
                    ← Back to Categories
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-fg">
                        {selectedCategory === "all"
                          ? "All Saved Words"
                          : selectedCategoryObj?.name ?? "Category"}
                      </h2>
                      {selectedCategoryObj && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            selectedCategoryObj.is_fixed
                              ? "bg-surface-muted text-fg-muted"
                              : "bg-accent text-accent-fg"
                          }`}
                        >
                          {selectedCategoryObj.is_fixed ? "Fixed" : "Custom"}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-fg-subtle">
                      {wordsTotal} {wordsTotal === 1 ? "word" : "words"} found •
                      Click any word card to inspect, edit, or delete
                    </p>
                  </div>
                </div>

                {typeof selectedCategory === "number" && (
                  <button
                    type="button"
                    onClick={() => jumpToAddInCategory(selectedCategory)}
                    className="rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                  >
                    + Add Word Here
                  </button>
                )}
              </div>

              {/* Search Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by word, meaning, or example..."
                  className="flex-1 rounded-xl border border-line bg-input px-3.5 py-2 text-sm text-fg placeholder:text-fg-faint outline-none focus:border-line-strong"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                  >
                    Search
                  </button>
                  {appliedSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput("");
                        setAppliedSearch("");
                        setWordsError(null);
                        setIsLoadingWords(true);
                        setCurrentPage(1);
                      }}
                      className="rounded-xl border border-line px-3 py-2 text-xs font-medium text-fg-secondary hover:border-line-hover"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </form>

              {wordsError && (
                <div
                  role="alert"
                  className="rounded-xl border border-danger-line bg-danger-subtle px-4 py-3 text-sm text-danger-fg-strong"
                >
                  {wordsError}
                </div>
              )}

              {isLoadingWords ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-40 animate-pulse rounded-2xl border border-line-subtle bg-surface-subtle p-5"
                    />
                  ))}
                </div>
              ) : words.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-line bg-surface-subtle p-8 text-center">
                  <p className="text-sm font-medium text-fg">
                    {appliedSearch
                      ? `No words match "${appliedSearch}".`
                      : "No words saved in this category yet."}
                  </p>
                  <p className="mt-1 text-xs text-fg-subtle">
                    Add your first word with a meaning and example sentence to
                    build your vocabulary.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof selectedCategory === "number") {
                        jumpToAddInCategory(selectedCategory);
                      } else {
                        setActiveTab("add");
                      }
                    }}
                    className="mt-4 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                  >
                    + Add a Word
                  </button>
                </div>
              ) : (
                <>
                  {/* Word Cards Grid */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {words.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openWordCard(item)}
                        className="group flex flex-col justify-between rounded-2xl border border-line bg-surface-subtle p-5 text-left transition hover:border-line-hover hover:bg-surface-muted"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[10px] font-medium text-fg-secondary">
                              {item.category_name}
                            </span>
                            <span className="text-[11px] text-fg-faint">
                              {formatWordDate(item.created_at)}
                            </span>
                          </div>

                          <h3 className="mt-3 break-words text-base font-semibold text-fg">
                            {item.word}
                          </h3>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-fg-secondary">
                            {item.meaning}
                          </p>
                          <p className="mt-2 line-clamp-2 border-l-2 border-line pl-2.5 text-xs italic text-fg-subtle">
                            &ldquo;{item.example}&rdquo;
                          </p>
                        </div>

                        <p className="mt-4 text-xs font-medium text-fg-muted transition group-hover:text-fg">
                          Open Word Card →
                        </p>
                      </button>
                    ))}
                  </div>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
                      <p className="text-xs text-fg-subtle">
                        Page {currentPage} of {totalPages} ({wordsTotal} words)
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={currentPage <= 1}
                          onClick={() => {
                            setIsLoadingWords(true);
                            setCurrentPage((prev) => Math.max(1, prev - 1));
                          }}
                          className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          ← Previous
                        </button>
                        <button
                          type="button"
                          disabled={currentPage >= totalPages}
                          onClick={() => {
                            setIsLoadingWords(true);
                            setCurrentPage((prev) =>
                              Math.min(totalPages, prev + 1)
                            );
                          }}
                          className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* ---------- LEVEL 3: WORD CARD DETAIL (VIEW / MODIFY / DELETE) ---------- */}
          {activeWordCard !== null && (
            <article className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
                <button
                  type="button"
                  onClick={() => {
                    setActiveWordCard(null);
                    setIsEditingWord(false);
                    setConfirmDeleteWord(false);
                  }}
                  className="rounded-lg border border-line bg-surface-subtle px-3.5 py-1.5 text-xs font-medium text-fg transition hover:border-line-hover"
                >
                  ← Back to{" "}
                  {selectedCategory === "all"
                    ? "All Words"
                    : selectedCategoryObj?.name ?? activeWordCard.category_name}
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-fg">
                    {activeWordCard.category_name}
                  </span>
                  <span className="rounded-full border border-line bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-fg-muted">
                    Added {formatWordDate(activeWordCard.created_at)}
                  </span>
                </div>
              </div>

              {editWordServerError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-danger-line bg-danger-subtle px-4 py-3 text-sm text-danger-fg-strong"
                >
                  {editWordServerError}
                </div>
              )}

              {isEditingWord ? (
                <form
                  onSubmit={handleUpdateWordSubmit}
                  noValidate
                  className="mt-6 space-y-5"
                >
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="edit-word-input"
                          className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                        >
                          Word or Phrase *
                        </label>
                        <span className="text-xs text-fg-subtle">
                          {editWordInput.length} / {MAX_WORD_LENGTH}
                        </span>
                      </div>
                      <input
                        id="edit-word-input"
                        type="text"
                        maxLength={MAX_WORD_LENGTH}
                        value={editWordInput}
                        onChange={(e) => {
                          setEditWordInput(e.target.value);
                          if (editWordErrors.word) {
                            setEditWordErrors((prev) => ({
                              ...prev,
                              word: undefined,
                            }));
                          }
                        }}
                        className="mt-1.5 w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-fg outline-none focus:border-line-strong"
                      />
                      {editWordErrors.word && (
                        <p className="mt-1 text-xs text-danger-fg">
                          {editWordErrors.word}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="edit-category-select"
                        className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                      >
                        Category *
                      </label>
                      <select
                        id="edit-category-select"
                        value={editCategoryIdInput}
                        onChange={(e) => setEditCategoryIdInput(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-fg outline-none focus:border-line-strong"
                      >
                        {fixedCategories.length > 0 && (
                          <optgroup label="Fixed Categories">
                            {fixedCategories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {customCategories.length > 0 && (
                          <optgroup label="Your Custom Categories">
                            {customCategories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                      {editWordErrors.categoryId && (
                        <p className="mt-1 text-xs text-danger-fg">
                          {editWordErrors.categoryId}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="edit-meaning-input"
                        className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                      >
                        Meaning *
                      </label>
                      <span className="text-xs text-fg-subtle">
                        {editMeaningInput.length} / {MAX_MEANING_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="edit-meaning-input"
                      rows={3}
                      maxLength={MAX_MEANING_LENGTH}
                      value={editMeaningInput}
                      onChange={(e) => {
                        setEditMeaningInput(e.target.value);
                        if (editWordErrors.meaning) {
                          setEditWordErrors((prev) => ({
                            ...prev,
                            meaning: undefined,
                          }));
                        }
                      }}
                      className="mt-1.5 w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-fg outline-none focus:border-line-strong"
                    />
                    {editWordErrors.meaning && (
                      <p className="mt-1 text-xs text-danger-fg">
                        {editWordErrors.meaning}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="edit-example-input"
                        className="text-xs font-semibold uppercase tracking-wide text-fg-secondary"
                      >
                        Example Sentence *
                      </label>
                      <span className="text-xs text-fg-subtle">
                        {editExampleInput.length} / {MAX_EXAMPLE_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="edit-example-input"
                      rows={3}
                      maxLength={MAX_EXAMPLE_LENGTH}
                      value={editExampleInput}
                      onChange={(e) => {
                        setEditExampleInput(e.target.value);
                        if (editWordErrors.example) {
                          setEditWordErrors((prev) => ({
                            ...prev,
                            example: undefined,
                          }));
                        }
                      }}
                      className="mt-1.5 w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-fg outline-none focus:border-line-strong"
                    />
                    {editWordErrors.example && (
                      <p className="mt-1 text-xs text-danger-fg">
                        {editWordErrors.example}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 border-t border-line-subtle pt-4">
                    <button
                      type="submit"
                      disabled={isUpdatingWord}
                      className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition hover:bg-accent-hover disabled:opacity-50"
                    >
                      {isUpdatingWord ? "Saving..." : "Save Changes"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingWord(false);
                        setEditWordErrors({});
                        setEditWordServerError(null);
                      }}
                      className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-medium text-fg-secondary transition hover:border-line-hover"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="mt-6 space-y-6">
                  <h2 className="break-words text-3xl font-semibold tracking-tight text-fg">
                    {activeWordCard.word}
                  </h2>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-line-subtle bg-surface-subtle p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                        Meaning
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-fg">
                        {activeWordCard.meaning}
                      </p>
                    </div>

                    <div className="rounded-xl border border-line-subtle bg-surface-subtle p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                        Example Sentence
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm italic leading-6 text-fg-secondary">
                        &ldquo;{activeWordCard.example}&rdquo;
                      </p>
                    </div>
                  </div>

                  {/* Card Actions: Modify & Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-5">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => startEditingWordCard(activeWordCard)}
                        className="rounded-xl bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:bg-accent-hover"
                      >
                        Edit Word
                      </button>

                      {confirmDeleteWord ? (
                        <div className="flex items-center gap-2 rounded-xl border border-danger-line bg-danger-subtle px-3 py-1.5">
                          <span className="text-xs font-medium text-danger-fg-strong">
                            Delete this word?
                          </span>
                          <button
                            type="button"
                            disabled={isDeletingWord}
                            onClick={() => void handleDeleteWordCard()}
                            className="rounded-lg bg-danger px-3 py-1 text-xs font-medium text-danger-btn-fg hover:bg-danger-hover disabled:opacity-50"
                          >
                            {isDeletingWord ? "Deleting..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWord(false)}
                            className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg-secondary hover:border-line-hover"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteWord(true)}
                          className="rounded-xl border border-danger-line-subtle bg-danger-subtle px-4 py-2 text-xs font-medium text-danger-fg transition hover:border-danger-line-strong"
                        >
                          Delete Word
                        </button>
                      )}
                    </div>

                    <span className="text-xs text-fg-faint">
                      Updated {formatWordDate(activeWordCard.updated_at)}
                    </span>
                  </div>
                </div>
              )}
            </article>
          )}
        </div>
      )}
    </div>
  );
}
