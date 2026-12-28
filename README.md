<img width="1282" height="519" alt="A4 - 76tars" src="https://github.com/user-attachments/assets/10abac89-12c3-4d37-8555-619019794d4c" />

<br><br>

<p align="center">
  <i>
tars stands for temporal, analytical, and stochastic.
<br>
The r reminds us that reality doesn't fit neatly into four letters.
  </i>
</p>

<br><br>
---
A language built for a world that no longer fits inside traditional programming.

Most programming languages were designed around a simple assumption:

Reality is deterministic.

If you assign a value, it is known.
If you compare two values, they are exact.
If you want uncertainty, probability, randomness, time, AI, simulation, prediction, or emergent systems, you build them yourself.

That assumption made sense when software mostly moved data from one place to another.

It makes far less sense when software predicts the future, drives vehicles, simulates physical systems, generates content, trains neural networks, and reasons under incomplete information.

***tars*** starts from a different assumption:

Uncertainty is not an edge case.

Time is not an edge case.

Intelligence is not an edge case.

They are becoming the default.

> ***tars*** is a stochastic, temporal, analytical, high-level general-purpose programming language and ecosystem designed to make those concepts first-class citizens instead of afterthoughts.

Built in JavaScript, targeting a Python AI runtime, ***tars*** aims to make everything from scientific computing to machine learning feel like part of the language itself.

<br><br>
---

# Why ***tars*** Exists

Programming languages have become increasingly specialized.

One ecosystem for machine learning.

Another for scientific computing.

And another for web development.

And Another for simulation.

One more for data analysis.

***tars*** aims to provide a unified computational environment where these domains can coexist naturally.

The goal is not to replace every tool, but to remove unnecessary boundaries between them.
To serve as a tool that matches reality.

A neural network, a differential equation, a simulation, and a website are all systems.

***tars*** is designed to describe systems.

## The origin story

That's the abstract reason. Here's the concrete one.

**January 2025.** A leaf came off a twig in a cold breeze. That was fluere, a 2D particle simulator. I built a `Vector` class and a `Particle` class from scratch, because I didn't want a library I didn't understand. I built them in JavaScript.

**November 2025.** Devoid. A messenger where I know what every machine between two people sees. Needed crypto, needed a server, needed an app. Needed analytics and stochastic testing. Built those too, in Dart and Node.

**Early 2026.** The ascent-descent rocket. Sensor noise, control loops, PID, derivatives, vectors, matrices, quaternions. Built those in Python and C++.

**July 2026.** Thermosynth. Temporal objects, calculus, stochastic sensor readings. Built those in C++ on an ESP8266.

Every project needed the same things. Every project needed them in a different language. Python, C, C++, Dart, JavaScript, HTML, CSS, MATLAB, Julia. Every language had one piece. None had all pieces.

I was fragmented in code. I wanted something where I could just describe the system. Not build the same vector library for the fifth time. Not fight the language's type system to represent uncertainty. Not switch to MATLAB to see numbers.

I wanted a language that could describe reality, the way it actually is. With uncertainty, with time, with math, with systems.

So I built ***tars***.

And it's not just for fluids, or messengers, or hot plates, or rockets. It's for any system. Including machine learning. A neural network is a system too. When the ML toolset (`intellectum`) comes, you'll be able to describe a transformer, an LLM, a classifier - all in the same language. Because they're all systems. The way `graphica` is for rendering and drawing, `intellectum` is for models and inference. Same language, same types, same rules.

That's the point.

<br><br>
---

# Documentation

| Document | What it covers |
|---|---|
| [`syntax.md`](./syntax.md) | The complete language reference: every type, operator, statement and rule, from Kleens to Lattices to Timekeepers. This is the target design; not everything described there runs yet. |
| [`journal.md`](./journal.md) | The development log. Every subsystem was built alongside a written record of the reasoning, the dead ends, the math that had to be derived on paper, and the bugs that had to be tracked down. It is the "why" behind the architecture. Includes entries going back to the origin of the project. |
| This README | How the implementation is put together, how a `.star` file travels from disk to result, what each source file does, and where the project currently stands. |

<br><br>
---

# How ***tars*** Was Built

***tars*** was not designed top-to-bottom from a specification. It grew outward from a small set of convictions, one subsystem at a time, with each subsystem documented in the journal as it was built.

The first conviction was that **uncertainty should be a value, not a library**. That produced the fluxon (originally "fluxion", renamed because it sounded like a process rather than an object): a number that carries a centre, a tolerance, a distribution and a seed, and that collapses to a concrete value only when one is needed. Working out how fluxons combine under arithmetic meant deriving interval arithmetic by hand, discovering that the naive "add the tolerances" guess is wrong for multiplication, and that division has no single dominant corner. Those derivations are in the journal.

The second conviction was that **probability should extend logic, not sit beside it**. That produced the Kleen: a single weight in `[0, 1]` that is `true` at 1, `false` at 0, and `maybe(p)` everywhere in between. Deriving `AND`, `OR`, `NOT` and `XOR` on Kleens ran into a subtle bug: `OR` and `AND` of the same two events are not independent, and an early `XOR` formula was accidentally correct for the wrong reason before being derived properly as `p + q - 2pq`.

The third conviction was that **time should be part of the computation**. That produced the timekeeper: a clock that ticks at its own frequency, independent of how fast the program runs, with branches that can run faster or slower than their parent, and temporal conditions (`if #t = 10`) that register as watchers instead of blocking.

Around those three ideas grew the machinery a language needs: a parser, a dispatcher, an orchestrator, an expression resolver, a type system, an error formatter, and a scope model. Each was written, tested, broken, and rewritten, and the journal records each round. The expression resolver, named `erwin`, came out of an attempt to avoid tree traversal entirely: encode every node's position as a binary address with a leading `1`, flatten the tree into a map, and resolve bottom-up by sorting addresses. The result is a resolver that never recurses over the tree and never allocates a separate flat array.

The stochastic engines were built for a specific reason: `Math.random()` cannot reproduce an experiment, cannot give each particle its own stream, and cannot be swapped for a different distribution without rewriting the generator. So the randomness layer was split in two: a bit source (`RNG`, with several concrete engines) and a distribution layer (`stoches`) that turns bits into values over a range. That split is why a fluxon can be seeded, why two fluxons with the same seed produce the same sequence, and why the distribution can be changed with `@ gaussian` without touching the arithmetic.

The punisher (the error formatter) was built because raw error output was unreadable. It renders a bordered box with the offending line, an underline under the exact token, a plain-language explanation, and colors chosen for contrast against terminal backgrounds. It adapts to the terminal width so the box never breaks.

The registrar (the scope and state model) was built because passing variables between files was becoming unmanageable. It went through several iterations: nested objects, then classes, then arrays, then typed arrays, then bare variables, before settling on a `Phase` class per scope with a `Map` of bindings, parent links for lexical lookup, and an array of phases (the "phasor") indexed by integer.

The result is a language that is still incomplete, but whose core pipeline runs end to end: a `.star` file is read, parsed, dispatched, its expressions shredded into a precedence tree, resolved leaf by leaf through classification, invigilation and coercion, checked for type compatibility, and evaluated through the appropriate algebra (quaternion ring, lattice module, Kleen sigma, fluxon ensemble), with randomness supplied by a chosen engine and seeded for reproducibility.

<br><br>
---

# Architecture

The component names are descriptive; their names reflect their literal meanings.

The diagram below shows how the files talk to each other, and how data and control flow from the moment a `.star` file is run to the moment a value is produced.

```mermaid
flowchart TD
    subgraph FE["1. Front end"]
        A["input.star"] -->|"raw text"| B["main.js"]
        B -->|"source"| C["core/parser.js"]
        C --> C1["bracket matcher<br/>well-ordering"]
        C --> C2["statement splitter<br/>continuation rules"]
        C2 -->|"one statement"| D["core/dispatcher.js"]
        D -->|"descriptor"| E["core/orchestrator.js"]
    end

    subgraph EX["2. Expression pipeline"]
        E -->|"expression text"| F["core/tokenizer.js<br/>shredder"]
        F -->|"nested tree + addresses"| G["resolvers/expression.js<br/>erwin"]
        G --> G1["detector.classify"]
        G1 --> G2["invigilator.invigilate"]
        G2 --> G3["coerce"]
        G3 --> G4["conformable"]
        G4 --> G5["operator"]
    end

    subgraph RT["3. Runtime model"]
        H["paradigm.js<br/>types"]
        I["processor.js<br/>Ring / Module / Sigma / Ensemble"]
        J["stochastic/core.js<br/>RNG + SeedSequence"]
        J2["stochastic/stoches.js<br/>distributions"]
        K["core/registrar.js<br/>Phase + phasor"]
        L["config.js<br/>tars.json"]
        M["core/punisher.js"]
        N["standard output"]
    end

    E -->|"scope changes"| K
    K -->|"name lookup"| G3
    G5 -->|"values"| H
    G5 -->|"operations"| I
    I -->|"reads/writes"| H
    G5 -->|"sample requests"| J
    J --> J2
    C --> L
    L -->|"default seed + engine"| J
    E -.->|"errors"| M
    G1 -.->|"malformed"| M
    G2 -.->|"malformed"| M
    G4 -.->|"type error"| M
    E -.->|"logVars"| N
```

## From file run to execution

The control flow, step by step:

1. **`main.js` reads `input.star`.** It calls `parse(data)` from `core/parser.js`, then `logVars()` from `core/orchestrator.js` to dump the final global bindings. Errors thrown during parsing are caught and printed.

2. **`parser.js` normalizes and splits.** It strips `=]` line comments and `=| ... |=` block comments, runs the bracket matcher over `()`, `[]`, `{}`, `| |` and backtick strings to confirm the file is well bracketed, and splits the source into statements. A statement ends at a newline unless a bracket is still open, a backtick string is still open, or the next line begins with `->` (a pipeline continuation).

3. **`dispatcher.js` classifies each statement.** It scans for a top-level assignment operator (`:` or one of the compound forms `+:`, `-:`, `*:`, `/:`, `%:`, `^:`), respecting quotes and bracket depth, and produces a descriptor: an assignment (plain or compound), a conditional, a loop, a function declaration, a module statement, an I/O statement, or a bare expression. Every branch routes to the orchestrator; there is no silent fall-through.

4. **`orchestrator.js` executes the descriptor.** (It was named `handler.js` until September 2026; once it grew to coordinate the whole runtime - scopes, the expression pipeline, error routing and output - it became the orchestrator.) For assignments it evaluates the right-hand side and writes it into the current `Phase` via the registrar. For conditionals it evaluates the condition to a Kleen and collapses it once (this is the only place collapse happens implicitly). For loops it binds the loop variable in a fresh child `Phase` per iteration. For function declarations it binds a closure. For expressions and I/O it hands the expression text to the shredder.

5. **`tokenizer.js` (the shredder) builds the expression tree.** It scans the expression tracking quote state and bracket depth, splits at top-level operators according to a precedence table (`^` right-associative, everything else left-associative), and produces a nested `[left, operator, right]` list. Angle brackets need special treatment: `< >` is both a spread (sample now) and a comparison. The shredder resolves this by asking the invigilator whether the text between a `<` and a following `>` is a valid distribution; if it is, the region is a spread token, and if the invigilator punishes, the `<` and `>` are comparison operators. This is the "bootstrap paradox" trick described in the journal: the shredder calls a validator that conceptually belongs to a later phase, and the error signal itself is the disambiguator.

6. **`resolvers/expression.js` resolves the tree as `erwin`.** It reads the nested tree into two maps: operators by binary address and leaves by binary address, where an address is a binary path from the root with a leading `1` to prevent collisions (for example `13` → `1101` → the left-left-right position). It sorts operator addresses in descending order, which is exactly a post-order walk: children are always resolved before their parent. For each operator address it fetches the left and right operands, resolves each leaf through the three-phase pipeline below, checks `conformable`, applies the operator, and stores the result back at that address. The final answer is at address `1`.

7. **Each leaf goes through three phases.**
   - `detector.classify` does an O(1) shape check using `charCodeAt` on the first and last characters (quotes, brackets, braces, pipes). If the shape is inconclusive, `classifyValue` uses duck typing (`weight`, `tolerance`, `a`/`i`/`j`/`k`, `rows`/`columns`, `time`/`tick`) to identify already-resolved values without importing `paradigm.js`, which would create a circular import.
   - `invigilator.invigilate` runs the full regular expression for the leaf's type, and calls `punish` if the token is malformed. It validates numbers (underscores, hex, binary, octal, exponents), strings (matching quotes, allowed escapes), Kleens (`true`, `false`, `maybe(p)` with `0 ≤ p ≤ 1`), fluxons (`value ~ tolerance` with optional `@` clauses), quaternions (`a + bi + cj + dk`, any subset), lattice/array/object delimiters, and `void`.
   - `coerce` converts the string token into a `paradigm.js` object: number prefixes to numbers, strings unwrapped, Kleen weights extracted, fluxons parsed into value/tolerance/stoche/seed (including `@` clauses), quaternion terms parsed into components, identifiers looked up in the current `Phase`.

8. **`conformable` enforces the type system.** It is the only place where both operands are visible at once, so it is where type errors that are not malformed tokens get caught: `kleen + kleen` is an error, `AND`/`OR`/`XOR` require two Kleens, comparisons require matching types or fluxon↔number, arithmetic requires matching types or a number coercing in, and `+` with a string concatenates.

9. **The operator dispatches to the right algebra.** Quaternions go to `Ring` in `processor.js`; lattices to `Module`; Kleens to `Sigma`; fluxons to `Ensemble`. Each algebra reads and produces `paradigm.js` objects.

10. **Randomness is supplied by `stochastic/`.** A `Spread`, a `Fluxon` or a `Kleen` that needs sampling calls into an `RNG` instance created lazily from its seed and the configured engine. The engine is one of `Mulberry32`, `PCG32`, `MT19937`, `xoroshiro128**` or `Oblivion`. `stoches.js` turns the bit stream into a value over `[lower, upper]` using `uniform`, `closedUniform`, `gaussian`, `exponential`, `poisson` or `perlin`.

11. **Errors anywhere in the pipeline route to `punisher.js`**, which renders the box described above.

12. **`orchestrator.js`** provides `logVars()` and the standard output path so results can be inspected after a run.

<br><br>
---

# Files and Models

The source is organized into `core/` (front end and runtime state), `resolvers/` (expression resolution), `stochastic/` (randomness), `analytic/` (statistics and analysis), and two root modules: `paradigm.js` (the data types) and `processor.js` (the algebras that operate on them).

---

## `main.js`

The entry point. Reads `input.star`, calls `parse`, and dumps the resulting bindings. Guarded by `import.meta.main` so it can be imported without side effects.

```mermaid
flowchart TD
    M0["main.js entry"] --> M1["import parse from core/parser.js"]
    M0 --> M2["import bench from benchmark.js"]
    M0 --> M3["import logVars from core/orchestrator.js"]
    M1 --> M4{"import.meta.main"}
    M4 -->|"true"| M5["Deno.readTextFile input.star"]
    M5 -->|"source text"| M6["parse data"]
    M6 --> M7["logVars"]
    M6 -->|"throws"| M8["console.error error"]
    M7 --> M9["await completion"]
    M8 --> M9
    M4 -->|"false"| M10["exported only, no side effects"]
    M9 --> M11["benchmark parse commented out"]
```

---

## `core/parser.js`

Turns source text into a sequence of statement executions. Handles comment stripping, bracket well-ordering, statement splitting with continuation rules, and then drives the dispatcher and orchestrator for each statement.

```mermaid
flowchart TD
    P0["parse source"] --> P1["strip line comments<br/>equals-bracket to end of line"]
    P1 --> P2["strip block comments<br/>equals-pipe to pipe-equals"]
    P2 --> P3["bracket matcher<br/>parens brackets braces pipes backticks"]
    P3 -->|"unbalanced"| PX["punisher syntax error"]
    P3 --> P4["split into statements"]
    P4 --> P5["newline ends a statement"]
    P5 --> P6["unless a bracket or backtick is open"]
    P6 --> P7["or the next line starts with pipeline arrow"]
    P7 --> P8["for each statement"]
    P8 --> P9["dispatcher statement"]
    P9 --> P10["orchestrator descriptor"]
    P10 --> P11["registrar sets line column phase"]
    P11 --> P8
```

---

## `core/dispatcher.js`

Classifies a single statement into a descriptor. It finds the top-level assignment operator, respecting strings and bracket depth, distinguishes plain `:` from compound `+: -: *: /: %: ^:`, detects `const`, and otherwise classifies the statement shape (conditional, loop, try block, function declaration, module statement, I/O, or expression). Every possible shape has an explicit branch.

```mermaid
flowchart TD
    D0["dispatcher statement"] --> D1["scan with quote and bracket awareness"]
    D1 --> D2{"top-level operator found"}
    D2 -->|"plain colon"| D3["descriptor assignment"]
    D2 -->|"compound plus minus star slash percent caret"| D4["descriptor compound assignment"]
    D2 -->|"none"| D5{"detect statement shape"}
    D5 -->|"if else if else"| D6["descriptor conditional"]
    D5 -->|"for while"| D7["descriptor loop"]
    D5 -->|"try catch finally"| D8["descriptor error block"]
    D5 -->|"name followed by parens and braces"| D9["descriptor function declaration"]
    D5 -->|"import export return"| D10["descriptor module or return"]
    D5 -->|"print read"| D11["descriptor I/O"]
    D5 -->|"otherwise"| D12["descriptor expression"]
    D3 --> D13["const detection"]
    D13 --> HO["to orchestrator"]
    D4 --> HO
    D6 --> HO
    D7 --> HO
    D8 --> HO
    D9 --> HO
    D10 --> HO
    D11 --> HO
    D12 --> HO
```

---

## `core/orchestrator.js`

The runtime controller. It was called `handler.js` until September 2026, when it was renamed because it no longer just handled one statement: it coordinates the scope stack through the registrar, invokes the shredder and erwin for any expression text, evaluates conditions and collapses them once, routes every error to the punisher, owns the standard output path, and provides `logVars()` for inspecting bindings after a run.

```mermaid
flowchart TD
    O0["orchestrator descriptor"] --> O1{"descriptor kind"}

    O1 -->|"assignment"| A1["shred and erwin rhs"]
    A1 --> A2["registrar.write name value"]
    A2 --> O9["done"]

    O1 -->|"compound assignment"| B1["shred and erwin rhs"]
    B1 --> B2["registrar.read name"]
    B2 --> B3["apply compound op"]
    B3 --> A2

    O1 -->|"conditional"| C1["evaluate condition to Kleen"]
    C1 --> C2["collapse once"]
    C2 --> C3{"sampled true"}
    C3 -->|"yes"| C4["registerPhase"]
    C4 --> C5["execute body statements"]
    C5 --> C6["pop Phase"]
    C6 --> O9
    C3 -->|"no"| C7["walk else-if and else branches"]
    C7 --> C4

    O1 -->|"loop"| D1["evaluate iterable or range"]
    D1 --> D2["for each item"]
    D2 --> D3["registerPhase"]
    D3 --> D4["bind loop variable"]
    D4 --> D5["execute body"]
    D5 --> D6{"break or continue"}
    D6 -->|"break"| O9
    D6 -->|"continue"| D2
    D6 -->|"no"| D2
    D2 -->|"exhausted"| O9

    O1 -->|"function declaration"| E1["bind closure in Phase"]
    E1 --> O9

    O1 -->|"call"| F1["evaluate args"]
    F1 --> F2["resolve callee"]
    F2 --> F3["registerPhase with parent equal closure scope"]
    F3 --> F4["bind parameters"]
    F4 --> F5["execute body"]
    F5 --> F6["return value or last expression"]
    F6 --> O9

    O1 -->|"module"| G1["import: load file parse bind exports"]
    G1 --> G2["export: record names in module"]
    G2 --> O9

    O1 -->|"I/O"| H1["print to StandardOutput"]
    H1 --> O9

    O1 -->|"expression"| I1["shred and erwin"]
    I1 --> I2["discard or log result"]
    I2 --> O9

    O1 -->|"error"| X1["punisher"]
    X1 --> O9

    O0 -.-> O10["logVars<br/>read current Phase print bindings"]
```

---

## `core/tokenizer.js` (the shredder)

Splits an expression into a nested precedence tree and attaches the postfix address scheme. It tracks quote state and bracket depth so operators inside strings or nested expressions are not split at the wrong level. Angle brackets are disambiguated by asking the invigilator whether the interior is a valid distribution: if it invigilates without error, the region is a spread token; if it punishes, the `<` and `>` are comparison operators. `^` is right-associative; everything else is left-associative.

```mermaid
flowchart TD
    T0["shred text"] --> T1["scan characters"]
    T1 --> T2["track quote state"]
    T2 --> T3["track bracket depth<br/>parens brackets braces"]
    T3 --> T4["precedence table<br/>power right-assoc rest left"]
    T4 --> T5["split at top-level operators"]
    T5 --> T6["triple left op right"]
    T6 --> T7{"angle bracket region"}
    T7 -->|"candidate spread"| T8["invigilate interior as distribution"]
    T8 -->|"no error"| T9["emit spread token"]
    T8 -->|"error"| T10["emit comparison operators"]
    T7 -->|"no"| T11["emit ordinary operator"]
    T9 --> T12["recursively shred subexpressions"]
    T10 --> T12
    T11 --> T12
    T12 --> T13["postfix address scheme"]
    T13 --> T14["binary path with leading 1 per node"]
    T14 --> T15["return nested tree and element count"]
```

---

## `resolvers/expression.js` (erwin)

Resolves the nested tree without recursive traversal. Every node gets a binary address (a path from the root, with a leading `1` so addresses never collide). Operators are stored in one map, leaves in another. Sorting operator addresses descending gives a post-order walk for free: children always resolve before their parent. Each leaf goes through `classify → invigilate → coerce`, each operator through `conformable → operator`.

```mermaid
flowchart TD
    E0["erwin tree"] --> E1["walk the nested tree"]
    E1 --> E2["build ops map address to operator"]
    E1 --> E3["build leaves map address to token"]
    E2 --> E4["sort op addresses descending"]
    E3 --> E4
    E4 --> E5["iterate operator addresses"]
    E5 --> E6["left lookup 2 times addr"]
    E5 --> E7["right lookup 2 times addr plus 1"]
    E6 --> E8["resolveLeaf left"]
    E7 --> E8
    E8 --> E9["classify"]
    E9 --> E10["invigilate"]
    E10 --> E11["coerce"]
    E11 --> E12["conformable left right op"]
    E12 --> E13["operator left right op"]
    E13 --> E14["resolved set addr result"]
    E14 --> E5
    E5 -->|"finished"| E15["return resolved get 1"]
    E8 -.-> E16["address decode<br/>drop leading 1 follow bits into tree"]
```

---

## `core/detector.js`

Cheap per-leaf classifier. Uses `charCodeAt` on the first and last characters for O(1) shape checks (quotes, brackets, braces, pipes). Falls back to duck typing for already-resolved values, so it never needs to import `paradigm.js` and never creates a circular import.

```mermaid
flowchart TD
    C0["classify token"] --> C1["read charCodeAt 0 and charCodeAt n-1"]
    C1 --> C2["double quote both ends"]
    C1 --> C3["single quote both ends"]
    C1 --> C4["backtick both ends"]
    C1 --> C5["bracket both ends"]
    C1 --> C6["brace both ends"]
    C1 --> C7["pipe both ends"]
    C2 --> S["string"]
    C3 --> S
    C4 --> S
    C5 --> A["array"]
    C6 --> O["object"]
    C7 --> L["lattice"]
    C1 --> C8["inconclusive: numbers identifiers fluxons quaternions"]
    C8 --> C9["classifyValue value"]
    C9 --> C10["weight present: Kleen"]
    C9 --> C11["tolerance present: Fluxon"]
    C9 --> C12["a i j k present: Quaternion"]
    C9 --> C13["rows columns present: Lattice"]
    C9 --> C14["time tick present: Timekeeper"]
    C9 --> C15["string present: String"]
    C9 --> C16["otherwise: number or unknown"]
```

---

## `core/invigilator.js`

Full per-leaf validator. Runs the complete regular expression for the leaf's type and calls `punish` on malformed tokens. It validates shape only, not type compatibility between operands; that is `conformable`'s job. Structural errors (missing `:`, wrong compound operator) are caught by the dispatcher, not here.

```mermaid
flowchart TD
    I0["invigilate token type"] --> I1{"type"}
    I1 -->|"number"| N1["strip underscores"]
    N1 --> N2["hex binary octal decimal-exponent"]
    I1 -->|"string"| S1["matching quote pairs"]
    S1 --> S2["allowed escapes: quote apostrophe backtick backslash"]
    I1 -->|"kleen"| K1["true false"]
    K1 --> K2["maybe p check 0 to 1"]
    I1 -->|"fluxon"| F1["value tilde tolerance"]
    F1 --> F2["optional at clauses"]
    I1 -->|"quaternion"| Q1["a plus bi plus cj plus dk any subset"]
    I1 -->|"lattice array object"| O1["outer delimiters only"]
    I1 -->|"void"| V1["literal void"]
    N2 --> P["punish if malformed"]
    S2 --> P
    K2 --> P
    F2 --> P
    Q1 --> P
    O1 --> P
    V1 --> P
    P --> P2["return error or pass"]
```

---

## `core/registrar.js`

The state machine and scope model. Holds an array of `Phase` instances (the "phasor") indexed by integer; each `Phase` has a parent link and a `Map` of bindings. Reading a name climbs the parent chain; writing updates an outer binding if one exists, otherwise creates a binding in the current phase. Also holds the current line, column, and phase id, with helpers to get and register phases.

```mermaid
flowchart TD
    R0["registrar.js"] --> R1["phasor array of Phase"]
    R1 --> R2["Phase has parent link and Map of bindings"]
    R2 --> R3["read name: climb parents until found"]
    R2 --> R4["write name value: update outer if exists else create here"]
    R0 --> R5["state: line column current phase id"]
    R5 --> R6["getCurrentPhase"]
    R5 --> R7["registerPhase"]
    R5 --> R8["getPhase id"]
    R6 --> R9["coerce identifier lookup"]
    R9 --> R3
    R0 --> R10["phase carries its own id for backtracking"]
```

---

## `core/punisher.js`

The error formatter. Detects the terminal profile (Deno, Node, or `COLUMNS`), computes the usable width, wraps the message, draws the border to that width, colors with custom ANSI codes, and underlines the offending line and span.

```mermaid
flowchart TD
    P0["punish message span"] --> P1["detect terminal profile"]
    P1 --> P2["Deno Node COLUMNS"]
    P2 --> P3["compute usable width"]
    P3 --> P4["wrap message text"]
    P4 --> P5["compute border dash count"]
    P5 --> P6["build ANSI colors"]
    P6 --> P7["underline line column span"]
    P7 --> P8["print bordered box"]
```

---

## `paradigm.js`

The data types. Everything the language considers a value lives here.

- `Quaternion`: `a, b, c, d`; `magnitude`, `real`, `imaginary`, `conjugate`, `inverse`; `display` prints `a + bi + cj + dk` omitting zero parts.
- `Kleen`: a weight in `[0, 1]`; `collapse` samples it against its stoche; `decohere` fixes it permanently.
- `Fluxon`: `value`, `tolerance`, `stoche`, `seed`, and a lazily created persistent `rng`; `collapse` samples once, `decohere` sets tolerance to 0.
- `Lattice`: flat `data` array, `rows`, `columns`, `type`; `get`/`set` with bounds checks and type downgrade to `"mixed"` on non-numeric writes; `display`; `det`, `trace`, `rank`, `rref`, `inverse`, `adjoint` via non-destructive copies.
- `Void`: the null type.
- `Timekeeper`: tick count, `dt`, state; `begin`, `pause`, `resume`, `terminate`, `branch`.
- `Spread`: `kind` (`"stoche"`, `"weighted"`, or `"expression"`), `payload`, `seed`, lazily created persistent `rng`; `collapse` dispatches on kind, reuses the RNG across calls, and gives independent samples per collapse with the same sequence per seed.
- `SeedSequence`: the bounded no-collision seed supply.

```mermaid
flowchart TD
    PD["paradigm.js"] --> Q["Quaternion<br/>fields a b c d<br/>magnitude real imaginary<br/>conjugate inverse<br/>display omits zero parts"]
    PD --> K["Kleen<br/>field weight in 0..1<br/>collapse via stoche<br/>decohere sets weight to 0 or 1"]
    PD --> F["Fluxon<br/>fields value tolerance stoche seed<br/>lazy persistent rng<br/>collapse decohere"]
    PD --> L["Lattice<br/>fields data rows columns type<br/>get set with bounds check<br/>display det trace rank<br/>rref inverse adjoint"]
    PD --> V["Void"]
    PD --> T["Timekeeper<br/>fields ticks dt state<br/>begin pause resume<br/>terminate branch"]
    PD --> S["Spread<br/>fields kind payload seed<br/>lazy persistent rng<br/>collapse dispatches on kind"]
    PD --> SS["SeedSequence<br/>next at reset"]
    F --> ST["stochastic/core.js"]
    K --> ST
    S --> ST
    S --> K
    S --> F
```

---

## `processor.js`

The algebras that operate on `paradigm.js` values.

- `Ring`: quaternion binary operations (`sum`, `product`, `difference`, `dot`, `power`). `power(0)` returns the multiplicative identity; negative powers invert first.
- `Module`: lattice operations (`add`, `subtract`, `multiply`, `convolve` with a flipped kernel and stride, `cut`, `transpose`, `reverseRows`, `reverseColumns`, `rref`, `find`, `count`).
- `Sigma`: Kleen logic (`NOT`, `AND`, `OR`, `XOR`), with `AND` as `p·q`, `OR` as `p + q - pq`, `XOR` as `p + q - 2pq`.
- `Ensemble`: fluxon interval arithmetic. Addition and subtraction sum tolerances. Multiplication is `(AB + CD) ± (AD + CB)`. Division evaluates the four corner quotients and takes min and max. Division by an interval containing zero is guarded. For distributions, until analytic convolution exists, one side's stoche is kept and rescaled over the new range; if both have non-uniform stoches, the left one wins.

```mermaid
flowchart TD
    PR["processor.js"] --> R["Ring<br/>sum product difference dot<br/>power with identity and negative handling"]
    PR --> M["Module<br/>add subtract multiply convolve<br/>cut transpose reverseRows<br/>reverseColumns rref find count"]
    PR --> S["Sigma<br/>NOT AND OR XOR"]
    PR --> E["Ensemble<br/>fluxon interval arithmetic"]
    R --> Q["Quaternion"]
    M --> L["Lattice"]
    S --> K["Kleen"]
    E --> F["Fluxon"]
    E --> E1["add and subtract: tolerances sum"]
    E --> E2["multiply: AB plus CD with tolerance AD plus CB"]
    E --> E3["divide: four corner quotients min and max"]
    E --> E4["distribution precedence left stoche until analytic convolution"]
    E --> E5["division-by-zero guard"]
```

---

## `stochastic/core.js`

The bit source. `RNG` is the base class: concrete engines implement `nextUint32()`; the base provides `next()` (53-bit float from two 32-bit calls), `nextClosed()`, `nextInt(span)` by rejection sampling, `normal()` by Box-Muller with a cached second value, and `exponential()` by inverse CDF. Engines: `Mulberry32` (32-bit state, fastest), `PCG32` (64-bit LCG + XSH-RR, BigInt), `MT19937` (624-word state, twist and temper), `xoroshiro128**` (two 64-bit words, SplitMix64 seeding, BigInt), and `Oblivion` (the chaotic custom generator, 1024-bit buffer, 32 calls per `obfuscate`). Also `hashSeed64` (FNV-1a with type tags) and `SeedSequence` (index added mod 2^w, then a bijective mixer, so distinct indices give distinct seeds up to capacity). `RNG.create(seed, engine, ...params)` looks the engine up and instantiates it.

```mermaid
flowchart TD
    RNG["RNG base"] --> N1["nextUint32 abstract"]
    N1 --> F1["next: 53-bit float"]
    N1 --> F2["nextClosed"]
    N1 --> F3["nextInt span: rejection sampling"]
    N1 --> F4["normal: Box-Muller with cache"]
    N1 --> F5["exponential: inverse CDF"]
    RNG --> E1["Mulberry32<br/>32-bit state fastest"]
    RNG --> E2["PCG32<br/>64-bit LCG XSH-RR BigInt"]
    RNG --> E3["MT19937<br/>624-word state twist and temper"]
    RNG --> E4["xoroshiro128 two 64-bit words<br/>SplitMix64 seed BigInt"]
    RNG --> E5["Oblivion<br/>obfuscate 1024-bit buffer"]
    RNG --> S1["hashSeed64<br/>FNV-1a with type tags"]
    RNG --> S2["SeedSequence<br/>index mod 2^w bijective mixer"]
    RNG --> C["RNG.create seed engine params"]
```

---

## `stochastic/stoches.js`

The distribution layer. Each stoche takes a range `[lower, upper]` and an `RNG`, plus optional parameters, and returns a value. `uniform` uses `next()`, `closedUniform` uses `nextClosed()`. `gaussian` is a truncated normal by rejection with a 10000-attempt cap, default mean at the centre and standard deviation at width/6. `exponential` is the inverse CDF conditioned on the interval, using `expm1` and `log1p` for stability. `poisson` is discrete and conditioned on the integer interval, using log-weights anchored at the mode so the largest weight is never huge, with a 1,000,000-width cap. `perlin` provides smooth noise.

```mermaid
flowchart TD
    ST["stoche name range rng params"] --> U["uniform<br/>lower plus next times width"]
    ST --> CU["closedUniform<br/>nextClosed times width"]
    ST --> G["gaussian<br/>truncated rejection default sd width/6"]
    ST --> X["exponential<br/>conditioned inverse CDF expm1 and log1p"]
    ST --> P["poisson<br/>log-weight at mode linear scan"]
    ST --> PL["perlin<br/>smooth noise"]
    U --> RN["RNG.next"]
    CU --> RC["RNG.nextClosed"]
    G --> RN
    X --> RN
    P --> RN
    PL --> RN
```

---

## `config.js`

Reads `tars.json` (which is not strict JSON: it may have a standalone description line and comments), strips the description and comments, handles the `stochastic_settings:` colon typo, merges with defaults, and exposes `resolveDefaultSeed()` (which returns `Math.random() * Date.now()` if the configured seed is false, null, or undefined) and `configEngine`. Those feed `RNG.create`.

```mermaid
flowchart TD
    C0["tars.json"] --> C1["read raw text"]
    C1 --> C2["strip top standalone description line"]
    C2 --> C3["strip comments"]
    C3 --> C4["fix stochastic_settings colon typo"]
    C4 --> C5["parse JSON"]
    C5 --> C6["merge with defaults"]
    C6 --> C7["settings.stochastic_settings"]
    C7 --> C8["resolveDefaultSeed"]
    C7 --> C9["configEngine"]
    C8 --> R["RNG.create"]
    C9 --> R
    C8 --> C10["false null undefined: Math.random times Date.now"]
```

---

## `analytic/statistics.js`

The statistics engine used to sanity-check the stochastic engines. Computes mean, median, mode, variance, standard deviation, skew, excess kurtosis, mean absolute deviation, lag-1 autocorrelation, difference standard deviation, and a chi-squared statistic. Used in the benchmark against expected uniform values (mean ≈ 0.5, variance ≈ 1/12, skew ≈ 0, kurt ≈ −1.2, autocorr ≈ 0, diff std ≈ √(1/6)).

```mermaid
flowchart TD
    S0["statistics.js"] --> S1["mean median mode"]
    S0 --> S2["variance stddev mad"]
    S0 --> S3["skew excess kurtosis"]
    S0 --> S4["lag-1 autocorrelation"]
    S0 --> S5["difference stddev"]
    S0 --> S6["chi-squared test"]
    S0 --> S7["benchmark against expected uniform values"]
```


<br><br>
---

# Computational Model

tars is built around the idea that modern computation extends beyond deterministic values.

Rather than treating time, mathematics, and uncertainty as libraries layered on top of the language, tars makes them first-class computational dimensions.

Every computation in tars exists across three complementary dimensions.

- **Temporal:**
> Computation can evolve through time rather than existing only in the present. Values may represent the past, present, or future, evolve continuously, and be observed through collapse when a concrete state is required. Multiple timelines having different speeds can evolve independently. Time is part of the computation itself, not merely something measured around it.

- **Analytical:**
> Mathematical reasoning is a native capability of the language. Structures such as lattices, vectors, tensors, equations, and computational models are treated as fundamental building blocks, enabling scientific computing, optimization, and simulation without relying on separate numerical ecosystems.

- **Stochastic:**
> Uncertainty is represented directly rather than approximated through external libraries. Fluxons preserve distributions throughout computation, Seeds provide reproducible randomness, and collapse transforms possibility into observation only when a concrete value is required.

These dimensions are independent, yet compose naturally within the same program, allowing deterministic algorithms, mathematical models, temporal systems, and probabilistic computation to coexist under the same computational model.

<br><br>
---

# Language at a Glance

The full reference is in [`syntax.md`](./syntax.md). A few examples to show the shape of the language.

Deciding under uncertainty: combine noisy sensors and beliefs without writing any probability code.

```***tars***
distance: 3 ~ 1.5            =] metres to the obstacle
battery: 25 ~ 10             =] percent

clear: distance > 2          =] maybe(0.833...)
tired: battery < 20          =] maybe(0.25)

go: clear AND NOT tired      =] maybe(0.625)
>>> go

if go {
    >>> "moving"             =] happens 62.5% of the time
} else {
    >>> "holding position"
}
```

Measurement error that carries itself:

```***tars***
length: 1 ~ 0.01             =] metres
period: 2.006 ~ 0.01         =] seconds

g: 4 * pi ^ 2 * length / period ^ 2
>>> g                        =] about 9.81 ~ 0.20
```

Monte Carlo, repeatable:

```***tars***
x: 0.5 ~ 0.5 $"pi-x"
y: 0.5 ~ 0.5 $"pi-y"

inside: 0
for i in 0..100000 {
    if <x> ^ 2 + <y> ^ 2 < 1 { inside+: 1 }
}

>>> 4 * inside / 100000      =] close to 3.14, the same on every run
```

A live monitor with a clock and a watcher, no event loop:

```***tars***
#clock(10)
core: 70 ~ 8 @gaussian $"reactor"
alarms: 0

clock.begin()

if clock > 0 AND core > 75 {
    alarms+: 1
    >>> "hot at tick " + <clock>
}

if clock = 100 {
    >>> "alarms in 10 seconds: " + alarms
    clock.terminate()
}
```

Lattices and quaternions: Pauli matrices, complex numbers, and a Hadamard gate.

```***tars***
X: | 0, 1;    1, 0   |
Y: | 0, -1i;  1i, 0  |
Z: | 1, 0;    0, -1  |

>>> X * Y - Y * X            =] the commutator: 2i times Z

H: | 1, 1; 1, -1 | / sqrt(2)     =] Hadamard gate
S: | 1, 0; 0, 1i |               =] phase gate
zero: | 1; 0 |

plus: H * zero
>>> (plus.hermitian() * X * plus)[0, 0]     =] expectation of X: 1
```

<br><br>
---

# Progression

How it grew. Every row is an entry in the journal, with the problems that shaped each step mentioned in passing.

| When | What happened |
|---|---|
| Jan 2025 |  Fluere begins. A `Vector` class and a `Particle` class built from scratch. A DIV-based renderer because canvas was too slow. First vector library of many. |
| May 2025 | Fluere: first 2D collision, after three weeks of failing. Relative velocity, normal, projection. |
| Nov 2025 | Devoid begins. Crypto, server, handshake, app. Needed analytics and stochastic testing. Another vector library. |
| Early 2026 | The rocket. Ascent-descent control. Sensor noise, PID, derivatives, vectors, matrices. Python and C++. Fragmentation problem realised. |
| Apr 2026 | "What if the language just had all of this?" Whiteboard sketches. The design of tars begins. |
| May 12, 2026 | tars begins. Syntax and semantics defined. Kleens, fluxons, timekeepers. |
| May 13–21, 2026 | Math for probabilistic booleans. Randomness rabbit hole. Hashing generators. Use cases explored. |
| May 24–26, 2026 | Hash function fixed after NaN and garbage. Dispatcher cleaned. Config file designed. |
| Jun 30, 2026 | Timekeeping logic derived: universal tick, causality, branches, temporal conditions. |
| Jul 1, 2026 | Dispatcher bugs patched. Strict if/else rule adopted. Char-code checks for speed. |
| Aug 25–30, 2026 | Vectors modelled with quaternions. Nested lattices. Architecture diagrams drawn. |
| Sep 2026 | Handler renamed to orchestrator. It coordinates the whole runtime now. |
| Oct 23–31, 2026 | Repeating decimals for exact fractions. Punisher designed: ANSI colors, border boxes, token underlining. |
| Nov 1, 2026 | State machine: `Phase` scopes, parent chains, phasor array. Iterated through objects, classes, arrays, typed arrays, bare variables. |
| Nov 4, 2026 | `paradigm.js` and `processor.js` split. Quaternion, Fluxon, Lattice, Void. |
| Nov 15, 2026 | Lattice operations expanded. `Module` with convolve, rref, inverse, adjoint. |
| Nov 19, 2026 | Adaptive punisher: terminal-width-aware boxes and text wrapping. |
| Nov 25, 2026 | Kleens extend booleans. Truth tables, XOR derivation (fixing a dependence bug), Sigma class, collapse condition. |
| Dec 2, 2026 | Fluxon interval arithmetic derived (multiplication and division). Ensemble class. Timekeeper defined. |
| Dec 12, 2026 | Stochastic engines. RNG base, Mulberry32, PCG32, MT19937, xoroshiro128, Oblivion. Stoches. SeedSequence. Benchmark against expected statistics. |
| Dec 19, 2026 | Tokenizer, shredder, erwin. Precedence tree, postfix binary addresses, angle-bracket disambiguation via invigilator bootstrap. |
| Dec 24, 2026 | Expression resolver. Detector classify, invigilator, conformable, coerce. Fluxon comparison weights. Kleen comparisons. Bug fixes (Ring.power(0), dropped @ clauses, number comparisons returning Kleens). |
| Dec 25, 2026 | Spread class. Stoche, weighted and expression kinds. Persistent RNG on fluxons and Kleens. `tars.json` default seed and engine. |

<br><br>
---

# Progress

### Completed

**Front end**
- Core parser with comment stripping
- Bracket matcher with well-ordering validation
- Statement splitter with continuation rules
- Dispatcher with explicit branches for every statement shape
- Compound assignment (`+:`, `-:`, `*:`, `/:`, `%:`, `^:`)
- Function declaration, closure binding, and call evaluation
- Control flow: `if`/`else if`/`else`, `for`, `while`, `break`, `continue`
- `try`/`catch`/`finally` error handling
- Pipelines (`->`)
- Module `import`/`export`
- I/O (`>>>`, `<<<`) and file operations (`read`, `write`, `append`)
- Orchestrator coordinating scopes, expression pipeline, errors and output

**Expression pipeline**
- Shredder with precedence table (`^` right-associative, rest left-associative)
- Quote- and bracket-aware splitting
- Angle-bracket disambiguation via invigilator bootstrap
- Postfix binary address scheme with leading-1 collision guard
- `erwin` flat resolution by sorted addresses (no tree traversal)
- Three-phase leaf resolution: `classify → invigilate → coerce`
- `conformable` runtime type system
- Operator dispatch to `Ring`, `Module`, `Sigma`, `Ensemble`

**Data types**
- `Quaternion` with `magnitude`, `real`, `imaginary`, `conjugate`, `inverse`, `display`
- `Kleen` with weights in `[0, 1]`, logic, comparisons, `collapse`, `decohere`
- `Fluxon` with interval arithmetic, comparisons returning Kleens, `@` stoche and seed clauses, `collapse`, `decohere`
- `Lattice` with flat storage, `get`/`set`, `display`, `det`, `trace`, `rank`, `rref`, `inverse`, `adjoint`
- `Void`
- `Timekeeper` with `begin`, `pause`, `resume`, `terminate`, `branch`
- `Spread` with `stoche`, `weighted` and `expression` kinds, persistent RNG, `collapse`
- `SeedSequence`

**Algebras**
- `Ring`: quaternion sum, product, difference, dot, power (with identity and negative powers)
- `Module`: lattice add, subtract, multiply, convolve (flipped kernel, stride), cut, transpose, reverse rows/columns, rref, find, count
- `Sigma`: Kleen `NOT`, `AND`, `OR`, `XOR`
- `Ensemble`: fluxon interval arithmetic, division corner handling, division-by-zero guard, distribution precedence

**Stochastic**
- `RNG` base with 53-bit float, closed float, rejection-sampled integers, Box-Muller normal with cache, inverse-CDF exponential
- `Mulberry32`, `PCG32`, `MT19937`, `xoroshiro128**`, `Oblivion`
- `hashSeed64` and `SeedSequence`
- `uniform`, `closedUniform`, `gaussian` (truncated), `exponential` (conditioned), `poisson` (conditioned on integers), `perlin`
- Persistent RNG on fluxons and Kleens (lazy creation, independent samples per collapse, same sequence per seed)
- `tars.json` config: default seed and engine

**Runtime**
- `Phase` scope chain and `phasor` array
- `punisher` adaptive error boxes with terminal-width awareness and custom ANSI colors
- `orchestrator` `logVars` and standard output
- Statistics engine for engine benchmarking

### In Progress

- Assignment and memory management refinements
- Error handling framework completion
- Analytic side: convolution and renormalization of fluxon distributions
- Nested lattice construction integrated into the shredder
- Rational mode (repeating decimal notation, exact fractions)

### Planned

- Type inference
- Pattern matching
- Package manager
- REPL
- LSP support
- Debugger
- Testing framework
- FFI
- Concurrency primitives
- Security model
- Cross compilation
- `mathematica` toolset (`derive`, `integrate`, `solve`, `ode`, `minimize`, `fft`, statistics functions, linear algebra)
- `intellectum` AI toolset (the ML layer - classifiers, transformers, LLMs, neural networks, the same way `graphica` is the rendering layer)
- `graphica` rendering and `webs` networking toolsets
- p-adic numbers (deferred; no general programming use case yet)

<br><br>
---

# Problems and Solutions

These are the significant design and implementation problems encountered during development, and how each was resolved. The journal has the long-form versions.

**Angle brackets are both spread and comparison.**
`<` and `>` delimit a spread (`<uniform([0, 10])>`) and also compare values (`A < B`). A regex cannot distinguish them because the spread interior can contain arbitrary expressions. The fix: when the shredder sees a `<` followed later by a `>`, it asks the invigilator whether the interior is a valid distribution. If it invigilates cleanly, the region is a spread token; if it punishes, the `<` and `>` are comparison operators. The shredder calls a validator that conceptually belongs to a later phase, and uses the error signal as the disambiguator.

**Unseeded fluxons and Kleens re-seeded on every collapse.**
`this.stoche = ... ?? (Math.random closure)` and `this.seed = seed ?? Math.random()` meant every collapse on an unseeded value got a fresh random seed. That is fine for one sample but wrong for `<x> + <x>`, which should give two independent samples, not the same value twice. The fix: a persistent RNG on the fluxon/Kleen object itself, lazily created on first collapse and reused thereafter, so each collapse advances the same stream and a fixed seed produces a fixed sequence.

**Fluxon multiplication and division.**
The first guesses (`F(A,C) * F(B,D) = F(AB, C+D)`) failed immediately. Treating fluxons as complex numbers broke on multiplication because `i² = -1` flips signs that tolerances do not. Moving to closed intervals and deriving the exact endpoints gave `(A ± C)(B ± D) = (AB + CD) ± (AD + CB)` for multiplication. Division has no single dominant corner, so the implementation evaluates all four corner quotients and takes min and max; under `A > C ≥ 0` and `B > D ≥ 0` this reduces to `(AB + CD)/(B² − D²) ± (AD + CB)/(B² − D²)`.

**Distribution combination without analytic convolution.**
When two fluxons with non-uniform distributions are combined, the true result distribution is a convolution that is not yet implemented. Any hasty approximation would produce discontinuities at the range boundaries. The interim rule: if neither side has a non-uniform stoche, the result is uniform; if one side does, that stoche is kept and rescaled over the new range; if both do, the left one wins. This is crude and explicitly temporary until the analytic side exists.

**Kleen XOR derivation was accidentally correct for the wrong reason.**
`(p OR q) AND NOT(p AND q)` expands to `(p + q − pq)(1 − pq)`, which gives 0.5625 at `p = q = 0.5` instead of 0.5. The error was treating `p OR q` and `p AND q` as independent. Accounting for dependence, both derivations agree on `p + q − 2pq`, which is the correct formula. The journal notes the earlier formula was an accidental correct solution based on incorrect assumptions and should still be considered wrong.

**Number comparisons returned JavaScript booleans.**
`A === B` returns a JS `true` or `false`, which the detector classified as a Kleen because `typeof boolean` looked right, but the value had no `.weight` and no `.collapse()`. Downstream code like `(1 = 2) AND true` would break. The fix: all six comparison operators return `new Kleen(A === B ? 1 : 0)`.

**`Ring.power(0)` returned the base, not the identity.**
`for (let i = 1; i < 0; i++)` never runs, so the result was `A`. The fix: `if (n === 0) return new Quaternion(1, 0, 0, 0)`. Negative powers were also added: `power(A.inverse(), −n)`.

**Fluxon `@` clauses were silently dropped.**
The coerce regex matched only `value ~ tolerance` and discarded `@gaussian` and `$seed`. The fix: extend the regex, split the rest on `@` and `$`, and parse each clause as either a distribution name (`uniform`, `closedUniform`, `gaussian`, `exponential`, `poisson`) or a seed literal (quoted string, number, `42n`, `true`/`false`, `void`).

**Dispatcher split at every equals sign.**
The bracket matcher was not checking well-ordering, and the splitter treated every `=` as a separator, breaking comparisons and compound assignments. Both were fixed; the well-ordering check now runs in the same frequency map pass, and the splitter respects strings and bracket depth.

**State machine performance journey.**
The scope model went through nested objects, classes, arrays, typed arrays, and bare variables before settling on a `Phase` class per scope with a `Map` of bindings, parent links, and an array of phases indexed by integer. Typed arrays turned out to be slower than plain arrays for small fixed-size elements because the compiler has to box them, and bare variables were fastest but unexportable. The final design is about 1.1–1.5× slower than the fastest option and was chosen for readability and encapsulation.

**The "cursed" hash generator produced NaN and garbage.**
The chaotic generator went from infinite NaNs to printing the encoding for "hello" before proper bit mixing was added. The fix was a rewritten mixer with explicit xorshift and multiply rounds; the generator still looks chaotic but no longer has attractors or dead zones.

**Seed collisions.**
A hash cannot be collision-free for arbitrary strings. The design separates two concerns: `hashSeed64` deterministically compresses a seed to a fixed-width integer (with type tags so `'0'` and `0` do not collide), and `SeedSequence` provides a bounded no-collision guarantee by adding an index modulo `2^w` and applying a bijective mixer. The guarantee holds inside one sequence; two different master seeds can still collide rarely. A 32-bit engine given a 64-bit seed truncates and loses the guarantee, so the bit width must match the engine.

**Lattice mixed types and `Module` display bugs.**
Writing a non-number into a `Number` lattice downgrades `type` to `"mixed"`. Several `Module` methods were calling `this.display()` instead of `M.display()`, and some older drafts mixed `this.source`, `this.data`, and `get`/`set`; these were fixed to use `this.data` as the single source of truth.

**Terminal-width error boxes.**
The punisher originally produced broken boxes on narrow terminals and left extra space on wide ones. It now reads the terminal width (Deno, Node, or `COLUMNS`), wraps the message, and computes the border length from the width.

**BigInt in the hot path.**
`PCG32`, `xoroshiro128**` and `Oblivion` use `BigInt` for exact 64-bit arithmetic. This is clear but slow; the journal notes to benchmark before assuming speed and to keep an eye on the ordering of engine throughputs in the benchmark.

<br><br>
---

# Current Status

The core pipeline runs end to end. A `.star` file is read, parsed, dispatched, its expressions shredded and resolved through the three-phase leaf pipeline, type-checked, and evaluated with the appropriate algebra and a configurable stochastic engine. 

What works today: variables, functions, closures, conditionals, loops, quaternion arithmetic, Kleen logic and comparisons, fluxon arithmetic and comparisons, spreads (stoche, weighted, expression), seeded reproducibility, lattice construction and linear algebra, timekeepers, module import/export, I/O, error boxes, and configuration via `tars.json`.

What is still missing or temporary: analytic distribution convolution for fluxons, rational mode, the `mathematica` and `intellectum` toolsets, pattern matching, package management, the REPL, the compiler targets, and concurrency. `syntax.md` marks proposed syntax with `***`.

The implementation is in JavaScript (Deno), targeting Python, Rust, and C runtimes. Source files use the `.star` extension. Run with:

```sh
deno run main.js
```

with an `input.star` in the working directory, and an optional `tars.json` in the project root to set the default engine and seed.

<br><br>
---

# Implementation

Compiler: JavaScript

Runtime Target: Python, Rust, C

Execution Model:

* Compiled
* Interpreted

File Extension:

```text
.star
```

Examples:

```text
simulation.star
model.star
website.star
```

<br><br>
---

# Vision

***tars*** is an attempt to rethink what a programming language becomes when uncertainty, time, intelligence, mathematics, and software are treated as parts of the same system rather than separate domains.

The long-term objective is not merely to create another language.

It is to create a computational environment capable of expressing everything from equations and simulations to agents, models, applications, and entirely new forms of computation through a single coherent framework.

The same way fluere needed vectors and found a language that had them natively, and devoid needed analytic reasoning and found a language that spoke in probabilities, the machine learning ecosystem of the future will need to describe models the way physics describes fields. A classifier, a transformer, an LLM - these are systems too. The `intellectum` toolset will make them native, the way `graphica` makes rendering native, the way fluxons make uncertainty native.

Every system. One language. That was the point.

<br><br>
---

<br><br>
<p align="center"> tars is a language for building systems that evolve, predict, learn, simulate, and reason. </p>

<br><br>
---