# Initial research audit: consolidated archive


This archive combines seven historical audit reports. Only heading levels and internal links were adjusted. The findings reflect the original audit date and do not replace later P0-P5 results. Each section records the source filename and its SHA-256 immediately before consolidation.


<a id="audit-01"></a>
## 01. EduConnect Research Audit — Executive Summary

Original file: `01_EXECUTIVE_SUMMARY.md`; SHA-256: `3e990237b8b5b47e045cb9593aac8fb0663b605d068480f40f185012791aecce`.

**Audit date:** 2026-11-12 (Asia/Ho_Chi_Minh)
**Scope:** source, configuration, tests and non-destructive runtime capability checks
**Classification:** `FACT` unless explicitly marked otherwise

### 1. Baseline

| Item | Evidence | Result |
|---|---|---|
| Current branch | `git status --short --branch` | `community-moderation-fix`, ahead 52 commits, with 44 changed/untracked status entries before this report |
| HEAD | `git rev-parse HEAD` | `f0b9484b919f9eac7465d47555ac82f87ce43e95` |
| Intended long-lived branch | `AGENTS.md` | `feature/quocthai`; not switched because the worktree was already dirty and audit must preserve unrelated changes |
| Java | `java -version` | Java 23 available; project requires Java 21+ |
| Maven | `mvn -version` | `BLOCKED`: Maven not on PATH; service Maven Wrapper works |
| Node/npm | `node --version`, `npm --version` | Node 22.13.0 / npm 11.3.0 |
| Docker | `docker info` with 10-second timeout | `BLOCKED`: daemon did not respond |
| Database/Qdrant runtime counts | PostgreSQL/Qdrant not reachable through the available runtime | `NOT_VERIFIED`; no record counts are inferred from seed files |

### 2. Main conclusion

EduConnect uses a **Service-Based Architecture**, not a proven Microservices Architecture. The repository contains API Gateway, Account, Learning, Contract, Notification and AI services, plus React/Vite web, Expo mobile, PostgreSQL/Flyway, RabbitMQ, Qdrant and Solidity/Foundry assets. The architecture and gateway routes are evidenced by [`docs/ARCHITECTURE.md`](../../../ARCHITECTURE.md) and [`backend/api-gateway/src/main/resources/application.properties`](../../../../backend/api-gateway/src/main/resources/application.properties).

**AI Tutor Matching is currently a hybrid deterministic/semantic ranker:**

1. Gemini extracts a natural-language requirement into JSON (`/api/ai/matching/analyze`).
2. Catalog/location grounding resolves human hints against authoritative Account/Learning snapshots (`/api/ai/matching/ground`).
3. Account Search V2 supplies tutor candidates.
4. Hard eligibility removes unapproved tutors, wrong teaching mode, and tutors without the requested subject/level.
5. A deterministic weighted score ranks schedule, budget, location, experience, rating confidence and lexical specialty evidence.
6. If meaningful semantic context exists, Gemini embeddings + Qdrant are queried; validated semantic ranks add a bounded rank boost.
7. Explanations are backend rule/template text, not LLM-generated explanations.

This is **not evidence of model training, reinforcement learning, fine-tuning, or learning-to-rank**. It is an API embedding model plus deterministic heuristics and bounded rank fusion.

### 3. Formula status

Let active criteria be the criteria requested by the student, with implementation base weights:

`subjectLevel=22`, `schedule=20`, `budget=18`, `location=14`, `experience=16`, `ratingConfidence=12`, `specialty=34`.

The implementation normalizes active base weights to 100:

`w_i = round(100 * baseWeight_i / Σ baseWeight_j)` for each criterion except the final criterion, which receives the residual `100 - assignedWeight`.

`structuredScore = Σ(w_i * normalizedScore_i)`.

For semantic candidates, the Qdrant result list is converted to a rank signal:

`semanticSignal(rank i) = 1` when there is one result, otherwise `1 - i/(n-1)`.

`semanticBoost = semanticSignal * maxSemanticRankBoost`, default maximum `3.0`.

`hybridScore = structuredScore + semanticBoost`.

`matchPercentage = round(hybridScore)`, clamped to `[0,100]`.

Therefore `matchPercentage` is a bounded compatibility score, **not a probability** and not calibrated likelihood. Evidence: [`TutorMatchingService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java):101-107, 132-268, 280-395, 580-620, 1140-1150 and [`HybridMatchingProperties.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/HybridMatchingProperties.java):8-25.

### 4. Verification results

- AI targeted tests: **91 run, 0 failures, 0 errors, 0 skipped, exit 0**.
- Frontend targeted tests: **16 run, 0 failures, exit 0** (5 admin-operation, 4 portal-access, 7 pagination).
- Frontend production build: **exit 0**.
- Real Gateway → Account → AI → Qdrant/DB API flows: **BLOCKED** because Docker did not respond and no authenticated runtime was available.
- No benchmark, precision/recall/NDCG/MRR, latency distribution, constraint-violation rate or runtime database count is claimed.

### 5. Research readiness

**Recommended paper direction:** semantic-aware, explainable tutor retrieval/ranking under hard educational constraints.

**Readiness:** `NEEDS_EXPERIMENTS` for a source-grounded study; `NEEDS_IMPLEMENTATION` for a publishable evaluation pipeline because the repository has no ground-truth relevance labels, frozen dataset protocol, experiment runner, metric computation, or production telemetry sufficient for scientific claims.

### 6. Highest-priority gaps

1. Freeze a versioned tutor/candidate dataset and relevance-labeling protocol.
2. Capture query, candidate, constraints, rank output, explanation and latency without PII.
3. Implement reproducible offline evaluation for Precision@K, Recall@K, NDCG@K, MRR, latency and hard-constraint violations.
4. Compare manual structured search, lexical heuristic, semantic retrieval and hybrid ranking.
5. Run ablations for semantic boost, specialty evidence, schedule and budget components.
6. Verify real Qdrant collection state and runtime API behavior with a non-destructive test account.


<a id="audit-02"></a>
## 02. Architecture, Services and Data Flow

Original file: `02_ARCHITECTURE_AND_DATA_FLOW.md`; SHA-256: `9d375c69045c40e9f0912da1009f0c9fbaeea49985096d366c52cfbb9a303264`.

### 1. Repository topology

| Area | Source evidence | Classification |
|---|---|---|
| Backend services | Maven aggregator modules in [`pom.xml`](../../../../pom.xml): API Gateway, Account, Learning, Contract, Notification, AI | `FACT/VERIFIED_SOURCE` |
| Web | React/Vite package in [`frontend-web/package.json`](../../../../frontend-web/package.json) | `FACT/VERIFIED_SOURCE` |
| Mobile | Expo package under [`mobile-app/`](../../../../mobile-app) | `VERIFIED_SOURCE`; runtime not exercised |
| Persistence | PostgreSQL 16 compose service and Flyway migrations in [`docker-compose.yml`](../../../../docker-compose.yml), service resources | `VERIFIED_SOURCE`; runtime blocked |
| Messaging | RabbitMQ 3.13 compose service and service messaging packages | `VERIFIED_SOURCE`; runtime blocked |
| Vector search | Qdrant 1.18.3 compose service; AI Qdrant clients | `VERIFIED_SOURCE`; runtime blocked |
| Blockchain | Foundry project under [`blockchain/`](../../../../blockchain) and Contract Service | `VERIFIED_SOURCE`; live chain not exercised |

### 2. Service architecture

```mermaid
flowchart LR
  Web[React/Vite Web :5173] --> GW[API Gateway :8080]
  Mobile[Expo Mobile] --> GW
  GW --> Account[Account :8081]
  GW --> Learning[Learning :8082]
  GW --> Contract[Contract :8083]
  GW --> Notify[Notification :8084]
  GW --> AI[AI Service :8085]
  Account --> PG[(PostgreSQL)]
  Learning --> PG
  Contract --> PG
  Notify --> PG
  AI -. authoritative REST .-> Account
  AI -. catalog REST .-> Learning
  AI --> Qdrant[(Qdrant)]
  Account <--> Rabbit[(RabbitMQ)]
  Learning <--> Rabbit
  Contract <--> Rabbit
  Notify <--> Rabbit
  Contract --> Chain[Sepolia / USDC escrow]
```

Gateway route evidence is in [`application.properties`](../../../../backend/api-gateway/src/main/resources/application.properties):9-65. The repository documentation calls this Service-Based Architecture in [`docs/ARCHITECTURE.md`](../../../ARCHITECTURE.md):1-25.

### 3. Tutor AI flow

```mermaid
sequenceDiagram
  actor Student
  participant UI as AiTutorMatchingModal
  participant GW as API Gateway
  participant AI as AI Service
  participant G as Gemini
  participant L as Learning Catalog
  participant A as Account Tutor Search
  participant Q as Qdrant
  Student->>UI: Vietnamese natural-language request
  UI->>GW: POST /api/ai/matching/analyze
  GW->>AI: route /api/ai/**
  AI->>G: JSON extraction prompt
  G-->>AI: hints, mode, budget, schedule, topics
  AI-->>UI: EXTRACTED / NEEDS_CLARIFICATION / INVALID
  UI->>GW: POST /api/ai/matching/ground
  AI->>L: grounding snapshot
  AI->>A: location/reference grounding when needed
  AI-->>UI: authoritative subject/level/location IDs
  UI->>GW: POST /api/ai/matching/tutors
  AI->>A: paginated /api/tutors/search-v2
  AI->>AI: hard eligibility + structured score
  opt meaningful goal/topics/preferences and semantic enabled
    AI->>Q: embedding query + hard payload filter
    Q-->>AI: cosine-ranked hits
    AI->>AI: validate hits against Account candidates
  end
  AI-->>UI: results, percentage, breakdown, reasons, mismatches
```

Frontend call order is evidenced by [`aiMatching.js`](../../../../frontend-web/src/api/aiMatching.js):3-15 and [`AiTutorMatchingModal.jsx`](../../../../frontend-web/src/components/matching/AiTutorMatchingModal.jsx):47-122. The gateway only routes `/api/ai/**`; it does not perform ranking.

### 4. Manual search versus AI search

| Dimension | Manual | AI |
|---|---|---|
| Entry | Account/Learning public search APIs, e.g. `/api/tutors/search-v2` | Web modal -> analyze -> ground -> match |
| Query | Explicit filters and sort/page | Natural language converted to structured request |
| Retrieval | Domain service search | Account candidate retrieval, then optional Qdrant semantic retrieval |
| Ranking | Service-side manual search behavior | AI Service deterministic weighted score plus bounded semantic rank boost |
| Explanation | Normal search response | `scoreBreakdown`, `matchingReasons`, `mismatchReasons`, `missingData` |
| Auth | Public/manual endpoints as configured | Analyze/ground/match require Student role in [`SecurityConfig.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/config/SecurityConfig.java):63-72 |

### 5. Data ownership

AI does not own tutor or catalog truth. It consumes Account/Learning REST contracts through [`AccountTutorSearchClient.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/client/AccountTutorSearchClient.java):23-58 and the semantic authoritative validation path in [`StudentSemanticSearchService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/semantic/StudentSemanticSearchService.java):44-151.

### 6. Chatbot/RAG and blockchain boundaries

The chatbot has a separate RAG flow: Markdown knowledge documents -> chunks -> Gemini embeddings -> Qdrant collection -> role visibility and minimum-score retrieval. Source evidence: [`ChatKnowledgeIndexService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/chatbot/rag/ChatKnowledgeIndexService.java):45-205 and [`ChatRagRetriever.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/chatbot/rag/ChatRagRetriever.java):24-52. This is not the tutor ranker.

Blockchain is a Contract Service concern. Solidity/ABI and deployment files exist, but this audit did not submit transactions. The repository baseline states USDC is escrow and Sepolia ETH is gas in [`docs/BLOCKCHAIN.md`](../../../BLOCKCHAIN.md):1-25. Any live-chain claim remains `NOT_VERIFIED` here.

### 7. Runtime classification

- `VERIFIED_SOURCE`: files, routes, algorithms, tests and configuration inspected locally.
- `VERIFIED_RUNTIME`: only commands that completed locally (targeted tests and frontend build).
- `INFERRED`: sequence diagrams and cross-service flow reconstructed from inspected clients/configuration.
- `NOT_IMPLEMENTED`: no evidence of training, feedback labels, evaluation service or LTR model.
- `BLOCKED`: live API/database/Qdrant because Docker daemon timed out and no authenticated deployment endpoint was supplied.


<a id="audit-03"></a>
## 03. AI Matching Technical Audit

Original file: `03_AI_MATCHING_TECHNICAL_AUDIT.md`; SHA-256: `e20c9be3526188ddaab8a7953d410602192a4f0e5cda8ea653c8cca387ce9209`.

### 1. Endpoint and controller evidence

| Endpoint | Controller | Behavior |
|---|---|---|
| `POST /api/ai/matching/analyze` | [`RequirementAnalysisController.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/controller/RequirementAnalysisController.java):12-24 | Gemini extraction followed by normalization and required-field status |
| `POST /api/ai/matching/ground` | [`RequirementGroundingController.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/controller/RequirementGroundingController.java):12-24 | Catalog/location grounding and clarification |
| `POST /api/ai/matching/tutors` | [`TutorMatchingController.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/controller/TutorMatchingController.java):11-23 | Candidate retrieval, eligibility, scoring, optional hybrid ranking |
| `POST /api/ai/semantic/search` equivalent service route | [`SemanticIndexController.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/controller/SemanticIndexController.java):44-76 | Staff/Admin semantic maintenance/search surface |

### 2. NLP extraction and grounding

**FACT:** Gemini is configured for JSON response mode, temperature 0, explicit extraction-only instructions, no invented IDs/rankings, and malformed/empty response errors in [`GeminiService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/GeminiService.java):103-145 and its analysis instruction near lines 45-70.

**FACT:** [`NaturalLanguageRequirementAnalyzer.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/NaturalLanguageRequirementAnalyzer.java):26-61 returns `INVALID` when `tutorSearchRelevant` is false, otherwise normalizes budget, schedules, lists and required subject/level/mode. It caps text at 400 characters, list items at 120 characters and list size at 12.

**FACT:** [`CatalogGroundingService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/CatalogGroundingService.java):35-88 resolves subject/level against a Learning snapshot and location against Account data; it returns clarification rather than inventing catalog IDs.

### 3. Candidate generation and hard constraints

[`AccountTutorSearchClient.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/client/AccountTutorSearchClient.java):34-58 calls `/api/tutors/search-v2` with subject ID, level ID, teaching mode, page, size 50 and deterministic name sort, fetching all response pages.

[`TutorMatchingService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java):132-141 removes candidates unless:

1. the candidate has an approved/verified flag;
2. the candidate supports the requested teaching mode;
3. an approved capability matches the requested subject and level.

This means semantic similarity cannot bypass those checks: [`StudentSemanticSearchService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/semantic/StudentSemanticSearchService.java):118-151 validates semantic hits against authoritative candidates, subject/level, teaching mode and capability ID.

**Edge-case interpretation from source:**

- Wrong subject or level: excluded.
- Unapproved tutor: excluded.
- Online/offline mismatch: excluded.
- No schedule overlap: candidate remains eligible with a zero schedule score; this is a soft penalty, not a hard constraint.
- Budget outside range: candidate remains eligible with 0.70/0.45/0.20/0.05 depending on gap; budget is soft.
- Unapproved catalog subject: grounding does not resolve it, so matching cannot start.
- “Toán hình học” versus “Toán”: exact catalog grounding can resolve a subject prefix/topic, while specialty lexical evidence depends on normalized token overlap; no dedicated mathematical ontology is evidenced.

### 4. Implemented scoring formula

#### 4.1 Active weighted criteria

The constants are in [`TutorMatchingService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java):44-50:

| Criterion | Base weight | Activation |
|---|---:|---|
| Subject/level | 22 | Always after hard eligibility |
| Schedule | 20 | Student supplied schedules |
| Budget | 18 | Student supplied min/max |
| Location | 14 | Offline plus province |
| Experience | 16 | Text preference contains experience intent |
| Rating confidence | 12 | Text preference contains rating/review intent |
| Specialty | 34 | Learning goal, weak topics or tutor preferences produce semantic context |

The implementation excludes inactive criteria from the denominator, then normalizes active base weights to 100 in [`score`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java):550-604.

#### 4.2 Component formulas

- **Schedule:** for each requested slot, select the maximum availability score and average over requested slots. Exact containment = `1.0`; partial overlap = `clamp(0.75 * overlapMinutes / requestedMinutes)`; day-only = `0.80`; time-of-day overlap = `1.0`; no overlap = `0.0`. Evidence: lines 604-670.
- **Budget:** overlapping ranges score `0.85 + 0.15 * requested-range coverage`, clamped to `[0.85,1]`; non-overlap scores `0.70`, `0.45`, `0.20` or `0.05` by gap ratio thresholds 0.10, 0.25 and 0.50. Evidence: lines 422-480.
- **Location:** same commune `1.0`; same province `0.75` when commune was requested or `0.85` otherwise; outside province `0.15`; missing location `0.40`. Evidence: lines 672-705.
- **Experience:** with minimum requested, `clamp(experience/minimum)`; otherwise relative to max candidate experience; missing data `0.50`. Evidence: lines 707-737.
- **Rating confidence:** with reviews, adjusted rating is `((rating*reviews)+(4.2*5))/(reviews+5)` and normalized as `clamp((adjusted-3)/2)`; absent reviews `0.58`. Evidence: lines 739-759.
- **Specialty lexical score:** normalized token overlap for weak topics (weight 6), goal (weight 3) and preferences (weight 2). No matches default to `0.55`; ratio >= 0.60 yields `0.92`; otherwise `0.62 + 0.28*ratio`. Evidence: lines 761-820.

#### 4.3 Semantic retrieval and fusion

Embedding configuration is Gemini `gemini-embedding-2`, dimension 768, Qdrant collection `tutor_capabilities_v1`, cosine distance and top-K default 20 in [`application.properties`](../../../../backend/ai-service/src/main/resources/application.properties):15-34 and [`QdrantSemanticVectorStore.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/semantic/QdrantSemanticVectorStore.java):90-111, 145-177.

The semantic query is only applicable when learning goal, weak topics or tutor preferences exist; hard scope requires subject ID, level ID and mode. Qdrant is asked for `max(topK, 3*topK)` candidates, then authoritative validation deduplicates by tutor and truncates to requested top-K: [`StudentSemanticSearchService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/semantic/StudentSemanticSearchService.java):44-104, 118-151.

The matching service does **not** use raw cosine values as percentages. It converts result position to a normalized rank and applies a bounded boost:

`rankSignal = 1` if `n=1`, else `1 - index/(n-1)`
`boost = rankSignal * maxSemanticRankBoost`
`hybridScore = structuredScore + boost`

Evidence: [`TutorMatchingService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java):280-395 and [`HybridMatchingProperties.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/HybridMatchingProperties.java):8-25.

**Important semantic limitation:** the specialty criterion may use semantic presence as `max(lexicalScore, 0.82 + 0.18*semanticSignal)`, but the final rank boost is independent. This is a deterministic rank fusion policy, not trained hybrid ranking.

### 5. Explainability

`matchingReasons` and `mismatchReasons` are rule/template strings created by `buildExplanation`, based on criterion values, availability, profile terms, experience, location, budget and ratings: [`TutorMatchingService.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/service/TutorMatchingService.java):850-980.

They are therefore **post-hoc deterministic explanations of the implemented score**, not Gemini-generated rationales. The response exposes `scoreBreakdown`, criterion contributions, weights, missing data and semantic policy through [`TutorMatchingDtos.java`](../../../../backend/ai-service/src/main/java/iuh/fit/ai_service/dto/TutorMatchingDtos.java):112-205.

### 6. What is not evidenced

| Technique | Finding |
|---|---|
| Supervised ML training | `NOT_IMPLEMENTED`: no training pipeline, labels, model artifact or fit call found |
| Reinforcement learning | `NOT_IMPLEMENTED` |
| Learning-to-rank | `NOT_IMPLEMENTED`; rank is comparator + heuristic boost |
| Fine-tuning | `NOT_IMPLEMENTED`; Gemini API is called as external provider |
| Feedback loop | `NOT_VERIFIED`; reviews exist as ranking input but no relevance-learning loop |
| Probability calibration | `NOT_IMPLEMENTED`; `matchPercentage` is rounded compatibility score |

### 7. Unit-test evidence

The targeted suite covered eligibility, budget, schedule, experience, semantic validation and grounding. Command and result are recorded in [`05_TEST_AND_RUNTIME_EVIDENCE.md`](#audit-05).


<a id="audit-04"></a>
## 04. Data and Experiment Readiness

Original file: `04_DATA_AND_EXPERIMENT_READINESS.md`; SHA-256: `00fb18418f87ae52ac5d8b08c4858b75225c9ece443e38ddd6b909ceac40a581`.

### 1. Source-level data inventory

| Data | Source evidence | Role in matching | Runtime count |
|---|---|---|---|
| Student account/profile | Account `Student`, `User` entities under `backend/account-service/src/main/java/.../entity` | Auth context and optional profile location | `NOT_VERIFIED` |
| Tutor profile/application/status | Account `Tutor`, `TutorApplication`, `TutorProfile` entities | Approved/verified eligibility, bio and location | `NOT_VERIFIED` |
| Subject/level/catalog | Learning `V3__teaching_catalog_schema.sql`, `V4__teaching_catalog_reference_data.sql` | Grounding and hard subject/level scope | `NOT_VERIFIED` |
| Tutor subject registration/capability | Learning tutor DTOs/services and Account search contract | Capability, tuition, experience, description | `NOT_VERIFIED` |
| Availability | Learning tutor availability APIs/entities and AI `AvailabilitySlot` DTO | Schedule score | `NOT_VERIFIED` |
| Reviews/ratings | Learning `V7__reviews_schema.sql`; Account rating-summary client | Optional rating confidence score | `NOT_VERIFIED` |
| Learning request/intent | Request DTOs and Gemini extraction response | Query features; no persisted experiment dataset evidenced | `NOT_VERIFIED` |
| Feedback/relevance labels | No label table or evaluation pipeline found in inspected scope | Required for scientific ranking evaluation | `NOT_IMPLEMENTED` |
| Semantic index | Qdrant payload contains public capability metadata, model/dimension/hash/version | Retrieval index, not source of truth | `BLOCKED` |

### 2. Development, seed and user data

`backend/account-service/src/main/resources/db/dev-data/development_users.sql` and `backend/learning-service/src/main/resources/db/dev-data/development_learning.sql` are development fixtures. They must be treated as synthetic/development data unless a runtime provenance check proves otherwise. Flyway migrations define schema, but they do not prove the number of production records.

No live PostgreSQL query was run because Docker daemon verification timed out. Consequently this audit intentionally reports no tutor/student/subject/availability/review/Qdrant point count.

### 3. Ground truth and labels

No source evidence was found for:

- query-to-tutor relevance judgments;
- accepted/rejected recommendation outcomes as labels;
- click, contact, enrollment or contract conversion logs connected to a query;
- assessor agreement or labeling instructions;
- train/test split or temporal holdout;
- offline evaluator for ranking metrics.

This makes scientific claims about ranking quality currently `NEEDS_IMPLEMENTATION`.

### 4. Proposed reproducible dataset protocol

**PROPOSAL — not implemented:**

1. Export a privacy-minimized snapshot containing query text or structured intent, active constraints, tutor capability snapshot, availability, price range, rating summary and returned candidates.
2. Remove names, emails, addresses, wallet IDs, KYC, contract text and free-form private messages; retain stable pseudonymous IDs.
3. Freeze catalog/version, embedding model/version, score configuration and Qdrant snapshot.
4. Sample queries across subject, level, Online/Offline, budget, schedule, explicit weak topic and ambiguity strata.
5. Label each query-tutor pair using three annotators: `relevant`, `partially_relevant`, `not_relevant`, plus hard-constraint violation flags. Resolve disagreements with adjudication and report agreement.
6. Split by query and time, not by duplicated tutor rows; use a final untouched test set.

### 5. Metrics to add

For each query:

- `Precision@K = relevant returned in top K / K`
- `Recall@K = relevant returned in top K / all relevant`
- `NDCG@K` using graded labels (`not=0`, `partial=1`, `relevant=2`)
- `MRR = 1 / rank(first relevant)`; zero when none is relevant
- median and p95 end-to-end latency, plus Gemini and Qdrant component latency
- hard-constraint violation rate (must be zero for approved status, subject/level and mode)
- empty-result rate and fallback rate
- explanation faithfulness: whether each displayed reason is supported by the score component/data

These are experiment requirements, not measured results.

### 6. Bias, leakage and cold-start

| Risk | Evidence-based assessment |
|---|---|
| Cold-start tutor | Missing semantic point or missing reviews/availability receives fallback behavior; no empirical rate available |
| Cold-start query | Missing goal/topics/preferences disables semantic retrieval; structured score remains |
| Popularity bias | Rating confidence and review count can affect order when rating is requested; no bias audit exists |
| Geographic bias | Offline location score rewards same commune/province; this is intended policy but requires fairness analysis |
| Data leakage | Index payload is public capability metadata; no split discipline or snapshot protocol is implemented, so offline leakage remains possible |
| Catalog mismatch | Grounding is catalog-bound; topic-specific phrases may become lexical evidence rather than structured subject constraints |
| Availability mismatch | No overlap is a soft zero score, not exclusion; this can return a tutor who cannot meet a mandatory schedule |

### 7. Ablation plan

Compare:

1. Manual Account Search V2 baseline.
2. Structured deterministic score without specialty.
3. Structured score with lexical specialty.
4. Semantic retrieval alone after hard validation.
5. Current hybrid rank boost.
6. Current hybrid without rank boost.
7. Variants with schedule/budget treated as hard constraints.

Report per-stratum metrics and confidence intervals via query-level bootstrap. Do not compare only aggregate mean percentages.

### 8. Readiness

**Current:** `NEEDS_EXPERIMENTS` for a paper based on the implemented system; `NEEDS_IMPLEMENTATION` for reproducible evaluation infrastructure. There is enough source evidence to define the method, but not enough data evidence to claim effectiveness.


<a id="audit-05"></a>
## 05. Test and Runtime Evidence

Original file: `05_TEST_AND_RUNTIME_EVIDENCE.md`; SHA-256: `d32238e116d472c6dd754a24ef7d62935d7ffb094e8b7dedd39afb81f0de7610`.

**Generated:** 2026-11-12T14:35+07:00
**Rule:** no database reset, destructive command, commit or push was performed.

### 1. Environment checks

| Capability | Command | Result |
|---|---|---|
| Java | `java -version` | `PASS`, Java 23 |
| Maven PATH | `mvn -version` | `BLOCKED`, command not recognized |
| Maven Wrapper | `backend\ai-service\mvnw.cmd` | `PASS`, wrapper executed |
| Node | `node --version` | `PASS`, v22.13.0 |
| npm | `npm --version` | `PASS`, 11.3.0 |
| Docker daemon | `docker info` with 10s bounded job | `BLOCKED`, timeout after 10s |
| Browser E2E | No Playwright install/run attempted | `NOT_VERIFIED`; audit scope used existing frontend tests/build only |

### 2. Commands executed

#### AI matching targeted tests

```powershell
Set-Location 'T:\Nam 5 HKI\KLTN\KLTN_Edu\backend\ai-service'
& .\mvnw.cmd '-Dtest=TutorMatchingServiceTest,NaturalLanguageRequirementAnalyzerTest,CatalogGroundingServiceTest,StudentSemanticSearchServiceTest' test
```

**Exit code:** 0
**Result:** 91 tests, 0 failures, 0 errors, 0 skipped; Maven `BUILD SUCCESS` in 17.530 s.

Coverage represented by test names/source includes:

- correct/wrong subject and level;
- teaching-mode mismatch;
- unapproved tutor;
- budget overlap and distance;
- full/partial/no schedule compatibility;
- day-only and time-of-day schedule;
- relative experience;
- semantic hard-scope validation and authoritative candidate validation;
- natural-language normalization and catalog grounding.

#### Frontend tests

```powershell
Set-Location 'T:\Nam 5 HKI\KLTN\KLTN_Edu\frontend-web'
npm run test:admin-operations
npm run test:portal-access
npm run test:pagination-contract
```

**Exit code:** 0 for each command. Results: 5 + 4 + 7 tests, all passed.

#### Frontend production build

```powershell
Set-Location 'T:\Nam 5 HKI\KLTN\KLTN_Edu\frontend-web'
npm run build
```

**Exit code:** 0. Vite transformed 5,291 modules and produced a production bundle. No benchmark claim is made from build time.

### 3. Runtime verification verdict

```text
environment:
  docker: UNAVAILABLE — docker info timed out after 10s; daemon readiness unconfirmed
  node: AVAILABLE — v22.13.0
  playwright: NOT_VERIFIED — no browser installation/run in this audit-only scope
  infra-tier: BLOCKED — PostgreSQL/RabbitMQ/Qdrant runtime unavailable
  browser-tier: NOT_VERIFIED — existing Node tests/build only; no browser flow
startup: UNVERIFIED — no service was started because infrastructure readiness was blocked
integration: PASS — exit_code: 0, passed: 91, failed: 0, skipped: 0; AI service unit/service tests, no live external services
e2e: UNVERIFIED — no live Gateway/UI/API flow
overall: NEEDS_SIGNOFF — source and targeted tests pass, but runtime and data-dependent claims are blocked
```

### 4. Required runtime cases not executed

The following cases require authenticated Student context, running Gateway/Account/Learning/AI, and an initialized Qdrant/DB:

1. clear query;
2. ambiguous query and clarification;
3. synonym/topic wording;
4. hard-constraint conflict;
5. unavailable schedule;
6. no-result case;
7. manual search versus AI result comparison;
8. live response latency and sanitized request/response capture.

No fabricated request/response, latency or result count is included.

### 5. Worktree caveat

The audit started with a dirty worktree on `community-moderation-fix`, including AI chatbot files, frontend files and documentation changes unrelated to this audit. Those changes were not reverted, stashed or amended. The reports added by this audit are the only intended new artifacts.


<a id="audit-06"></a>
## 06. IEEE Research Paper Blueprint

Original file: `06_RESEARCH_PAPER_BLUEPRINT.md`; SHA-256: `da6923234a49e66cbbfa984bd08ab47ea464c2fc644f0b5828e515b63d09b010`.

### Recommended topic

**Explainable hybrid tutor retrieval under hard educational constraints: a service-based implementation using structured eligibility, lexical evidence and semantic rank fusion.**

**Readiness:** `NEEDS_EXPERIMENTS` (method exists in source); `NEEDS_IMPLEMENTATION` (evaluation and telemetry do not).

### Draft abstract

EduConnect is a web-based tutoring platform in which a natural-language learning request must be mapped to tutors satisfying educational and delivery constraints. This study investigates an explainable hybrid retrieval pipeline that first grounds student intent against authoritative subject, level and location catalogs, applies deterministic eligibility constraints, computes a dynamic weighted compatibility score over schedule, budget, location, experience, rating confidence and specialty evidence, and optionally adds a bounded semantic rank boost from embedding retrieval. Unlike claims based only on the presence of an LLM or vector database, the implementation is analyzed as an external embedding service combined with deterministic heuristics rather than a trained learning-to-rank model. The planned evaluation compares manual search, structured scoring, lexical specialty matching, semantic retrieval and hybrid fusion using query-level relevance judgments and hard-constraint violation metrics. Runtime verification is separated from source verification, and no effectiveness claim is made until the dataset, labels and reproducible evaluation are available.

### 1. Candidate research topics

| Topic | Gap | RQ1-RQ3 | Hypotheses | Status |
|---|---|---|---|---|
| **T1 — Explainable hybrid tutor retrieval** | Educational matching combines hard constraints and semantic intent, but current implementation lacks measured trade-offs | RQ1: Does semantic rank fusion improve NDCG/MRR over structured scoring? RQ2: Does it preserve zero hard-constraint violations? RQ3: Are rule explanations faithful and useful? | H1 hybrid > structured on NDCG/MRR; H2 hard violations remain zero; H3 explanations improve assessor agreement | **Recommended; NEEDS_EXPERIMENTS** |
| T2 — Grounded Vietnamese requirement extraction for tutor search | Natural-language extraction may fail on ambiguity, synonyms and catalog mismatch | RQ1 extraction accuracy? RQ2 grounding accuracy? RQ3 clarification reduction versus direct manual form? | H1 grounding reduces invalid IDs; H2 clarification improves task success; H3 errors concentrate in topic/level ambiguity | **NEEDS_EXPERIMENTS** |
| T3 — Constraint-aware search architecture for education platforms | Service boundaries, vector indexes and authoritative validation affect reproducibility and safety | RQ1 latency/reliability cost? RQ2 fallback behavior under Qdrant/Gemini failure? RQ3 which constraints should be hard? | H1 validated hybrid has lower violation rate; H2 fallback preserves availability; H3 hard schedule policy changes relevance/coverage trade-off | **NEEDS_IMPLEMENTATION** |

T1 is selected because the repository contains enough implemented scoring and semantic behavior to define an exact method, while T2/T3 require more new instrumentation and task-level evaluation.

### 2. Method to describe

Use the formulas and pseudocode in [`03_AI_MATCHING_TECHNICAL_AUDIT.md`](#audit-03), not a newly invented algorithm. Core pseudocode:

```text
intent = GeminiExtract(message)
grounded = GroundAgainstCatalogAndLocation(intent)
if grounded lacks subject, level or mode: ask clarification
candidates = AccountSearchV2(subject, level, mode)
eligible = [c for c in candidates if approved(c)
            and mode_supported(c)
            and capability_matches(c, subject, level)]
structured = score_active_criteria(eligible, grounded)
if semantic_context(grounded):
    hits = QdrantSearch(embed(query), hard_payload_filter, 3 * K)
    validated = authoritative_validate_and_deduplicate(hits, eligible)
    structured = add_bounded_rank_boost(structured, validated)
return sort(hybrid_score, structured_score, semantic_signal,
            rating, review_count, tutor_id)
```

### 3. Baselines and datasets

- Baseline B0: Account manual search result order.
- Baseline B1: hard eligibility + subject/level only.
- Baseline B2: current dynamic structured score without semantic retrieval.
- Baseline B3: lexical specialty score.
- Treatment T1: current semantic validated rank boost.
- Treatment T2: current hybrid score with semantic specialty evidence.

Dataset: versioned, privacy-minimized query/tutor snapshot with catalog and availability snapshots. Label protocol and split rules are specified in [`04_DATA_AND_EXPERIMENT_READINESS.md`](#audit-04).

### 4. Metrics and ablations

Primary: NDCG@5/10, MRR@10, Recall@10.
Safety: hard-constraint violation rate, approved-status violation rate, empty-result rate.
Operational: p50/p95 latency, Gemini failure/fallback rate, Qdrant failure/fallback rate.
Explainability: reason support accuracy and assessor usefulness/agreement.

Ablate semantic retrieval, rank boost, lexical specialty, schedule, budget, location, rating and dynamic denominator. Report query-stratified confidence intervals.

### 5. IEEE six-part structure

1. **Introduction:** tutoring discovery problem, constraint/sparsity challenge, contributions and research questions.
2. **Related Work:** educational recommender systems, information retrieval, hybrid retrieval, explainable recommendation, LLM extraction.
3. **Theoretical Background:** hard eligibility, graded relevance, dynamic weighted scoring, cosine retrieval, rank fusion, NDCG/MRR.
4. **Proposed Method:** exact EduConnect pipeline, contracts, fallback behavior and explanation generation.
5. **Experiments:** dataset/labels, baselines, metrics, ablations, runtime setup and threats to validity.
6. **Conclusion:** evidence-backed findings only; limitations and next work.

### 6. Planned tables and figures

1. System architecture and ownership diagram.
2. Analyze → Ground → Retrieve → Rank → Explain sequence diagram.
3. Candidate funnel: retrieved, hard-eligible, semantically validated, returned.
4. Formula/weight table with active-denominator examples.
5. Dataset strata and label distribution.
6. Baseline metric table.
7. Ablation metric table.
8. NDCG/MRR by query stratum.
9. p50/p95 latency breakdown.
10. Constraint-violation and fallback-rate chart.
11. Explanation faithfulness/error taxonomy.
12. Failure-case examples: topic mismatch, no schedule, budget gap, empty catalog grounding.

### 7. Contributions already present versus required

**Already present (`VERIFIED_SOURCE`):** service boundary, natural-language JSON extraction, catalog grounding, authoritative hard eligibility, dynamic weighted scoring, lexical specialty, Gemini embeddings, Qdrant cosine retrieval, semantic validation, bounded rank fusion, deterministic explanations and fallback to structured ranking.

**Required before publication (`PROPOSAL`):** frozen dataset, labels, evaluator, experiment runner, telemetry, reproducibility manifest, statistical analysis, ablation execution and real runtime evidence.

### 8. Threats to validity

External validity is limited by one platform, one language/domain, potentially synthetic development data and a single embedding provider. Internal validity is threatened by changing catalogs, availability and Qdrant indexes. Construct validity is threatened if `matchPercentage` is interpreted as probability. Reproducibility is threatened by external Gemini availability and absent versioned experiment artifacts.


<a id="audit-07"></a>
## 07. Gaps and Next Actions

Original file: `07_GAPS_AND_NEXT_ACTIONS.md`; SHA-256: `716416add6a68d07799d034a0c7f425f39c1f55cface7f2f6957254803b0e985`.

### 1. Evidence gaps

| Gap | Classification | Why it matters | Next action |
|---|---|---|---|
| Docker/DB/Qdrant unavailable during audit | `BLOCKED` | No live counts, API flow or vector health | Start non-destructive local dependencies and record versions/health |
| No authenticated runtime smoke | `NOT_VERIFIED` | Cannot confirm Gateway cookies, CSRF, inter-service calls | Use a disposable Student account or approved staging account; redact data |
| No ground-truth relevance labels | `NOT_IMPLEMENTED` | Cannot claim ranking effectiveness | Define annotation guide, multi-annotator labels and adjudication |
| No evaluator/experiment runner | `NOT_IMPLEMENTED` | Metrics are not reproducible | Add an offline evaluation tool outside production path |
| Schedule mismatch is soft | `FACT` | A tutor with no overlap can still be returned | Confirm policy; if mandatory, make it hard and evaluate coverage trade-off |
| `matchPercentage` may be misread as probability | `FACT` | Scientific interpretation/calibration risk | Rename/document as compatibility score or calibrate and validate probability |
| Semantic index is derived and can be empty | `FACT` | Results depend on sync freshness | Record index version/hash and expose readiness in experiments |
| External Gemini dependency | `FACT` | Reproducibility/cost/availability risk | Cache versioned embeddings or provide a frozen benchmark embedding snapshot |
| No privacy-safe query/result telemetry | `NOT_IMPLEMENTED` | No production relevance/latency feedback | Add opt-in, minimized structured event logging |
| Worktree dirty and branch differs from convention | `FACT` | Audit baseline may not equal feature branch | Repeat audit on clean `feature/quocthai` commit before submission |

### 2. Immediate verification sequence

1. Preserve current worktree; do not reset or overwrite unrelated changes.
2. Run `feature/quocthai` from a clean checkout or worktree after user approval.
3. Start only PostgreSQL, RabbitMQ and Qdrant with non-destructive volumes.
4. Run Flyway startup and record migration versions; do not infer rows from seed files.
5. Start Account, Learning, AI and Gateway with test configuration.
6. Bootstrap CSRF, authenticate a Student, and exercise analyze → ground → match.
7. Capture six sanitized cases: clear, ambiguous, synonym, hard conflict, schedule conflict and no result.
8. Query Qdrant collection metadata/point count and record model, dimensions, distance and document version.

### 3. Experiment implementation sequence

1. Freeze a catalog/tutor/availability snapshot and pseudonymize IDs.
2. Export query cases with source and timestamp metadata.
3. Build relevance labels and report inter-annotator agreement.
4. Implement deterministic replay of B0-B3 and T1-T2.
5. Add metric computation and query-level bootstrap confidence intervals.
6. Add hard-constraint violation assertions as a safety gate.
7. Add ablation configuration with immutable weight/model/index manifests.
8. Repeat runs with Gemini/Qdrant failure injection to measure fallback behavior.
9. Review explanations against stored score contributions.
10. Only then write quantitative Results and Conclusion sections.

### 4. Claims that must not be made yet

- “The system learns from user feedback.”
- “The matching percentage is a probability.”
- “Semantic search always improves recommendation quality.”
- “The repository has production-scale tutor/student data.”
- “The AI service is fully runtime-validated.”
- “Blockchain or RAG runtime behavior was verified by this audit.”

### 5. Final readiness decision

The repository is suitable for a **method-and-evaluation design paper draft** and for implementing a controlled experiment. It is not yet evidence-complete for quantitative IEEE claims. The strongest defensible current statement is:

> EduConnect implements a source-verifiable, explainable hybrid tutor matching pipeline that combines Gemini-based requirement extraction, catalog grounding, authoritative hard eligibility, dynamic deterministic scoring, Gemini embedding retrieval through Qdrant, and bounded semantic rank fusion; targeted source tests pass, while live runtime and scientific effectiveness remain to be verified.
