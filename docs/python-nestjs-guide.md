# Python & FastAPI Syntax Guide (For NestJS / TypeScript Developers)

This guide explains **every Python syntax pattern and FastAPI concept used in this project**, by comparing it directly to **NestJS (TypeScript)**. Every Python example comes straight from this codebase so you can open the file and see it in action.

---

## 1. Big-Picture Architecture: NestJS vs. This FastAPI Backend

| Concept | NestJS (TypeScript) | This Project (Python + FastAPI) | Where in This Repo |
|---|---|---|---|
| App entry point | `main.ts` (`NestFactory.create`) | `FastAPI()` + `CORSMiddleware` | `backend/app/main.py` |
| Modules / Router grouping | `@Module({ imports: [...] })` | `APIRouter()` + `include_router()` | `backend/app/api/routes/__init__.py` |
| Controllers | `@Controller('words')` + `@Get()` | `router = APIRouter()` + `@router.get("")` | `backend/app/api/routes/words.py` |
| Services | `@Injectable() export class NewsService` | Plain functions in a module (`services/news.py`) | `backend/app/services/news.py` |
| Dependency Injection | `constructor(private db: DataSource)` | `db: Session = Depends(get_db)` | `backend/app/db/session.py` |
| Auth Guard + `@CurrentUser()` | `@UseGuards(JwtAuthGuard)` + custom decorator | `current_user: User = Depends(get_current_user)` | `backend/app/api/routes/auth.py` |
| DTOs + Validation | `class-validator` + `ValidationPipe` | Pydantic `BaseModel` + `Field()` + `@field_validator` | `backend/app/schemas/*.py` |
| ORM Entities | TypeORM `@Entity()` / Prisma schema | SQLAlchemy `class User(Base):` | `backend/app/models/*.py` |
| DB Migrations | TypeORM migrations / Prisma migrate | Alembic migrations | `backend/alembic/versions/*.py` |
| Config / `.env` | `@nestjs/config` (`ConfigService`) | `pydantic-settings` (`BaseSettings`) + `@lru_cache` | `backend/app/core/config.py` |
| Exceptions | `NotFoundException`, `ConflictException` | `raise HTTPException(status_code=..., detail=...)` | `backend/app/api/routes/*.py` |

---

## 2. Imports, Packages & Barrel Files

### In NestJS (TypeScript)
You export explicitly and use `index.ts` as a barrel file:
```ts
// models/index.ts
export { Item } from './item.entity';
export { User } from './user.entity';

// auth.controller.ts
import { User } from '../models';
```

### In Python (This Project)
Every folder with an `__init__.py` file is a **package**. Everything defined at top level in a `.py` file is automatically importable—there is no `export` keyword. `__all__` declares the public exports of a package.

From `backend/app/models/__init__.py`:
```python
from app.models.item import Item
from app.models.user import User
from app.models.word import SavedWord, WordCategory

__all__ = ["Item", "User", "WordCategory", "SavedWord"]
```

You will also see `as` to rename imports (same as TS `import { router as authRouter }`):
```python
# backend/app/api/routes/__init__.py
from app.api.routes.auth import router as auth_router
from app.api.routes.words import router as words_router
```

---

## 3. Type Hints (Python's Version of TypeScript Types)

Python is dynamically typed at runtime, but **type hints** give you IDE autocomplete, static checking, AND FastAPI/Pydantic actually **read your type hints at runtime** to validate requests and build Swagger docs!

| TypeScript (NestJS) | Python (This Project) | Example File |
|---|---|---|
| `string`, `number`, `boolean` | `str`, `int` / `float`, `bool` | `schemas/word.py` |
| `string[]` | `list[str]` | `models/user.py` |
| `Record<string, string>` | `dict[str, str]` | `services/news.py` |
| `Record<string, any>` | `dict[str, Any]` | `core/security.py` |
| `string \| null` | `str \| None` (or `Optional[str]`) | `schemas/news.py`, `schemas/item.py` |
| `[string, number]` (fixed-size pair) | `tuple[str, int]` | `services/news.py` |
| `'A1' \| 'A2' \| 'B1' \| 'B2' \| 'C1' \| 'C2'` | `Literal["A1", "A2", "B1", "B2", "C1", "C2"]` | `schemas/user.py` |
| `void` | `None` (`def upgrade() -> None:`) | `alembic/versions/*.py` |

**Side-by-side example (`backend/app/schemas/user.py`):**

```ts
// TypeScript
type EnglishLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

function cleanName(value: string): string { ... }
```
```python
# Python (backend/app/schemas/user.py)
EnglishLevel = Literal["A1", "A2", "B1", "B2", "C1", "C2"]

def clean_name(cls, value: str) -> str: ...
```

> **Notice the arrow `->`:** TypeScript puts return types after `:`, while Python puts return types after `->`.

---

## 4. Functions, Keyword-Only Args (`*`), and Unpacking

### A. Keyword-Only Arguments (`*`)
In NestJS/TypeScript, when a function has many parameters, you pass an options object so callers can't mix up argument order:
```ts
// TypeScript
function fetchGuardianNews(opts: {
  interests: string[];
  apiKey: string;
  limit?: number;
  forceRefresh?: boolean;
}) { ... }

fetchGuardianNews({ interests: ['tech'], apiKey: 'key', limit: 12 });
```

In Python, putting a bare `*` in the parameter list forces callers to pass every argument after `*` **by name** (`key=value`):
```python
# Python (backend/app/services/news.py)
def fetch_guardian_news(
    *,
    interests: list[str],
    api_key: str,
    limit: int = 12,
    cache_ttl_seconds: int = 900,
    force_refresh: bool = False,
) -> tuple[list[NewsArticle], bool]:
    ...

# Must be called with named arguments:
articles, cached = fetch_guardian_news(
    interests=target_interests,
    api_key=settings.guardian_api_key,
    limit=limit,
)
```

### B. Tuple Return + Unpacking (like JS Array Destructuring)
```ts
// TypeScript
const [articles, cached] = fetchGuardianNews(...);
```
```python
# Python (backend/app/api/routes/news.py)
articles, cached = fetch_guardian_news(...)
```

### C. `*filters` Argument Unpacking (like JS Spread `...filters`)
```ts
// TypeScript
query.where(...filters);
```
```python
# Python (backend/app/api/routes/words.py)
select(SavedWord).where(*filters)
```
`*filters` unpacks a Python list `[cond1, cond2]` into separate positional arguments `where(cond1, cond2)`.

---

## 5. Decorators (`@something`)

Good news: **NestJS and Python decorators look almost identical!** Both wrap a function or class to attach metadata or extra behavior.

### Route Decorators
```ts
// NestJS
@Controller('words')
export class WordsController {
  @Get()
  listWords(
    @Query('category_id') categoryId?: number,
    @Query('page') page = 1,
  ) { ... }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createWord(@Body() payload: CreateWordDto) { ... }

  @Delete(':word_id')
  deleteWord(@Param('word_id', ParseIntPipe) wordId: number) { ... }
}
```
```python
# FastAPI (backend/app/api/routes/words.py)
router = APIRouter()  # Mounted at prefix="/words" in routes/__init__.py

@router.get("", response_model=SavedWordListResponse)
def list_words(
    category_id: int | None = Query(default=None, ge=1),
    page: int = Query(default=1, ge=1),
) -> SavedWordListResponse: ...

@router.post("", response_model=SavedWordRead, status_code=status.HTTP_201_CREATED)
def create_word(payload: SavedWordWrite) -> SavedWordRead: ...

@router.delete("/{word_id}", response_model=SavedWordDeleteResponse)
def delete_word(word_id: int) -> SavedWordDeleteResponse: ...
```
Look how clean FastAPI's rules are:
- `{word_id}` in the URL + `word_id: int` in the function signature = `@Param('word_id', ParseIntPipe)`.
- Simple types not in the URL (`page: int = Query(...)`) = `@Query('page')`.
- Pydantic `BaseModel` parameter (`payload: SavedWordWrite`) = `@Body() payload: CreateWordDto` + `ValidationPipe`.
- `response_model=...` filters/serializes the outgoing JSON (similar to NestJS `@SerializeOptions` / class-transformer).

### Other Decorators in This Project
1. **`@lru_cache`** (`backend/app/core/config.py`) — Memoizes `get_settings()` so `.env` is read only once and reused (like a NestJS singleton `@Injectable()` provider).
2. **`@classmethod`** (`backend/app/schemas/user.py`, `schemas/word.py`) — Like `static` in TypeScript, receives the class itself (`cls`) as its first parameter instead of an instance (`self`).
3. **`@field_validator("email")`** & **`@model_validator(mode="after")`** — Custom Pydantic validation hooks (like custom `class-validator` decorators).

---

## 6. Dependency Injection (`Depends`) & Auth Guards

This is one of the biggest mental shifts from NestJS to FastAPI:
- **NestJS** injects classes via constructor injection (`constructor(private readonly db: DataSource)`) and protects routes with `@UseGuards(JwtAuthGuard)`.
- **FastAPI** injects **functions** directly into route parameters using `Depends(...)`.

### Database Session Injection with `yield` (Request-Scoped Cleanup)
In `backend/app/db/session.py`:
```python
def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db      # Pause here and hand `db` to the route function
    finally:
        db.close()    # Always runs AFTER the route returns (or throws an error!)
```
Think of `yield` in a FastAPI dependency like a **NestJS Interceptor** that opens a resource before the handler runs and cleans it up in `finally` afterward.

### Auth Guard + Current User in One Line
In NestJS, you usually write BOTH a `JwtAuthGuard` AND a `@CurrentUser()` parameter decorator:
```ts
// NestJS
@UseGuards(JwtAuthGuard)
@Get('me')
readCurrentUser(@CurrentUser() currentUser: User) {
  return currentUser;
}
```

In FastAPI (`backend/app/api/routes/auth.py`), `Depends(get_current_user)` does **both jobs at once**—it validates the Bearer token, loads the `User` from PostgreSQL (or raises `401`), and passes the `User` directly into your route:
```python
# FastAPI (backend/app/api/routes/auth.py)
@router.get("/me", response_model=UserRead)
def read_current_user(current_user: User = Depends(get_current_user)) -> User:
    return current_user
```
Dependencies can even depend on other dependencies! Notice `get_current_user` itself uses `db: Session = Depends(get_db)` and `credentials = Depends(bearer_scheme)`.

---

## 7. DTOs & Validation: `class-validator` vs. Pydantic

### In NestJS (`class-validator`)
```ts
export class CreateWordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  word: string;

  @IsInt()
  @Min(1)
  category_id: number;
}
```

### In Python / Pydantic (`backend/app/schemas/word.py`)
```python
class SavedWordWrite(BaseModel):
    word: str = Field(min_length=1, max_length=MAX_WORD_LENGTH)
    meaning: str = Field(min_length=2, max_length=MAX_MEANING_LENGTH)
    example: str = Field(min_length=3, max_length=MAX_EXAMPLE_LENGTH)
    category_id: int = Field(ge=1)  # ge = "greater than or equal to" (>= 1)

    @field_validator("word")
    @classmethod
    def validate_word(cls, value: str) -> str:
        cleaned = _normalize_spaces(value)
        if not cleaned:
            raise ValueError("Word cannot be empty.")
        return cleaned
```
Key Pydantic terms used in this project:
- `ge=1`, `le=50` — `>= 1` and `<= 50`.
- `@field_validator("field1", "field2")` — Runs on individual fields; raising `ValueError("...")` automatically turns into a `422 Unprocessable Entity` JSON error.
- `@model_validator(mode="after")` (`schemas/user.py`) — Runs after all fields are validated so you can compare two fields together (like `self.password != self.confirm_password`).
- `model_config = ConfigDict(from_attributes=True)` (`schemas/user.py`, `schemas/item.py`) — Tells Pydantic it can read attributes from a SQLAlchemy ORM object (`user.email`), not just a Python `dict` (`user["email"]`).

---

## 8. ORM Entities & Queries: TypeORM vs. SQLAlchemy 2.0

### Defining a Table / Entity

**TypeORM (NestJS):**
```ts
@Entity('word_categories')
@Unique('uq_word_categories_user_name', ['userId', 'name'])
export class WordCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 40 })
  name: string;

  @Column({ default: false })
  isFixed: boolean;

  @OneToMany(() => SavedWord, (word) => word.category)
  words: SavedWord[];
}
```

**SQLAlchemy 2.0 (`backend/app/models/word.py`):**
```python
class WordCategory(Base):
    __tablename__ = "word_categories"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_word_categories_user_name"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(40), nullable=False)
    is_fixed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    words: Mapped[list["SavedWord"]] = relationship(back_populates="category")
```
> **Why is `"SavedWord"` in quotes (`Mapped[list["SavedWord"]]`)?**
> Python reads files top-to-bottom. Because `SavedWord` is defined below `WordCategory` in the same file, putting it in quotes is a **forward reference** so Python doesn't throw `NameError`.

### Querying the Database

| Operation | TypeORM (NestJS) | SQLAlchemy 2.0 (This Project) |
|---|---|---|
| Find by primary key | `repo.findOneBy({ id })` | `db.get(User, user_id)` |
| Find single row | `repo.findOneBy({ email })` | `db.scalar(select(User).where(User.email == email))` |
| Find list of rows | `repo.find({ order: { id: 'DESC' } })` | `list(db.scalars(select(Item).order_by(Item.id.desc())).all())` |
| Eager load relation | `relations: { category: true }` | `.options(selectinload(SavedWord.category))` |
| Insert row | `const u = repo.create(...); await repo.save(u)` | `db.add(u); db.commit(); db.refresh(u)` |
| Update row | `cat.name = 'New'; await repo.save(cat)` | `cat.name = "New"; db.commit(); db.refresh(cat)` |
| Delete row | `await repo.remove(word)` | `db.delete(word); db.commit()` |
| `COUNT(*)` | `repo.countBy({ userId })` | `db.scalar(select(func.count(SavedWord.id)).where(...))` |
| Case-insensitive `LIKE` | `ILike('%term%')` | `SavedWord.word.ilike(f"%{term}%")` |

---

## 9. Classes, `self`, `super()`, and Error Handling

### Classes (`backend/app/services/news.py`)
```ts
// TypeScript
export class NewsServiceError extends Error {
  message: string;
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.message = message;
    this.statusCode = statusCode;
  }
}
```
```python
# Python (backend/app/services/news.py)
class NewsServiceError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
```
Key differences to remember:
- Inheritance uses parentheses: `class Child(Parent):` instead of `extends`.
- Constructor is always named `__init__`.
- `self` is Python's `this`—you **must** write `self` as the first parameter of every instance method, and access fields via `self.message`.

### `try / except` and `raise ... from exc`
```ts
// TypeScript (NestJS)
try {
  const payload = decodeRefreshToken(token, secret);
} catch (err) {
  throw new UnauthorizedException('Invalid or expired refresh token.');
}
```
```python
# Python (backend/app/api/routes/auth.py & services/news.py)
try:
    token_payload = decode_refresh_token(payload.refresh_token, settings.jwt_secret_key)
    user_id = int(token_payload["sub"])
except (ValueError, KeyError, TypeError):
    raise refresh_error
```
- You can catch multiple specific exception types in a tuple: `except (ValueError, KeyError, TypeError):`.
- `raise NewsServiceError(...) from exc` chains the original exception for debugging (similar to JS `new Error('...', { cause: err })`).

---

## 10. Pythonic Idioms Used in This Project

These are the compact Python patterns you'll see everywhere in our backend files—each paired with its JS/TS equivalent!

### 1. List, Dict, and Set Comprehensions
Instead of chaining `.map()` / `.filter()` / `new Set()`:

```ts
// TypeScript
const existingNames = new Set(existingFixed.map((c) => c.name.toLowerCase()));
const countsByCategory = Object.fromEntries(rows.map(([id, count]) => [id, count]));
const items = rows.map((row) => toWordRead(row, row.category));
```
```python
# Python (backend/app/api/routes/words.py)
existing_names = {cat.name.lower() for cat in existing_fixed}           # Set comprehension
counts_by_category = {int(cat_id): int(count) for cat_id, count in rows} # Dict comprehension
items = [_to_word_read(row, row.category) for row in rows]               # List comprehension
```

### 2. Generator Expressions Inside `sum()`
```ts
// TypeScript
const fixedCount = categories.filter((cat) => cat.isFixed).length;
```
```python
# Python (backend/app/api/routes/words.py)
fixed_count = sum(1 for cat in categories if cat.is_fixed)
```

### 3. Context Managers (`with ... as ...`)
Automatically closes files/network connections when the block finishes (even if an error is thrown):
```python
# backend/app/services/news.py
with urlopen(request, timeout=12) as response:
    payload = json.loads(response.read().decode("utf-8"))
```

### 4. Inline Conditional Expression (Ternary)
```ts
// TypeScript
const source = byline ? `The Guardian • ${byline}` : 'The Guardian';
```
```python
# Python (backend/app/services/news.py)
source = f"The Guardian • {byline}" if byline else "The Guardian"
```
Notice the order: `value_if_true if condition else value_if_false`.

### 5. `None` Checks (`is None` / `is not None`) & Truthiness
- Always compare with `is None` / `is not None` (like `=== null`), NOT `== None`.
- Empty collections (`[]`, `{}`, `""`, `0`, `None`) are **falsy** in Python, just like `""` and `0` in JS (NOTE: in JS `[]` and `{}` are truthy, whereas in Python `[]` and `{}` are **falsy**!).
```python
# backend/app/services/news.py
if not sections:          # True when sections == []
    sections.append("world")
```

### 6. Safe Dictionary Lookups (`.get()`)
```ts
// TypeScript
const topic = GUARDIAN_SECTION_TO_INTEREST[sectionId] ?? fallbackTopic;
```
```python
# Python (backend/app/services/news.py)
topic = GUARDIAN_SECTION_TO_INTEREST.get(section_id, fallback_topic)
```
Using `d["missing"]` raises a `KeyError`, whereas `d.get("missing", default)` safely returns `default` (or `None`).

### 7. Order-Preserving Deduplication (`dict.fromkeys`)
```ts
// TypeScript
const uniqueInterests = [...new Set(value)];
```
```python
# Python (backend/app/schemas/user.py)
unique_interests = list(dict.fromkeys(value))
```
Python `set` does not guarantee insertion order, while `dict` does—so `list(dict.fromkeys(items))` is the idiomatic way to remove duplicates while keeping the exact original order.

### 8. Leading Underscore `_name` = `private` Convention
Python has no `private` keyword. Prefixing a function or variable with `_` (like `_NEWS_CACHE`, `_ensure_fixed_categories`, `_create_token`) tells other developers: *"this is an internal helper for this file, not part of the public API."*

### 9. `str` vs. `bytes` (Encoding / Decoding)
In Node.js/NestJS you convert strings with `Buffer.from(str, 'utf8')` and `buf.toString('utf8')`.
In Python (`backend/app/core/security.py`), text is `str` and raw binary data is `bytes` (literal prefix `b"..."`):
```python
# str -> bytes
password.encode("utf-8")

# bytes -> str
data.decode("ascii")
```

### 10. Naming Conventions
- **TypeScript / NestJS:** `camelCase` for variables/functions (`createAccessToken`), `PascalCase` for classes (`WordCategory`).
- **Python:** `snake_case` for variables/functions/files (`create_access_token`), `PascalCase` for classes (`WordCategory`), `UPPER_SNAKE_CASE` for constants (`MAX_WORDS_PER_USER`).

---

## 11. Quick Cheat Sheet (NestJS → Python/FastAPI)

| What You Want to Do | NestJS / TypeScript | Python / FastAPI (This Project) |
|---|---|---|
| Null / undefined | `null` / `undefined` | `None` |
| Booleans | `true`, `false` | `True`, `False` (capitalized!) |
| Logical operators | `&&`, `\|\|`, `!` | `and`, `or`, `not` |
| String interpolation | `` `Hello ${name}` `` | `f"Hello {name}"` |
| Array length | `arr.length` | `len(arr)` |
| Check membership | `arr.includes(x)` / `key in obj` | `x in arr` / `key in my_dict` |
| Push to list | `arr.push(x)` | `arr.append(x)` |
| Slice string/array | `content.slice(0, 220)` | `content[:220]` |
| Type check | `typeof x === 'object'` | `isinstance(x, dict)` |
| Throw HTTP 404 | `throw new NotFoundException('...')` | `raise HTTPException(status_code=404, detail="...")` |
| Env config | `configService.get('PORT')` | `get_settings().guardian_api_key` |
| Async/sync note | Almost everything is `async`/`await` | FastAPI runs sync `def` routes in a threadpool automatically (used throughout this project with sync SQLAlchemy) |
